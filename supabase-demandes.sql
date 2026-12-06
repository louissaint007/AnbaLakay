-- Migration appliquée au projet AnbaLakay : rattachement produit et demandes.
alter table public.anbalakay_products add column partner_id uuid references public.anbalakay_partners(id) on delete set null, add column description text not null default '', add column min_quantity integer not null default 1 check (min_quantity between 1 and 100000);
grant select (description,min_quantity) on public.anbalakay_products to anon, authenticated;
create table public.anbalakay_quotes (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, product_id uuid not null references public.anbalakay_products(id), quantity integer not null check(quantity between 1 and 100000), zone text not null check(char_length(zone) between 2 and 160), details text not null check(char_length(details) between 3 and 2000), status text not null default 'nouveau' check(status in ('nouveau','en_etude','devis_envoye','accepte','annule')), quoted_price numeric(12,2) check(quoted_price>0), created_at timestamptz not null default now());
alter table public.anbalakay_quotes enable row level security;
revoke all on public.anbalakay_quotes from anon,authenticated;
grant select on public.anbalakay_quotes to authenticated;
grant insert (user_id,product_id,quantity,zone,details) on public.anbalakay_quotes to authenticated;
grant update (status,quoted_price) on public.anbalakay_quotes to authenticated;
create policy "client reads own requests" on public.anbalakay_quotes for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())));
create policy "client submits request" on public.anbalakay_quotes for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.anbalakay_products p where p.id=product_id and p.is_published=true and p.is_example=false and quantity>=p.min_quantity));
create policy "admins update requests" on public.anbalakay_quotes for update to authenticated using(exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid()))) with check(exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())));
create function private.accept_anbalakay_quote(quote_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$ begin if (select auth.uid()) is null then return false; end if; update public.anbalakay_quotes set status='accepte' where id=quote_id and user_id=(select auth.uid()) and status='devis_envoye' and quoted_price > 0; return found; end $$;
revoke all on function private.accept_anbalakay_quote(uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.accept_anbalakay_quote(uuid) to authenticated;
create function public.accept_anbalakay_quote(quote_id uuid) returns boolean language sql security invoker set search_path = '' as $$ select private.accept_anbalakay_quote(quote_id) $$;
revoke all on function public.accept_anbalakay_quote(uuid) from public,anon;
grant execute on function public.accept_anbalakay_quote(uuid) to authenticated;
