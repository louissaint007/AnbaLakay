begin;

-- Older A4 orders and the Tranzak prepay flow both use ready_to_pay as the
-- shop's accepted phase; an already-paid order awaiting a decision isn't ready.
create or replace function private.anba_pickup_ok(p_order public.anbalakay_orders) returns boolean
language sql stable set search_path='' as $$
 select p_order.payment_status='paye' and (
   (p_order.is_direct_a4 and p_order.status<>'annule' and exists (
      select 1 from private.anbalakay_a4_orders d
      where d.order_id=p_order.id and d.shop=p_order.partner_id and d.phase='ready_to_pay'
    ) and (p_order.status<>'remis' or exists(
      select 1 from private.anba_pickups x where x.order_id=p_order.id
        and x.seller_at is not null and x.buyer_at is not null
    )))
   or (not p_order.is_direct_a4 and p_order.status not in ('annule','remis') and exists (
      select 1 from public.anbalakay_quotes q where q.id=p_order.quote_id and q.fulfilment='pickup'
   ))
 )
$$;

create function private.anba_a4_pickup_sync() returns trigger
language plpgsql security definer set search_path='' as $$
declare next_status text;
begin
 if tg_op='INSERT' then
  next_status:='pret';
 elsif new.seller_at is not null and new.buyer_at is not null
    and (old.seller_at is null or old.buyer_at is null) then
  next_status:='remis';
 end if;
 -- Triggered only by a registered point or the two manual confirmations.
 -- Keep payment flags, delivery orders and the optional auto-timer unchanged.
 if next_status is not null then
  update public.anbalakay_orders o set status=next_status
  where o.id=new.order_id and o.is_direct_a4 and o.payment_status='paye'
    and o.status in ('a_confirmer','en_preparation','pret')
    and exists(select 1 from private.anbalakay_a4_orders d where d.order_id=o.id and d.shop=o.partner_id and d.phase='ready_to_pay')
    and exists(select 1 from private.anba_pickup_points p where p.id=new.point and p.shop=o.partner_id);
 end if;
 return new;
end
$$;
revoke all on function private.anba_a4_pickup_sync() from public,anon,authenticated,service_role;
create trigger anba_a4_pickup_sync after insert or update of seller_at,buyer_at
on private.anba_pickups for each row execute function private.anba_a4_pickup_sync();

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
  'pickup_status',case when o.status in ('pret','remis') then o.status end,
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
