begin;
create or replace function private.anbalakay_a4_place_order(p_quantity integer,p_instructions text,p_storage_path text,p_request_id uuid,p_zone text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 buyer_id uuid:=auth.uid(); p public.anbalakay_products%rowtype; conf private.anbalakay_a4_configuration%rowtype;
 qid uuid; oid uuid; selected_shop uuid; total numeric; contents text:=nullif(btrim(coalesce(p_instructions,'')), '');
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
 -- Ranked routes contain approved workshops that honor this exact A4 offer.
 -- Keep the isolated live pilot tied to its original workshop.
 selected_shop:=p.partner_id;
 if buyer_id is distinct from conf.pilot_user then
  select r.shop into selected_shop
   from private.anbalakay_a4_routes r
   join public.anbalakay_partners s on s.id=r.shop and s.active
   where r.zone=loc and exists(select 1 from public.anbalakay_partner_members m where m.partner_id=r.shop)
   order by r.rank limit 1;
  if selected_shop is null then raise exception 'Aucune imprimerie n’est disponible dans cette zone pour le moment.'; end if;
 end if;
 if not exists(select 1 from public.anbalakay_partner_members m where m.partner_id=selected_shop)
   and not (buyer_id is not distinct from conf.pilot_user and exists(select 1 from public.anbalakay_admins))
 then raise exception 'L’imprimerie ne reçoit pas encore les commandes.'; end if;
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
 values(qid,buyer_id,selected_shop,p.name,p_quantity,coalesce(contents,'Aucune consigne particulière.'),loc,total,true) returning id into oid;
 insert into private.anbalakay_a4_orders(order_id,buyer,request_id,shop,zone,instructions,phase)
 values(oid,buyer_id,p_request_id,selected_shop,loc,contents,'awaiting_partner');
 return private.anbalakay_a4_row(oid);
end;
$$;

create or replace function private.anbalakay_a4_decide(p_order_id uuid,p_accept boolean,p_reason text) returns jsonb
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
  where r.zone=d.zone and r.shop<>d.shop
   and exists(select 1 from public.anbalakay_partner_members m where m.partner_id=r.shop) and not exists(select 1 from private.anbalakay_a4_refusals f where f.order_id=d.order_id and f.shop=r.shop)
  order by r.rank limit 1;
  update private.anbalakay_a4_orders set shop=next_shop,phase=case when next_shop is null then 'unavailable' else 'awaiting_partner' end where order_id=d.order_id;
  update public.anbalakay_orders set partner_id=next_shop,status=case when next_shop is null then 'annule' else 'a_confirmer' end where id=d.order_id;
 end if;
 return private.anbalakay_a4_row(d.order_id);
end;
$$;
create function public.anbalakay_a4_manage_routes(p_zone text,p_shops uuid[] default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.anbalakay_admins a where a.user_id=auth.uid()) then raise insufficient_privilege; end if;
 if p_zone is null or p_zone not in ('Lalue','Delmas','Pétion-Ville','Port-au-Prince') then raise invalid_parameter_value; end if;
 if p_shops is not null then
  if cardinality(p_shops)>50 or cardinality(p_shops)<>(select count(distinct id) from unnest(p_shops) id)
    or exists(select 1 from unnest(p_shops) x(id) where not exists (
     select 1 from public.anbalakay_partners s where s.active and s.id=x.id
      and exists(select 1 from public.anbalakay_partner_members m where m.partner_id=s.id)
    )) then raise exception 'Choisissez des ateliers actifs, sans doublon, avec un compte vendeur.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('anba:a4:routes:'||p_zone,0));
  delete from private.anbalakay_a4_routes r where r.zone=p_zone;
  insert into private.anbalakay_a4_routes(zone,shop,rank)
   select p_zone,r.id,r.rank::int from unnest(p_shops) with ordinality r(id,rank);
 end if;
 return jsonb_build_object('routes',coalesce((
  select jsonb_agg(r.shop order by r.rank) from private.anbalakay_a4_routes r
  join public.anbalakay_partners s on s.id=r.shop and s.active
  where r.zone=p_zone and exists(select 1 from public.anbalakay_partner_members m where m.partner_id=s.id)
 ),'[]'::jsonb),'shops',coalesce((
  select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.name,s.id)
  from public.anbalakay_partners s where s.active and exists(
   select 1 from public.anbalakay_partner_members m where m.partner_id=s.id
  )
 ),'[]'::jsonb));
end;
$$;
revoke all on function public.anbalakay_a4_manage_routes(text,uuid[]) from public,anon,authenticated;
grant execute on function public.anbalakay_a4_manage_routes(text,uuid[]) to authenticated;
commit;
