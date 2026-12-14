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
 if not exists(select 1 from public.anbalakay_products p where p.id=p_product and p.is_published=true and p.is_example=false and p_quantity>=p.min_quantity and (p.artwork='cup' or (p.id='29af911d-cc63-4dbe-a09a-83c98e62e88d'::uuid and p.service_type='impression' and p.customization_type='none'))) then raise exception 'Produit indisponible'; end if;
 insert into public.anbalakay_quotes(user_id,product_id,quantity,zone,details,customer_name,customer_phone) values(uid,p_product,p_quantity,trim(p_zone),trim(p_details),trim(p_name),trim(p_phone)) returning id into qid;
 insert into public.anbalakay_quote_artworks(quote_id,user_id,storage_path) values(qid,uid,p_path);
 return qid;
end $function$;
