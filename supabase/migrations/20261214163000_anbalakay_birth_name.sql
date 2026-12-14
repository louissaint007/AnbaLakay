-- Canonical account birth name. Auth user_metadata (including Google display
-- names) is intentionally never authoritative, and legacy users need no backfill.
begin;

create schema if not exists private;

create table if not exists private.anbalakay_birth_names (
  user_id uuid primary key references auth.users(id) on delete cascade,
  birth_name text not null check (char_length(birth_name) between 2 and 120),
  changed_at timestamptz not null
);

alter table private.anbalakay_birth_names enable row level security;
revoke all on private.anbalakay_birth_names from public, anon, authenticated;

create or replace function public.anbalakay_get_birth_name()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  current_name text;
  next_change timestamptz;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select n.birth_name, n.changed_at + interval '720 hours'
    into current_name, next_change
    from private.anbalakay_birth_names n where n.user_id = uid;
  return pg_catalog.jsonb_build_object(
    'birth_name', current_name, 'editable_at', next_change,
    'can_edit', next_change is null or pg_catalog.statement_timestamp() >= next_change
  );
end
$$;

create or replace function public.anbalakay_save_birth_name(p_birth_name text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  normalized text;
  persisted text;
  write_time timestamptz := pg_catalog.statement_timestamp();
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_birth_name is null or pg_catalog.char_length(p_birth_name) > 120
    or p_birth_name ~ '[[:cntrl:]]' then
    raise exception 'Invalid birth name' using errcode = '22023';
  end if;
  normalized := pg_catalog.btrim(pg_catalog.regexp_replace(p_birth_name, '[[:space:]]+', ' ', 'g'));
  if pg_catalog.char_length(normalized) < 2 or normalized !~ '[[:alpha:]]' then
    raise exception 'Invalid birth name' using errcode = '22023';
  end if;

  -- The row lock taken by ON CONFLICT serializes concurrent changes per user.
  insert into private.anbalakay_birth_names as current_value (user_id, birth_name, changed_at)
  values (uid, normalized, write_time)
  on conflict (user_id) do update set birth_name = excluded.birth_name, changed_at = excluded.changed_at
  where current_value.changed_at + interval '720 hours' <= write_time
    and current_value.birth_name is distinct from excluded.birth_name
  returning birth_name into persisted;

  if found then
    return public.anbalakay_get_birth_name() || pg_catalog.jsonb_build_object('result','saved');
  end if;
  select n.birth_name into persisted from private.anbalakay_birth_names n where n.user_id = uid;
  return public.anbalakay_get_birth_name() || pg_catalog.jsonb_build_object(
    'result', case when persisted = normalized then 'unchanged' else 'locked' end
  );
end
$$;

revoke all on function public.anbalakay_get_birth_name() from public, anon;
revoke all on function public.anbalakay_save_birth_name(text) from public, anon;
grant execute on function public.anbalakay_get_birth_name() to authenticated;
grant execute on function public.anbalakay_save_birth_name(text) to authenticated;

commit;
