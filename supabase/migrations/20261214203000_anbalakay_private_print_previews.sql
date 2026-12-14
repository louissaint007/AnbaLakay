begin;

create table public.anbalakay_print_previews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid,
  kind text not null check (kind in ('cup','mug','frame')),
  name text not null check (char_length(btrim(name)) between 1 and 140),
  settings jsonb not null check (jsonb_typeof(settings)='object' and pg_column_size(settings)<=2048),
  ready boolean not null default false,
  created_at timestamptz not null default now()
);
create index anbalakay_print_previews_by_owner on public.anbalakay_print_previews(user_id,created_at desc);
alter table public.anbalakay_print_previews enable row level security;
revoke all on table public.anbalakay_print_previews from public,anon,authenticated;
grant select,delete on table public.anbalakay_print_previews to authenticated;
create policy anbalakay_preview_read_owner on public.anbalakay_print_previews for select to authenticated
 using (user_id=(select auth.uid()));
create policy anbalakay_preview_delete_owner on public.anbalakay_print_previews for delete to authenticated
 using (user_id=(select auth.uid()));

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
 values ('anbalakay-print-previews','anbalakay-print-previews',false,10485760,array['image/png']);

create policy anbalakay_preview_files_insert on storage.objects for insert to authenticated
 with check (bucket_id='anbalakay-print-previews' and exists (
  select 1 from public.anbalakay_print_previews p
  where p.user_id=(select auth.uid()) and not p.ready
    and storage.objects.name in (p.user_id::text||'/'||p.id::text||'/source.png',p.user_id::text||'/'||p.id::text||'/preview.png')
 ));
create policy anbalakay_preview_files_select on storage.objects for select to authenticated
 using (bucket_id='anbalakay-print-previews' and exists (
  select 1 from public.anbalakay_print_previews p
  where p.user_id=(select auth.uid())
    and storage.objects.name in (p.user_id::text||'/'||p.id::text||'/source.png',p.user_id::text||'/'||p.id::text||'/preview.png')
 ));
create policy anbalakay_preview_files_delete on storage.objects for delete to authenticated
 using (bucket_id='anbalakay-print-previews' and exists (
  select 1 from public.anbalakay_print_previews p
  where p.user_id=(select auth.uid())
    and storage.objects.name in (p.user_id::text||'/'||p.id::text||'/source.png',p.user_id::text||'/'||p.id::text||'/preview.png')
 ));

create function public.anbalakay_begin_print_preview(p_product_id uuid,p_kind text,p_name text,p_settings jsonb)
 returns uuid
 language plpgsql
 security definer set search_path=''
 as $$
 declare owner_id uuid := auth.uid(); result_id uuid;
 begin
   if owner_id is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
     raise exception 'Connexion requise' using errcode='42501';
   end if;
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text,712426));
   if (select count(*) from public.anbalakay_print_previews where user_id=owner_id)>=30 then
     raise exception 'Limite de 30 aperçus' using errcode='P0001';
   end if;
   insert into public.anbalakay_print_previews(user_id,product_id,kind,name,settings)
    values (owner_id,p_product_id,p_kind,btrim(p_name),p_settings) returning id into result_id;
   return result_id;
 end
 $$;

create function public.anbalakay_finish_print_preview(p_id uuid)
 returns boolean
 language plpgsql
 security definer set search_path=''
 as $$
 declare owner_id uuid := auth.uid(); prefix text;
 begin
   if owner_id is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
     raise exception 'Connexion requise' using errcode='42501';
   end if;
   prefix:=owner_id::text||'/'||p_id::text||'/';
   update public.anbalakay_print_previews p set ready=true
     where p.id=p_id and p.user_id=owner_id
     and (select count(distinct name) from storage.objects where bucket_id='anbalakay-print-previews'
       and name in (prefix||'source.png',prefix||'preview.png'))=2;
   return found;
 end
 $$;
revoke all on function public.anbalakay_begin_print_preview(uuid,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.anbalakay_finish_print_preview(uuid) from public,anon,authenticated;
grant execute on function public.anbalakay_begin_print_preview(uuid,text,text,jsonb) to authenticated;
grant execute on function public.anbalakay_finish_print_preview(uuid) to authenticated;

commit;
