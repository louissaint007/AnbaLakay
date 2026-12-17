begin;
create table private.anbalakay_freda_live_a4_pilot (
 singleton boolean primary key default true check (singleton),
 order_id uuid not null unique references public.anbalakay_orders(id),
 buyer uuid not null references auth.users(id),
 amount_htg integer not null check (amount_htg in (25, 75)),
 payment_id text unique check (payment_id ~ '^pay_[a-zA-Z0-9_-]{1,100}$'),
 state text not null default 'reserved' check (state in ('reserved','pending','succeeded','failed')),
 fee numeric(10,2),
 net numeric(10,2),
 paid_at timestamptz,
 check (state <> 'succeeded' or (fee is not null and net is not null and fee >= 0 and net >= 0 and fee + net = amount_htg and paid_at is not null and payment_id is not null))
);
alter table private.anbalakay_freda_live_a4_pilot enable row level security;
revoke all on private.anbalakay_freda_live_a4_pilot from public, anon, authenticated;

create function public.anbalakay_freda_live_a4(p_buyer uuid, p_order uuid, p_id text default null, p_state text default null, p_fee numeric default null, p_net numeric default null)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare t private.anbalakay_freda_live_a4_pilot%rowtype;
  d private.anbalakay_a4_orders%rowtype;
  o public.anbalakay_orders%rowtype;
begin
 select * into t from private.anbalakay_freda_live_a4_pilot where singleton for update;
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
   p_id !~ '^pay_[a-zA-Z0-9_-]{1,100}$' or (t.payment_id is not null and t.payment_id <> p_id)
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
    where singleton returning * into t;
  if p_state='succeeded' then
   update public.anbalakay_orders set payment_status='paye' where id=t.order_id and payment_status='non_paye';
   if not found then raise exception 'Freda Pay: commande non mise à jour'; end if;
  end if;
 end if;
 return jsonb_build_object('order_id',t.order_id,'amount',t.amount_htg,'state',t.state,'payment_id',t.payment_id,'fee',t.fee,'net',t.net);
end;
$fn$;
revoke all on function public.anbalakay_freda_live_a4(uuid,uuid,text,text,numeric,numeric) from public,anon,authenticated;
grant execute on function public.anbalakay_freda_live_a4(uuid,uuid,text,text,numeric,numeric) to service_role;

-- Preserve the existing Tranzak proof. Only a settled, exclusive Freda pilot adds another valid proof.
create or replace function private.anbalakay_a4_order_guard() returns trigger
language plpgsql security definer set search_path='' as $fn$
declare d private.anbalakay_a4_orders%rowtype;
begin
 select * into d from private.anbalakay_a4_orders where order_id=old.id;
 if not found then return new; end if;
 if new.partner_id is distinct from d.shop or (new.amount_htg,new.user_id,new.quote_id,new.quantity,new.is_direct_a4) is distinct from (old.amount_htg,old.user_id,old.quote_id,old.quantity,old.is_direct_a4)
 then raise exception 'La commande directe ne peut pas être réaffectée ou modifiée ici.'; end if;
 if (new.status='annule')<>(d.phase='unavailable')
 or (new.status in ('en_preparation','pret','remis') and new.payment_status<>'paye')
 or (new.payment_status='paye' and old.payment_status<>'paye' and (d.phase<>'ready_to_pay' or not (
  exists(select 1 from public.anbalakay_wallet_live_pilot w where w.order_id=d.order_id and w.owner_id=d.buyer
    and w.state='completed' and w.transaction_id is not null)
  or (exists(select 1 from private.anbalakay_freda_live_a4_pilot f where f.order_id=d.order_id and f.buyer=d.buyer
    and f.state='succeeded' and f.amount_htg=old.amount_htg)
      and not exists(select 1 from public.anbalakay_wallet_live_pilot w where w.order_id=d.order_id))
 )))
 then raise exception 'Vérifiez l’acceptation et le paiement avant de changer le statut.'; end if;
 return new;
end;
$fn$;
commit;
