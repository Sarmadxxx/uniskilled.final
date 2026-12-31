-- SANDBOX ONLY. Do not apply to production. No live AI entitlements are written.
begin;
create schema ai_billing_sandbox;
revoke all on schema ai_billing_sandbox from public,anon,authenticated;
grant usage on schema ai_billing_sandbox to service_role;
create table ai_billing_sandbox.settings(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into ai_billing_sandbox.settings values(true,false);
create table ai_billing_sandbox.testers(user_id uuid primary key references auth.users(id) on delete cascade,expires_at timestamptz not null);
create table ai_billing_sandbox.orders(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 plan text not null check(plan in ('starter','plus')),
 price_id text not null,
 amount_cents integer not null check(amount_cents in (500,1000)),
 return_url text not null,
 expires_at bigint not null,
 created_at timestamptz not null default now(),
 checkout_id text unique,
 customer_id text unique,
 subscription_id text unique,
 closed boolean not null default false,
 version bigint not null default 0
);
create unique index ai_billing_order_open_user on ai_billing_sandbox.orders(user_id) where not closed;
create table ai_billing_sandbox.periods(
 invoice_id text primary key,
 order_id uuid not null references ai_billing_sandbox.orders(id) on delete cascade,
 charge_id text unique not null,
 plan text not null check(plan in ('starter','plus')),
 starts_at timestamptz not null,
 ends_at timestamptz not null check(ends_at>starts_at),
 revoked boolean not null default false,
 unique(order_id,starts_at)
);
create table ai_billing_sandbox.blocked_charges(charge_id text primary key,reason text not null,recorded_at timestamptz not null default now());
create table ai_billing_sandbox.events(event_id text primary key,recorded_at timestamptz not null default now());
alter table ai_billing_sandbox.settings enable row level security;
alter table ai_billing_sandbox.testers enable row level security;
alter table ai_billing_sandbox.orders enable row level security;
alter table ai_billing_sandbox.periods enable row level security;
alter table ai_billing_sandbox.blocked_charges enable row level security;
alter table ai_billing_sandbox.events enable row level security;
revoke all on all tables in schema ai_billing_sandbox from public,anon,authenticated;
grant select on ai_billing_sandbox.settings,ai_billing_sandbox.testers to service_role;
grant select,insert,update on ai_billing_sandbox.orders,ai_billing_sandbox.periods to service_role;
grant select,insert on ai_billing_sandbox.blocked_charges,ai_billing_sandbox.events to service_role;

create function public.ai_billing_sandbox_status(p_user uuid)
returns jsonb language plpgsql security invoker stable set search_path='' as $$
declare o ai_billing_sandbox.orders%rowtype; p ai_billing_sandbox.periods%rowtype;
begin
 if not exists(select 1 from ai_billing_sandbox.settings where singleton and enabled) or not exists(select 1 from ai_billing_sandbox.testers where user_id=p_user and expires_at>now()) then return jsonb_build_object('enabled',false); end if;
 select * into o from ai_billing_sandbox.orders where user_id=p_user and not closed;
 if not found then return jsonb_build_object('enabled',true,'state','subscription_required'); end if;
 select * into p from ai_billing_sandbox.periods where order_id=o.id and not revoked and starts_at<=now() and ends_at>now();
 if found then return jsonb_build_object('enabled',true,'state','paid','plan',p.plan,'creditsIncluded',case p.plan when 'starter' then 100 else 250 end,'periodEndsAt',p.ends_at); end if;
 return jsonb_build_object('enabled',true,'state',case when o.subscription_id is null then 'checkout_pending' else 'payment_pending' end,'plan',o.plan);
end;
$$;
create function public.ai_billing_sandbox_current(p_user uuid)
returns jsonb language plpgsql security invoker stable set search_path='' as $$
begin
 if not exists(select 1 from ai_billing_sandbox.settings where singleton and enabled) or not exists(select 1 from ai_billing_sandbox.testers where user_id=p_user and expires_at>now()) then return null; end if;
 return (select to_jsonb(o) from ai_billing_sandbox.orders o where user_id=p_user and not closed);
end;
$$;
create function public.ai_billing_sandbox_begin(p_user uuid,p_plan text,p_return_url text)
returns jsonb language plpgsql security invoker volatile set search_path='' as $$
declare o ai_billing_sandbox.orders%rowtype; price text; amount integer;
begin
 perform pg_advisory_xact_lock(193741862,772106);
 if not exists(select 1 from ai_billing_sandbox.settings where singleton and enabled) or not exists(select 1 from ai_billing_sandbox.testers where user_id=p_user and expires_at>clock_timestamp()) then return null; end if;
 case p_plan
 when 'starter' then price:='price_1UsnreAHKBfu6wG2vAZg3GVm';amount:=500;
 when 'plus' then price:='price_1UsnrnAHKBfu6wG2MEIeni1f';amount:=1000;
 else return null;
 end case;
 select * into o from ai_billing_sandbox.orders where user_id=p_user and not closed;
 if found then return to_jsonb(o);end if;
 -- Store complete order parameters before calling Stripe. Never silently replace an unknown payment.
 insert into ai_billing_sandbox.orders(user_id,plan,price_id,amount_cents,return_url,expires_at)
 values(p_user,p_plan,price,amount,p_return_url,floor(extract(epoch from clock_timestamp()+interval '2 hours'))::bigint) returning * into o;
 return to_jsonb(o);
end;
$$;
create function public.ai_billing_sandbox_order(p_order uuid)
returns jsonb language sql security invoker stable set search_path='' as $$
 select to_jsonb(o) from ai_billing_sandbox.orders o where id=p_order
$$;
create function public.ai_billing_sandbox_by_subscription(p_subscription text)
returns jsonb language sql security invoker stable set search_path='' as $$
 select to_jsonb(o) from ai_billing_sandbox.orders o where subscription_id=p_subscription
$$;
create function public.ai_billing_sandbox_attach(p_order uuid,p_checkout text,p_state text,p_customer text,p_subscription text)
returns boolean language plpgsql security invoker volatile set search_path='' as $$
declare o ai_billing_sandbox.orders%rowtype;
begin
 perform pg_advisory_xact_lock(193741862,772106);
 select * into o from ai_billing_sandbox.orders where id=p_order;
 if not found or p_checkout is null or p_checkout not like 'cs_test_%' or p_state is null or p_state not in ('open','complete','expired') or (o.checkout_id is not null and o.checkout_id<>p_checkout) then return false;end if;
 if o.closed then return o.checkout_id=p_checkout; end if;
 if p_state='expired' then
   if o.subscription_id is not null or p_subscription is not null then return false;end if;
   update ai_billing_sandbox.orders set checkout_id=p_checkout,closed=true,version=version+1 where id=p_order;return true;
 end if;
 if p_state='complete' then
   if p_customer is null or p_subscription is null or p_customer not like 'cus_%' or p_subscription not like 'sub_%' or (o.customer_id is not null and o.customer_id<>p_customer) or (o.subscription_id is not null and o.subscription_id<>p_subscription) then return false;end if;
   if o.checkout_id=p_checkout and o.customer_id=p_customer and o.subscription_id=p_subscription then return true;end if;
   update ai_billing_sandbox.orders set checkout_id=p_checkout,customer_id=p_customer,subscription_id=p_subscription,version=version+1 where id=p_order;
 elsif o.checkout_id is null then
   update ai_billing_sandbox.orders set checkout_id=p_checkout,version=version+1 where id=p_order;
 end if;
 return true;
end;
$$;
-- CAS: a handler reads the order version, retrieves fresh Stripe state, then applies
-- under this lock. Concurrent reconciles retry; delayed events cannot overwrite new state.
create function public.ai_billing_sandbox_apply(p_order uuid,p_version bigint,p_subscription text,p_customer text,p_state text,p_invoice text,p_charge text,p_start bigint,p_end bigint,p_event text)
returns boolean language plpgsql security invoker volatile set search_path='' as $$
declare o ai_billing_sandbox.orders%rowtype; pp ai_billing_sandbox.periods%rowtype; start_ts timestamptz; end_ts timestamptz; blocked boolean;
begin
 perform pg_advisory_xact_lock(193741862,772106);
 if p_event is not null and exists(select 1 from ai_billing_sandbox.events where event_id=p_event) then return true;end if;
 select * into o from ai_billing_sandbox.orders where id=p_order;
 if not found or o.subscription_id is distinct from p_subscription or o.customer_id is distinct from p_customer or p_state is null or p_state not in ('paid','unpaid','terminal') then return false;end if;
 if o.closed then return p_state='terminal';end if;
 if o.version<>p_version then return false;end if;
 if p_state='paid' then
   if p_invoice is null or p_charge is null or p_invoice not like 'in_%' or p_charge not like 'ch_%' or p_start is null or p_end is null or p_end<=p_start or p_end-p_start>2678400+86400 then return false;end if;
   start_ts:=to_timestamp(p_start);end_ts:=to_timestamp(p_end);
   select exists(select 1 from ai_billing_sandbox.blocked_charges where charge_id=p_charge) into blocked;
   select * into pp from ai_billing_sandbox.periods where invoice_id=p_invoice;
   if found then
     if pp.order_id<>p_order or pp.charge_id<>p_charge or pp.plan<>o.plan or pp.starts_at<>start_ts or pp.ends_at<>end_ts then return false;end if;
     update ai_billing_sandbox.periods set revoked=blocked where invoice_id=p_invoice;
   else
     -- Do not grant a replacement invoice for the same billing period.
     if exists(select 1 from ai_billing_sandbox.periods where order_id=p_order and starts_at<end_ts and ends_at>start_ts) then return false;end if;
     insert into ai_billing_sandbox.periods values(p_invoice,p_order,p_charge,o.plan,start_ts,end_ts,blocked);
   end if;
   update ai_billing_sandbox.periods set revoked=true where order_id=p_order and invoice_id<>p_invoice and ends_at>clock_timestamp();
 else
   update ai_billing_sandbox.periods set revoked=true where order_id=p_order and ends_at>clock_timestamp();
 end if;
 update ai_billing_sandbox.orders set version=version+1,closed=(p_state='terminal') where id=p_order;
 if p_event is not null then insert into ai_billing_sandbox.events values(p_event,clock_timestamp()) on conflict do nothing;end if;
 return true;
end;
$$;
create function public.ai_billing_sandbox_risk(p_charge text,p_reason text,p_event text)
returns boolean language plpgsql security invoker volatile set search_path='' as $$
begin
 perform pg_advisory_xact_lock(193741862,772106);
 if p_charge is null or p_charge not like 'ch_%' or p_reason not in ('refund','dispute','early_fraud') then return false;end if;
 if p_event is not null and exists(select 1 from ai_billing_sandbox.events where event_id=p_event) then return true;end if;
 insert into ai_billing_sandbox.blocked_charges(charge_id,reason) values(p_charge,p_reason) on conflict do nothing;
 update ai_billing_sandbox.periods set revoked=true where charge_id=p_charge;
 if p_event is not null then insert into ai_billing_sandbox.events values(p_event,clock_timestamp()) on conflict do nothing;end if;
 return true;
end;
$$;
revoke all on function public.ai_billing_sandbox_status(uuid),public.ai_billing_sandbox_current(uuid),public.ai_billing_sandbox_begin(uuid,text,text),public.ai_billing_sandbox_order(uuid),public.ai_billing_sandbox_by_subscription(text),public.ai_billing_sandbox_attach(uuid,text,text,text,text),public.ai_billing_sandbox_apply(uuid,bigint,text,text,text,text,text,bigint,bigint,text),public.ai_billing_sandbox_risk(text,text,text) from public,anon,authenticated;
grant execute on function public.ai_billing_sandbox_status(uuid),public.ai_billing_sandbox_current(uuid),public.ai_billing_sandbox_begin(uuid,text,text),public.ai_billing_sandbox_order(uuid),public.ai_billing_sandbox_by_subscription(text),public.ai_billing_sandbox_attach(uuid,text,text,text,text),public.ai_billing_sandbox_apply(uuid,bigint,text,text,text,text,text,bigint,bigint,text),public.ai_billing_sandbox_risk(text,text,text) to service_role;
commit;
