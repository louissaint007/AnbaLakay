begin;
alter table private.anbalakay_a4_configuration add column natcash_pilot_enabled boolean not null default false;
alter table private.anbalakay_a4_prepay add column method text not null default 'moncash' check(method in ('moncash','natcash'));
create function public.anbalakay_a4_prepay_session_wallet(p_buyer uuid,p_order uuid,p_operation text,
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
 elsif p_operation='observe' and t.state in ('creating','pending','processing') then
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
revoke all on function public.anbalakay_a4_prepay_session_wallet(uuid,uuid,text,text,text,numeric,text,text,text) from public,anon,authenticated;
grant execute on function public.anbalakay_a4_prepay_session_wallet(uuid,uuid,text,text,text,numeric,text,text,text) to service_role;
commit;
