begin;
create table private.anbalakay_partner_moncash(
 partner_id uuid primary key references public.anbalakay_partners(id),
 phone_e164 text not null check(phone_e164 ~ '^\+509[0-9]{8}$'),
 revision bigint not null default 1 check(revision>0),
 changed_at timestamptz not null default now(),
 verified_at timestamptz
);
create table private.anbalakay_supplier_terms(
 order_id uuid primary key references public.anbalakay_orders(id),
 partner_id uuid not null references public.anbalakay_partners(id),
 supplier_minor bigint not null check(supplier_minor>0)
);
create table private.anbalakay_supplier_payouts(
 order_id uuid primary key references public.anbalakay_orders(id),
 partner_id uuid not null references public.anbalakay_partners(id),
 gross_minor bigint not null check(gross_minor>0),
 supplier_minor bigint check(supplier_minor>0 and supplier_minor<=gross_minor),
 recipient_phone text check(recipient_phone ~ '^\+509[0-9]{8}$'),
 recipient_version bigint check(recipient_version>0),
 source_transaction_id text not null unique check(length(source_transaction_id)>0),
 provider_fee_minor bigint check(provider_fee_minor>=0 and provider_fee_minor<=gross_minor),
 payout_fee_minor bigint check(payout_fee_minor>=0),
 status text not null check(status in ('needs_review','ready_for_review')),
 created_at timestamptz not null default now(),
 check((recipient_phone is null)=(recipient_version is null)),
 check(status<>'ready_for_review' or (supplier_minor is not null and recipient_phone is not null))
);
alter table private.anbalakay_partner_moncash enable row level security;
alter table private.anbalakay_supplier_terms enable row level security;
alter table private.anbalakay_supplier_payouts enable row level security;
revoke all on private.anbalakay_partner_moncash,private.anbalakay_supplier_terms,private.anbalakay_supplier_payouts from public,anon,authenticated,service_role;

