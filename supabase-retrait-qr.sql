-- Additive; legacy orders retain their current workflow until Gestion explicitly opts in.
alter table public.anbalakay_orders add column pickup_proof_required boolean not null default false;
create table private.anbalakay_pickup_proofs(
 order_id uuid primary key references public.anbalakay_orders(id) on delete cascade,
 token_hash bytea not null unique check(octet_length(token_hash)=32),
 partner_id uuid not null references public.anbalakay_partners(id),
 expires_at timestamptz not null,
 redeemed_at timestamptz,
 redeemed_by uuid references auth.users(id),
 test_only boolean not null default false
);
alter table private.anbalakay_pickup_proofs enable row level security;
revoke all on private.anbalakay_pickup_proofs from public,anon,authenticated;
-- No API can turn on the paid-sandbox exception. Production remains false.
create table private.anbalakay_pickup_config(singleton boolean primary key default true check(singleton), allow_sandbox boolean not null default false);
insert into private.anbalakay_pickup_config values (true,false);
alter table private.anbalakay_pickup_config enable row level security;
revoke all on private.anbalakay_pickup_config from public,anon,authenticated;
create function private.anba_pickup_test_settled(oid uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from private.anbalakay_pickup_config where allow_sandbox)
 and exists(select 1 from public.anbalakay_checkout_tests where order_id=oid and status='completed')
$$;
revoke all on function private.anba_pickup_test_settled(uuid) from public,anon,authenticated;
create function private.anbalakay_enable_pickup_proof(p_order uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=auth.uid()) then return false;end if;
 update public.anbalakay_orders o set pickup_proof_required=true
  where o.id=p_order and o.status in ('a_confirmer','en_preparation','pret') and o.partner_id is not null
  and exists(select 1 from public.anbalakay_quotes q where q.id=o.quote_id and q.fulfilment='pickup');
 return found;
end $$;
create function private.anba_pickup_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.pickup_proof_required and not new.pickup_proof_required then raise exception 'Protection retrait irréversible';end if;
 if new.pickup_proof_required and new.status='remis' and old.status is distinct from new.status and not exists(
  select 1 from private.anbalakay_pickup_proofs a where a.order_id=old.id and a.partner_id=new.partner_id
  and a.redeemed_at is not null and a.redeemed_by=auth.uid()
 ) then return null;end if;
 return new;
end $$;
revoke all on function private.anba_pickup_guard() from public,anon,authenticated;
create trigger anb_pickup_guard before update on public.anbalakay_orders for each row execute function private.anba_pickup_guard();
create function private.anba_pickup_invalidate() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.partner_id is distinct from new.partner_id or old.pickup_address is distinct from new.pickup_address
  or (old.status='pret' and new.status<>'pret') then
   delete from private.anbalakay_pickup_proofs where order_id=old.id and redeemed_at is null;
 end if;
 return null;
