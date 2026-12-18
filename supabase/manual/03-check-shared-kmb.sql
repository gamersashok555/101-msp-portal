-- Read-only. Send the resulting CSV/text to the developer to check indirect
-- access through shared functions. It does not expose user records or tokens.
select p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer,
       pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prokind in ('f','p') and (
  p.proname in ('admin_manage_portal_data','admin_check_category_restore',
    'admin_restore_category_data','get_notifications','mark_all_notifications_read',
    'get_instructors_registry')
  or (left(p.proname,4)<>'kmb_' and
      p.prosrc ~* '(kmb_|training_enrollments|training_progress|training_materials|order_graduations)')
)
order by p.proname, arguments;