create function private.anbalakay_supplier_payout_setting(p_phone text,p_write boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare sid uuid; s private.anbalakay_partner_moncash%rowtype; n text;
begin
 select m.partner_id into sid from public.anbalakay_partner_members m join public.anbalakay_partners p on p.id=m.partner_id and p.active where m.user_id=auth.uid();
 if sid is null then raise exception 'Compte partenaire requis.' using errcode='42501'; end if;
 if p_write then
  n:=regexp_replace(btrim(coalesce(p_phone,'')),'[ .()-]','','g');
  if n ~ '^[0-9]{8}$' then n:='+509'||n; end if;
  if n !~ '^\+509[0-9]{8}$' then raise exception 'Numéro MonCash invalide.' using errcode='22023'; end if;
  insert into private.anbalakay_partner_moncash(partner_id,phone_e164) values(sid,n)
  on conflict(partner_id) do update set phone_e164=excluded.phone_e164,revision=anbalakay_partner_moncash.revision+1,changed_at=now(),verified_at=null
  where anbalakay_partner_moncash.phone_e164<>excluded.phone_e164;
 end if;
 select * into s from private.anbalakay_partner_moncash x where x.partner_id=sid;
 return jsonb_build_object('configured',s.phone_e164 is not null,'last4',right(s.phone_e164,4),'verified',s.verified_at is not null);
end; $$;
create function public.anbalakay_supplier_payout_setting(p_phone text default null,p_write boolean default false) returns jsonb
language sql security invoker set search_path='' as $$ select private.anbalakay_supplier_payout_setting(p_phone,p_write) $$;
revoke all on function private.anbalakay_supplier_payout_setting(text,boolean),public.anbalakay_supplier_payout_setting(text,boolean) from public,anon,authenticated;
grant execute on function private.anbalakay_supplier_payout_setting(text,boolean),public.anbalakay_supplier_payout_setting(text,boolean) to authenticated;

create function private.anbalakay_supplier_verify_moncash(p_partner_id uuid,p_expected_revision bigint,p_verified_phone text) returns boolean
language plpgsql security definer set search_path='' as $$
declare n text;
begin
 if not exists(select 1 from public.anbalakay_admins a where a.user_id=auth.uid()) then raise exception 'Gestion requise.' using errcode='42501'; end if;
 n:=regexp_replace(btrim(coalesce(p_verified_phone,'')),'[ .()-]','','g');
 if n ~ '^[0-9]{8}$' then n:='+509'||n; end if;
 update private.anbalakay_partner_moncash s set verified_at=coalesce(s.verified_at,now())
 where s.partner_id=p_partner_id and s.revision=p_expected_revision and s.phone_e164=n
 and exists(select 1 from public.anbalakay_partners p where p.id=s.partner_id and p.active);
 return found;
end; $$;
create function public.anbalakay_supplier_verify_moncash(p_partner_id uuid,p_expected_revision bigint,p_verified_phone text) returns boolean
language sql security invoker set search_path='' as $$ select private.anbalakay_supplier_verify_moncash(p_partner_id,p_expected_revision,p_verified_phone) $$;
revoke all on function private.anbalakay_supplier_verify_moncash(uuid,bigint,text),public.anbalakay_supplier_verify_moncash(uuid,bigint,text) from public,anon,authenticated;
grant execute on function private.anbalakay_supplier_verify_moncash(uuid,bigint,text),public.anbalakay_supplier_verify_moncash(uuid,bigint,text) to authenticated;

create function private.anbalakay_supplier_set_terms(p_order_id uuid,p_supplier_minor bigint) returns boolean
language plpgsql security definer set search_path='' as $$
declare o public.anbalakay_orders%rowtype;
begin
 if not exists(select 1 from public.anbalakay_admins a where a.user_id=auth.uid()) then raise exception 'Gestion requise.' using errcode='42501'; end if;
 select * into o from public.anbalakay_orders where id=p_order_id for update;
 if not found or not o.is_direct_a4 or o.partner_id is null or o.payment_status='paye' or o.status='annule'
  or p_supplier_minor is null or p_supplier_minor<=0 or p_supplier_minor>o.amount_htg*100
  or exists(select 1 from private.anbalakay_supplier_payouts where order_id=p_order_id) then
   raise exception 'Montant fournisseur non modifiable.' using errcode='22023';
 end if;
 insert into private.anbalakay_supplier_terms(order_id,partner_id,supplier_minor) values(o.id,o.partner_id,p_supplier_minor)
 on conflict(order_id) do update set partner_id=excluded.partner_id,supplier_minor=excluded.supplier_minor;
 return true;
end; $$;
create function public.anbalakay_supplier_set_terms(p_order_id uuid,p_supplier_minor bigint) returns boolean
language sql security invoker set search_path='' as $$ select private.anbalakay_supplier_set_terms(p_order_id,p_supplier_minor) $$;
revoke all on function private.anbalakay_supplier_set_terms(uuid,bigint),public.anbalakay_supplier_set_terms(uuid,bigint) from public,anon,authenticated;
grant execute on function private.anbalakay_supplier_set_terms(uuid,bigint),public.anbalakay_supplier_set_terms(uuid,bigint) to authenticated;

create function private.anbalakay_queue_supplier_payout(p_order_id uuid) returns void
language sql security definer set search_path='' as $$
 insert into private.anbalakay_supplier_payouts(order_id,partner_id,gross_minor,supplier_minor,recipient_phone,recipient_version,source_transaction_id,status)
 select o.id,d.shop,(o.amount_htg*100)::bigint,t.supplier_minor,r.phone_e164,r.revision,w.transaction_id,
  case when t.supplier_minor is null or r.phone_e164 is null then 'needs_review' else 'ready_for_review' end
 from private.anbalakay_a4_orders d join public.anbalakay_orders o on o.id=d.order_id and o.partner_id=d.shop and o.user_id=d.buyer
 join public.anbalakay_wallet_live_pilot w on w.order_id=o.id and w.owner_id=d.buyer and w.state='completed' and nullif(w.transaction_id,'') is not null
 left join private.anbalakay_supplier_terms t on t.order_id=o.id and t.partner_id=d.shop and t.supplier_minor<=o.amount_htg*100
 left join private.anbalakay_partner_moncash r on r.partner_id=d.shop and r.verified_at is not null
 where d.order_id=p_order_id and d.phase='ready_to_pay' and o.is_direct_a4 and o.payment_status='paye'
  and o.status<>'annule' and o.amount_htg>0
 on conflict do nothing;
$$;
create function private.anbalakay_supplier_payout_after() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_schema='private' then
  perform private.anbalakay_queue_supplier_payout(new.order_id);
 else
  perform private.anbalakay_queue_supplier_payout(new.id);
 end if;
 return new;
end; $$;
revoke all on function private.anbalakay_queue_supplier_payout(uuid),private.anbalakay_supplier_payout_after() from public,anon,authenticated,service_role;
create trigger anbalakay_supplier_payout_after_accept after update of phase on private.anbalakay_a4_orders
 for each row when (new.phase='ready_to_pay' and old.phase is distinct from new.phase) execute function private.anbalakay_supplier_payout_after();
create trigger anbalakay_supplier_payout_after_payment after update of payment_status on public.anbalakay_orders
 for each row when (new.is_direct_a4 and new.payment_status='paye' and old.payment_status is distinct from new.payment_status) execute function private.anbalakay_supplier_payout_after();
comment on table private.anbalakay_supplier_payouts is 'Immutable supplier queue snapshots; requires manual review; no transfer is wired. Null indicates missing authoritative evidence. Existing paid orders are not backfilled by this migration.';
commit;
