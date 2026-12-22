-- New public award catalogue and soldier handbook. Run before deploying the UI.
-- Idempotent: existing content and the original publication timestamp are preserved.
begin;

create table if not exists public.portal_awards (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 150),
  category text not null check (category in ('order', 'medal', 'badge')),
  description text not null check (char_length(btrim(description)) between 1 and 12000),
  image_path text unique check (image_path is null or image_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$')
);

create table if not exists public.portal_handbook_topics (
  topic_key text primary key check (topic_key in (
    'enlisted', 'sergeants', 'warrant_officers', 'officers',
    'service', 'cadet_training', 'promotion', 'appointment', 'subordination'
  )),
  overview text not null default '' check (char_length(overview) <= 12000),
  duties text not null default '' check (char_length(duties) <= 12000),
  powers text not null default '' check (char_length(powers) <= 12000),
  subordination text not null default '' check (char_length(subordination) <= 12000)
);
insert into public.portal_handbook_topics (topic_key)
values ('enlisted'), ('sergeants'), ('warrant_officers'), ('officers'),
       ('service'), ('cadet_training'), ('promotion'), ('appointment'), ('subordination')
on conflict (topic_key) do nothing;

create table if not exists public.portal_handbook_position_notes (
  position_id bigint primary key references public.positions(id) on delete cascade,
  overview text not null default '' check (char_length(overview) <= 12000),
  duties text not null default '' check (char_length(duties) <= 12000),
  powers text not null default '' check (char_length(powers) <= 12000),
  subordination text not null default '' check (char_length(subordination) <= 12000)
);

-- Store the publication moment once, rather than resetting it at each deployment.
create table if not exists public.portal_reference_release (
  id boolean primary key default true check (id),
  published_at timestamptz not null default now()
);
insert into public.portal_reference_release (id) values (true) on conflict (id) do nothing;

alter table public.portal_awards enable row level security;
alter table public.portal_handbook_topics enable row level security;
alter table public.portal_handbook_position_notes enable row level security;
alter table public.portal_reference_release enable row level security;

-- A caller cannot supply a target identity or a role. Check the real token,
-- the current profile, blocking and membership on every privileged operation.
create or replace function public.portal_reference_can_edit(admin_only boolean default false)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.uid() is not null and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and not coalesce(p.is_blocked, false)
      and (p.role = 'admin' or (not admin_only and p.role = 'officer'))
  ) and public.is_regiment_member(), false)
$$;
revoke all on function public.portal_reference_can_edit(boolean) from public, anon, authenticated;
grant execute on function public.portal_reference_can_edit(boolean) to authenticated;

-- Only the currently active OШС titles and their descriptive texts are public.
-- No personnel, vacancies, counts or other columns are returned.
create or replace function public.get_public_handbook_positions()
returns table (
  position_id bigint, unit_id bigint, unit_name text, position_name text,
  overview text, duties text, powers text, subordination text
)
language sql stable security definer set search_path = ''
as $$
  select p.id::bigint, u.id::bigint, u.name::text, p.name::text,
    coalesce(n.overview, ''), coalesce(n.duties, ''),
    coalesce(n.powers, ''), coalesce(n.subordination, '')
  from public.positions p
  join public.units u on u.id = p.unit_id
  left join public.portal_handbook_position_notes n on n.position_id = p.id
  where p.is_active is true and u.is_active is true
  order by case when lower(u.name) like 'командование полка%' then 0 else 1 end, u.id, p.id
$$;
revoke all on function public.get_public_handbook_positions() from public, anon, authenticated;
grant execute on function public.get_public_handbook_positions() to anon, authenticated;

-- Position descriptions may be updated without changing the OШС itself.
-- A disabled/deleted slot is not editable. Re-enabling a slot restores its text.
create or replace function public.portal_reference_active_position(target_id bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.positions p join public.units u on u.id = p.unit_id
    where p.id = target_id and p.is_active is true and u.is_active is true
  )
$$;
revoke all on function public.portal_reference_active_position(bigint) from public, anon, authenticated;
grant execute on function public.portal_reference_active_position(bigint) to authenticated;

-- Return remaining time using the database clock (independent of user timezone).
create or replace function public.get_portal_reference_new_ms()
returns bigint language sql stable security definer set search_path = ''
as $$
  select greatest(0, least(1209600000,
    floor(extract(epoch from (published_at + interval '336 hours' - now())) * 1000)
  ))::bigint from public.portal_reference_release where id
