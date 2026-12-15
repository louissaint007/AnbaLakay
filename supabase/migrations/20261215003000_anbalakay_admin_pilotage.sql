begin;
create table private.anbalakay_traffic_daily (
  day date not null, page text not null check (page in ('boutique','impression-a4')),
  views integer not null check (views between 1 and 1000000),
  primary key(day,page)
);
create table private.anbalakay_usage_snapshot (
  metric text primary key check(metric in ('egress','cached','storage','mau')),
  usage numeric(16,3) not null check(usage>=0),
  captured timestamptz not null default now(),
  actor uuid not null
);
create table private.anbalakay_profit_withdrawals (
  reference text primary key check(reference ~ '^[A-Z0-9][A-Z0-9_.:/-]{2,99}$'),
  amount_minor bigint not null check(amount_minor>0),
  created_at timestamptz not null default now(),
  actor uuid not null
);
alter table private.anbalakay_traffic_daily enable row level security;
alter table private.anbalakay_usage_snapshot enable row level security;
alter table private.anbalakay_profit_withdrawals enable row level security;
revoke all on private.anbalakay_traffic_daily, private.anbalakay_usage_snapshot, private.anbalakay_profit_withdrawals from public,anon,authenticated;

create function private.anbalakay_require_pilotage_admin() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if actor is null or not exists(select 1 from public.anbalakay_admins a where a.user_id=actor) then
   raise exception 'Accès administrateur requis' using errcode='42501';
 end if;
 return actor;
end $$;
revoke all on function private.anbalakay_require_pilotage_admin() from public,anon,authenticated;

create function private.anbalakay_track_page(p_page text) returns void
language sql security definer set search_path='' as $$
 insert into private.anbalakay_traffic_daily as t(day,page,views)
 select timezone('America/Port-au-Prince', now())::date,p_page,1 where p_page in ('boutique','impression-a4')
 on conflict(day,page) do update set views=t.views+1 where t.views<1000000
$$;

create function private.anbalakay_profit_totals() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare earned bigint; settled bigint; unpriced bigint; due bigint;
begin
 select count(*) into unpriced from public.anbalakay_orders where payment_status='paye';
 if to_regclass('private.anbalakay_supplier_payouts') is not null then
  execute $query$
   select count(*) filter(where o.status='remis' and p.status='completed' and p.supplier_minor>0 and p.provider_fee_minor>=0 and p.payout_fee_minor>=0),
     sum(p.gross_minor-p.supplier_minor-p.provider_fee_minor-p.payout_fee_minor)
       filter(where o.status='remis' and p.status='completed' and p.supplier_minor>0 and p.provider_fee_minor>=0 and p.payout_fee_minor>=0),
     sum(p.supplier_minor) filter(where p.status is distinct from 'completed')
   from private.anbalakay_supplier_payouts p join public.anbalakay_orders o on o.id=p.order_id
   where o.payment_status='paye' and o.status<>'annule' and p.partner_id=o.partner_id and p.gross_minor=o.amount_htg*100
  $query$ into settled,earned,due;
 end if;
 return jsonb_build_object('earned_minor',earned,'settled',coalesce(settled,0),'unreconciled',unpriced-coalesce(settled,0),'supplier_due_known_minor',coalesce(due,0),
  'withdrawn_minor',(select coalesce(sum(w.amount_minor),0) from private.anbalakay_profit_withdrawals w));
end $$;
revoke all on function private.anbalakay_profit_totals() from public,anon,authenticated;

