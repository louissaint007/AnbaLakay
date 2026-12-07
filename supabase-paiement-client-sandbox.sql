-- Réservations sandbox : aucun résultat de test ne règle une commande réelle.
create table public.anbalakay_checkout_tests (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.anbalakay_orders(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 reference text not null unique,
 amount_htg numeric(12,2) not null check(amount_htg>0),
 transaction_id text unique,
 status text not null default 'creating' check(status in ('creating','processing','completed','failed','unknown')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.anbalakay_checkout_tests enable row level security;
revoke all on public.anbalakay_checkout_tests from public,anon,authenticated;
grant select on public.anbalakay_checkout_tests to authenticated;
grant select,insert,update on public.anbalakay_checkout_tests to service_role;
create policy "checkout sandbox owner and admins" on public.anbalakay_checkout_tests for select to authenticated using (user_id=(select auth.uid()) or exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())));
