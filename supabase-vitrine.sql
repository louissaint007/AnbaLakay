-- Candidat à appliquer après supabase-secteurs.sql, supabase-gestion.sql et supabase-secteurs-mvp.sql.
begin;
alter table public.anbalakay_products add column featured boolean not null default false;
grant select(featured) on public.anbalakay_products to anon,authenticated;
grant update(featured) on public.anbalakay_products to authenticated;
create table public.anbalakay_vitrine (
  id smallint primary key check (id=1),
  banner_path text,
  banner_alt text,
  check ((banner_path is null and banner_alt is null) or
    (banner_path is not null and banner_alt is not null and
     banner_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp)$' and
     char_length(trim(banner_alt)) between 2 and 160))
);
insert into public.anbalakay_vitrine (id) values(1);
alter table public.anbalakay_vitrine enable row level security;
revoke all on public.anbalakay_vitrine from public,anon,authenticated;
grant select(id,banner_path,banner_alt) on public.anbalakay_vitrine to anon,authenticated;
grant update(banner_path,banner_alt) on public.anbalakay_vitrine to authenticated;
create policy anb_vitrine_read on public.anbalakay_vitrine for select to anon,authenticated using(id=1);
create policy anb_vitrine_admin_edit on public.anbalakay_vitrine for update to authenticated
  using((select private.anbalakay_is_admin()))
  with check((select private.anbalakay_is_admin()));
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
  values('anbalakay-banner','anbalakay-banner',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy anb_banner_public_current on storage.objects for select to anon,authenticated
  using(bucket_id='anbalakay-banner' and exists(select 1 from public.anbalakay_vitrine v where v.banner_path=storage.objects.name));
create policy anb_banner_admin_read on storage.objects for select to authenticated
  using(bucket_id='anbalakay-banner' and (select private.anbalakay_is_admin()));
create policy anb_banner_admin_upload on storage.objects for insert to authenticated
  with check(bucket_id='anbalakay-banner' and (select private.anbalakay_is_admin()) and
    (storage.foldername(name))[1]=(select auth.uid())::text and
    name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp)$');
commit;
