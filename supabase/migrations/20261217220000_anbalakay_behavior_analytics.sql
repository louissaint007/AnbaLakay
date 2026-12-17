begin;
create table private.anbalakay_behavior_daily (
 day date not null,
 page text not null,
 event text not null,
 total integer not null default 1 check(total between 1 and 100000),
 primary key(day,page,event),
 check((page='boutique' and event in ('page_view','catalog_seen','zones_seen','guide_seen','offer_open','idea_open','cart_open','a4_click','app_error')) or
       (page='impression-a4' and event in ('page_view','file_ready','order_saved','pay_moncash','pay_natcash','portal_redirect','payment_paid_view','file_rejected','order_error','portal_error','payment_failed_view','app_error')))
);
alter table private.anbalakay_behavior_daily enable row level security;
revoke all on private.anbalakay_behavior_daily from public,anon,authenticated;

create function public.anbalakay_count_behavior(p_page text,p_event text)
returns void language plpgsql security definer set search_path='' as $$
declare day_today date:=pg_catalog.timezone('America/Port-au-Prince', pg_catalog.now())::date;
begin
 if not coalesce(((p_page='boutique' and p_event in ('page_view','catalog_seen','zones_seen','guide_seen','offer_open','idea_open','cart_open','a4_click','app_error')) or
       (p_page='impression-a4' and p_event in ('page_view','file_ready','order_saved','pay_moncash','pay_natcash','portal_redirect','payment_paid_view','file_rejected','order_error','portal_error','payment_failed_view','app_error'))),false) then return; end if;
 if p_event='page_view' then
   -- Delete aged aggregate buckets on new day/page traffic, not on every click.
   insert into private.anbalakay_behavior_daily values(day_today,p_page,p_event,1) on conflict do nothing;
   if found then
     delete from private.anbalakay_behavior_daily where day < day_today-89;
     return;
   end if;
 end if;
 insert into private.anbalakay_behavior_daily as t(day,page,event,total) values(day_today,p_page,p_event,1)
 on conflict(day,page,event) do update set total=t.total+1 where t.total<100000;
end
$$;
revoke all on function public.anbalakay_count_behavior(text,text) from public,anon,authenticated;
grant execute on function public.anbalakay_count_behavior(text,text) to anon,authenticated;

create function public.anbalakay_behavior_snapshot(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare day_today date:=pg_catalog.timezone('America/Port-au-Prince', pg_catalog.now())::date;
begin
 if not coalesce(private.anbalakay_is_admin(),false) then raise exception 'Accès réservé' using errcode='42501'; end if;
 if p_days not in (7,30) or p_days is null then raise exception 'Période invalide' using errcode='22023'; end if;
 return jsonb_build_object('days',p_days,'counts',(
   select coalesce(jsonb_agg(to_jsonb(s) order by s.page,s.event),'[]'::jsonb) from (
     select page,event,sum(total) as total from private.anbalakay_behavior_daily
     where day between day_today-(p_days-1) and day_today group by page,event
   ) s
 ));
end
$$;
revoke all on function public.anbalakay_behavior_snapshot(integer) from public,anon,authenticated;
grant execute on function public.anbalakay_behavior_snapshot(integer) to authenticated;
commit;
