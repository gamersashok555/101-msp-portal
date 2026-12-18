-- Run in Supabase SQL Editor as postgres, AFTER taking a database backup.
-- Reversible privilege/bucket freeze; no application rows or files are removed.
-- This script deliberately does not alter shared SECURITY DEFINER RPC bodies.
begin;

-- A private snapshot for rollback. CREATE SCHEMA without IF NOT EXISTS is
-- deliberate: a second execution stops instead of overwriting original grants.
create schema portal_kmb_off_snapshot;
revoke all on schema portal_kmb_off_snapshot from public, anon, authenticated;
create table portal_kmb_off_snapshot.restore_commands (
  id bigint generated always as identity primary key,
  command text not null
);
revoke all on table portal_kmb_off_snapshot.restore_commands from public, anon, authenticated;

do $$
declare
  obj record;
  acl record;
  col record;
  role_name text;
  target text;
begin
  -- Known dedicated tables/views and any kmb_* relation in the public schema.
  -- Keep shared personnel, profiles, documents, notifications and audit intact.
  for obj in
    select c.oid, c.relname, c.relacl, c.relowner, c.relkind
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p','v','m','f')
      and (left(c.relname,4)='kmb_' or c.relname in (
        'training_enrollments','training_progress','training_lessons','training_lesson_participants',
        'training_lesson_evidence','training_materials','training_subjects','exams',
        'public_attestation_registry','order_graduations','order_training_enrollments'
      ))
  loop
    target := format('public.%I',obj.relname);
    for acl in
      select a.* from aclexplode(coalesce(obj.relacl,acldefault('r',obj.relowner))) a
      where a.grantee=0 or a.grantee in ('anon'::regrole,'authenticated'::regrole)
    loop
      role_name := case when acl.grantee=0 then 'PUBLIC' else quote_ident(pg_get_userbyid(acl.grantee)) end;
      insert into portal_kmb_off_snapshot.restore_commands(command)
      values (format('GRANT %s ON TABLE %s TO %s%s',acl.privilege_type,target,role_name,
        case when acl.is_grantable then ' WITH GRANT OPTION' else '' end));
    end loop;

    -- Also remove explicitly granted column privileges.
    for col in select attnum,attname,attacl from pg_attribute
      where attrelid=obj.oid and attnum>0 and not attisdropped and attacl is not null
    loop
      for acl in select a.* from aclexplode(col.attacl) a
        where a.grantee=0 or a.grantee in ('anon'::regrole,'authenticated'::regrole)
      loop
        role_name := case when acl.grantee=0 then 'PUBLIC' else quote_ident(pg_get_userbyid(acl.grantee)) end;
        insert into portal_kmb_off_snapshot.restore_commands(command)
        values (format('GRANT %s (%I) ON TABLE %s TO %s%s',acl.privilege_type,col.attname,target,role_name,
          case when acl.is_grantable then ' WITH GRANT OPTION' else '' end));
      end loop;
      execute format('REVOKE ALL PRIVILEGES (%I) ON TABLE %s FROM PUBLIC, anon, authenticated',col.attname,target);
    end loop;
    execute format('REVOKE ALL PRIVILEGES ON TABLE %s FROM PUBLIC, anon, authenticated',target);
  end loop;

  -- Dedicated RPCs, including overloaded functions. Do not block shared
  -- role/membership helpers that may still serve personnel and documents.
  for obj in
    select p.oid,p.proname,p.proacl,p.proowner,p.prokind,
      pg_get_function_identity_arguments(p.oid) as signature
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prokind in ('f','p')
      and (left(p.proname,4)='kmb_' or p.proname in (
        'enroll_cadet_auto','admit_cadet_to_exam','get_exam_passing_score','submit_training_exam',
        'register_graduation_order','get_training_lesson_form_data','get_training_lesson_edit_data',
        'register_training_lesson','update_training_lesson','delete_training_lesson','get_instructor_details'
      ))
  loop
    target := format('%s public.%I(%s)',case when obj.prokind='p' then 'PROCEDURE' else 'FUNCTION' end,obj.proname,obj.signature);
    for acl in
      select a.* from aclexplode(coalesce(obj.proacl,acldefault('f',obj.proowner))) a
      where a.grantee=0 or a.grantee in ('anon'::regrole,'authenticated'::regrole)
    loop
      role_name := case when acl.grantee=0 then 'PUBLIC' else quote_ident(pg_get_userbyid(acl.grantee)) end;
      insert into portal_kmb_off_snapshot.restore_commands(command)
      values (format('GRANT %s ON %s TO %s%s',acl.privilege_type,target,role_name,
        case when acl.is_grantable then ' WITH GRANT OPTION' else '' end));
    end loop;
    execute format('REVOKE EXECUTE ON %s FROM PUBLIC, anon, authenticated',target);
  end loop;

  -- Storage buckets: existing signed links may remain valid until expiry.
  for obj in select id,public from storage.buckets where id in ('kmb-evidence','training-evidence','training-materials')
  loop
    insert into portal_kmb_off_snapshot.restore_commands(command)
    values(format('UPDATE storage.buckets SET public=%L::boolean WHERE id=%L',obj.public,obj.id));
    update storage.buckets set public=false where id=obj.id;
  end loop;
end
$$;

-- Restrictive policies are combined with existing permissive policies using AND.
-- The old policies stay intact. The policy names are unique to this freeze.
create policy portal_kmb_off_objects on storage.objects as restrictive
for all to anon, authenticated
using (bucket_id not in ('kmb-evidence','training-evidence','training-materials'))
with check (bucket_id not in ('kmb-evidence','training-evidence','training-materials'));
insert into portal_kmb_off_snapshot.restore_commands(command)
values ('DROP POLICY portal_kmb_off_objects ON storage.objects');

notify pgrst,'reload schema';
commit;
