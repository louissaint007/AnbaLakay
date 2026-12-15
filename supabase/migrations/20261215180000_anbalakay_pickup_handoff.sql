begin;
create table private.anba_pickup_points (
 id uuid primary key default gen_random_uuid(), shop uuid not null references public.anbalakay_partners(id),
 label text not null check(char_length(label) between 2 and 120), address text check(char_length(address)<=240),
 latitude numeric check(latitude between -90 and 90), longitude numeric check(longitude between -180 and 180),
 code text not null unique default upper(left(replace(gen_random_uuid()::text,'-',''),8)),
 active boolean not null default true, check((latitude is null)=(longitude is null)), check(latitude is not null or coalesce(char_length(trim(address)),0)>=5)
);
create table private.anba_pickups (
 order_id uuid primary key references public.anbalakay_orders(id), point uuid not null references private.anba_pickup_points(id),
 instructions text check(char_length(instructions)<=500), ready_at timestamptz not null default now(),
 arrived_at timestamptz, seller_at timestamptz, buyer_at timestamptz,
 auto_at timestamptz
);
create table private.anba_pickup_config (singleton boolean primary key default true check(singleton), timeout_minutes integer check(timeout_minutes between 5 and 43200));
insert into private.anba_pickup_config(singleton) values(true);
create table private.anba_pickup_ratings (
 order_id uuid primary key references private.anba_pickups(order_id), buyer uuid not null references auth.users(id),
 stars integer not null check(stars between 1 and 5), comment text check(char_length(comment)<=500), created_at timestamptz not null default now()
);
create table private.anba_pickup_reports (
 order_id uuid not null references private.anba_pickups(order_id), buyer uuid not null references auth.users(id),
 kind text not null default 'quality' check(kind in ('quality','not_received')),
 reason text not null check(char_length(trim(reason)) between 3 and 1000), created_at timestamptz not null default now(), primary key(order_id,kind)
);
alter table private.anba_pickup_points enable row level security;
alter table private.anba_pickups enable row level security;
alter table private.anba_pickup_config enable row level security;
alter table private.anba_pickup_ratings enable row level security;
alter table private.anba_pickup_reports enable row level security;
revoke all on private.anba_pickup_points,private.anba_pickups,private.anba_pickup_config,private.anba_pickup_ratings,private.anba_pickup_reports from public,anon,authenticated,service_role;
create function private.anba_pickup_ok(p_order public.anbalakay_orders) returns boolean
language sql stable set search_path='' as $$
 select p_order.payment_status='paye' and p_order.status not in ('annule','remis') and (p_order.is_direct_a4 or exists(
   select 1 from public.anbalakay_quotes q where q.id=p_order.quote_id and q.fulfilment='pickup'
 ))
