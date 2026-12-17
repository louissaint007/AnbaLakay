begin;

create table private.anbalakay_support_ticket (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 topic text not null check (topic in ('commande','paiement','impression','retrait','remboursement','compte','partenaire','autre')),
 body text not null check (char_length(body) between 5 and 1200),
 created_at timestamptz not null default now(),
 response text check (response is null or char_length(response) between 5 and 1600),
 responded_at timestamptz,
 responded_by uuid references auth.users(id) on delete set null,
 unique (owner_id, request_id),
 check ((response is null) = (responded_at is null))
);
alter table private.anbalakay_support_ticket enable row level security;
revoke all on table private.anbalakay_support_ticket from public,anon,authenticated;
create index anbalakay_support_owner_created_idx on private.anbalakay_support_ticket (owner_id,created_at desc);
create index anbalakay_support_pending_idx on private.anbalakay_support_ticket (created_at desc) where response is null;

create function private.anbalakay_support_sensitive(p_text text)
returns boolean language sql immutable set search_path='' as $$
 select p_text ~* '(otp|pin|mot de passe|code de (sécurité|verification|vérification)|password)[[:space:]]*(est[[:space:]]*|:|=)?[[:space:]]*[[:alnum:]]*[0-9][[:alnum:]]{3,}'
   or p_text ~ '(^|[^0-9])([0-9][ -]?){13,19}([^0-9]|$)'
$$;
revoke all on function private.anbalakay_support_sensitive(text) from public,anon,authenticated;

create function public.anbalakay_support_submit(p_topic text,p_body text,p_request_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); bid uuid; b text:=btrim(p_body); old_topic text; old_body text;
begin
 if u is null then raise exception using errcode='42501',message='support_auth'; end if;
 if p_topic is null or p_topic not in ('commande','paiement','impression','retrait','remboursement','compte','partenaire','autre')
   or p_request_id is null or b is null or char_length(b) not between 5 and 1200 then
  raise exception using errcode='22023',message='support_invalid';
 end if;
 if private.anbalakay_support_sensitive(b) then raise exception using errcode='22023',message='support_sensitive'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('anbalakay-support:'||u::text,0));
 select id,topic,body into bid,old_topic,old_body from private.anbalakay_support_ticket
  where owner_id=u and request_id=p_request_id;
 if found then
  if old_topic is distinct from p_topic or old_body is distinct from b then
   raise exception using errcode='22023',message='support_request_conflict';
  end if;
  return bid;
 end if;
 if (select count(*) from private.anbalakay_support_ticket where owner_id=u and created_at>now()-interval '1 hour')>=5
  or (select count(*) from private.anbalakay_support_ticket where owner_id=u and response is null)>=12 then
  raise exception using errcode='22023',message='support_limit';
 end if;
 insert into private.anbalakay_support_ticket(owner_id,request_id,topic,body) values(u,p_request_id,p_topic,b) returning id into bid;
 return bid;
end;
$$;

create function public.anbalakay_support_mine()
returns table(id uuid,topic text,body text,created_at timestamptz,response text,responded_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception using errcode='42501',message='support_auth'; end if;
 return query select t.id,t.topic,t.body,t.created_at,t.response,t.responded_at from private.anbalakay_support_ticket t
  where t.owner_id=auth.uid() order by t.created_at desc,t.id desc limit 50;
end;
$$;

create function public.anbalakay_support_admin_list()
returns table(id uuid,topic text,body text,created_at timestamptz,response text,responded_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.anbalakay_admins a where a.user_id=auth.uid()) then
  raise exception using errcode='42501',message='support_admin';
 end if;
 return query select t.id,t.topic,t.body,t.created_at,t.response,t.responded_at from private.anbalakay_support_ticket t
  order by (t.response is null) desc,t.created_at desc,t.id desc limit 100;
end;
$$;

create function public.anbalakay_support_reply(p_id uuid,p_body text)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); b text:=btrim(p_body); bid uuid;
begin
 if u is null or not exists(select 1 from public.anbalakay_admins a where a.user_id=u) then
  raise exception using errcode='42501',message='support_admin';
 end if;
 if p_id is null or b is null or char_length(b) not between 5 and 1600 then
  raise exception using errcode='22023',message='support_invalid';
 end if;
 if private.anbalakay_support_sensitive(b) then raise exception using errcode='22023',message='support_sensitive'; end if;
 update private.anbalakay_support_ticket set response=b,responded_at=now(),responded_by=u
 where id=p_id and response is null returning id into bid;
 if bid is null then
  select id into bid from private.anbalakay_support_ticket where id=p_id and response=b and responded_by=u;
 end if;
 if bid is null then raise exception using errcode='22023',message='support_already_answered'; end if;
 return bid;
end;
$$;

revoke all on function public.anbalakay_support_submit(text,text,uuid),public.anbalakay_support_mine(),public.anbalakay_support_admin_list(),public.anbalakay_support_reply(uuid,text) from public,anon,authenticated;
grant execute on function public.anbalakay_support_submit(text,text,uuid),public.anbalakay_support_mine(),public.anbalakay_support_admin_list(),public.anbalakay_support_reply(uuid,text) to authenticated;
create function public.anbalakay_support_pending_count()
returns integer language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.anbalakay_admins a where a.user_id=auth.uid()) then
  raise exception using errcode='42501',message='support_admin';
 end if;
 return (select count(*)::integer from private.anbalakay_support_ticket t where t.response is null);
end;
$$;
revoke all on function public.anbalakay_support_pending_count() from public,anon,authenticated;
grant execute on function public.anbalakay_support_pending_count() to authenticated;

commit;
