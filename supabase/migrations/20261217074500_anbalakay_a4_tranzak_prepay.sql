begin;
alter table private.anbalakay_a4_configuration add column prepay_enabled boolean not null default false;
create table private.anbalakay_a4_prepay (
 order_id uuid primary key references private.anbalakay_a4_orders(order_id),
 buyer uuid not null references auth.users(id),
 amount_htg numeric(12,2) not null check (amount_htg>=25),
 reference text not null unique,
 state text not null default 'ready' check(state in ('ready','creating','pending','processing','completed','failed')),
 transaction_id text unique check(transaction_id ~ '^[0-9]{4,32}$'),
 payment_url text,
 paid_at timestamptz,
 refund_due_at timestamptz,
 refunded_at timestamptz,
 refund_recorded_by uuid references auth.users(id),
 refund_reference text unique,
 check(state not in ('pending','processing','completed','failed') or transaction_id is not null),
 check((state='completed')=(paid_at is not null)),
 check(refund_due_at is null or state='completed'),
 check((refunded_at is null and refund_reference is null and refund_recorded_by is null)
    or (refunded_at is not null and refund_due_at is not null and refund_reference is not null and refund_recorded_by is not null))
);
alter table private.anbalakay_a4_prepay enable row level security;
revoke all on private.anbalakay_a4_prepay from public,anon,authenticated;

create function private.anbalakay_a4_create_prepay() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into private.anbalakay_a4_prepay(order_id,buyer,amount_htg,reference)
 select new.order_id,new.buyer,o.amount_htg,'ANBA-A4-'||new.order_id
 from public.anbalakay_orders o
 join private.anbalakay_a4_configuration c on c.singleton and c.enabled and c.prepay_enabled
 where o.id=new.order_id and o.user_id=new.buyer and o.partner_id=new.shop and o.is_direct_a4
    and o.amount_htg>=25 and o.payment_status='non_paye' and new.phase='awaiting_partner'
    and (not c.pilot_only or c.pilot_user=new.buyer);
 return new;
end;
$$;
revoke all on function private.anbalakay_a4_create_prepay() from public,anon,authenticated;
create trigger anbalakay_a4_create_prepay after insert on private.anbalakay_a4_orders
 for each row execute function private.anbalakay_a4_create_prepay();

