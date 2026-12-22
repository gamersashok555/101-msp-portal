-- Reversible catalogue visibility only. No documents, files or old policies are changed.
begin;

create table if not exists public.portal_hidden_document_folders (
    section text not null,
    category text not null,
    primary key (section, category),
    constraint portal_document_folder_known check (
        (section = 'service' and category in ('Организационно-штатная структура', 'Форма одежды', 'Картографические материалы', 'Штабная документация', 'Прочее'))
        or (section = 'normative' and category in ('Уставы', 'Кодексы', 'Прочее'))
        or (section = 'training' and category in ('Регламент обучения', 'Лекционные материалы', 'Тактико-технические характеристики', 'Методические материалы', 'Подготовка к аттестации', 'Прочее'))
    )
);

alter table public.portal_hidden_document_folders enable row level security;
revoke all on public.portal_hidden_document_folders from public, anon, authenticated;
grant select on public.portal_hidden_document_folders to anon, authenticated;
drop policy if exists portal_document_folders_read on public.portal_hidden_document_folders;
create policy portal_document_folders_read on public.portal_hidden_document_folders
    for select to anon, authenticated using (true);

-- Writes must go through this restricted function. Never trust a client-supplied role.
create or replace function public.set_portal_document_folder_hidden(
    p_section text, p_category text, p_hidden boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin' and not coalesce(p.is_blocked, false)
    ) or not coalesce(public.is_regiment_member(), false) then
        raise exception 'Administrator access required' using errcode = '42501';
    end if;
    if p_section is null or p_category is null or p_hidden is null then
        raise exception 'Invalid folder settings' using errcode = '22023';
    end if;
    if p_hidden then
        insert into public.portal_hidden_document_folders (section, category)
        values (p_section, p_category)
        on conflict (section, category) do nothing;
    else
        delete from public.portal_hidden_document_folders
        where section = p_section and category = p_category;
    end if;
    return p_hidden;
end;
$$;
revoke all on function public.set_portal_document_folder_hidden(text, text, boolean)
    from public, anon, authenticated;
grant execute on function public.set_portal_document_folder_hidden(text, text, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
