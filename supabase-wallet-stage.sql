-- AnbaLakay Sandbox only. This ledger never changes an order payment_status.
-- Service-only checkout state. No user may write a payment status.
create table public.anbalakay_wallet_stage_attempts (
 order_id uuid primary key references public.anbalakay_orders(id),
 reference text not null unique default ('ANBA-STAGE-' || gen_random_uuid()::text),
 method text not null check (method in ('moncash','natcash')),
 amount_htg numeric(12,2) not null check (amount_htg >= 1),
 transaction_id text unique,
 payment_url text,
 state text not null default 'creating' check(state in ('creating','pending','processing','completed','failed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.anbalakay_wallet_stage_attempts enable row level security;
revoke all on public.anbalakay_wallet_stage_attempts from public,anon,authenticated;
grant select on public.anbalakay_wallet_stage_attempts to service_role;

create function public.anbalakay_wallet_stage_reserve(p_order uuid,p_owner uuid,p_method text)
returns setof public.anbalakay_wallet_stage_attempts language plpgsql security definer set search_path='' as $$
declare o public.anbalakay_orders%rowtype;
begin
 if p_method not in ('moncash','natcash') then return; end if;
 select * into o from public.anbalakay_orders where id=p_order and user_id=p_owner for update;
 if not found or o.status not in ('a_confirmer','en_preparation') or o.payment_status<>'non_paye'
 or o.amount_htg<1 or o.amount_htg>10000000 or (p_method='natcash' and o.amount_htg<20) then return; end if;
 insert into public.anbalakay_wallet_stage_attempts(order_id,method,amount_htg)
 values(o.id,p_method,o.amount_htg) on conflict(order_id) do nothing;
 return query select * from public.anbalakay_wallet_stage_attempts where order_id=o.id;
end $$;
revoke all on function public.anbalakay_wallet_stage_reserve(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.anbalakay_wallet_stage_reserve(uuid,uuid,text) to service_role;

create function public.anbalakay_wallet_stage_observe(p_reference text,p_transaction text,p_method text,p_amount numeric,p_wallet_state text,p_url text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.anbalakay_wallet_stage_attempts%rowtype; oid uuid;
begin
 if p_transaction is null or p_transaction !~ '^[0-9]{4,32}$' or p_wallet_state not in ('pending','processing','completed','failed') then return false; end if;
 select order_id into oid from public.anbalakay_wallet_stage_attempts where reference=p_reference;
 if not found then return false; end if;
 perform 1 from public.anbalakay_orders where id=oid and amount_htg=p_amount for update;
 if not found then return false; end if;
 select * into a from public.anbalakay_wallet_stage_attempts where order_id=oid for update;
 if p_method is distinct from a.method or p_amount is distinct from a.amount_htg or
    (a.transaction_id is not null and a.transaction_id is distinct from p_transaction) then return false; end if;
 if a.state='completed' then return true; end if;
 if a.state='failed' and p_wallet_state in ('pending','processing') then return true; end if;
 update public.anbalakay_wallet_stage_attempts set state=p_wallet_state,transaction_id=p_transaction,
 payment_url=coalesce(p_url,payment_url),updated_at=now() where order_id=oid;
 return true;
end $$;
revoke all on function public.anbalakay_wallet_stage_observe(text,text,text,numeric,text,text) from public,anon,authenticated;
grant execute on function public.anbalakay_wallet_stage_observe(text,text,text,numeric,text,text) to service_role;

