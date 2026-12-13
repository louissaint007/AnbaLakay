-- À vérifier sur un projet de test après supabase-secteurs.sql.
begin;
create table public.anbalakay_services (
 slug text primary key check (slug ~ '^[a-z][a-z0-9-]{1,39}$'),
 label text not null check (char_length(trim(label)) between 2 and 80),
 active boolean not null default false,
 sort_order smallint not null default 100 check (sort_order between 0 and 999),
 check (slug not in ('nourriture','patisserie') or not active),
 check (slug <> 'impression' or active)
);
insert into public.anbalakay_services(slug,label,active,sort_order) values
 ('impression','Impression',true,0),('nourriture','Nourriture',false,100),('patisserie','Pâtisserie',false,101);
alter table public.anbalakay_services enable row level security;
revoke all on public.anbalakay_services from public,anon,authenticated;
grant select on public.anbalakay_services to anon,authenticated;
grant insert (slug,label,active,sort_order),update(label,active,sort_order) on public.anbalakay_services to authenticated;
create policy anb_active_services on public.anbalakay_services for select to anon,authenticated using(active);
create policy anb_admin_services on public.anbalakay_services for select to authenticated
 using(exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())));
create policy anb_admin_create_service on public.anbalakay_services for insert to authenticated
 with check(exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())));
create policy anb_admin_edit_service on public.anbalakay_services for update to authenticated
 using(exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())))
 with check(exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())));
alter table public.anbalakay_products drop constraint anbalakay_products_service_type_check,
 add constraint anbalakay_products_service_type_fk foreign key(service_type) references public.anbalakay_services(slug);
alter table public.anbalakay_submissions drop constraint anbalakay_submissions_service_type_check,
 add constraint anbalakay_submissions_service_type_fk foreign key(service_type) references public.anbalakay_services(slug);
create function private.anbalakay_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.anbalakay_admins where user_id=auth.uid())
$$;
revoke execute on function private.anbalakay_is_admin() from public;
grant execute on function private.anbalakay_is_admin() to anon,authenticated;
create policy anb_product_sector_visibility on public.anbalakay_products as restrictive for select to anon,authenticated
 using(exists(select 1 from public.anbalakay_services s where s.slug=service_type and s.active)
 or (select private.anbalakay_is_admin()));
create policy anb_partner_submission_active_sector on public.anbalakay_submissions as restrictive for insert to authenticated
 with check(exists(select 1 from public.anbalakay_services s where s.slug=service_type and s.active));
create function private.anbalakay_quote_guard_sector() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.anbalakay_products p join public.anbalakay_services s on s.slug=p.service_type and s.active
 where p.id=new.product_id and p.is_published and not p.is_example) then
  raise exception 'Offre indisponible';
 end if;
 return new;
end $$;
revoke execute on function private.anbalakay_quote_guard_sector() from public,anon,authenticated;
create trigger anb_check_quote_sector before insert on public.anbalakay_quotes
 for each row execute function private.anbalakay_quote_guard_sector();
commit;
