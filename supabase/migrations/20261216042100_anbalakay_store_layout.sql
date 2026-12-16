begin;
create table public.anbalakay_store_layout(
 slot text primary key check (slot in ('draft','published')),
 blocks jsonb not null default '[]',
 revision integer not null default 0 check (revision>=0),
 updated_at timestamptz not null default now(),
 check (jsonb_typeof(blocks)='array' and jsonb_array_length(blocks)<=24 and octet_length(blocks::text)<=32768)
);
insert into public.anbalakay_store_layout(slot) values ('draft'),('published');
alter table public.anbalakay_store_layout enable row level security;
revoke all on public.anbalakay_store_layout from public, anon, authenticated;
grant select on public.anbalakay_store_layout to anon, authenticated;
grant update(blocks,revision,updated_at) on public.anbalakay_store_layout to authenticated;
create policy store_layout_public_read on public.anbalakay_store_layout for select to anon,authenticated using (slot='published');
create policy store_layout_admin_read on public.anbalakay_store_layout for select to authenticated using (
 exists(select 1 from public.anbalakay_admins a where a.user_id=(select auth.uid())));
create policy store_layout_admin_update on public.anbalakay_store_layout for update to authenticated using (
 exists(select 1 from public.anbalakay_admins a where a.user_id=(select auth.uid())))
 with check (exists(select 1 from public.anbalakay_admins a where a.user_id=(select auth.uid())));
commit;
