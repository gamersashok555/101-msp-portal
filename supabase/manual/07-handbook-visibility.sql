-- Reversible visibility for handbook cards only. Run after 04-reference-sections.sql.
-- Existing descriptions and the OШС are not changed. Safe to run again.
begin;

alter table public.portal_handbook_topics
  add column if not exists is_hidden boolean not null default false;
alter table public.portal_handbook_position_notes
  add column if not exists is_hidden boolean not null default false;

alter table public.portal_handbook_topics enable row level security;
alter table public.portal_handbook_position_notes enable row level security;

-- A topic hidden in the handbook must not be readable via the public REST API.
-- Authenticated officers/admins may read hidden topics to restore them.
drop policy if exists reference_topics_read on public.portal_handbook_topics;
drop policy if exists reference_topics_read_authenticated on public.portal_handbook_topics;
drop policy if exists reference_topics_visibility_anon on public.portal_handbook_topics;
drop policy if exists reference_topics_visibility_authenticated on public.portal_handbook_topics;
create policy reference_topics_read on public.portal_handbook_topics
  for select to anon using (not is_hidden);
create policy reference_topics_read_authenticated on public.portal_handbook_topics
  for select to authenticated using (not is_hidden or public.portal_reference_can_edit(false));
-- Restrictive guards also protect against any broader SELECT policies.
create policy reference_topics_visibility_anon on public.portal_handbook_topics as restrictive
  for select to anon using (not is_hidden);
create policy reference_topics_visibility_authenticated on public.portal_handbook_topics as restrictive
  for select to authenticated using (not is_hidden or public.portal_reference_can_edit(false));

-- Visibility changes are made via the checked RPC, not via a content update.
-- Keep the existing editor's INSERT/UPSERT permissions on text and ID.
revoke update on public.portal_handbook_topics from authenticated;
revoke update (is_hidden) on public.portal_handbook_topics from authenticated;
grant update (overview, duties, powers, subordination) on public.portal_handbook_topics to authenticated;
revoke insert, update on public.portal_handbook_position_notes from authenticated;
revoke insert (is_hidden), update (is_hidden) on public.portal_handbook_position_notes from authenticated;
grant insert (position_id, overview, duties, powers, subordination),
  update (position_id, overview, duties, powers, subordination)
  on public.portal_handbook_position_notes to authenticated;

-- Keep the old public RPC signature intact for existing deployments/clients.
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
    and not coalesce(n.is_hidden, false)
  order by case when lower(u.name) like 'командование полка%' then 0 else 1 end, u.id, p.id
$$;
revoke all on function public.get_public_handbook_positions() from public, anon, authenticated;
grant execute on function public.get_public_handbook_positions() to anon, authenticated;

-- Separate protected query: no personnel records or staffing counts are returned.
create or replace function public.get_managed_handbook_positions()
returns table (
  position_id bigint, unit_id bigint, unit_name text, position_name text,
  overview text, duties text, powers text, subordination text, is_hidden boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.portal_reference_can_edit(false) then
    raise exception 'Officer or administrator access required' using errcode = '42501';
  end if;
  return query
    select p.id::bigint, u.id::bigint, u.name::text, p.name::text,
      coalesce(n.overview, ''), coalesce(n.duties, ''),
      coalesce(n.powers, ''), coalesce(n.subordination, ''), coalesce(n.is_hidden, false)
    from public.positions p
    join public.units u on u.id = p.unit_id
    left join public.portal_handbook_position_notes n on n.position_id = p.id
    where p.is_active is true and u.is_active is true
    order by case when lower(u.name) like 'командование полка%' then 0 else 1 end, u.id, p.id;
end;
$$;
revoke all on function public.get_managed_handbook_positions() from public, anon, authenticated;
grant execute on function public.get_managed_handbook_positions() to authenticated;

-- Exact identity checked server-side every time, including blocked profiles and membership.
-- Specify exactly one key. Only the visibility flag is inserted/updated.
create or replace function public.set_portal_handbook_entry_hidden(
  p_topic_key text, p_position_id bigint, p_hidden boolean
)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not public.portal_reference_can_edit(false) then
    raise exception 'Officer or administrator access required' using errcode = '42501';
  end if;
  if p_hidden is null or (p_topic_key is null) = (p_position_id is null) then
    raise exception 'Specify exactly one handbook card' using errcode = '22023';
  end if;

  if p_topic_key is not null then
    update public.portal_handbook_topics
      set is_hidden = p_hidden
      where topic_key = p_topic_key;
    if not found then
      raise exception 'Unknown handbook topic' using errcode = '22023';
    end if;
  else
    if not public.portal_reference_active_position(p_position_id) then
      raise exception 'Position is not active in the OShS' using errcode = '22023';
    end if;
    insert into public.portal_handbook_position_notes (position_id, is_hidden)
      values (p_position_id, p_hidden)
      on conflict (position_id) do update set is_hidden = excluded.is_hidden;
  end if;
  return p_hidden;
end;
$$;
revoke all on function public.set_portal_handbook_entry_hidden(text, bigint, boolean) from public, anon, authenticated;
grant execute on function public.set_portal_handbook_entry_hidden(text, bigint, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
