-- Historique de simulations administrateur. Ne change jamais payment_status.
create table public.anbalakay_test_payments (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.anbalakay_orders(id) on delete cascade,
 transaction_id text not null unique check(transaction_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 reference text not null unique check(reference ~ '^ANBA-TEST-[0-9a-f-]{36}$'),
 amount_htg numeric(12,2) not null check(amount_htg>0),
 status text not null check(status in ('completed','processing','pending','failed')),
 created_at timestamptz not null default now()
);
alter table public.anbalakay_test_payments enable row level security;
revoke all on public.anbalakay_test_payments from public,anon,authenticated;
grant select on public.anbalakay_test_payments to authenticated;
create policy "admins view sandbox simulations" on public.anbalakay_test_payments for select to authenticated using(exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())));
create function private.anbalakay_record_test_payment(p_order uuid,p_transaction text,p_reference text,p_amount numeric,p_status text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.anbalakay_admins where user_id=(select auth.uid())) then return false; end if;
 if p_status not in ('completed','processing','pending','failed') or not exists(select 1 from public.anbalakay_orders where id=p_order and amount_htg=p_amount and payment_status='non_paye') then return false; end if;
 insert into public.anbalakay_test_payments(order_id,transaction_id,reference,amount_htg,status) values(p_order,p_transaction,p_reference,p_amount,p_status) on conflict(transaction_id) do nothing;
 return found;
end $$;
revoke all on function private.anbalakay_record_test_payment(uuid,text,text,numeric,text) from public,anon;
grant execute on function private.anbalakay_record_test_payment(uuid,text,text,numeric,text) to authenticated;
create function public.anbalakay_record_test_payment(p_order uuid,p_transaction text,p_reference text,p_amount numeric,p_status text) returns boolean language sql security invoker set search_path='' as $$ select private.anbalakay_record_test_payment(p_order,p_transaction,p_reference,p_amount,p_status) $$;
revoke all on function public.anbalakay_record_test_payment(uuid,text,text,numeric,text) from public,anon;
grant execute on function public.anbalakay_record_test_payment(uuid,text,text,numeric,text) to authenticated;
