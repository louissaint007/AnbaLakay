begin;
alter table public.anbalakay_quotes add column is_direct_a4 boolean not null default false;
alter table public.anbalakay_orders add column is_direct_a4 boolean not null default false;
create table private.anbalakay_a4_configuration (
 singleton boolean primary key default true check (singleton),
 enabled boolean not null default false,
 pilot_only boolean not null default true,
 pilot_user uuid references auth.users(id),
 public_minimum_minor bigint not null default 75000 check(public_minimum_minor>=75000)
);
insert into private.anbalakay_a4_configuration(singleton) values(true);
create table private.anbalakay_a4_orders (
 order_id uuid primary key references public.anbalakay_orders(id),
 buyer uuid not null references auth.users(id),
 request_id uuid not null,
 shop uuid references public.anbalakay_partners(id),
 zone text not null,
 instructions text,
 phase text not null check(phase in ('awaiting_partner','ready_to_pay','unavailable')),
 unique(buyer,request_id)
);
create table private.anbalakay_a4_routes (
 zone text not null,
 shop uuid not null references public.anbalakay_partners(id),
 rank integer not null check(rank>0),
 primary key(zone,shop),
 unique(zone,rank)
);
comment on table private.anbalakay_a4_routes is 'Only approved shops that can honor the exact A4 specification and price. Rank by verified proximity to the selected zone.';
create table private.anbalakay_a4_refusals (
 order_id uuid references private.anbalakay_a4_orders(order_id),
 shop uuid references public.anbalakay_partners(id),
 actor uuid not null references auth.users(id),
 reason text not null check(char_length(btrim(reason)) between 3 and 500),
 created_at timestamptz not null default now(),
 primary key(order_id,shop)
);
alter table private.anbalakay_a4_configuration enable row level security;
alter table private.anbalakay_a4_orders enable row level security;
alter table private.anbalakay_a4_routes enable row level security;
alter table private.anbalakay_a4_refusals enable row level security;
revoke all on private.anbalakay_a4_configuration,private.anbalakay_a4_orders,private.anbalakay_a4_routes,private.anbalakay_a4_refusals from public,anon,authenticated;

create function private.anbalakay_a4_checkout_info() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce((
 select jsonb_build_object('enabled',c.enabled and (not c.pilot_only or coalesce(auth.uid()=c.pilot_user,false)),'pilot',coalesce(auth.uid()=c.pilot_user,false),'sign_in_required',c.enabled and c.pilot_only and auth.uid() is null,'direct_mode',c.enabled,'product',
  jsonb_build_object('id',p.id,'name',p.name,'unit_price_minor',(p.price_htg*100)::bigint,
    'currency','HTG','minimum_quantity',p.min_quantity,'minimum_minor',
      case when auth.uid()=c.pilot_user then (p.price_htg*100)::bigint else c.public_minimum_minor end))
 from private.anbalakay_a4_configuration c
 join public.anbalakay_products p on p.id='29af911d-cc63-4dbe-a09a-83c98e62e88d'::uuid
 join public.anbalakay_partners s on s.id=p.partner_id and s.active
 join public.anbalakay_services t on t.slug=p.service_type and t.active
 where c.singleton and p.is_published and not p.is_example and p.service_type='impression' and p.price_htg>0
 ),jsonb_build_object('enabled',false,'pilot',false));
$$;

