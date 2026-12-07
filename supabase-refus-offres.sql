create function private.anbalakay_refuse_offer(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false; end if;
 update public.anbalakay_submissions set status='refuse' where id=p_id and status='en_attente';
 return found;
end $$;
revoke all on function private.anbalakay_refuse_offer(uuid) from public,anon;
grant execute on function private.anbalakay_refuse_offer(uuid) to authenticated;
create function public.anbalakay_refuse_offer(p_id uuid) returns boolean language sql security invoker set search_path='' as $$ select private.anbalakay_refuse_offer(p_id) $$;
revoke all on function public.anbalakay_refuse_offer(uuid) from public,anon;
grant execute on function public.anbalakay_refuse_offer(uuid) to authenticated;
