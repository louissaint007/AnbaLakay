-- À vérifier en staging après supabase-secteurs-mvp.sql et supabase-tarifs-livraison.sql.
begin;
alter table public.anbalakay_quotes
 add column quote_revision uuid not null default gen_random_uuid(),
 add column quoted_partner_id uuid references public.anbalakay_partners(id),
 add column quoted_origin_zone text;
alter table public.anbalakay_orders
 add column accepted_quote_revision uuid,
 add column accepted_fulfilment text check(accepted_fulfilment in ('pickup','platform_standard')),
 add column accepted_product_amount_minor bigint,
 add column accepted_delivery_amount_minor bigint,
 add column accepted_pickup_zone text,
 add column accepted_destination_zone text,
 add constraint anb_order_accepted_snapshot check(accepted_quote_revision is null or (
  accepted_fulfilment is not null and accepted_product_amount_minor is not null and accepted_product_amount_minor>0
  and accepted_delivery_amount_minor is not null and accepted_delivery_amount_minor>=0
  and accepted_product_amount_minor+accepted_delivery_amount_minor=amount_htg*100
  and (accepted_fulfilment='pickup' and accepted_delivery_amount_minor=0 or
       accepted_fulfilment='platform_standard' and accepted_pickup_zone is not null and accepted_destination_zone is not null)
 ));
create function private.anb_refresh_quote_revision() returns trigger language plpgsql set search_path='' as $$
begin
 if row(new.quoted_price,new.quoted_product_price,new.quoted_delivery_fee,new.quoted_partner_id,new.quoted_origin_zone,new.zone,new.fulfilment)
 is distinct from row(old.quoted_price,old.quoted_product_price,old.quoted_delivery_fee,old.quoted_partner_id,old.quoted_origin_zone,old.zone,old.fulfilment) then
  if old.status='accepte' then raise exception 'Un devis accepté ne peut plus être modifié';end if;
  new.quote_revision:=gen_random_uuid();
 end if;
 return new;
end $$;
create trigger anb_revision_on_price before update on public.anbalakay_quotes for each row execute function private.anb_refresh_quote_revision();

create or replace function private.anbalakay_price_quote(p_quote uuid,p_base numeric) returns boolean language plpgsql security definer set search_path='' as $$
declare q public.anbalakay_quotes%rowtype; supplier uuid; origin text; rate numeric; rate_count bigint; fee numeric:=0;
begin
 if not private.anbalakay_is_admin() then return false;end if;
 if p_base is null or p_base<=0 or p_base>9999999999.99 or p_base<>round(p_base,2) then return false;end if;
 select * into q from public.anbalakay_quotes where id=p_quote and status in ('nouveau','en_etude','devis_envoye') for update;
 if not found then return false;end if;
 select b.id,trim(b.zone) into supplier,origin from public.anbalakay_products p
 join public.anbalakay_services s on s.slug=p.service_type and s.active
 left join public.anbalakay_partners b on b.id=p.partner_id and b.active
 where p.id=q.product_id and p.is_published and not p.is_example;
 if not found then return false;end if;
 if q.fulfilment='delivery' then
  if supplier is null or char_length(origin)<2 then return false;end if;
  select count(*),min(percent) into rate_count,rate from public.anbalakay_delivery_rates
   where lower(trim(origin_zone))=lower(origin) and lower(trim(destination_zone))=lower(trim(q.zone)) and active;
  if rate_count<>1 then return false;end if;
  fee:=round(p_base*rate/100,2);
 end if;
 if p_base+fee>9999999999.99 then return false;end if;
 update public.anbalakay_quotes set quoted_product_price=p_base,quoted_delivery_fee=fee,quoted_price=p_base+fee,
  quoted_partner_id=supplier,quoted_origin_zone=origin,status='devis_envoye' where id=q.id;
 return true;
end $$;

