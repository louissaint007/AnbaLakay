-- Apply only to an isolated AnbaLakay pilot database after supabase-wallet-live-pilot.sql and base admin tables exist.
begin;
create table private.anbalakay_pilot_order_notice (
 order_id uuid primary key references public.anbalakay_orders(id),
 queued_at timestamptz not null default now(),
 email_state text not null default 'queued' check(email_state in ('queued','sending','accepted','attention')),
 claim_token uuid,
 lease_until timestamptz,
 attempts int not null default 0 check(attempts between 0 and 5),
 provider_id text,
 updated_at timestamptz not null default now()
);
create table private.anbalakay_pilot_order_ack (
 order_id uuid not null references private.anbalakay_pilot_order_notice(order_id),
 admin_id uuid not null references public.anbalakay_admins(user_id) on delete cascade,
 seen_at timestamptz not null default now(),
 primary key(order_id,admin_id)
);
alter table private.anbalakay_pilot_order_notice enable row level security;
alter table private.anbalakay_pilot_order_ack enable row level security;
revoke all on private.anbalakay_pilot_order_notice,private.anbalakay_pilot_order_ack from public,anon,authenticated,service_role;
-- No extra quote, recipient or database permission row is inserted by this migration.
-- Attach to the paid transition after the existing verified pilot observation updates its wallet row.
create function private.anbalakay_pilot_notice_trigger() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.payment_status='non_paye' and new.payment_status='paye' and new.amount_htg=25 and exists(
  select 1 from public.anbalakay_wallet_live_pilot p
  where p.singleton and p.order_id=new.id and p.owner_id=new.user_id
    and p.state='completed' and p.opened_at is not null and p.completed_at is not null
    and p.transaction_id ~ '^[0-9]{4,32}$'
 ) then
  insert into private.anbalakay_pilot_order_notice(order_id) values(new.id) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function private.anbalakay_pilot_notice_trigger() from public,anon,authenticated,service_role;
create trigger anbalakay_pilot_notice_on_confirmed after update of payment_status on public.anbalakay_orders
 for each row execute function private.anbalakay_pilot_notice_trigger();

create function private.anbalakay_pilot_alerts() returns table(order_id uuid, queued_at timestamptz, email_state text, seen boolean)
language sql stable security definer set search_path='' as $$
 select n.order_id,n.queued_at,n.email_state,a.seen_at is not null
 from private.anbalakay_pilot_order_notice n
 left join private.anbalakay_pilot_order_ack a on a.order_id=n.order_id and a.admin_id=(select auth.uid())
 where exists(select 1 from public.anbalakay_admins m where m.user_id=(select auth.uid()))
 order by n.queued_at desc
$$;
create function private.anbalakay_pilot_ack(p_order_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.anbalakay_admins m where m.user_id=(select auth.uid()))
 or not exists(select 1 from private.anbalakay_pilot_order_notice n where n.order_id=p_order_id)
 then return false; end if;
 insert into private.anbalakay_pilot_order_ack(order_id,admin_id)
 values(p_order_id,(select auth.uid())) on conflict do nothing;
 return true;
end $$;
revoke all on function private.anbalakay_pilot_alerts(),private.anbalakay_pilot_ack(uuid) from public,anon,authenticated,service_role;
grant execute on function private.anbalakay_pilot_alerts(),private.anbalakay_pilot_ack(uuid) to authenticated;
create function public.anbalakay_pilot_alerts() returns table(order_id uuid,queued_at timestamptz,email_state text,seen boolean)
language sql stable security invoker set search_path='' as $$ select * from private.anbalakay_pilot_alerts() $$;
create function public.anbalakay_pilot_ack(p_order_id uuid) returns boolean
language sql security invoker set search_path='' as $$ select private.anbalakay_pilot_ack(p_order_id) $$;
revoke all on function public.anbalakay_pilot_alerts(),public.anbalakay_pilot_ack(uuid) from public,anon,authenticated,service_role;
grant execute on function public.anbalakay_pilot_alerts(),public.anbalakay_pilot_ack(uuid) to authenticated;

create function private.anbalakay_claim_pilot_email() returns table(order_id uuid,claim_token uuid)
language plpgsql security definer set search_path='' as $$
begin
 update private.anbalakay_pilot_order_notice n set email_state='attention',claim_token=null,lease_until=null,updated_at=now()
 where n.email_state in ('sending','queued')
 and (n.lease_until is null or n.lease_until<=now())
 and (n.queued_at<=now()-interval '6 hours' or n.attempts>=5);
 return query with next_notice as (
  select n.order_id from private.anbalakay_pilot_order_notice n
  where n.email_state in ('queued','sending') and (n.lease_until is null or n.lease_until<=now())
  and n.queued_at>now()-interval '6 hours' and n.attempts<5
  order by n.queued_at limit 1 for update skip locked
 )
 update private.anbalakay_pilot_order_notice n set email_state='sending',claim_token=gen_random_uuid(),
 attempts=n.attempts+1,lease_until=now()+interval '2 minutes',updated_at=now()
 from next_notice x where n.order_id=x.order_id returning n.order_id,n.claim_token;
end $$;
create function private.anbalakay_finish_pilot_email(p_order_id uuid,p_token uuid,p_outcome text,p_provider_id text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_outcome not in ('accepted','retry','attention') or p_outcome is null then return false; end if;
 if p_outcome='accepted' and (p_provider_id is null or p_provider_id !~ '^[A-Za-z0-9_-]{1,100}$') then return false; end if;
 update private.anbalakay_pilot_order_notice n set email_state=case when p_outcome='retry' then
  case when n.attempts>=5 or n.queued_at<=now()-interval '6 hours' then 'attention' else 'queued' end
  else p_outcome end,
  claim_token=null,lease_until=case when p_outcome='retry' and n.attempts<5 and n.queued_at>now()-interval '6 hours' then now()+interval '1 minute' else null end,
  provider_id=case when p_outcome='accepted' then p_provider_id end,updated_at=now()
 where n.order_id=p_order_id and n.claim_token=p_token and n.email_state='sending';
 return found;
end $$;
revoke all on function private.anbalakay_claim_pilot_email(),private.anbalakay_finish_pilot_email(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function private.anbalakay_claim_pilot_email(),private.anbalakay_finish_pilot_email(uuid,uuid,text,text) to service_role;
create function public.anbalakay_claim_pilot_email() returns table(order_id uuid,claim_token uuid)
language sql security invoker set search_path='' as $$ select * from private.anbalakay_claim_pilot_email() $$;
create function public.anbalakay_finish_pilot_email(p_order_id uuid,p_token uuid,p_outcome text,p_provider_id text default null)
returns boolean language sql security invoker set search_path='' as $$
 select private.anbalakay_finish_pilot_email(p_order_id,p_token,p_outcome,p_provider_id) $$;
revoke all on function public.anbalakay_claim_pilot_email(),public.anbalakay_finish_pilot_email(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.anbalakay_claim_pilot_email(),public.anbalakay_finish_pilot_email(uuid,uuid,text,text) to service_role;
grant usage on schema private to authenticated,service_role;
commit;


