-- Suivi de livraison séparé de la commande ; aucun réseau de livreurs ouvert.
create table public.anbalakay_deliveries (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.anbalakay_orders(id) on delete cascade,
 destination text not null check(char_length(destination) between 3 and 240),
 instructions text not null default '' check(char_length(instructions)<=1000),
 status text not null default 'a_planifier' check(status in ('a_planifier','planifiee','en_route','remise','annulee')),
 created_at timestamptz not null default now()
);
alter table public.anbalakay_deliveries enable row level security;
revoke all on public.anbalakay_deliveries from public,anon,authenticated;
grant select on public.anbalakay_deliveries to authenticated;
create policy "delivery visible to owner and admin" on public.anbalakay_deliveries for select to authenticated using (
 exists(select 1 from public.anbalakay_orders o where o.id=order_id and o.user_id=(select auth.uid())) or exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid()))
);
create function private.anbalakay_save_delivery(p_order uuid,p_destination text,p_instructions text,p_status text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false; end if;
 if length(trim(p_destination)) not between 3 and 240 or length(coalesce(p_instructions,''))>1000 or p_status not in ('a_planifier','planifiee','en_route','remise','annulee') then return false; end if;
 if not exists(select 1 from public.anbalakay_orders where id=p_order) then return false; end if;
 insert into public.anbalakay_deliveries(order_id,destination,instructions,status) values(p_order,trim(p_destination),coalesce(p_instructions,''),p_status)
 on conflict(order_id) do update set destination=excluded.destination,instructions=excluded.instructions,status=excluded.status;
 return true;
end $$;
revoke all on function private.anbalakay_save_delivery(uuid,text,text,text) from public,anon;
grant execute on function private.anbalakay_save_delivery(uuid,text,text,text) to authenticated;
create function public.anbalakay_save_delivery(p_order uuid,p_destination text,p_instructions text,p_status text) returns boolean language sql security invoker set search_path='' as $$ select private.anbalakay_save_delivery(p_order,p_destination,p_instructions,p_status) $$;
revoke all on function public.anbalakay_save_delivery(uuid,text,text,text) from public,anon;
grant execute on function public.anbalakay_save_delivery(uuid,text,text,text) to authenticated;