create function public.anbalakay_a4_prepay_session(p_buyer uuid,p_order uuid,p_operation text,
 p_id text default null,p_state text default null,p_amount numeric default null,p_reference text default null,p_url text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.anbalakay_a4_prepay%rowtype; d private.anbalakay_a4_orders%rowtype;
 o public.anbalakay_orders%rowtype; claimed boolean:=false;
begin
 if p_operation not in ('status','claim','observe') then return null; end if;
 select * into d from private.anbalakay_a4_orders where order_id=p_order and buyer=p_buyer for update;
 if not found then return null; end if;
 select * into t from private.anbalakay_a4_prepay where order_id=p_order and buyer=p_buyer for update;
 if not found then return null; end if;
 select * into o from public.anbalakay_orders where id=p_order and user_id=p_buyer for update;
 if not found or o.amount_htg<>t.amount_htg or not o.is_direct_a4 or o.partner_id is distinct from d.shop then return null; end if;
 if t.state<>'completed' and (d.phase<>'awaiting_partner' or o.payment_status<>'non_paye' or o.status<>'a_confirmer') then return null; end if;
 if exists(select 1 from public.anbalakay_wallet_live_pilot w where w.order_id=p_order)
  or exists(select 1 from private.anbalakay_freda_live_a4_pilot f where f.order_id=p_order) then return null; end if;
 if p_operation='claim' and t.state='ready' and exists(select 1 from private.anbalakay_a4_configuration c where c.singleton and c.enabled and c.prepay_enabled) then
   update private.anbalakay_a4_prepay set state='creating' where order_id=p_order returning * into t;
   claimed:=true;
 elsif p_operation='observe' and t.state in ('creating','pending','processing') then
   if p_state is null or p_state not in ('pending','processing','completed','failed')
    or p_id is null or p_id !~ '^[0-9]{4,32}$' or p_amount is distinct from t.amount_htg
    or p_reference is distinct from t.reference or (t.transaction_id is not null and t.transaction_id<>p_id)
    or exists(select 1 from public.anbalakay_wallet_live_pilot w where w.transaction_id=p_id)
    or (p_url is not null and (length(p_url)>4096 or p_url !~ '^https://(tranzak[.]co|www[.]tranzak[.]co|api[.]tranzak[.]co|dashboard[.]tranzak[.]co|moncashbutton[.]digicelgroup[.]com)/'))
   then raise exception 'Preuve de paiement incohérente'; end if;
   update private.anbalakay_a4_prepay set state=p_state,transaction_id=p_id,
     payment_url=case when p_state in ('completed','failed') then null else coalesce(p_url,payment_url) end,
     paid_at=case when p_state='completed' then now() else null end
     where order_id=p_order returning * into t;
   if p_state='completed' then
    update public.anbalakay_orders set payment_status='paye' where id=p_order and payment_status='non_paye';
    if not found then raise exception 'Commande non rapprochée'; end if;
   end if;
 end if;
 return jsonb_build_object('order_id',t.order_id,'amount',t.amount_htg,'reference',t.reference,'state',t.state,
  'transaction_id',t.transaction_id,'payment_url',t.payment_url,'claimed',claimed);
end;
$$;
revoke all on function public.anbalakay_a4_prepay_session(uuid,uuid,text,text,text,numeric,text,text) from public,anon,authenticated;
grant execute on function public.anbalakay_a4_prepay_session(uuid,uuid,text,text,text,numeric,text,text) to service_role;

create function public.anbalakay_a4_admin_refunds()
returns jsonb language sql stable security definer set search_path='' as $$
 select case when not exists(select 1 from public.anbalakay_admins where user_id=auth.uid()) then null else
  coalesce((select jsonb_agg(jsonb_build_object('order_id',r.order_id,'amount',r.amount_htg,
  'paid_transaction',r.transaction_id,'due_at',r.refund_due_at,'recorded_at',r.refunded_at,'refund_reference',r.refund_reference) order by r.refund_due_at desc)
  from (select * from private.anbalakay_a4_prepay where refund_due_at is not null order by refund_due_at desc limit 100) r),'[]'::jsonb) end;
$$;
create function public.anbalakay_a4_admin_record_refund(p_order uuid,p_reference text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=auth.uid()) then return false; end if;
 if p_reference is null or btrim(p_reference) !~ '^[a-zA-Z0-9_.-]{3,100}$' then return false; end if;
 update private.anbalakay_a4_prepay set refunded_at=now(),refund_recorded_by=auth.uid(),refund_reference=btrim(p_reference)
 where order_id=p_order and state='completed' and refund_due_at is not null and refunded_at is null;
 return found;
end;
$$;
revoke all on function public.anbalakay_a4_admin_refunds(),public.anbalakay_a4_admin_record_refund(uuid,text) from public,anon,authenticated;
grant execute on function public.anbalakay_a4_admin_refunds(),public.anbalakay_a4_admin_record_refund(uuid,text) to authenticated;

CREATE OR REPLACE FUNCTION private.anbalakay_a4_row(p_order uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('order_id',o.id,'total_minor',(o.amount_htg*100)::bigint,'currency','HTG',
  'state',case when d.phase='unavailable' then 'unavailable'
    when t.state='completed' and d.phase='awaiting_partner' then 'paid_awaiting_partner'
    when o.payment_status='paye' then 'paid'
    when t.state='failed' then 'payment_failed'
    when t.order_id is not null and d.phase='awaiting_partner' then 'awaiting_payment'
    else d.phase end,
  'prepay_enabled',coalesce(t.order_id is not null and d.phase='awaiting_partner' and t.state in ('ready','creating','pending','processing'),false),
  'wallet_enabled', d.phase='ready_to_pay' and o.amount_htg=25 and o.payment_status='non_paye' and exists(
    select 1 from private.anbalakay_a4_configuration c join public.anbalakay_wallet_live_pilot w on w.owner_id=c.pilot_user
    where c.singleton and w.order_id=d.order_id and w.owner_id=d.buyer and w.state in ('ready','creating','pending','processing')
  ),
  'created_at',o.created_at)
 from private.anbalakay_a4_orders d join public.anbalakay_orders o on o.id=d.order_id
 left join private.anbalakay_a4_prepay t on t.order_id=d.order_id
 where d.order_id=p_order;
$function$;
CREATE OR REPLACE FUNCTION private.anbalakay_a4_seller_orders()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(x.payload order by x.created_at desc),'[]'::jsonb) from (
  select o.created_at,private.anbalakay_a4_row(o.id)||jsonb_build_object('quantity',o.quantity,
   'instructions',d.instructions,'partner_id',d.shop,'storage_path',a.storage_path,'partner_name',s.name,'zone',d.zone,
   'reason',(select r.reason from private.anbalakay_a4_refusals r where r.order_id=o.id order by r.created_at desc limit 1)) payload
  from private.anbalakay_a4_orders d join public.anbalakay_orders o on o.id=d.order_id
  left join public.anbalakay_quote_artworks a on a.quote_id=o.quote_id
  left join public.anbalakay_partners s on s.id=d.shop
  where auth.uid() is not null and (exists(select 1 from public.anbalakay_admins b where b.user_id=auth.uid())
   or exists(select 1 from public.anbalakay_partner_members m where m.partner_id=d.shop and m.user_id=auth.uid()))
  and not exists (select 1 from private.anbalakay_a4_prepay t where t.order_id=o.id and t.state<>'completed')
  order by o.created_at desc limit 100
 ) x;
$function$;
CREATE OR REPLACE FUNCTION private.anbalakay_a4_decide(p_order_id uuid, p_accept boolean, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d private.anbalakay_a4_orders%rowtype; next_shop uuid; prepay boolean; actor_id uuid:=auth.uid(); why text:=btrim(coalesce(p_reason,''));
begin
 if actor_id is null or p_accept is null then raise exception 'Action indisponible.'; end if;
 select * into d from private.anbalakay_a4_orders where order_id=p_order_id for update;
 if not found or not (exists(select 1 from public.anbalakay_admins b where b.user_id=actor_id)
    or exists(select 1 from public.anbalakay_partner_members m where m.partner_id=d.shop and m.user_id=actor_id))
 then raise exception 'Commande indisponible.'; end if;
 select exists(select 1 from private.anbalakay_a4_prepay t where t.order_id=d.order_id) into prepay;
 if d.phase<>'awaiting_partner' or not exists(select 1 from public.anbalakay_orders o where o.id=d.order_id and o.status='a_confirmer'
   and ((not prepay and o.payment_status='non_paye') or (prepay and o.payment_status='paye'
    and exists(select 1 from private.anbalakay_a4_prepay t where t.order_id=d.order_id and t.state='completed'))))
 then raise exception 'Cette commande a déjà été traitée.'; end if;
 if p_accept then
  if not exists(select 1 from public.anbalakay_partners p where p.id=d.shop and p.active) then raise exception 'Cette imprimerie est indisponible.'; end if;
  update private.anbalakay_a4_orders set phase='ready_to_pay' where order_id=d.order_id;
 else
  if char_length(why) not between 3 and 500 then raise exception 'Indiquez le motif du refus (3 à 500 caractères).'; end if;
  insert into private.anbalakay_a4_refusals(order_id,shop,actor,reason) values(d.order_id,d.shop,actor_id,why);
  select r.shop into next_shop from private.anbalakay_a4_routes r
  join public.anbalakay_partners p on p.id=r.shop and p.active
  where r.zone=d.zone and r.shop<>d.shop and not exists(select 1 from private.anbalakay_a4_refusals f where f.order_id=d.order_id and f.shop=r.shop)
  order by r.rank limit 1;
  update private.anbalakay_a4_orders set shop=next_shop,phase=case when next_shop is null then 'unavailable' else 'awaiting_partner' end where order_id=d.order_id;
  update public.anbalakay_orders set partner_id=next_shop,status=case when next_shop is null then 'annule' else 'a_confirmer' end where id=d.order_id;
  if prepay and next_shop is null then
    update private.anbalakay_a4_prepay set refund_due_at=now() where order_id=d.order_id and refund_due_at is null;
  end if;
 end if;
 return private.anbalakay_a4_row(d.order_id);
end;
$function$;
CREATE OR REPLACE FUNCTION private.anbalakay_a4_order_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d private.anbalakay_a4_orders%rowtype;
begin
 select * into d from private.anbalakay_a4_orders where order_id=old.id;
 if not found then return new; end if;
 if new.partner_id is distinct from d.shop or (new.amount_htg,new.user_id,new.quote_id,new.quantity,new.is_direct_a4) is distinct from (old.amount_htg,old.user_id,old.quote_id,old.quantity,old.is_direct_a4)
 then raise exception 'La commande directe ne peut pas être réaffectée ou modifiée ici.'; end if;
 if (new.status='annule')<>(d.phase='unavailable')
 or (new.status in ('en_preparation','pret','remis') and (new.payment_status<>'paye' or d.phase<>'ready_to_pay'))
 or (new.payment_status='paye' and old.payment_status<>'paye' and d.phase='awaiting_partner' and not exists
    (select 1 from private.anbalakay_a4_prepay t where t.order_id=d.order_id and t.buyer=d.buyer and t.state='completed' and t.amount_htg=old.amount_htg))
 or (new.payment_status='paye' and old.payment_status<>'paye' and d.phase<>'awaiting_partner' and (d.phase<>'ready_to_pay' or not (
  exists(select 1 from public.anbalakay_wallet_live_pilot w where w.order_id=d.order_id and w.owner_id=d.buyer
    and w.state='completed' and w.transaction_id is not null)
  or (exists(select 1 from private.anbalakay_freda_live_a4_pilot f where f.order_id=d.order_id and f.buyer=d.buyer
    and f.state='succeeded' and f.amount_htg=old.amount_htg)
      and not exists(select 1 from public.anbalakay_wallet_live_pilot w where w.order_id=d.order_id))
 )))
 then raise exception 'Vérifiez l’acceptation et le paiement avant de changer le statut.'; end if;
 return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.anbalakay_a4_checkout_info()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce((
 select jsonb_build_object('enabled',c.enabled and (not c.pilot_only or coalesce(auth.uid()=c.pilot_user,false)),'pilot',coalesce(auth.uid()=c.pilot_user,false),'sign_in_required',c.enabled and c.pilot_only and auth.uid() is null,'direct_mode',c.enabled,'prepay_available',c.prepay_enabled and c.enabled and auth.uid() is not null and (not c.pilot_only or auth.uid()=c.pilot_user),'product',
  jsonb_build_object('id',p.id,'name',p.name,'unit_price_minor',(p.price_htg*100)::bigint,
    'currency','HTG','minimum_quantity',p.min_quantity,'minimum_minor',
      case when auth.uid()=c.pilot_user then (p.price_htg*100)::bigint else c.public_minimum_minor end))
 from private.anbalakay_a4_configuration c
 join public.anbalakay_products p on p.id='29af911d-cc63-4dbe-a09a-83c98e62e88d'::uuid
 join public.anbalakay_partners s on s.id=p.partner_id and s.active
 join public.anbalakay_services t on t.slug=p.service_type and t.active
 where c.singleton and p.is_published and not p.is_example and p.service_type='impression' and p.price_htg>0
 ),jsonb_build_object('enabled',false,'pilot',false));
$function$;
create function public.anbalakay_a4_prepay_owner(p_order uuid)
returns uuid language sql stable security definer set search_path='' as $$
 select buyer from private.anbalakay_a4_prepay where order_id=p_order;
$$;
revoke all on function public.anbalakay_a4_prepay_owner(uuid) from public,anon,authenticated;
grant execute on function public.anbalakay_a4_prepay_owner(uuid) to service_role;
commit;
