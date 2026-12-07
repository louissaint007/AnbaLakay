-- La proposition du partenaire reste distincte du prix affiché au client.
create function private.anbalakay_approve_offer(p_id uuid,p_retail numeric) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.anbalakay_submissions%rowtype;
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false; end if;
 if p_retail is null or p_retail<=0 or p_retail>9999999999.99 or p_retail<>round(p_retail,2) then return false; end if;
 select * into s from public.anbalakay_submissions where id=p_id and status='en_attente' for update;
 if not found then return false; end if;
 insert into public.anbalakay_products(name,category,artwork,description,price_htg,min_quantity,media_path,media_type,partner_id,is_published,is_example)
 values(s.name,s.category,s.artwork,s.description,p_retail,s.min_quantity,s.media_path,s.media_type,s.partner_id,true,false);
 update public.anbalakay_submissions set status='approuve' where id=p_id;
 return true;
end $$;
revoke all on function private.anbalakay_approve_offer(uuid,numeric) from public,anon;
grant execute on function private.anbalakay_approve_offer(uuid,numeric) to authenticated;
create function public.anbalakay_approve_offer(p_id uuid,p_retail numeric) returns boolean language sql security invoker set search_path='' as $$ select private.anbalakay_approve_offer(p_id,p_retail) $$;
revoke all on function public.anbalakay_approve_offer(uuid,numeric) from public,anon;
grant execute on function public.anbalakay_approve_offer(uuid,numeric) to authenticated;
