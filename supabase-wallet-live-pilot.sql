-- Provision only after explicit production approval. No pilot row is inserted here.
create table public.anbalakay_wallet_live_pilot (
 singleton boolean not null default true primary key check (singleton),
 order_id uuid not null unique references public.anbalakay_orders(id),
 owner_id uuid not null references auth.users(id),
 method text not null check(method in ('moncash','natcash')),
 reference text not null unique default ('ANBA-PILOT-LIVE-'||gen_random_uuid()::text),
 transaction_id text unique,
 payment_url text,
 state text not null default 'ready' check(state in ('ready','creating','pending','processing','completed','failed')),
 opened_at timestamptz,
 completed_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.anbalakay_wallet_live_pilot enable row level security;
revoke all on public.anbalakay_wallet_live_pilot from public,anon,authenticated,service_role;
grant select on public.anbalakay_wallet_live_pilot to service_role;

create function public.anbalakay_pilot_reserve(p_order uuid,p_owner uuid,p_method text)
returns setof public.anbalakay_wallet_live_pilot language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.anbalakay_orders where id=p_order and user_id=p_owner and amount_htg=25
   and payment_status='non_paye' and status in ('a_confirmer','en_preparation') for update;
 if not found then return; end if;
 return query update public.anbalakay_wallet_live_pilot a set state='creating',opened_at=now()
 where a.order_id=p_order and a.owner_id=p_owner and a.method=p_method and a.state='ready' and a.opened_at is null
 returning a.*;
end $$;
revoke all on function public.anbalakay_pilot_reserve(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.anbalakay_pilot_reserve(uuid,uuid,text) to service_role;

create function public.anbalakay_pilot_observe(p_order uuid,p_owner uuid,p_reference text,p_transaction text,p_method text,p_amount numeric,p_state text,p_url text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.anbalakay_wallet_live_pilot%rowtype; o public.anbalakay_orders%rowtype;
begin
 if p_amount is distinct from 25 or p_transaction is null or p_transaction !~ '^[0-9]{4,32}$'
    or p_state is null or p_state not in ('pending','processing','completed','failed') then return false; end if;
 select * into o from public.anbalakay_orders where id=p_order and user_id=p_owner and amount_htg=25 for update;
 if not found then return false; end if;
 select * into a from public.anbalakay_wallet_live_pilot where order_id=p_order and owner_id=p_owner and reference=p_reference and method=p_method for update;
 if not found or a.opened_at is null or (a.transaction_id is not null and a.transaction_id is distinct from p_transaction) then return false; end if;
 if a.state='completed' then return o.payment_status='paye'; end if;
 if o.payment_status<>'non_paye' or o.status='annule' then return false; end if;
 if a.state='failed' and p_state in ('pending','processing') then return true; end if;
 if a.state='processing' and p_state='pending' then return true; end if;
 update public.anbalakay_wallet_live_pilot set state=p_state,transaction_id=p_transaction,
 payment_url=coalesce(p_url,payment_url),completed_at=case when p_state='completed' then now() else completed_at end where order_id=p_order;
 if p_state='completed' then
  update public.anbalakay_orders set payment_status='paye' where id=p_order and user_id=p_owner and amount_htg=25 and payment_status='non_paye';
  if not found then raise exception 'Payment not persisted'; end if;
 end if;
 return true;
end $$;
revoke all on function public.anbalakay_pilot_observe(uuid,uuid,text,text,text,numeric,text,text) from public,anon,authenticated;
grant execute on function public.anbalakay_pilot_observe(uuid,uuid,text,text,text,numeric,text,text) to service_role;

create function public.anbalakay_pilot_prevent_price_drift()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.amount_htg is distinct from old.amount_htg or new.user_id is distinct from old.user_id or (new.status='annule' and old.status is distinct from 'annule'))
   and exists(select 1 from public.anbalakay_wallet_live_pilot a where a.order_id=old.id and a.state in ('creating','pending','processing','completed'))
 then raise exception 'Le paiement pilote a été ouvert. Vérifiez-le avant toute modification de cette commande.'; end if;
 return new;
end $$;
revoke all on function public.anbalakay_pilot_prevent_price_drift() from public,anon,authenticated;
create trigger anbalakay_pilot_prevent_price_drift before update on public.anbalakay_orders
for each row execute function public.anbalakay_pilot_prevent_price_drift();