create function private.anbalakay_accept_quote_v2(p_quote uuid,p_revision uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare q public.anbalakay_quotes%rowtype; supplier uuid; supplier_zone text; label text;
begin
 if auth.uid() is null or p_revision is null then return false;end if;
 select * into q from public.anbalakay_quotes where id=p_quote and user_id=auth.uid() and status='devis_envoye'
  and quote_revision=p_revision and quoted_price>0 for update;
 if not found then return false;end if;
 select p.name,p.partner_id,trim(b.zone) into label,supplier,supplier_zone from public.anbalakay_products p
 join public.anbalakay_services s on s.slug=p.service_type and s.active
 left join public.anbalakay_partners b on b.id=p.partner_id and b.active
 where p.id=q.product_id and p.is_published and not p.is_example;
 if not found then return false;end if;
 if q.fulfilment='delivery' and (supplier_zone is null or q.quoted_partner_id is distinct from supplier
  or q.quoted_origin_zone is distinct from supplier_zone or q.quoted_product_price is null or q.quoted_delivery_fee is null) then return false;end if;
 if q.fulfilment='pickup' and q.quoted_partner_id is not null
  and (q.quoted_partner_id is distinct from supplier or q.quoted_origin_zone is distinct from supplier_zone) then return false;end if;
 insert into public.anbalakay_orders(quote_id,user_id,partner_id,product_name,quantity,details,zone,amount_htg,
  accepted_quote_revision,accepted_fulfilment,accepted_product_amount_minor,accepted_delivery_amount_minor,accepted_pickup_zone,accepted_destination_zone)
 values(q.id,q.user_id,case when supplier_zone is null then null else supplier end,label,q.quantity,q.details,q.zone,q.quoted_price,
  q.quote_revision,case when q.fulfilment='delivery' then 'platform_standard' else 'pickup' end,
  (coalesce(q.quoted_product_price,q.quoted_price)*100)::bigint,(coalesce(q.quoted_delivery_fee,0)*100)::bigint,
  q.quoted_origin_zone,case when q.fulfilment='delivery' then trim(q.zone) end);
 update public.anbalakay_quotes set status='accepte' where id=q.id;
 return true;
end $$;
revoke execute on function private.anbalakay_accept_quote_v2(uuid,uuid) from public,anon;
grant execute on function private.anbalakay_accept_quote_v2(uuid,uuid) to authenticated;
create function public.anbalakay_accept_quote_v2(p_quote uuid,p_revision uuid) returns boolean language sql security invoker set search_path='' as $$
 select private.anbalakay_accept_quote_v2(p_quote,p_revision)
$$;
revoke execute on function public.anbalakay_accept_quote_v2(uuid,uuid) from public,anon;
grant execute on function public.anbalakay_accept_quote_v2(uuid,uuid) to authenticated;
revoke execute on function private.accept_anbalakay_quote(uuid) from public,anon,authenticated;
revoke execute on function public.accept_anbalakay_quote(uuid) from public,anon,authenticated;

create or replace function private.anbalakay_assign_order(p_order uuid,p_partner uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not private.anbalakay_is_admin() then return false;end if;
 if p_partner is not null and not exists(select 1 from public.anbalakay_partners where id=p_partner and active) then return false;end if;
 -- An accepted delivery price and pickup zone are tied to a supplier. Replace via a new quote.
 update public.anbalakay_orders set partner_id=p_partner where id=p_order and status in ('a_confirmer','en_preparation')
  and (accepted_fulfilment is null or accepted_fulfilment='pickup' or partner_id is not distinct from p_partner);
 return found;
end $$;

create table private.anbalakay_dispatch_outbox (
 source_app text not null check(source_app='anbalakay'),
 source_order_id uuid not null references public.anbalakay_orders(id),
 event_type text not null check(event_type='delivery.requested'),
 payload jsonb not null,
 created_at timestamptz not null default now(),
 primary key(source_app,source_order_id,event_type)
);
alter table private.anbalakay_dispatch_outbox enable row level security;
revoke all on private.anbalakay_dispatch_outbox from public,anon,authenticated;
grant usage on schema private to service_role;
grant select on private.anbalakay_dispatch_outbox to service_role;
create function private.anbalakay_queue_dispatch(p_order uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare o public.anbalakay_orders%rowtype;
begin
 select * into o from public.anbalakay_orders where id=p_order for update;
 if not found or o.accepted_fulfilment is distinct from 'platform_standard' or o.payment_status<>'paye'
  or o.status<>'pret' or o.accepted_quote_revision is null or o.partner_id is null then return false;end if;
 if not exists(select 1 from public.anbalakay_partners p where p.id=o.partner_id and p.active
  and trim(p.zone)=o.accepted_pickup_zone) then return false;end if;
 insert into private.anbalakay_dispatch_outbox(source_app,source_order_id,event_type,payload)
 values('anbalakay',o.id,'delivery.requested',jsonb_build_object(
  'schema_version',1,'source_app','anbalakay','source_order_id',o.id,'event_type','delivery.requested',
  'fulfilment','platform_standard','currency','HTG','delivery_amount_minor',o.accepted_delivery_amount_minor,
  'pickup_zone',o.accepted_pickup_zone,'destination_zone',o.accepted_destination_zone,'quote_revision',o.accepted_quote_revision))
 on conflict do nothing;
 return true;
end $$;
revoke execute on function private.anbalakay_queue_dispatch(uuid) from public,anon,authenticated;
grant execute on function private.anbalakay_queue_dispatch(uuid) to service_role;
create function public.anbalakay_queue_dispatch(p_order uuid) returns boolean language sql security invoker set search_path='' as $$
 select private.anbalakay_queue_dispatch(p_order)
$$;
revoke execute on function public.anbalakay_queue_dispatch(uuid) from public,anon,authenticated;
grant execute on function public.anbalakay_queue_dispatch(uuid) to service_role;
commit;
