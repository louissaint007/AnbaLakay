-- Un visuel composé par demande, conservé dans un espace privé.
create table public.anbalakay_quote_artworks (
 quote_id uuid primary key references public.anbalakay_quotes(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 storage_path text not null unique,
 created_at timestamptz not null default now()
);
alter table public.anbalakay_quote_artworks enable row level security;
revoke all on public.anbalakay_quote_artworks from public,anon,authenticated;
grant select on public.anbalakay_quote_artworks to authenticated;
create function private.anbalakay_artwork_authorized(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null and exists(
  select 1 from public.anbalakay_quote_artworks a where a.storage_path=p_path and (
   a.user_id=(select auth.uid()) or exists(select 1 from public.anbalakay_admins ad where ad.user_id=(select auth.uid())) or
   exists(select 1 from public.anbalakay_orders o join public.anbalakay_partner_members m on m.partner_id=o.partner_id where o.quote_id=a.quote_id and m.user_id=(select auth.uid()))
  )
 )
$$;
revoke all on function private.anbalakay_artwork_authorized(text) from public,anon;
grant execute on function private.anbalakay_artwork_authorized(text) to authenticated;
create policy "authorized artwork metadata" on public.anbalakay_quote_artworks for select to authenticated using(private.anbalakay_artwork_authorized(storage_path));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('anbalakay-quote-artwork','anbalakay-quote-artwork',false,10485760,array['image/png']);
create policy "customers upload composed artwork" on storage.objects for insert to authenticated with check(bucket_id='anbalakay-quote-artwork' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "authorized users read artwork" on storage.objects for select to authenticated using(bucket_id='anbalakay-quote-artwork' and private.anbalakay_artwork_authorized(name));
create policy "customers remove unlinked artwork" on storage.objects for delete to authenticated using(bucket_id='anbalakay-quote-artwork' and (storage.foldername(name))[1]=(select auth.uid())::text and not exists(select 1 from public.anbalakay_quote_artworks a where a.storage_path=storage.objects.name));
create function private.anbalakay_submit_artwork_quote(p_product uuid,p_quantity integer,p_zone text,p_details text,p_name text,p_phone text,p_path text) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=(select auth.uid());qid uuid;
begin
 if uid is null or p_path is null or (storage.foldername(p_path))[1]<>uid::text or not exists(select 1 from storage.objects where bucket_id='anbalakay-quote-artwork' and name=p_path) then raise exception 'Visuel indisponible'; end if;
 if not exists(select 1 from public.anbalakay_products p where p.id=p_product and p.is_published=true and p.is_example=false and p_quantity>=p.min_quantity and p.artwork='cup') then raise exception 'Produit indisponible'; end if;
 insert into public.anbalakay_quotes(user_id,product_id,quantity,zone,details,customer_name,customer_phone) values(uid,p_product,p_quantity,trim(p_zone),trim(p_details),trim(p_name),trim(p_phone)) returning id into qid;
 insert into public.anbalakay_quote_artworks(quote_id,user_id,storage_path) values(qid,uid,p_path);
 return qid;
end $$;
revoke all on function private.anbalakay_submit_artwork_quote(uuid,integer,text,text,text,text,text) from public,anon;
grant execute on function private.anbalakay_submit_artwork_quote(uuid,integer,text,text,text,text,text) to authenticated;
create function public.anbalakay_submit_artwork_quote(p_product uuid,p_quantity integer,p_zone text,p_details text,p_name text,p_phone text,p_path text) returns uuid language sql security invoker set search_path='' as $$ select private.anbalakay_submit_artwork_quote(p_product,p_quantity,p_zone,p_details,p_name,p_phone,p_path) $$;
revoke all on function public.anbalakay_submit_artwork_quote(uuid,integer,text,text,text,text,text) from public,anon;
grant execute on function public.anbalakay_submit_artwork_quote(uuid,integer,text,text,text,text,text) to authenticated;
create function private.anbalakay_partner_artworks() returns table(order_id uuid,quote_id uuid,storage_path text) language sql security definer stable set search_path='' as $$
 select o.id,a.quote_id,a.storage_path from public.anbalakay_quote_artworks a join public.anbalakay_orders o on o.quote_id=a.quote_id join public.anbalakay_partner_members m on m.partner_id=o.partner_id where m.user_id=(select auth.uid())
$$;
revoke all on function private.anbalakay_partner_artworks() from public,anon;
grant execute on function private.anbalakay_partner_artworks() to authenticated;
create function public.anbalakay_partner_artworks() returns table(order_id uuid,quote_id uuid,storage_path text) language sql security invoker stable set search_path='' as $$ select * from private.anbalakay_partner_artworks() $$;
revoke all on function public.anbalakay_partner_artworks() from public,anon;
grant execute on function public.anbalakay_partner_artworks() to authenticated;
