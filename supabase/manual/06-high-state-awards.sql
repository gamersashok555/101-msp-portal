-- Add an independent award category without modifying any catalogue records.
-- Re-running this migration is safe.
begin;
alter table public.portal_awards
    drop constraint if exists portal_awards_category_check,
    add constraint portal_awards_category_check
        check (category in ('order', 'medal', 'badge', 'state_high'));
notify pgrst, 'reload schema';
commit;