end $$;
revoke all on function private.anba_pickup_invalidate() from public,anon,authenticated;
create trigger anb_pickup_invalidate after update on public.anbalakay_orders for each row execute function private.anba_pickup_invalidate();
create function private.anbalakay_issue_pickup_proof(p_order uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.anbalakay_orders%rowtype; token text; expiry timestamptz; simulation boolean;
begin
 if auth.uid() is null then return null;end if;
 select * into o from public.anbalakay_orders where id=p_order and user_id=auth.uid() for update;
 if not found or not o.pickup_proof_required or o.status<>'pret' or o.pickup_address is null
    or not exists(select 1 from public.anbalakay_partners p where p.id=o.partner_id and p.active)
    or not exists(select 1 from public.anbalakay_quotes q where q.id=o.quote_id and q.fulfilment='pickup') then return null;end if;
 simulation:=o.payment_status<>'paye';
 if simulation and not private.anba_pickup_test_settled(o.id) then return null;end if;
 token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 expiry:=clock_timestamp()+interval '15 minutes';
 insert into private.anbalakay_pickup_proofs(order_id,token_hash,partner_id,expires_at,test_only)
 values(o.id,sha256(convert_to(token,'UTF8')),o.partner_id,expiry,simulation)
 on conflict(order_id) do update set token_hash=excluded.token_hash,partner_id=excluded.partner_id,
  expires_at=excluded.expires_at,test_only=excluded.test_only,redeemed_at=null,redeemed_by=null;
 return jsonb_build_object('proof',token,'expires_at',expiry,'test_only',simulation);
end $$;
create function private.anbalakay_redeem_pickup_proof(p_proof text) returns boolean
language plpgsql security definer set search_path='' as $$
declare o public.anbalakay_orders%rowtype; h bytea; key_order uuid;
begin
 if auth.uid() is null or p_proof is null or p_proof !~ '^[a-f0-9]{64}$' then return false;end if;
 h:=sha256(convert_to(p_proof,'UTF8'));
 select a.order_id into key_order from private.anbalakay_pickup_proofs a where a.token_hash=h;
 if not found then return false;end if;
 select * into o from public.anbalakay_orders where id=key_order for update;
 if not found or not o.pickup_proof_required or o.status<>'pret' or o.pickup_address is null
  or not exists(select 1 from public.anbalakay_quotes q where q.id=o.quote_id and q.fulfilment='pickup')
  or not exists(select 1 from public.anbalakay_partner_members m join public.anbalakay_partners p on p.id=m.partner_id and p.active
                 where m.user_id=auth.uid() and m.partner_id=o.partner_id) then return false;end if;
 update private.anbalakay_pickup_proofs a set redeemed_at=clock_timestamp(),redeemed_by=auth.uid()
 where a.order_id=o.id and a.token_hash=h and a.partner_id=o.partner_id and a.redeemed_at is null and a.expires_at>clock_timestamp()
  and ((not a.test_only and o.payment_status='paye') or (a.test_only and private.anba_pickup_test_settled(o.id)));
 if not found then return false;end if;
 update public.anbalakay_orders set status='remis' where id=o.id;
 if not found then raise exception 'Remise non enregistrée';end if;
 return true;
end $$;
create function public.anbalakay_enable_pickup_proof(p_order uuid) returns boolean language sql security invoker set search_path='' as $$select private.anbalakay_enable_pickup_proof(p_order)$$;
create function public.anbalakay_issue_pickup_proof(p_order uuid) returns jsonb language sql security invoker set search_path='' as $$select private.anbalakay_issue_pickup_proof(p_order)$$;
create function public.anbalakay_redeem_pickup_proof(p_proof text) returns boolean language sql security invoker set search_path='' as $$select private.anbalakay_redeem_pickup_proof(p_proof)$$;
revoke all on function private.anbalakay_enable_pickup_proof(uuid),private.anbalakay_issue_pickup_proof(uuid),private.anbalakay_redeem_pickup_proof(text),
 public.anbalakay_enable_pickup_proof(uuid),public.anbalakay_issue_pickup_proof(uuid),public.anbalakay_redeem_pickup_proof(text) from public,anon;
grant execute on function private.anbalakay_enable_pickup_proof(uuid),private.anbalakay_issue_pickup_proof(uuid),private.anbalakay_redeem_pickup_proof(text),
 public.anbalakay_enable_pickup_proof(uuid),public.anbalakay_issue_pickup_proof(uuid),public.anbalakay_redeem_pickup_proof(text) to authenticated;
-- Buyer map: only the authenticated order owner, and only the assigned public pickup point.
create function private.anbalakay_pickup_map(p_order uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('lat',g.latitude,'lon',g.longitude,'name',g.name)
 from public.anbalakay_orders o join public.anbalakay_quotes q on q.id=o.quote_id and q.fulfilment='pickup'
 join public.anbalakay_pickup_places g on g.partner_id=o.partner_id and g.visible
 join public.anbalakay_partners p on p.id=o.partner_id and p.active
 where o.id=p_order and o.user_id=auth.uid() and o.status<>'annule'
 and o.pickup_address is not null and lower(btrim(o.pickup_address))=lower(btrim(g.address))
 and g.latitude between -90 and 90 and g.longitude between -180 and 180
$$;
create function public.anbalakay_pickup_map(p_order uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select private.anbalakay_pickup_map(p_order) $$;
revoke all on function private.anbalakay_pickup_map(uuid),public.anbalakay_pickup_map(uuid) from public,anon;
grant execute on function private.anbalakay_pickup_map(uuid),public.anbalakay_pickup_map(uuid) to authenticated;
notify pgrst,'reload schema';