create function private.anbalakay_a4_row(p_order uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('order_id',o.id,'total_minor',(o.amount_htg*100)::bigint,'currency','HTG',
  'state',case when o.payment_status='paye' then 'paid' else d.phase end,
  'wallet_enabled', d.phase='ready_to_pay' and o.amount_htg=25 and o.payment_status='non_paye' and exists(
    select 1 from private.anbalakay_a4_configuration c join public.anbalakay_wallet_live_pilot w on w.owner_id=c.pilot_user
    where c.singleton and w.order_id=d.order_id and w.owner_id=d.buyer and w.state in ('ready','creating','pending','processing')
  ),
  'created_at',o.created_at)
 from private.anbalakay_a4_orders d join public.anbalakay_orders o on o.id=d.order_id
 where d.order_id=p_order;
$$;

create function private.anbalakay_a4_order_status(p_order_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select private.anbalakay_a4_row(d.order_id) from private.anbalakay_a4_orders d
 where d.order_id=p_order_id and d.buyer=auth.uid();
$$;

create function private.anbalakay_a4_my_orders() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(private.anbalakay_a4_row(x.order_id) order by x.created_at desc),'[]'::jsonb)
 from (select d.order_id,o.created_at from private.anbalakay_a4_orders d join public.anbalakay_orders o on o.id=d.order_id
 where d.buyer=auth.uid() order by o.created_at desc limit 100) x;
$$;

create function private.anbalakay_a4_place_order(p_quantity integer,p_instructions text,p_storage_path text,p_request_id uuid,p_zone text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 buyer_id uuid:=auth.uid(); p public.anbalakay_products%rowtype; conf private.anbalakay_a4_configuration%rowtype;
 qid uuid; oid uuid; total numeric; contents text:=nullif(btrim(coalesce(p_instructions,'')), '');
 loc text:=btrim(coalesce(p_zone,''));
begin
 if buyer_id is null or p_request_id is null then raise exception 'Connectez-vous pour commander.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(buyer_id::text||':'||p_request_id::text,0));
 select d.order_id into oid from private.anbalakay_a4_orders d where d.buyer=buyer_id and d.request_id=p_request_id;
 if found then return private.anbalakay_a4_row(oid); end if;
 select * into conf from private.anbalakay_a4_configuration where singleton;
 if not coalesce(conf.enabled,false) or (conf.pilot_only and buyer_id is distinct from conf.pilot_user) then raise exception 'La commande directe est indisponible.'; end if;
 if loc not in ('Lalue','Delmas','Pétion-Ville','Port-au-Prince') then raise exception 'Choisissez votre zone.'; end if;
 if char_length(contents)>1000 then raise exception 'Les consignes dépassent 1 000 caractères.'; end if;
 select cp.* into p from public.anbalakay_products cp
 join public.anbalakay_partners s on s.id=cp.partner_id and s.active
 join public.anbalakay_services t on t.slug=cp.service_type and t.active
 where cp.id='29af911d-cc63-4dbe-a09a-83c98e62e88d'::uuid and cp.is_published and not cp.is_example and cp.service_type='impression' and cp.price_htg>0;
 if not found then raise exception 'Cette impression est indisponible.'; end if;
 if not exists(select 1 from public.anbalakay_admins) and not exists(select 1 from public.anbalakay_partner_members m where m.partner_id=p.partner_id) then raise exception 'L’imprimerie ne reçoit pas encore les commandes.'; end if;
 if p_quantity is null or p_quantity<greatest(p.min_quantity,1) then raise exception 'Vérifiez la quantité de feuilles.'; end if;
 total:=p.price_htg*p_quantity;
 if buyer_id is distinct from conf.pilot_user and total*100<conf.public_minimum_minor then raise exception 'Le minimum de commande est de % HTG.',conf.public_minimum_minor/100; end if;
 if p_storage_path is null or not starts_with(p_storage_path,buyer_id::text||'/')
  or split_part(p_storage_path,'/',2) !~ '^[a-f0-9-]{36}[.]png$' or split_part(p_storage_path,'/',3)<>''
  or not exists(select 1 from storage.objects s where s.bucket_id='anbalakay-quote-artwork' and s.name=p_storage_path and s.metadata->>'mimetype'='image/png'
      and case when s.metadata->>'size' ~ '^[0-9]+$' then (s.metadata->>'size')::numeric between 1 and 10485760 else false end)
 then raise exception 'Ajoutez un fichier d’impression PNG valide.'; end if;
 -- The legacy quote row is a private persistence adapter only; this transaction creates the order immediately.
 -- Keep a technical quantity ceiling in the legacy adapter, not in the actual order (integer field).
 insert into public.anbalakay_quotes(user_id,product_id,quantity,zone,details,status,quoted_price,quoted_product_price,quoted_delivery_fee,fulfilment,is_direct_a4)
 values(buyer_id,p.id,least(p_quantity,100000),loc,coalesce(contents,'Aucune consigne particulière.'),'accepte',total,total,0,'pickup',true) returning id into qid;
 insert into public.anbalakay_quote_artworks(quote_id,user_id,storage_path) values(qid,buyer_id,p_storage_path);
 insert into public.anbalakay_orders(quote_id,user_id,partner_id,product_name,quantity,details,zone,amount_htg,is_direct_a4)
 values(qid,buyer_id,p.partner_id,p.name,p_quantity,coalesce(contents,'Aucune consigne particulière.'),loc,total,true) returning id into oid;
 insert into private.anbalakay_a4_orders(order_id,buyer,request_id,shop,zone,instructions,phase)
 values(oid,buyer_id,p_request_id,p.partner_id,loc,contents,'awaiting_partner');
 return private.anbalakay_a4_row(oid);
end;
$$;

create function private.anbalakay_a4_seller_orders() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x.payload order by x.created_at desc),'[]'::jsonb) from (
  select o.created_at,private.anbalakay_a4_row(o.id)||jsonb_build_object('quantity',o.quantity,
   'instructions',d.instructions,'partner_id',d.shop,'storage_path',a.storage_path,'partner_name',s.name,'zone',d.zone,
   'reason',(select r.reason from private.anbalakay_a4_refusals r where r.order_id=o.id order by r.created_at desc limit 1)) payload
  from private.anbalakay_a4_orders d join public.anbalakay_orders o on o.id=d.order_id
  left join public.anbalakay_quote_artworks a on a.quote_id=o.quote_id
  left join public.anbalakay_partners s on s.id=d.shop
  where auth.uid() is not null and (exists(select 1 from public.anbalakay_admins b where b.user_id=auth.uid())
   or exists(select 1 from public.anbalakay_partner_members m where m.partner_id=d.shop and m.user_id=auth.uid()))
  order by o.created_at desc limit 100
 ) x;