$$;
revoke all on function public.get_portal_reference_new_ms() from public, anon, authenticated;
grant execute on function public.get_portal_reference_new_ms() to anon, authenticated;

revoke all on public.portal_awards, public.portal_handbook_topics,
  public.portal_handbook_position_notes, public.portal_reference_release from public, anon, authenticated;
grant select on public.portal_awards, public.portal_handbook_topics to anon, authenticated;
grant insert, update, delete on public.portal_awards to authenticated;
grant update (overview, duties, powers, subordination) on public.portal_handbook_topics to authenticated;
grant select, insert, update on public.portal_handbook_position_notes to authenticated;

drop policy if exists reference_awards_read on public.portal_awards;
create policy reference_awards_read on public.portal_awards for select to anon, authenticated using (true);
drop policy if exists reference_awards_create on public.portal_awards;
create policy reference_awards_create on public.portal_awards for insert to authenticated
  with check (public.portal_reference_can_edit(false));
drop policy if exists reference_awards_edit on public.portal_awards;
create policy reference_awards_edit on public.portal_awards for update to authenticated
  using (public.portal_reference_can_edit(false)) with check (public.portal_reference_can_edit(false));
drop policy if exists reference_awards_delete on public.portal_awards;
create policy reference_awards_delete on public.portal_awards for delete to authenticated
  using (public.portal_reference_can_edit(true));

drop policy if exists reference_topics_read on public.portal_handbook_topics;
create policy reference_topics_read on public.portal_handbook_topics for select to anon, authenticated using (true);
drop policy if exists reference_topics_edit on public.portal_handbook_topics;
create policy reference_topics_edit on public.portal_handbook_topics for update to authenticated
  using (public.portal_reference_can_edit(false)) with check (public.portal_reference_can_edit(false));

drop policy if exists reference_positions_read on public.portal_handbook_position_notes;
create policy reference_positions_read on public.portal_handbook_position_notes for select to authenticated
  using (public.portal_reference_can_edit(false));
drop policy if exists reference_positions_create on public.portal_handbook_position_notes;
create policy reference_positions_create on public.portal_handbook_position_notes for insert to authenticated
  with check (public.portal_reference_can_edit(false) and public.portal_reference_active_position(position_id));
drop policy if exists reference_positions_edit on public.portal_handbook_position_notes;
create policy reference_positions_edit on public.portal_handbook_position_notes for update to authenticated
  using (public.portal_reference_can_edit(false) and public.portal_reference_active_position(position_id))
  with check (public.portal_reference_can_edit(false) and public.portal_reference_active_position(position_id));

-- Allow images only (no SVG or documents), up to 5 MiB. Dedicated public bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portal-award-images', 'portal-award-images', true, 5242880,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

-- Avoid granting general access to existing buckets. Also guard this bucket
-- against broader, pre-existing permissive storage policies.
drop policy if exists reference_images_read on storage.objects;
create policy reference_images_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'portal-award-images');
drop policy if exists reference_images_create on storage.objects;
create policy reference_images_create on storage.objects for insert to authenticated
  with check (bucket_id = 'portal-award-images' and public.portal_reference_can_edit(false)
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$');
drop policy if exists reference_images_create_guard on storage.objects;
create policy reference_images_create_guard on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'portal-award-images' or (public.portal_reference_can_edit(false)
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'));
drop policy if exists reference_images_no_anon_create on storage.objects;
create policy reference_images_no_anon_create on storage.objects as restrictive for insert to anon
  with check (bucket_id <> 'portal-award-images');
drop policy if exists reference_images_no_update on storage.objects;
create policy reference_images_no_update on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'portal-award-images') with check (bucket_id <> 'portal-award-images');

-- Cleanup is allowed only after an image is no longer referenced by the catalogue.
drop policy if exists reference_images_delete on storage.objects;
create policy reference_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'portal-award-images' and public.portal_reference_can_edit(false)
    and not exists (select 1 from public.portal_awards a where a.image_path = storage.objects.name));
drop policy if exists reference_images_delete_guard on storage.objects;
create policy reference_images_delete_guard on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'portal-award-images' or (public.portal_reference_can_edit(false)
    and not exists (select 1 from public.portal_awards a where a.image_path = storage.objects.name)));
drop policy if exists reference_images_no_anon_delete on storage.objects;
create policy reference_images_no_anon_delete on storage.objects as restrictive for delete to anon
  using (bucket_id <> 'portal-award-images');

notify pgrst, 'reload schema';
commit;
