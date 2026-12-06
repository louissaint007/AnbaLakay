-- Gestion des partenaires et des produits : seules les personnes inscrites dans
-- anbalakay_admins peuvent lire ou modifier les données de gestion.
create table public.anbalakay_partners (id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 2 and 120), contact text, zone text not null, services text, active boolean not null default false, created_at timestamptz not null default now());
alter table public.anbalakay_partners enable row level security;
revoke all on public.anbalakay_partners from anon, authenticated;
grant select,insert,update on public.anbalakay_partners to authenticated;
create policy "admins manage partners" on public.anbalakay_partners for all to authenticated using (exists (select 1 from public.anbalakay_admins a where a.user_id=(select auth.uid()))) with check (exists (select 1 from public.anbalakay_admins a where a.user_id=(select auth.uid())));
grant select,insert,update on public.anbalakay_products to authenticated;
create policy "admins view products" on public.anbalakay_products for select to authenticated using (exists (select 1 from public.anbalakay_admins a where a.user_id=(select auth.uid())));
create policy "admins insert products" on public.anbalakay_products for insert to authenticated with check (exists (select 1 from public.anbalakay_admins a where a.user_id=(select auth.uid())));
create policy "admins update products" on public.anbalakay_products for update to authenticated using (exists (select 1 from public.anbalakay_admins a where a.user_id=(select auth.uid()))) with check (exists (select 1 from public.anbalakay_admins a where a.user_id=(select auth.uid())));
