-- Les pourcentages sont saisis par l'administration après accord ; aucun tarif fictif.
create table public.anbalakay_delivery_rates (
 id uuid primary key default gen_random_uuid(), origin_zone text not null check(char_length(trim(origin_zone)) between 2 and 120),
 destination_zone text not null check(char_length(trim(destination_zone)) between 2 and 120),
 percent numeric(7,2) not null check(percent>=0 and percent<=1000), active boolean not null default true,
 unique(origin_zone,destination_zone)
);
alter table public.anbalakay_delivery_rates enable row level security;
revoke all on public.anbalakay_delivery_rates from public,anon,authenticated;
grant select,insert,update on public.anbalakay_delivery_rates to authenticated;
create policy "admins manage delivery rates" on public.anbalakay_delivery_rates for all to authenticated using(exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid()))) with check(exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())));
alter table public.anbalakay_quotes add column fulfilment text not null default 'pickup' check(fulfilment in ('pickup','delivery')),
 add column quoted_product_price numeric(12,2) check(quoted_product_price>0),
 add column quoted_delivery_fee numeric(12,2) check(quoted_delivery_fee>=0);
grant insert(fulfilment) on public.anbalakay_quotes to authenticated;
create function private.anbalakay_price_quote(p_quote uuid,p_base numeric) returns boolean language plpgsql security definer set search_path='' as $$
declare q public.anbalakay_quotes%rowtype;origin text;rate numeric;fee numeric:=0;
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false;end if;
 if p_base is null or p_base<=0 or p_base>9999999999.99 or p_base<>round(p_base,2) then return false;end if;
 select * into q from public.anbalakay_quotes where id=p_quote and status in ('nouveau','en_etude','devis_envoye') for update;
 if not found then return false;end if;
 if q.fulfilment='delivery' then
  select b.zone into origin from public.anbalakay_products p join public.anbalakay_partners b on b.id=p.partner_id and b.active where p.id=q.product_id;
  select percent into rate from public.anbalakay_delivery_rates where lower(trim(origin_zone))=lower(trim(origin)) and lower(trim(destination_zone))=lower(trim(q.zone)) and active limit 1;
  if rate is null then return false;end if;
  fee:=round(p_base*rate/100,2);
 end if;
 if p_base+fee>9999999999.99 then return false;end if;
 update public.anbalakay_quotes set quoted_product_price=p_base,quoted_delivery_fee=fee,quoted_price=p_base+fee,status='devis_envoye' where id=q.id;
 return true;
end $$;
revoke all on function private.anbalakay_price_quote(uuid,numeric) from public,anon;
grant execute on function private.anbalakay_price_quote(uuid,numeric) to authenticated;
create function public.anbalakay_price_quote(p_quote uuid,p_base numeric) returns boolean language sql security invoker set search_path='' as $$ select private.anbalakay_price_quote(p_quote,p_base) $$;
revoke all on function public.anbalakay_price_quote(uuid,numeric) from public,anon;
grant execute on function public.anbalakay_price_quote(uuid,numeric) to authenticated;
create function private.anbalakay_submit_artwork_quote_v2(p_product uuid,p_quantity integer,p_zone text,p_details text,p_name text,p_phone text,p_path text,p_fulfilment text) returns uuid language plpgsql security definer set search_path='' as $$
declare qid uuid;
begin
 if p_fulfilment not in ('pickup','delivery') then raise exception 'Remise invalide';end if;
 qid:=private.anbalakay_submit_artwork_quote(p_product,p_quantity,p_zone,p_details,p_name,p_phone,p_path);
 update public.anbalakay_quotes set fulfilment=p_fulfilment where id=qid and user_id=(select auth.uid());
 return qid;
end $$;
revoke all on function private.anbalakay_submit_artwork_quote_v2(uuid,integer,text,text,text,text,text,text) from public,anon;
grant execute on function private.anbalakay_submit_artwork_quote_v2(uuid,integer,text,text,text,text,text,text) to authenticated;
create function public.anbalakay_submit_artwork_quote_v2(p_product uuid,p_quantity integer,p_zone text,p_details text,p_name text,p_phone text,p_path text,p_fulfilment text) returns uuid language sql security invoker set search_path='' as $$ select private.anbalakay_submit_artwork_quote_v2(p_product,p_quantity,p_zone,p_details,p_name,p_phone,p_path,p_fulfilment) $$;
revoke all on function public.anbalakay_submit_artwork_quote_v2(uuid,integer,text,text,text,text,text,text) from public,anon;
grant execute on function public.anbalakay_submit_artwork_quote_v2(uuid,integer,text,text,text,text,text,text) to authenticated;
