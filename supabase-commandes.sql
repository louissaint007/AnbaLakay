-- Suivi manuel : aucune commande n'est considérée payée automatiquement.
create table public.anbalakay_orders (
 id uuid primary key default gen_random_uuid(),
 quote_id uuid not null unique references public.anbalakay_quotes(id),
 user_id uuid not null references auth.users(id),
 partner_id uuid references public.anbalakay_partners(id),
 product_name text not null,
 quantity integer not null check(quantity>0),
 details text not null,
 zone text not null,
 amount_htg numeric(12,2) not null check(amount_htg>0),
 status text not null default 'a_confirmer' check(status in ('a_confirmer','en_preparation','pret','remis','annule')),
 payment_status text not null default 'non_paye' check(payment_status in ('non_paye','paye')),
 created_at timestamptz not null default now()
);
alter table public.anbalakay_orders enable row level security;
revoke all on public.anbalakay_orders from public, anon, authenticated;
grant select on public.anbalakay_orders to authenticated;
create policy "orders visible to owner admin or assigned partner" on public.anbalakay_orders for select to authenticated using (
 user_id=(select auth.uid()) or exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid()))
);
create function private.anbalakay_partner_orders() returns table(id uuid,product_name text,quantity integer,details text,zone text,status text,created_at timestamptz) language sql security definer stable set search_path='' as $$
 select o.id,o.product_name,o.quantity,o.details,o.zone,o.status,o.created_at from public.anbalakay_orders o join public.anbalakay_partner_members m on m.partner_id=o.partner_id where m.user_id=(select auth.uid()) order by o.created_at desc limit 100
$$;
revoke all on function private.anbalakay_partner_orders() from public,anon;
grant execute on function private.anbalakay_partner_orders() to authenticated;
create function public.anbalakay_partner_orders() returns table(id uuid,product_name text,quantity integer,details text,zone text,status text,created_at timestamptz) language sql security invoker stable set search_path='' as $$ select * from private.anbalakay_partner_orders() $$;
revoke all on function public.anbalakay_partner_orders() from public,anon;
grant execute on function public.anbalakay_partner_orders() to authenticated;
create or replace function private.accept_anbalakay_quote(quote_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare q public.anbalakay_quotes%rowtype; partner uuid; product_name text;
begin
 if (select auth.uid()) is null then return false; end if;
 select * into q from public.anbalakay_quotes where id=quote_id and user_id=(select auth.uid()) and status='devis_envoye' and quoted_price>0 for update;
 if not found then return false; end if;
 select p.partner_id,p.name into partner,product_name from public.anbalakay_products p where p.id=q.product_id;
 insert into public.anbalakay_orders(quote_id,user_id,partner_id,product_name,quantity,details,zone,amount_htg) values(q.id,q.user_id,partner,product_name,q.quantity,q.details,q.zone,q.quoted_price);
 update public.anbalakay_quotes set status='accepte' where id=q.id;
 return true;
end $$;
create function private.anbalakay_order_status(p_id uuid,p_status text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false; end if;
 if p_status not in ('a_confirmer','en_preparation','pret','remis','annule') then return false; end if;
 update public.anbalakay_orders set status=p_status where id=p_id;
 return found;
end $$;
revoke all on function private.anbalakay_order_status(uuid,text) from public,anon;
grant execute on function private.anbalakay_order_status(uuid,text) to authenticated;
create function public.anbalakay_order_status(p_id uuid,p_status text) returns boolean language sql security invoker set search_path='' as $$ select private.anbalakay_order_status(p_id,p_status) $$;
revoke all on function public.anbalakay_order_status(uuid,text) from public,anon;
grant execute on function public.anbalakay_order_status(uuid,text) to authenticated;
create function private.anbalakay_lock_accepted_quote() returns trigger language plpgsql set search_path='' as $$
begin
 if old.status='accepte' and (new.status is distinct from old.status or new.quoted_price is distinct from old.quoted_price) then
  raise exception 'Un devis accepté ne peut plus être modifié';
 end if;
 return new;
end $$;
create trigger anbalakay_lock_accepted_quote before update on public.anbalakay_quotes for each row execute function private.anbalakay_lock_accepted_quote();
