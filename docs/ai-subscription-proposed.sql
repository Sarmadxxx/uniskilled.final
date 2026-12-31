-- REVIEW ONLY. No production migration or payment activation.
-- Paid entitlement must be written by a verified Stripe lifecycle reconciler only.
begin;
create schema ai_subscription_private;
revoke all on schema ai_subscription_private from public,anon,authenticated;
grant usage on schema ai_subscription_private to service_role;
create table ai_subscription_private.periods (
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id text not null,
  invoice_id text primary key,
  plan text not null check(plan in ('starter','plus')),
  starts_at timestamptz not null,
  ends_at timestamptz not null check(ends_at>starts_at),
  revoked boolean not null default false,
  unique(subscription_id,starts_at),
  unique(user_id,starts_at)
);
-- The status/reserve functions reject overlapping paid periods (including conflicting
-- subscriptions). The future reconciler must resolve conflicts, never grant both at once.
create table ai_subscription_private.requests (
  request_id uuid primary key,
  user_id uuid not null,
  invoice_id text not null,
  requested_at timestamptz not null default now(),
  outcome text not null default 'reserved' check(outcome in ('reserved','delivered','failed'))
);
create index ai_sub_requests_time on ai_subscription_private.requests(requested_at);
create index ai_sub_requests_user_time on ai_subscription_private.requests(user_id,requested_at);
create index ai_sub_requests_invoice on ai_subscription_private.requests(invoice_id,outcome);
create table ai_subscription_private.settings (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  max_daily integer not null check(max_daily between 1 and 500),
  max_monthly integer not null check(max_monthly between 1 and 10000)
);
insert into ai_subscription_private.settings values(true,false,500,10000);
alter table ai_subscription_private.periods enable row level security;
alter table ai_subscription_private.requests enable row level security;
alter table ai_subscription_private.settings enable row level security;
revoke all on all tables in schema ai_subscription_private from public,anon,authenticated;
-- No grants to create paid entitlements or modify budget: separate reviewed
-- payment lifecycle work must install a narrowly scoped writer. Nobody gets credits by default.
grant select on ai_subscription_private.periods,ai_subscription_private.settings to service_role;
grant select,insert,update(outcome) on ai_subscription_private.requests to service_role;
-- All RPCs are invoker functions with explicit grants to the server role only.
create function public.ai_subscription_status(p_user uuid)
returns jsonb language plpgsql security invoker volatile set search_path='' as $$
declare
 t timestamptz:=clock_timestamp();
 d timestamptz:=date_trunc('day',t at time zone 'UTC') at time zone 'UTC';
 m timestamptz:=date_trunc('month',t at time zone 'UTC') at time zone 'UTC';
 p ai_subscription_private.periods%rowtype;
 cfg ai_subscription_private.settings%rowtype;
 used bigint; ud bigint; gd bigint; gm bigint; cap integer;
begin
 select * into cfg from ai_subscription_private.settings where singleton;
 if not found or not cfg.enabled then return jsonb_build_object('state','disabled'); end if;
 -- A single current paid, non-revoked invoice period is required. Overlap fails closed.
 if (select count(*) from ai_subscription_private.periods where user_id=p_user and not revoked and starts_at<=t and ends_at>t)<>1 then
  return jsonb_build_object('state','subscription_required');
 end if;
 select * into p from ai_subscription_private.periods where user_id=p_user and not revoked and starts_at<=t and ends_at>t;
 cap:=case p.plan when 'starter' then 100 when 'plus' then 250 end;
 select count(*) into used from ai_subscription_private.requests where invoice_id=p.invoice_id and outcome<>'failed';
 select count(*) filter(where user_id=p_user and requested_at>=d),count(*) filter(where requested_at>=d),count(*)
 into ud,gd,gm from ai_subscription_private.requests where requested_at>=m;
 return jsonb_build_object('state','paid','mode','subscription','plan',p.plan,'creditsIncluded',cap,
  'creditsRemaining',greatest(0,cap-used),'periodEndsAt',p.ends_at,
  'remainingDay',greatest(0,least(20-ud,cfg.max_daily-gd)),
  'remainingMonth',greatest(0,least(cap-used,cfg.max_monthly-gm)));
end;
$$;
create function public.ai_subscription_reserve(p_user uuid,p_request uuid)
returns boolean language plpgsql security invoker volatile set search_path='' as $$
declare
 t timestamptz; p ai_subscription_private.periods%rowtype; s jsonb; inserted integer;
begin
 -- All reservations and settlements use one transaction-wide lock; billing writers
 -- must take this lock too before applying revocations or replacement paid periods.
 perform pg_advisory_xact_lock(193741862,772105);
 t:=clock_timestamp();
 s:=public.ai_subscription_status(p_user);
 if s->>'state'<>'paid' or (s->>'remainingDay')::int<=0 or (s->>'remainingMonth')::int<=0 then return false; end if;
 if exists(select 1 from ai_subscription_private.requests where request_id=p_request or (user_id=p_user and requested_at>t-interval '10 seconds')) then return false; end if;
 select * into p from ai_subscription_private.periods where user_id=p_user and not revoked and starts_at<=t and ends_at>t;
 if not found then return false; end if;
 insert into ai_subscription_private.requests(request_id,user_id,invoice_id,requested_at) values(p_request,p_user,p.invoice_id,t) on conflict do nothing;
 get diagnostics inserted=row_count; return inserted=1;
end;
$$;
create function public.ai_subscription_settle(p_user uuid,p_request uuid,p_delivered boolean)
returns boolean language plpgsql security invoker volatile set search_path='' as $$
declare updated integer;
begin
 perform pg_advisory_xact_lock(193741862,772105);
 update ai_subscription_private.requests set outcome=case when p_delivered then 'delivered' else 'failed' end where user_id=p_user and request_id=p_request and outcome='reserved';
 get diagnostics updated=row_count; return updated=1;
end;
$$;
revoke all on function public.ai_subscription_status(uuid),public.ai_subscription_reserve(uuid,uuid),public.ai_subscription_settle(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.ai_subscription_status(uuid),public.ai_subscription_reserve(uuid,uuid),public.ai_subscription_settle(uuid,uuid,boolean) to service_role;
commit;