$$;

create function private.anbalakay_a4_decide(p_order_id uuid,p_accept boolean,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d private.anbalakay_a4_orders%rowtype; next_shop uuid; actor_id uuid:=auth.uid(); why text:=btrim(coalesce(p_reason,''));
begin
 if actor_id is null or p_accept is null then raise exception 'Action indisponible.'; end if;
 select * into d from private.anbalakay_a4_orders where order_id=p_order_id for update;
 if not found or not (exists(select 1 from public.anbalakay_admins b where b.user_id=actor_id)
    or exists(select 1 from public.anbalakay_partner_members m where m.partner_id=d.shop and m.user_id=actor_id))
 then raise exception 'Commande indisponible.'; end if;
 if d.phase<>'awaiting_partner' or not exists(select 1 from public.anbalakay_orders o where o.id=d.order_id and o.payment_status='non_paye' and o.status='a_confirmer')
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
 end if;
 return private.anbalakay_a4_row(d.order_id);
end;
$$;

create function private.anbalakay_a4_order_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare d private.anbalakay_a4_orders%rowtype;
begin
 select * into d from private.anbalakay_a4_orders where order_id=old.id;
 if not found then return new; end if;
 if new.partner_id is distinct from d.shop or (new.amount_htg,new.user_id,new.quote_id,new.quantity,new.is_direct_a4) is distinct from (old.amount_htg,old.user_id,old.quote_id,old.quantity,old.is_direct_a4)
 then raise exception 'La commande directe ne peut pas être réaffectée ou modifiée ici.'; end if;
 if (new.status='annule')<>(d.phase='unavailable')
 or (new.status in ('en_preparation','pret','remis') and new.payment_status<>'paye')
 or (new.payment_status='paye' and old.payment_status<>'paye' and (d.phase<>'ready_to_pay' or not exists (
  select 1 from public.anbalakay_wallet_live_pilot w where w.order_id=d.order_id and w.owner_id=d.buyer
    and w.state='completed' and w.transaction_id is not null)))
 then raise exception 'Vérifiez l’acceptation et le paiement avant de changer le statut.'; end if;
 return new;
end;
$$;
create trigger anbalakay_a4_order_guard before update on public.anbalakay_orders for each row execute function private.anbalakay_a4_order_guard();

create function public.anbalakay_a4_checkout_info() returns jsonb language sql stable security invoker set search_path='' begin atomic return private.anbalakay_a4_checkout_info(); end;
create function public.anbalakay_a4_place_order(p_quantity integer,p_instructions text,p_storage_path text,p_request_id uuid,p_zone text) returns jsonb language sql security invoker set search_path='' as $$ select private.anbalakay_a4_place_order(p_quantity,p_instructions,p_storage_path,p_request_id,p_zone) $$;
create function public.anbalakay_a4_order_status(p_order_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select private.anbalakay_a4_order_status(p_order_id) $$;
create function public.anbalakay_a4_my_orders() returns jsonb language sql stable security invoker set search_path='' as $$ select private.anbalakay_a4_my_orders() $$;
create function public.anbalakay_a4_seller_orders() returns jsonb language sql stable security invoker set search_path='' as $$ select private.anbalakay_a4_seller_orders() $$;
create function public.anbalakay_a4_decide(p_order_id uuid,p_accept boolean,p_reason text) returns jsonb language sql security invoker set search_path='' as $$ select private.anbalakay_a4_decide(p_order_id,p_accept,p_reason) $$;

revoke all on function private.anbalakay_a4_row(uuid),private.anbalakay_a4_order_guard() from public,anon,authenticated;
do $$
declare ns text; fn text;
begin
 foreach ns in array array['public','private'] loop
  foreach fn in array array['anbalakay_a4_checkout_info()','anbalakay_a4_place_order(integer,text,text,uuid,text)','anbalakay_a4_order_status(uuid)','anbalakay_a4_my_orders()','anbalakay_a4_seller_orders()','anbalakay_a4_decide(uuid,boolean,text)'] loop
   execute format('revoke all on function %I.%s from public,anon,authenticated',ns,fn);
   execute format('grant execute on function %I.%s to authenticated',ns,fn);
   if fn='anbalakay_a4_checkout_info()' then execute format('grant execute on function %I.%s to anon',ns,fn); end if;
  end loop;
 end loop;
end;
$$;
commit;
