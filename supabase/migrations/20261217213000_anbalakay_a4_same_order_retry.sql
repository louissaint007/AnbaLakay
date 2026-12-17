begin;
create or replace function public.anbalakay_a4_prepay_session_wallet(p_buyer uuid,p_order uuid,p_operation text,
 p_id text default null,p_state text default null,p_amount numeric default null,p_reference text default null,p_url text default null,p_method text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.anbalakay_a4_prepay%rowtype; d private.anbalakay_a4_orders%rowtype;
 o public.anbalakay_orders%rowtype; claimed boolean:=false; natcash_pilot boolean:=false;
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
 select exists(select 1 from private.anbalakay_a4_configuration c where c.singleton and c.enabled
      and c.prepay_enabled and c.pilot_only and c.pilot_user=p_buyer and c.natcash_pilot_enabled) into natcash_pilot;
 if p_operation='claim' and t.state='ready' and exists(select 1 from private.anbalakay_a4_configuration c where c.singleton and c.enabled and c.prepay_enabled) then
   if p_method is null or p_method not in ('moncash','natcash') or (p_method='natcash' and not natcash_pilot) then return null; end if;
   update private.anbalakay_a4_prepay set state='creating',method=p_method where order_id=p_order returning * into t;
   claimed:=true;
 elsif p_operation='observe' and (t.state in ('creating','pending','processing') or (t.state='failed' and p_state='completed')) then
   if p_method is distinct from t.method or p_state is null or p_state not in ('pending','processing','completed','failed')
    or p_id is null or p_id !~ '^[0-9]{4,32}$' or p_amount is distinct from t.amount_htg
    or p_reference is distinct from t.reference or (t.transaction_id is not null and t.transaction_id<>p_id)
    or exists(select 1 from public.anbalakay_wallet_live_pilot w where w.transaction_id=p_id)
    or (p_url is not null and (length(p_url)>4096 or p_url !~ '^https://(tranzak[.]co|www[.]tranzak[.]co|api[.]tranzak[.]co|dashboard[.]tranzak[.]co|moncashbutton[.]digicelgroup[.]com|([a-z0-9-]+[.])*(natcom|natcash)[.]com[.]ht)/'))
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
  'method',t.method,'natcash_pilot_enabled',natcash_pilot,'transaction_id',t.transaction_id,'payment_url',t.payment_url,'claimed',claimed);
end;
$$;
create table private.anbalakay_a4_prepay_attempt_history (
 order_id uuid not null references private.anbalakay_a4_prepay(order_id),
 transaction_id text primary key check(transaction_id ~ '^[0-9]{4,32}$'),
 reference text not null unique,
 method text not null check(method in ('moncash','natcash')),
 archived_at timestamptz not null default now()
);
alter table private.anbalakay_a4_prepay_attempt_history enable row level security;
revoke all on private.anbalakay_a4_prepay_attempt_history from public,anon,authenticated;

create function public.anbalakay_a4_claim_retry(p_buyer uuid,p_order uuid,p_id text,p_ref text,p_method text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare eligible boolean; current_payment jsonb; next_payment jsonb;
begin
 if p_method is null or p_method not in ('moncash','natcash') then return null; end if;
 -- The existing function locks the order and ledger in their normal order and checks eligibility.
 current_payment:=public.anbalakay_a4_prepay_session_wallet(p_buyer,p_order,'status');
 if current_payment is null or current_payment->>'state'<>'failed'
    or current_payment->>'transaction_id' is distinct from p_id
    or current_payment->>'reference' is distinct from p_ref then return null; end if;
 select exists(select 1 from private.anbalakay_a4_configuration c where c.singleton and c.enabled and c.prepay_enabled
   and (not c.pilot_only or c.pilot_user=p_buyer)
   and (p_method='moncash' or (c.pilot_only and c.pilot_user=p_buyer and c.natcash_pilot_enabled))) into eligible;
 if not eligible then return null; end if;
 insert into private.anbalakay_a4_prepay_attempt_history(order_id,transaction_id,reference,method)
 values(p_order,p_id,p_ref,current_payment->>'method');
 update private.anbalakay_a4_prepay set state='ready', reference='ANBA-A4-'||p_order::text||'-'||gen_random_uuid()::text,
  transaction_id=null,payment_url=null where order_id=p_order;
 next_payment:=public.anbalakay_a4_prepay_session_wallet(p_buyer,p_order,'claim',p_method=>p_method);
 if not coalesce((next_payment->>'claimed')::boolean,false) then raise exception 'Tentative non réservée'; end if;
 return next_payment;
end;
$$;
revoke all on function public.anbalakay_a4_claim_retry(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.anbalakay_a4_claim_retry(uuid,uuid,text,text,text) to service_role;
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
  'prepay_enabled',coalesce(t.order_id is not null and d.phase='awaiting_partner' and t.state in ('ready','creating','pending','processing','failed'),false),
  'wallet_enabled', d.phase='ready_to_pay' and o.amount_htg=25 and o.payment_status='non_paye' and exists(
    select 1 from private.anbalakay_a4_configuration c join public.anbalakay_wallet_live_pilot w on w.owner_id=c.pilot_user
    where c.singleton and w.order_id=d.order_id and w.owner_id=d.buyer and w.state in ('ready','creating','pending','processing')
  ),
  'created_at',o.created_at)
 from private.anbalakay_a4_orders d join public.anbalakay_orders o on o.id=d.order_id
 left join private.anbalakay_a4_prepay t on t.order_id=d.order_id
 where d.order_id=p_order;
$function$;
commit;
