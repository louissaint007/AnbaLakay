-- Appliquer après supabase-commandes-mvp.sql, sur le projet de test d’abord.
begin;
alter table public.anbalakay_orders
  add column pickup_address text check (pickup_address is null or char_length(btrim(pickup_address)) between 5 and 240);

create function private.anbalakay_save_pickup(p_order uuid,p_address text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not private.anbalakay_is_admin() or coalesce(char_length(btrim(p_address)),0) not between 5 and 240 then return false; end if;
 update public.anbalakay_orders o set pickup_address=btrim(p_address)
 where o.id=p_order and o.accepted_fulfilment='pickup'
   and o.status in ('a_confirmer','en_preparation','pret')
   and exists(select 1 from public.anbalakay_partners p where p.id=o.partner_id and p.active);
 return found;
end $$;
revoke all on function private.anbalakay_save_pickup(uuid,text) from public,anon;
grant execute on function private.anbalakay_save_pickup(uuid,text) to authenticated;
create function public.anbalakay_save_pickup(p_order uuid,p_address text) returns boolean
language sql security invoker set search_path='' as $$
 select private.anbalakay_save_pickup(p_order,p_address)
$$;
revoke all on function public.anbalakay_save_pickup(uuid,text) from public,anon;
grant execute on function public.anbalakay_save_pickup(uuid,text) to authenticated;

create function private.anbalakay_reset_pickup_address() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.partner_id is distinct from new.partner_id then new.pickup_address:=null; end if;
 return new;
end $$;
create trigger anb_reset_pickup_address before update of partner_id on public.anbalakay_orders
 for each row execute function private.anbalakay_reset_pickup_address();

create or replace function private.anbalakay_order_status(p_id uuid,p_status text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not private.anbalakay_is_admin() then return false; end if;
 if p_status not in ('a_confirmer','en_preparation','pret','remis','annule') then return false; end if;
 update public.anbalakay_orders o set status=p_status
 where o.id=p_id and (
   o.accepted_fulfilment is distinct from 'pickup' or o.status=p_status or
   (p_status='annule' and o.status in ('a_confirmer','en_preparation','pret')) or
   (o.status='a_confirmer' and p_status='en_preparation' and
      exists(select 1 from public.anbalakay_partners p where p.id=o.partner_id and p.active)) or
   (o.status='en_preparation' and p_status='pret' and o.pickup_address is not null and
      exists(select 1 from public.anbalakay_partners p where p.id=o.partner_id and p.active)) or
   (o.status='pret' and p_status='remis' and o.pickup_address is not null)
 );
 return found;
end $$;
commit;
