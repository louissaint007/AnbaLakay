begin;
create function private.anbalakay_payout_review() returns jsonb
language plpgsql security definer stable set search_path='' as $$
begin
 perform private.anbalakay_require_pilotage_admin();
 return jsonb_build_object(
  'accounts',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
    select s.partner_id,s.revision,right(s.phone_e164,4) as last4,s.verified_at,p.name
    from private.anbalakay_partner_moncash s join public.anbalakay_partners p on p.id=s.partner_id and p.active
    order by s.changed_at desc limit 100) x),
  'terms',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
    select d.order_id,o.product_name,o.amount_htg,t.supplier_minor,p.name
    from private.anbalakay_a4_orders d join public.anbalakay_orders o on o.id=d.order_id
    join public.anbalakay_partners p on p.id=d.shop and p.active
    left join private.anbalakay_supplier_terms t on t.order_id=d.order_id and t.partner_id=d.shop
    where d.phase='ready_to_pay' and o.payment_status='non_paye' and o.status='a_confirmer'
    order by o.created_at desc limit 100) x),
  'queue',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
    select q.order_id,p.name,q.status,q.supplier_minor,right(q.recipient_phone,4) as last4,q.created_at
    from private.anbalakay_supplier_payouts q join public.anbalakay_partners p on p.id=q.partner_id
    order by q.created_at desc limit 100) x)
 );
end $$;
create function public.anbalakay_payout_review() returns jsonb
language sql security invoker stable set search_path='' as $$ select private.anbalakay_payout_review() $$;
revoke all on function private.anbalakay_payout_review(),public.anbalakay_payout_review() from public,anon,authenticated;
grant execute on function private.anbalakay_payout_review(),public.anbalakay_payout_review() to authenticated;
commit;
