-- L'administrateur peut choisir l'entreprise après avoir confirmé sa disponibilité.
create function private.anbalakay_assign_order(p_order uuid,p_partner uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false; end if;
 if p_partner is not null and not exists(select 1 from public.anbalakay_partners where id=p_partner and active) then return false; end if;
 update public.anbalakay_orders set partner_id=p_partner where id=p_order and status in ('a_confirmer','en_preparation');
 return found;
end $$;
revoke all on function private.anbalakay_assign_order(uuid,uuid) from public,anon;
grant execute on function private.anbalakay_assign_order(uuid,uuid) to authenticated;
create function public.anbalakay_assign_order(p_order uuid,p_partner uuid) returns boolean language sql security invoker set search_path='' as $$ select private.anbalakay_assign_order(p_order,p_partner) $$;
revoke all on function public.anbalakay_assign_order(uuid,uuid) from public,anon;
grant execute on function public.anbalakay_assign_order(uuid,uuid) to authenticated;
