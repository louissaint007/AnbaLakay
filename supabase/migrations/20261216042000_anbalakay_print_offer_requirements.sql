begin;
create or replace function private.anbalakay_valid_print_spec(s jsonb)
returns boolean language sql immutable set search_path='' as $$
  select case when jsonb_typeof(s)='object'
    and jsonb_typeof(s->'width')='number' and jsonb_typeof(s->'height')='number' then
    coalesce(s->'v'='1'::jsonb
    and s->>'mode' in ('full','custom')
    and jsonb_typeof(s->'side')='string' and length(s->>'side')<=60
    and (s->>'mode'='full' or length(trim(s->>'side'))>0)
    and jsonb_typeof(s->'notes')='string' and length(s->>'notes')<=500
    and s->>'format' in ('all','png','jpeg')
    and (s->>'width')::numeric between 0.1 and 500
    and (s->>'height')::numeric between 0.1 and 500
    and greatest((s->>'width')::numeric,(s->>'height')::numeric)
      <=10*least((s->>'width')::numeric,(s->>'height')::numeric)
    and octet_length(s::text)<=3000,false)
  else false end
$$;
revoke all on function private.anbalakay_valid_print_spec(jsonb) from public;
grant execute on function private.anbalakay_valid_print_spec(jsonb) to authenticated;
alter table public.anbalakay_submissions add column print_spec jsonb
  check(print_spec is null or (service_type='impression' and customization_type='image' and private.anbalakay_valid_print_spec(print_spec)));
alter table public.anbalakay_products add column print_spec jsonb
  check(print_spec is null or (service_type='impression' and customization_type='image' and private.anbalakay_valid_print_spec(print_spec)));
grant select(print_spec) on public.anbalakay_products to anon, authenticated;
grant select(print_spec), insert(print_spec) on public.anbalakay_submissions to authenticated;
alter table public.anbalakay_quotes add column print_spec_snapshot jsonb;
create or replace function private.anbalakay_capture_print_spec()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
   select p.print_spec into new.print_spec_snapshot from public.anbalakay_products p
   where p.id=new.product_id and p.is_published=true and p.is_example=false;
 else
   new.print_spec_snapshot := old.print_spec_snapshot;
 end if;
 return new;
end $$;
revoke all on function private.anbalakay_capture_print_spec() from public, anon, authenticated;
create trigger anbalakay_capture_print_spec before insert or update on public.anbalakay_quotes
for each row execute function private.anbalakay_capture_print_spec();
create or replace function private.anbalakay_approve_offer(p_id uuid,p_retail numeric) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.anbalakay_submissions%rowtype;
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false; end if;
 if p_retail is null or p_retail<=0 or p_retail>9999999999.99 or p_retail<>round(p_retail,2) then return false; end if;
 select * into s from public.anbalakay_submissions where id=p_id and status='en_attente' for update;if not found then return false;end if;
 insert into public.anbalakay_products(name,category,artwork,description,price_htg,min_quantity,media_path,media_type,partner_id,is_published,is_example,service_type,customization_type,lead_time,print_spec)
 values(s.name,s.category,s.artwork,s.description,p_retail,s.min_quantity,s.media_path,s.media_type,s.partner_id,true,false,s.service_type,s.customization_type,s.lead_time,s.print_spec);
 update public.anbalakay_submissions set status='approuve' where id=p_id;return true;
end $$;

-- Conserve les règles d’accès au fichier et le flux existant des gobelets.
CREATE OR REPLACE FUNCTION private.anbalakay_submit_artwork_quote(p_product uuid, p_quantity integer, p_zone text, p_details text, p_name text, p_phone text, p_path text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=(select auth.uid());qid uuid;
begin
 if uid is null or p_path is null or (storage.foldername(p_path))[1]<>uid::text or not exists(select 1 from storage.objects where bucket_id='anbalakay-quote-artwork' and name=p_path) then raise exception 'Visuel indisponible'; end if;
 if not exists(select 1 from public.anbalakay_products p where p.id=p_product and p.is_published=true and p.is_example=false and p_quantity>=p.min_quantity and (p.artwork='cup' or (p.print_spec is not null and p.service_type='impression' and p.customization_type='image') or (p.id='29af911d-cc63-4dbe-a09a-83c98e62e88d'::uuid and p.service_type='impression' and p.customization_type='none'))) then raise exception 'Produit indisponible'; end if;
 insert into public.anbalakay_quotes(user_id,product_id,quantity,zone,details,customer_name,customer_phone) values(uid,p_product,p_quantity,trim(p_zone),trim(p_details),trim(p_name),trim(p_phone)) returning id into qid;
 insert into public.anbalakay_quote_artworks(quote_id,user_id,storage_path) values(qid,uid,p_path);
 return qid;
end $function$;

commit;