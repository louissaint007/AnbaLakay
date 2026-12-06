-- Anbalakay: catalogue public, sans données clients ni paiements.
-- À appliquer uniquement au projet Supabase prévu après inspection de son schéma.
begin;
create table public.anbalakay_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  category text not null check (category in ('À porter', 'À offrir', 'À afficher')),
  price_htg numeric(12,2) check (price_htg >= 0),
  artwork text not null check (artwork in ('shirt', 'cap', 'mug', 'cup', 'frame')),
  badge text not null default 'À PERSONNALISER',
  display_order integer not null default 0,
  is_published boolean not null default false,
  is_example boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.anbalakay_products enable row level security;
revoke all on public.anbalakay_products from anon, authenticated;
grant select (id, name, category, price_htg, artwork, badge, display_order, is_published, is_example) on public.anbalakay_products to anon, authenticated;
create policy "Published products are public" on public.anbalakay_products for select to anon, authenticated using (is_published = true);
insert into public.anbalakay_products (name,category,price_htg,artwork,badge,display_order,is_published,is_example) values
('T-shirt personnalisé','À porter',1050,'shirt','À PERSONNALISER',1,true,true),
('Casquette personnalisée','À porter',850,'cap','VOTRE STYLE',2,true,true),
('Tasse personnalisée','À offrir',650,'mug','À OFFRIR',3,true,true),
('Gobelet personnalisé','À offrir',750,'cup','À PERSONNALISER',4,true,true),
('Tableau PVC','À afficher',1500,'frame','VOS SOUVENIRS',5,true,true);
commit;
