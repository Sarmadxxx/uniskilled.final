-- REVIEW ONLY. Not a migration, not applied. Convert to a CLI-generated migration
-- and run Supabase local security/concurrency tests before deploying the gateway.
-- Costs are reserved as attempts; failures and duplicates never refund a slot.
begin;
create schema ai_syllabus_private;
revoke all on schema ai_syllabus_private from public, anon, authenticated;
grant usage on schema ai_syllabus_private to service_role;
create table ai_syllabus_private.access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mode text not null check(mode in ('synthetic','paid_private')),
  expires_at timestamptz not null
);
create table ai_syllabus_private.requests (
  request_id uuid primary key,
  -- Do not cascade: deleting/recreating an account must not refill the platform budget.
  user_id uuid not null,
  requested_at timestamptz not null default now()
);
create index ai_syllabus_requests_time on ai_syllabus_private.requests(requested_at);
create index ai_syllabus_requests_user_time on ai_syllabus_private.requests(user_id,requested_at);
alter table ai_syllabus_private.access enable row level security;
alter table ai_syllabus_private.requests enable row level security;
revoke all on all tables in schema ai_syllabus_private from public, anon, authenticated;
grant select on ai_syllabus_private.access to service_role;
grant select,insert on ai_syllabus_private.requests to service_role;

-- No SECURITY DEFINER and no grant to client roles. The authenticated Edge Function
-- uses the server-only service role after independently validating the caller.
create function public.ai_syllabus_preview_status(p_user uuid,p_mode text)
returns jsonb language plpgsql security invoker stable set search_path='' as $$
declare
  t timestamptz:=now();
  d timestamptz:=date_trunc('day',t at time zone 'UTC') at time zone 'UTC';
  m timestamptz:=date_trunc('month',t at time zone 'UTC') at time zone 'UTC';
  ud bigint; um bigint; gd bigint; gm bigint;
begin
  if not exists(select 1 from ai_syllabus_private.access a where a.user_id=p_user and a.mode=p_mode and a.expires_at>t) then return null; end if;
  select count(*) filter(where user_id=p_user and requested_at>=d),
         count(*) filter(where user_id=p_user),
         count(*) filter(where requested_at>=d),count(*)
  into ud,um,gd,gm from ai_syllabus_private.requests where requested_at>=m;
  return jsonb_build_object('mode',p_mode,
      'remainingDay',greatest(0,least(3-ud,10-gd)),
      'remainingMonth',greatest(0,least(20-um,100-gm)));
end;
$$;
revoke all on function public.ai_syllabus_preview_status(uuid,text) from public,anon,authenticated;
grant execute on function public.ai_syllabus_preview_status(uuid,text) to service_role;

create function public.ai_syllabus_preview_reserve(p_user uuid,p_mode text,p_request uuid)
returns boolean language plpgsql security invoker volatile set search_path='' as $$
declare
  t timestamptz;
  d timestamptz;
  m timestamptz;
  ud bigint; um bigint; gd bigint; gm bigint;
  inserted integer;
begin
  -- One short transaction-wide lock serializes all budget reservations, even across Edge isolates.
  perform pg_advisory_xact_lock(193741862,772104);
  t:=clock_timestamp();
  d:=date_trunc('day',t at time zone 'UTC') at time zone 'UTC';
  m:=date_trunc('month',t at time zone 'UTC') at time zone 'UTC';
  if not exists(select 1 from ai_syllabus_private.access a where a.user_id=p_user and a.mode=p_mode and a.expires_at>t) then return false; end if;
  if exists(select 1 from ai_syllabus_private.requests where request_id=p_request) then return false; end if;
  -- 10 seconds between any two attempts by a user, across server instances.
  if exists(select 1 from ai_syllabus_private.requests where user_id=p_user and requested_at>t-interval '10 seconds') then return false; end if;
  select count(*) filter(where user_id=p_user and requested_at>=d),
         count(*) filter(where user_id=p_user),
         count(*) filter(where requested_at>=d),count(*)
  into ud,um,gd,gm from ai_syllabus_private.requests where requested_at>=m;
  if ud>=3 or um>=20 or gd>=10 or gm>=100 then return false; end if;
  insert into ai_syllabus_private.requests(request_id,user_id,requested_at)
    values(p_request,p_user,t) on conflict(request_id) do nothing;
  get diagnostics inserted=row_count;
  return inserted=1;
end;
$$;
revoke all on function public.ai_syllabus_preview_reserve(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.ai_syllabus_preview_reserve(uuid,text,uuid) to service_role;
commit;
