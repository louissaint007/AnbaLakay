begin;
create function private.anbalakay_a4_no_legacy_quote() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.product_id='29af911d-cc63-4dbe-a09a-83c98e62e88d'::uuid and not new.is_direct_a4
  and exists(select 1 from private.anbalakay_a4_configuration c where c.singleton and c.enabled)
 then raise exception 'Passez par la commande directe pour cette impression.'; end if;
 return new;
end;
$$;
revoke all on function private.anbalakay_a4_no_legacy_quote() from public,anon,authenticated;
create trigger anbalakay_a4_no_legacy_quote before insert on public.anbalakay_quotes
for each row execute function private.anbalakay_a4_no_legacy_quote();
commit;