$$;
revoke all on function private.anba_pickup_ok(public.anbalakay_orders) from public,anon,authenticated,service_role;
create function private.anba_pickup_run(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 a uuid:=auth.uid(); adm boolean; selected_order public.anbalakay_orders%rowtype; current_pickup private.anba_pickups%rowtype;
 pt private.anba_pickup_points%rowtype; oid uuid; sid uuid; t integer; msg text; answer jsonb;
 role_name text:=p_payload->>'role'; entry_code text:=upper(trim(p_payload->>'code'));
begin
 if a is null then raise insufficient_privilege;end if;
 adm:=exists(select 1 from public.anbalakay_admins where user_id=a);
 if p_action='configure' then
  if not adm then raise insufficient_privilege;end if;
  t:=(p_payload->>'timeout_minutes')::integer;
  update private.anba_pickup_config set timeout_minutes=t;
  return jsonb_build_object('timeout_minutes',t);
 end if;
 if p_action='register_point' then
  sid:=(p_payload->>'shop')::uuid;
  if not exists(select 1 from public.anbalakay_partner_members m join public.anbalakay_partners p on p.id=m.partner_id and p.active where m.user_id=a and m.partner_id=sid) then raise insufficient_privilege;end if;
  insert into private.anba_pickup_points(shop,label,address,latitude,longitude)
  values(sid,trim(p_payload->>'label'),nullif(trim(p_payload->>'address'),''),(p_payload->>'latitude')::numeric,(p_payload->>'longitude')::numeric) returning * into pt;
  return to_jsonb(pt);
 end if;
 if p_action='list' then
  if role_name='admin' and not adm then raise insufficient_privilege;end if;
  if role_name not in ('admin','seller','buyer') or role_name is null then raise invalid_parameter_value;end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into answer from (
   select o.id order_id,o.product_name,o.quantity,o.partner_id,s.name shop_name,
    x.ready_at,x.arrived_at,x.seller_at,x.buyer_at,x.auto_at,x.instructions,
    p.label pickup_label,p.address,p.latitude,p.longitude,
    case when role_name in ('seller','admin') and x.arrived_at is not null then coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name','Nom non renseigné') end buyer_name,
    (x.seller_at is not null and (x.buyer_at is not null or x.auto_at is not null)) confirmed,
    (x.auto_at is not null) automatic, ratings.stars,ratings.comment,
    case when role_name in ('admin','buyer') then reports.entries end reports,
    o.status='annule' cancelled
   from public.anbalakay_orders o
   left join private.anba_pickups x on x.order_id=o.id left join private.anba_pickup_points p on p.id=x.point
   left join public.anbalakay_partners s on s.id=o.partner_id left join auth.users u on u.id=o.user_id
   left join private.anba_pickup_ratings ratings on ratings.order_id=x.order_id
   left join lateral (select jsonb_agg(jsonb_build_object('kind',r.kind,'reason',r.reason,'created_at',r.created_at) order by r.created_at) entries from private.anba_pickup_reports r where r.order_id=x.order_id) reports on true
   where (private.anba_pickup_ok(o) or x.order_id is not null) and
   (role_name='admin' or (role_name='buyer' and o.user_id=a) or (role_name='seller' and exists(
    select 1 from public.anbalakay_partner_members m where m.partner_id=o.partner_id and m.user_id=a
   ))) and (entry_code is null or (p.code=entry_code and p.active and x.arrived_at is null and private.anba_pickup_ok(o)))
   and (p.id is null or p.shop=o.partner_id)
   order by (x.arrived_at is not null and x.seller_at is null) desc,o.created_at desc limit 100
  ) r;
  return jsonb_build_object('orders',answer,'shops',case when role_name='seller' then (
   select coalesce(jsonb_agg(jsonb_build_object('shop',s.id,'name',s.name)),'[]'::jsonb) from public.anbalakay_partners s
   where s.active and exists(select 1 from public.anbalakay_partner_members m where m.partner_id=s.id and m.user_id=a)) else '[]'::jsonb end,
  'points',case when role_name='seller' then (
   select coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) from private.anba_pickup_points p
   where p.active and exists(select 1 from public.anbalakay_partner_members m where m.partner_id=p.shop and m.user_id=a)) else '[]'::jsonb end,
  'timeout_minutes',case when role_name='admin' then (select timeout_minutes from private.anba_pickup_config where singleton) end);
 end if;
 oid:=(p_payload->>'order_id')::uuid;
 select * into selected_order from public.anbalakay_orders where id=oid for update;
 if not found or not private.anba_pickup_ok(selected_order) then raise insufficient_privilege;end if;
 if p_action in ('ready','handoff') then
  if not exists(select 1 from public.anbalakay_partner_members m join public.anbalakay_partners p on p.id=m.partner_id and p.active where m.partner_id=selected_order.partner_id and m.user_id=a) then raise insufficient_privilege;end if;
 elsif p_action in ('arrive','received','rate','report') then
  if selected_order.user_id<>a then raise insufficient_privilege; end if;
 else raise invalid_parameter_value;end if;
 if p_action='ready' then
  select * into pt from private.anba_pickup_points where id=(p_payload->>'point_id')::uuid and shop=selected_order.partner_id and active;
  if not found then raise insufficient_privilege;end if;
  insert into private.anba_pickups(order_id,point,instructions)
   values(selected_order.id,pt.id,nullif(trim(p_payload->>'instructions'),'')) on conflict do nothing;
  return jsonb_build_object('ok',true);
 end if;
 select * into current_pickup from private.anba_pickups where order_id=selected_order.id for update;
 if not found or not exists(select 1 from private.anba_pickup_points p where p.id=current_pickup.point and p.shop=selected_order.partner_id) then raise insufficient_privilege;end if;
 if p_action='arrive' then
  if current_pickup.seller_at is not null or not exists(select 1 from private.anba_pickup_points where id=current_pickup.point and shop=selected_order.partner_id and code=entry_code and active) then raise insufficient_privilege;end if;
  update private.anba_pickups set arrived_at=coalesce(arrived_at,now()) where order_id=selected_order.id;
 elsif p_action='handoff' then
  if current_pickup.arrived_at is null then raise insufficient_privilege;end if;
  update private.anba_pickups set seller_at=coalesce(seller_at,now()) where order_id=selected_order.id;
 elsif p_action='received' then
  if current_pickup.arrived_at is null or current_pickup.auto_at is not null then raise insufficient_privilege;end if;
  update private.anba_pickups set buyer_at=coalesce(buyer_at,now()) where order_id=selected_order.id;
 elsif p_action='rate' then
  if current_pickup.seller_at is null and current_pickup.buyer_at is null then raise insufficient_privilege;end if;
  insert into private.anba_pickup_ratings(order_id,buyer,stars,comment)
  values(selected_order.id,a,(p_payload->>'stars')::integer,nullif(trim(p_payload->>'comment'),'')) on conflict do nothing;
 elsif p_action='report' then
  if current_pickup.seller_at is null and current_pickup.buyer_at is null then raise insufficient_privilege;end if;
  insert into private.anba_pickup_reports(order_id,buyer,kind,reason)
  values(selected_order.id,a,coalesce(p_payload->>'kind','quality'),trim(p_payload->>'reason')) on conflict do nothing;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function private.anba_pickup_run(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.anba_pickup_run(text,jsonb) to authenticated;
create function public.anba_pickup_run(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.anba_pickup_run(p_action,p_payload) $$;
revoke all on function public.anba_pickup_run(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.anba_pickup_run(text,jsonb) to authenticated;
create function private.anba_pickup_tick() returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 update private.anba_pickups x set auto_at=now()
 from private.anba_pickup_config c,public.anbalakay_orders o
 where c.singleton and c.timeout_minutes is not null and o.id=x.order_id and private.anba_pickup_ok(o)
 and x.seller_at is not null and x.buyer_at is null and x.auto_at is null and x.seller_at+make_interval(mins=>c.timeout_minutes)<=now()
 and not exists(select 1 from private.anba_pickup_reports r where r.order_id=x.order_id and r.kind='not_received');
 get diagnostics n=row_count;return n;
end $$;
revoke all on function private.anba_pickup_tick() from public,anon,authenticated,service_role;
grant execute on function private.anba_pickup_tick() to service_role;
create function public.anba_pickup_tick() returns integer
language sql security invoker set search_path='' as $$ select private.anba_pickup_tick() $$;
revoke all on function public.anba_pickup_tick() from public,anon,authenticated,service_role;
grant execute on function public.anba_pickup_tick() to service_role;
create function private.anba_pickup_shop_rating(p_shop uuid) returns jsonb
language sql security definer stable set search_path='' as $$
 select jsonb_build_object('average',round(avg(r.stars),2),'count',count(r.stars))
 from private.anba_pickup_ratings r join private.anba_pickups x on x.order_id=r.order_id
 join private.anba_pickup_points p on p.id=x.point where p.shop=p_shop
$$;
revoke all on function private.anba_pickup_shop_rating(uuid) from public,anon,authenticated,service_role;

create function public.anba_pickup_shop_rating(p_shop uuid) returns jsonb
language sql security definer stable set search_path='' as $$ select private.anba_pickup_shop_rating(p_shop) $$;
revoke all on function public.anba_pickup_shop_rating(uuid) from public,anon,authenticated,service_role;
grant execute on function public.anba_pickup_shop_rating(uuid) to anon,authenticated;
grant usage on schema private to authenticated,service_role;
create function private.anba_pickup_keep_consistent() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if (old.partner_id is distinct from new.partner_id or old.user_id is distinct from new.user_id or
   (new.status='remis' and old.status is distinct from 'remis')) and exists(
   select 1 from private.anba_pickups x where x.order_id=old.id and
   (old.partner_id is distinct from new.partner_id or old.user_id is distinct from new.user_id or
    x.seller_at is null or (x.buyer_at is null and x.auto_at is null))
 ) then raise exception 'Retrait en cours : confirmation ou intervention administrative requise';end if;
 return new;
end $$;
revoke all on function private.anba_pickup_keep_consistent() from public,anon,authenticated,service_role;
create trigger anba_pickup_keep_consistent before update of partner_id,user_id,status on public.anbalakay_orders
 for each row execute function private.anba_pickup_keep_consistent();

create function public.anba_pickup_nav_count(p_role text) returns integer
language sql stable security definer set search_path='' as $$
 select count(*)::integer from private.anba_pickups x join public.anbalakay_orders o on o.id=x.order_id
 join private.anba_pickup_points p on p.id=x.point and p.shop=o.partner_id
 where auth.uid() is not null and private.anba_pickup_ok(o)
 and ((p_role='buyer' and o.user_id=auth.uid() and x.buyer_at is null and x.auto_at is null)
 or (p_role='seller' and x.arrived_at is not null and x.seller_at is null and exists (
    select 1 from public.anbalakay_partner_members m join public.anbalakay_partners s on s.id=m.partner_id and s.active
    where m.partner_id=o.partner_id and m.user_id=auth.uid()
 )));
$$;
revoke all on function public.anba_pickup_nav_count(text) from public,anon,authenticated,service_role;
grant execute on function public.anba_pickup_nav_count(text) to authenticated;
notify pgrst,'reload schema';
commit;
