#!/usr/bin/env bash
# Disposable isolated PostgreSQL fixture only; no real customer, payment or API calls.
set -euo pipefail
[[ "${AI_QUOTA_CI_ISOLATED:-}" == yes && "${PGHOST:-}" == 127.0.0.1 && "${PGDATABASE:-}" == ai_quota_ci ]] || { echo 'Refusing non-isolated database' >&2; exit 1; }
cd "$(dirname "$0")/../.."
q(){ psql -X -qAt -v ON_ERROR_STOP=1 --no-password "$@"; }
[[ "$(q -c "select current_database()='ai_quota_ci' and to_regnamespace('ai_subscription_private') is null and to_regclass('auth.users') is not null")" == t ]] || exit 1
q -f docs/ai-subscription-proposed.sql
assert(){ local result; result="$(q -c "$1")"; [[ "$result" == t ]] || { echo "FAIL: $2 ($result)" >&2; exit 1; }; echo "PASS: $2"; }
uid(){ printf "md5('ai-ci-user-%s')::uuid" "$1"; }
# The preceding preview test deleted user 1; use other seeded fictional identities.
u=$(uid 2); plus=$(uid 3); empty=$(uid 29); exp=$(uid 30)
assert "select not has_function_privilege('authenticated','public.ai_subscription_status(uuid)','EXECUTE') and not has_function_privilege('anon','public.ai_subscription_reserve(uuid,uuid)','EXECUTE') and not has_function_privilege('authenticated','public.ai_subscription_settle(uuid,uuid,boolean)','EXECUTE')" 'client cannot read, reserve or settle credits'
assert "select not has_table_privilege('service_role','ai_subscription_private.periods','INSERT') and not has_table_privilege('service_role','ai_subscription_private.settings','UPDATE')" 'generation service cannot grant paid subscriptions or increase budget'
assert "select bool_and(relrowsecurity) from pg_class where oid in ('ai_subscription_private.periods'::regclass,'ai_subscription_private.requests'::regclass,'ai_subscription_private.settings'::regclass)" 'RLS on private tables'
assert "set role service_role; select public.ai_subscription_status($u)->>'state'='disabled' and not public.ai_subscription_reserve($u,md5('disabled')::uuid)" 'disabled by default'
q -c "update ai_subscription_private.settings set enabled=true; insert into ai_subscription_private.periods values($u,'sub_fixture_2','invoice_fixture_2','starter',now()-interval '1 day',now()+interval '29 days',false),($plus,'sub_fixture_3','invoice_fixture_3','plus',now()-interval '1 day',now()+interval '29 days',false),($exp,'sub_fixture_30','invoice_fixture_30','starter',now()-interval '31 days',now()-interval '1 day',false)"
assert "set role service_role; select public.ai_subscription_status($empty)->>'state'='subscription_required' and not public.ai_subscription_reserve($empty,md5('unpaid')::uuid) and public.ai_subscription_status($exp)->>'state'='subscription_required'" 'unpaid and expired accounts denied'
assert "set role service_role; select (public.ai_subscription_status($u)->>'creditsRemaining')::int=100 and (public.ai_subscription_status($plus)->>'creditsRemaining')::int=250" 'correct plan allowance'
assert "set role service_role; select public.ai_subscription_reserve($u,md5('reserved')::uuid)" 'paid account reserves one credit'
assert "set role service_role; select (public.ai_subscription_status($u)->>'creditsRemaining')::int=99 and not public.ai_subscription_reserve($u,md5('reserved')::uuid) and not public.ai_subscription_reserve($u,md5('cooldown')::uuid)" 'reservation immediately consumes allowance, duplicate and rapid retry denied'
assert "set role service_role; select not public.ai_subscription_settle($plus,md5('reserved')::uuid,false) and public.ai_subscription_settle($u,md5('reserved')::uuid,false)" 'only correct user reservation can be released'
assert "set role service_role; select (public.ai_subscription_status($u)->>'creditsRemaining')::int=100 and (public.ai_subscription_status($u)->>'remainingDay')::int=19 and not public.ai_subscription_settle($u,md5('reserved')::uuid,false)" 'failure restores credit but not technical attempt; settle idempotent'
# Seed 99 delivered credits in the actual active invoice period; two concurrent requests compete for last credit.
q -c "truncate ai_subscription_private.requests; insert into ai_subscription_private.requests select md5('spent-'||i)::uuid,$u,'invoice_fixture_2',now()-interval '12 hours'-interval '1 day','delivered' from generate_series(1,99)i"
tmp=$(mktemp -d);trap 'rm -rf "$tmp"' EXIT
for i in 1 2; do q -c "set role service_role; select public.ai_subscription_reserve($u,md5('last-'||$i)::uuid)" >"$tmp/$i" & done
wait
[[ $(grep -l '^t$' "$tmp"/*|wc -l) == 1 && $(grep -l '^f$' "$tmp"/*|wc -l) == 1 ]] || { echo 'FAIL: concurrent last credit' >&2; exit 1; }
assert "set role service_role; select (public.ai_subscription_status($u)->>'creditsRemaining')::int=0 and not public.ai_subscription_reserve($u,md5('exhausted')::uuid)" 'one concurrent final credit only; exhaustion hard stops AI'
q -c "update ai_subscription_private.periods set revoked=true where user_id=$u"
assert "set role service_role; select public.ai_subscription_status($u)->>'state'='subscription_required' and not public.ai_subscription_reserve($u,md5('revoked')::uuid)" 'refund or cancellation revocation stops access'
q -c "insert into ai_subscription_private.periods values($u,'sub_fixture_2','invoice_new','starter',now()-interval '1 second',now()+interval '29 days',false)"
assert "set role service_role; select (public.ai_subscription_status($u)->>'creditsRemaining')::int=100" 'new paid billing period resets allowance, no rollover'
q -c "insert into ai_subscription_private.periods values($u,'sub_fixture_conflict','invoice_conflict','plus',now()-interval '2 seconds',now()+interval '29 days',false)"
assert "set role service_role; select public.ai_subscription_status($u)->>'state'='subscription_required'" 'overlap fails closed'
q -c "update ai_subscription_private.settings set max_daily=1,max_monthly=1; truncate ai_subscription_private.requests"
assert "set role service_role; select public.ai_subscription_reserve($plus,md5('global-last')::uuid)" 'last platform budget attempt succeeds'
assert "set role service_role; select (public.ai_subscription_status($plus)->>'remainingMonth')::int=0 and not public.ai_subscription_reserve($plus,md5('global-exhausted')::uuid)" 'global spend budget cannot be exceeded'
q -c "delete from auth.users where id=$plus"
assert "select count(*)=1 from ai_subscription_private.requests" 'account deletion does not refill global spend budget'
echo 'All isolated subscription checks passed.'
