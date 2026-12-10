-- Nouveaux secteurs sans modifier les catégories historiques des produits d'impression.
alter table public.anbalakay_products add column service_type text not null default 'impression' check(service_type in ('impression','nourriture','patisserie')),
 add column customization_type text not null default 'none' check(customization_type in ('none','text','image')),
 add column lead_time text not null default '' check(char_length(lead_time)<=160);
update public.anbalakay_products set customization_type=case when artwork='cup' then 'image' else 'text' end;
alter table public.anbalakay_products add constraint anbalakay_product_customization_by_service check((service_type<>'nourriture' or customization_type='none') and (service_type<>'patisserie' or customization_type in ('none','text')));
alter table public.anbalakay_products add constraint anbalakay_food_media_required check(service_type='impression' or media_path is not null);
grant select(service_type,customization_type,lead_time) on public.anbalakay_products to anon,authenticated;
alter table public.anbalakay_submissions add column service_type text not null default 'impression' check(service_type in ('impression','nourriture','patisserie')),
 add column customization_type text not null default 'none' check(customization_type in ('none','text','image')),
 add column lead_time text not null default '' check(char_length(lead_time)<=160);
alter table public.anbalakay_submissions add constraint anbalakay_submission_customization_by_service check((service_type<>'nourriture' or customization_type='none') and (service_type<>'patisserie' or customization_type in ('none','text')));
alter table public.anbalakay_submissions add constraint anbalakay_submission_food_media_required check(service_type='impression' or media_path is not null);
grant insert(service_type,customization_type,lead_time) on public.anbalakay_submissions to authenticated;
create or replace function private.anbalakay_approve_offer(p_id uuid,p_retail numeric) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.anbalakay_submissions%rowtype;
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false; end if;
 if p_retail is null or p_retail<=0 or p_retail>9999999999.99 or p_retail<>round(p_retail,2) then return false; end if;
 select * into s from public.anbalakay_submissions where id=p_id and status='en_attente' for update;if not found then return false;end if;
 insert into public.anbalakay_products(name,category,artwork,description,price_htg,min_quantity,media_path,media_type,partner_id,is_published,is_example,service_type,customization_type,lead_time)
 values(s.name,s.category,s.artwork,s.description,p_retail,s.min_quantity,s.media_path,s.media_type,s.partner_id,true,false,s.service_type,s.customization_type,s.lead_time);
 update public.anbalakay_submissions set status='approuve' where id=p_id;return true;
end $$;
create or replace function private.anbalakay_approve_submission(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.anbalakay_submissions%rowtype;
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false; end if;
 select * into s from public.anbalakay_submissions where id=p_id and status='en_attente' for update;if not found then return false;end if;
 insert into public.anbalakay_products(name,category,artwork,description,price_htg,min_quantity,media_path,media_type,partner_id,is_published,is_example,service_type,customization_type,lead_time)
 values(s.name,s.category,s.artwork,s.description,s.price_htg,s.min_quantity,s.media_path,s.media_type,s.partner_id,true,false,s.service_type,s.customization_type,s.lead_time);
 update public.anbalakay_submissions set status='approuve' where id=p_id;return true;
end $$;
