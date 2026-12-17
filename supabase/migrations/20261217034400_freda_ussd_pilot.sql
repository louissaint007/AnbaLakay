begin;
alter table private.anbalakay_freda_live_a4_pilot
  drop column singleton,
  add primary key (order_id),
  add column mode text not null default 'web' unique,
  drop constraint anbalakay_freda_live_a4_pilot_amount_htg_check,
  drop constraint anbalakay_freda_live_a4_pilot_state_check,
  add check ((mode='web' and amount_htg in (25,75)) or (mode='ussd' and amount_htg=50)),
  add check (state in ('reserved','pending','succeeded','failed') or (state='dispatching' and mode='ussd' and payment_id is null));
create or replace function public.anbalakay_freda_live_a4(p_buyer uuid, p_order uuid, p_id text default null, p_state text default null, p_fee numeric default null, p_net numeric default null)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare t private.anbalakay_freda_live_a4_pilot%rowtype;
  d private.anbalakay_a4_orders%rowtype;
  o public.anbalakay_orders%rowtype;
begin
 select * into t from private.anbalakay_freda_live_a4_pilot where order_id=p_order for update;
 if not found or t.buyer is distinct from p_buyer or t.order_id is distinct from p_order then return null; end if;
 select * into d from private.anbalakay_a4_orders where order_id=t.order_id for update;
 if not found or d.buyer is distinct from t.buyer or d.phase <> 'ready_to_pay' then return null; end if;
 select * into o from public.anbalakay_orders where id=t.order_id for update;
 if not found or o.user_id is distinct from t.buyer or o.partner_id is distinct from d.shop or
   o.amount_htg is distinct from t.amount_htg::numeric or o.is_direct_a4 is not true or
   (t.state <> 'succeeded' and (o.payment_status <> 'non_paye' or o.status <> 'a_confirmer')) or
   (t.state = 'succeeded' and o.payment_status <> 'paye') or
   exists (select 1 from public.anbalakay_wallet_live_pilot w where w.order_id=t.order_id)
 then return null; end if;

 if p_state is not null and t.state <> 'succeeded' then
  if p_state not in ('pending','failed','succeeded') or p_id is null or
   (t.mode='ussd' and t.state='reserved') or p_id !~ '^pay_[a-zA-Z0-9_-]{1,100}$' or (t.payment_id is not null and t.payment_id <> p_id)
   or (t.state='failed' and p_state='pending')
  then raise exception 'Freda Pay: preuve incohérente'; end if;
  if p_state='succeeded' and (p_fee is null or p_net is null or p_fee<0 or p_net<0 or
   p_fee<>round(p_fee,2) or p_net<>round(p_net,2) or p_fee+p_net<>t.amount_htg) then
   raise exception 'Freda Pay: rapprochement invalide'; end if;
  update private.anbalakay_freda_live_a4_pilot set
    payment_id=p_id, state=p_state,
    fee=case when p_state='succeeded' then p_fee else null end,
    net=case when p_state='succeeded' then p_net else null end,
    paid_at=case when p_state='succeeded' then now() else null end
    where order_id=p_order returning * into t;
  if p_state='succeeded' then
   update public.anbalakay_orders set payment_status='paye' where id=t.order_id and payment_status='non_paye';
   if not found then raise exception 'Freda Pay: commande non mise à jour'; end if;
  end if;
 end if;
 return jsonb_build_object('order_id',t.order_id,'amount',t.amount_htg,'state',t.state,'payment_id',t.payment_id,'fee',t.fee,'net',t.net);
end;
$fn$;

create function public.anbalakay_claim_freda_ussd(p_buyer uuid, p_order uuid)
returns boolean language sql security definer set search_path='' as $fn$
  with claimed as (
    update private.anbalakay_freda_live_a4_pilot p set state='dispatching'
      where p.order_id=p_order and p.buyer=p_buyer and p.mode='ussd' and p.amount_htg=50 and p.state='reserved'
      and exists(select 1 from private.anbalakay_a4_orders d join public.anbalakay_orders o on o.id=d.order_id
        where d.order_id=p_order and d.buyer=p_buyer and d.phase='ready_to_pay' and d.shop=o.partner_id
        and o.user_id=p_buyer and o.amount_htg=50 and o.quantity=2 and o.is_direct_a4
        and o.status='a_confirmer' and o.payment_status='non_paye')
      and not exists(select 1 from public.anbalakay_wallet_live_pilot w where w.order_id=p_order)
    returning 1)
  select exists(select 1 from claimed)
$fn$;
revoke all on function public.anbalakay_claim_freda_ussd(uuid,uuid) from public,anon,authenticated;
grant execute on function public.anbalakay_claim_freda_ussd(uuid,uuid) to service_role;
commit;