create function private.anbalakay_pilotage_snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare today date:=timezone('America/Port-au-Prince',now())::date;
begin
 perform private.anbalakay_require_pilotage_admin();
 return jsonb_build_object(
    'as_of',now(),'profit',private.anbalakay_profit_totals(),
   'cash',(select jsonb_build_object('paid_orders',count(*),'gross_minor',coalesce(sum((o.amount_htg*100)::bigint),0))
       from public.anbalakay_orders o where o.payment_status='paye' and o.status<>'annule'
       and o.created_at>=((today-29)::timestamp at time zone 'America/Port-au-Prince')),
   'withdrawals',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from
       (select w.amount_minor,w.reference,w.created_at from private.anbalakay_profit_withdrawals w order by w.created_at desc limit 20) x),
   'traffic',(select coalesce(jsonb_agg(to_jsonb(x) order by x.day,x.page),'[]'::jsonb) from private.anbalakay_traffic_daily x where x.day>=today-29),
   'orders', (select jsonb_build_object(
       'submitted', count(*),
       'awaiting', count(*) filter(where d.phase='awaiting_partner'),
       'accepted', count(*) filter(where d.phase='ready_to_pay'),
       'unavailable',count(*) filter(where d.phase='unavailable'),
       'refusals',(select count(*) from private.anbalakay_a4_refusals r where timezone('America/Port-au-Prince',r.created_at)::date>=today-29),
       'partners',coalesce((select jsonb_agg(to_jsonb(s) order by s.submitted desc,s.name) from (
         select p.name,count(*) as submitted,count(*) filter(where h.accepted) as accepted,count(*) filter(where h.refused) as refused
         from (
           select coalesce(d.shop,r.shop) as partner_id,coalesce(d.order_id,r.order_id) as order_id,
              coalesce(d.phase='ready_to_pay',false) as accepted,r.order_id is not null as refused
           from (select * from private.anbalakay_a4_orders where shop is not null) d
           full join private.anbalakay_a4_refusals r on d.order_id=r.order_id and d.shop=r.shop
         ) h join public.anbalakay_partners p on p.id=h.partner_id
             join public.anbalakay_orders os on os.id=h.order_id
         where timezone('America/Port-au-Prince',os.created_at)::date>=today-29 group by p.id,p.name
       ) s),'[]'::jsonb)
     ) from private.anbalakay_a4_orders d
       join public.anbalakay_orders o on o.id=d.order_id where timezone('America/Port-au-Prince',o.created_at)::date>=today-29),
   'database_bytes',pg_database_size(current_database()),
   'usage',(select coalesce(jsonb_object_agg(u.metric,jsonb_build_object('value',u.usage,'captured',u.captured)),'{}'::jsonb) from private.anbalakay_usage_snapshot u)
 );
end $$;

create function private.anbalakay_set_usage(p_metric text,p_usage numeric) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.anbalakay_require_pilotage_admin();
begin
 if p_metric is null or p_metric not in ('egress','cached','storage','mau') or p_usage is null or p_usage<0 or p_usage>100000000
   or (p_metric='mau' and p_usage<>trunc(p_usage)) then raise exception 'Mesure invalide' using errcode='22023'; end if;
 insert into private.anbalakay_usage_snapshot(metric,usage,actor) values(p_metric,p_usage,actor)
 on conflict(metric) do update set usage=excluded.usage,actor=excluded.actor,captured=now();
end $$;

create function private.anbalakay_log_profit_withdrawal(p_reference text,p_amount_minor bigint) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.anbalakay_require_pilotage_admin(); key text:=upper(btrim(p_reference)); totals jsonb; previous bigint;
begin
 if key is null or length(key)>100 or key !~ '^[A-Z0-9][A-Z0-9_.:/-]{2,99}$' or p_amount_minor is null or p_amount_minor<=0 then
  raise exception 'Montant ou référence invalide' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(537247991);
 select amount_minor into previous from private.anbalakay_profit_withdrawals where reference=key;
 if found then
  if previous<>p_amount_minor then raise exception 'Cette référence est déjà enregistrée avec un autre montant'; end if;
  return false;
 end if;
 totals:=private.anbalakay_profit_totals();
 if (totals->>'earned_minor') is null or p_amount_minor>
   (totals->>'earned_minor')::bigint-(totals->>'withdrawn_minor')::bigint then
   raise exception 'Montant supérieur au bénéfice rapproché disponible' using errcode='22023';
 end if;
 insert into private.anbalakay_profit_withdrawals(reference,amount_minor,actor) values (key,p_amount_minor,actor);
 return true;
end $$;

create function public.anbalakay_track_page(p_page text) returns void language sql security definer set search_path='' as $$
 select private.anbalakay_track_page(p_page)
$$;
create function public.anbalakay_pilotage_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
 select private.anbalakay_pilotage_snapshot()
$$;
create function public.anbalakay_set_usage(p_metric text,p_usage numeric) returns void language sql security invoker set search_path='' as $$
 select private.anbalakay_set_usage(p_metric,p_usage)
$$;
create function public.anbalakay_log_profit_withdrawal(p_reference text,p_amount_minor bigint) returns boolean language sql security invoker set search_path='' as $$
 select private.anbalakay_log_profit_withdrawal(p_reference,p_amount_minor)
$$;
do $$
declare s text; f text;
begin
 foreach s in array array['private','public'] loop
  foreach f in array array['anbalakay_track_page(text)','anbalakay_pilotage_snapshot()','anbalakay_set_usage(text,numeric)','anbalakay_log_profit_withdrawal(text,bigint)'] loop
   execute format('revoke all on function %I.%s from public, anon, authenticated',s,f);
   execute format('grant execute on function %I.%s to authenticated',s,f);
   if s='public' and f='anbalakay_track_page(text)' then
     execute format('grant execute on function %I.%s to anon',s,f);
   end if;
  end loop;
 end loop;
end $$;
commit;
