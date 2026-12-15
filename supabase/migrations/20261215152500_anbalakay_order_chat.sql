begin;
create table private.anbalakay_order_messages(
 id bigint generated always as identity primary key,
 order_id uuid not null references public.anbalakay_orders(id),
 shop_id uuid not null references public.anbalakay_partners(id),
 author uuid not null references auth.users(id),
 side text not null check(side in ('buyer','seller')),
 body text not null check(char_length(btrim(body)) between 1 and 1500),
 reply_requested boolean not null default false check(not reply_requested or side='seller'),
 request_id uuid not null,
 sent_at timestamptz not null default now(),
 unique(order_id,shop_id,author,request_id)
);
create index anbalakay_order_messages_inbox on private.anbalakay_order_messages(order_id,shop_id,id desc);
create table private.anbalakay_order_message_reads(
 order_id uuid not null references public.anbalakay_orders(id),
 shop_id uuid not null references public.anbalakay_partners(id),
 viewer uuid not null references auth.users(id),
 seen_through bigint not null check(seen_through>=0),
 primary key(order_id,shop_id,viewer)
);
alter table private.anbalakay_order_messages enable row level security;
alter table private.anbalakay_order_message_reads enable row level security;
revoke all on private.anbalakay_order_messages,private.anbalakay_order_message_reads from public,anon,authenticated,service_role;

create function private.anbalakay_chat_orders(p_actor uuid,p_role text,p_order uuid default null)
returns table(order_id uuid,shop_id uuid, side text, label text)
language sql stable security definer set search_path='' as $$
 select o.id,o.partner_id,case when p_role='buyer' then 'buyer' else 'seller' end,o.product_name
 from public.anbalakay_orders o
 left join private.anbalakay_a4_orders d on d.order_id=o.id
 where p_role in ('buyer','seller') and p_actor is not null
 and (p_order is null or o.id=p_order) and o.partner_id is not null and o.status<>'annule'
 and ((o.is_direct_a4 and d.phase='ready_to_pay' and d.shop=o.partner_id)
   or (not o.is_direct_a4 and o.status in ('en_preparation','pret','remis')))
 and ((p_role='buyer' and o.user_id=p_actor)
   or (p_role='seller' and o.user_id<>p_actor and exists(select 1 from public.anbalakay_partner_members m
        join public.anbalakay_partners s on s.id=m.partner_id and s.active where m.user_id=p_actor and m.partner_id=o.partner_id)));
$$;

create function private.anbalakay_order_chat(p_role text,p_action text,p_order_id uuid,p_text text,p_reply boolean,p_request_id uuid,p_cursor bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); o record; result jsonb;
begin
 if actor is null or p_role not in ('buyer','seller') then raise exception 'Compte requis.' using errcode='42501'; end if;
 if p_action='inbox' then
  return coalesce((select jsonb_agg(to_jsonb(i) order by i.unread desc,i.last_message desc nulls last) from (
   select v.order_id,v.label,count(m.id) filter(where m.side<>v.side and m.id>coalesce(r.seen_through,0)) as unread,max(m.sent_at) as last_message
   from private.anbalakay_chat_orders(actor,p_role,null) v
   left join private.anbalakay_order_messages m using(order_id,shop_id)
   left join private.anbalakay_order_message_reads r on r.order_id=v.order_id and r.shop_id=v.shop_id and r.viewer=actor
   group by v.order_id,v.label
   order by unread desc,last_message desc nulls last,v.order_id limit 100
  ) i),'[]'::jsonb);
 end if;
 if p_order_id is null then raise exception 'Discussion indisponible.' using errcode='42501'; end if;
 select * into o from private.anbalakay_chat_orders(actor,p_role,p_order_id);
 if not found then raise exception 'Discussion indisponible.' using errcode='42501'; end if;
 if p_action in ('send','read') then
  perform 1 from public.anbalakay_orders x where x.id=p_order_id for update;
  select * into o from private.anbalakay_chat_orders(actor,p_role,p_order_id);
  if not found then raise exception 'Discussion indisponible.' using errcode='42501'; end if;
 end if;
 if p_action='send' then
  if p_request_id is null or char_length(btrim(coalesce(p_text,''))) not between 1 and 1500
   then raise exception 'Message invalide.' using errcode='22023'; end if;
  insert into private.anbalakay_order_messages(order_id,shop_id,author,side,body,reply_requested,request_id)
  values(o.order_id,o.shop_id,actor,o.side,btrim(p_text),o.side='seller' and coalesce(p_reply,false),p_request_id)
  on conflict(order_id,shop_id,author,request_id) do nothing;
  return 'true'::jsonb;
 elsif p_action='read' then
  if not exists (select 1 from private.anbalakay_order_messages m where m.order_id=o.order_id and m.shop_id=o.shop_id and m.id=p_cursor) then return 'false'::jsonb; end if;
  insert into private.anbalakay_order_message_reads(order_id,shop_id,viewer,seen_through)
  values(o.order_id,o.shop_id,actor,p_cursor) on conflict(order_id,shop_id,viewer)
   do update set seen_through=greatest(anbalakay_order_message_reads.seen_through,excluded.seen_through);
  return 'true'::jsonb;
 elsif p_action='thread' then
  select coalesce(jsonb_agg(jsonb_build_object('id',h.id::text,'body',h.body,'sent_at',h.sent_at,'side',h.side,'mine',h.author=actor,'reply_requested',h.reply_requested) order by h.id),'[]'::jsonb) into result
  from (select m.* from private.anbalakay_order_messages m where m.order_id=o.order_id and m.shop_id=o.shop_id
    and (p_cursor is null or m.id<p_cursor) order by m.id desc limit 50) h;
  return jsonb_build_object('label',o.label,'messages',result);
 end if;
 raise exception 'Action invalide.' using errcode='22023';
end; $$;
create function public.anbalakay_order_chat(p_role text,p_action text,p_order_id uuid default null,p_text text default null,p_reply boolean default false,p_request_id uuid default null,p_cursor bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
 select private.anbalakay_order_chat(p_role,p_action,p_order_id,p_text,p_reply,p_request_id,p_cursor)
$$;
revoke all on function private.anbalakay_chat_orders(uuid,text,uuid),private.anbalakay_order_chat(text,text,uuid,text,boolean,uuid,bigint),public.anbalakay_order_chat(text,text,uuid,text,boolean,uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function private.anbalakay_order_chat(text,text,uuid,text,boolean,uuid,bigint),public.anbalakay_order_chat(text,text,uuid,text,boolean,uuid,bigint) to authenticated;
commit;
