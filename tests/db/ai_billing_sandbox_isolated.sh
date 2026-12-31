#!/usr/bin/env bash
# The previous quota/entitlement tests create the isolated Postgres instance and fictional users.
set -euo pipefail
[[ "${AI_QUOTA_CI_ISOLATED:-}" == yes && "${PGHOST:-}" == 127.0.0.1 && "${PGDATABASE:-}" == ai_quota_ci ]] || exit 1
cd "$(dirname "$0")/../.."
q(){ psql -X -qAt -v ON_ERROR_STOP=1 --no-password "$@"; }
[[ "$(q -c "select current_database()='ai_quota_ci' and to_regnamespace('ai_billing_sandbox') is null")" == t ]] || exit 1
q -f docs/ai-billing-sandbox-proposed.sql
assert(){ local result;result="$(q -c "$1")";[[ "$result" == t ]] || { echo "FAIL: $2 ($result)" >&2;exit 1; };echo "PASS: $2"; }
uid(){ printf "md5('ai-ci-user-%s')::uuid" "$1"; }
u=$(uid 4);u2=$(uid 5);denied=$(uid 6);url='https://preview.example.com/studyhq.html?aiPreview=1&aiBillingSandbox=1'
assert "select not has_function_privilege('authenticated','public.ai_billing_sandbox_begin(uuid,text,text)','EXECUTE') and not has_function_privilege('anon','public.ai_billing_sandbox_apply(uuid,bigint,text,text,text,text,text,bigint,bigint,text)','EXECUTE') and not has_schema_privilege('authenticated','ai_billing_sandbox','USAGE')" 'client cannot create orders or grant credits'
assert "select bool_and(relrowsecurity) from pg_class where relnamespace='ai_billing_sandbox'::regnamespace and relkind='r'" 'RLS on every sandbox table'
assert "set role service_role; select public.ai_billing_sandbox_status($u)->>'enabled'='false' and public.ai_billing_sandbox_begin($u,'starter','$url') is null" 'sandbox disabled by default'
q -c "update ai_billing_sandbox.settings set enabled=true; insert into ai_billing_sandbox.testers values($u,now()+interval '1 hour'),($u2,now()+interval '1 hour'),($denied,now()-interval '1 minute')"
assert "set role service_role; select public.ai_billing_sandbox_begin($denied,'starter','$url') is null and public.ai_billing_sandbox_status($denied)->>'enabled'='false'" 'expired tester cannot create checkout'
tmp=$(mktemp -d);trap 'rm -rf "$tmp"' EXIT
pids=()
for i in 1 2 3 4; do q -c "set role service_role; select public.ai_billing_sandbox_begin($u,'starter','$url')->>'id'" >"$tmp/$i" & pids+=("$!");done
for pid in "${pids[@]}";do wait "$pid";done
[[ $(cat "$tmp"/[1-4] |sort -u|wc -l) == 1 ]] || { echo 'FAIL: concurrent order creation';exit 1;}
o=$(cat "$tmp/1")
assert "select count(*)=1 from ai_billing_sandbox.orders where user_id=$u and not closed" 'four concurrent checkout requests create only one durable operation'
assert "set role service_role; select public.ai_billing_sandbox_begin($u,'plus','$url')->>'id'='$o' and public.ai_billing_sandbox_begin($u,'plus','$url')->>'plan'='starter'" 'plan switching cannot create a duplicate checkout'
assert "set role service_role; select public.ai_billing_sandbox_status($u)->>'state'='checkout_pending'" 'order alone grants no credits'
assert "set role service_role; select public.ai_billing_sandbox_attach('$o','cs_test_fixture','open',null,null)" 'attach sandbox session'
assert "set role service_role; select not public.ai_billing_sandbox_attach('$o','cs_test_different','complete','cus_fixture','sub_fixture') and not public.ai_billing_sandbox_attach('$o','cs_live_fixture','complete','cus_fixture','sub_fixture')" 'reject changed checkout and live-mode session'
assert "set role service_role; select public.ai_billing_sandbox_attach('$o','cs_test_fixture','complete','cus_fixture','sub_fixture')" 'verified session binds customer and subscription'
assert "set role service_role; select public.ai_billing_sandbox_status($u)->>'state'='payment_pending'" 'completed checkout is not proof of paid entitlement'
start=$(q -c "select floor(extract(epoch from now()-interval '1 day'))::bigint")
end=$((start+2678400))
version=$(q -c "select version from ai_billing_sandbox.orders where id='$o'")
assert "set role service_role; select public.ai_billing_sandbox_apply('$o',$version,'sub_fixture','cus_fixture','paid','in_paid_fixture','ch_paid_fixture',$start,$end,'evt_paid')" 'verified paid invoice grants sandbox period'
assert "set role service_role; select public.ai_billing_sandbox_status($u)->>'state'='paid' and (public.ai_billing_sandbox_status($u)->>'creditsIncluded')::int=100" 'starter shows 100 sandbox credits'
assert "select count(*)=0 from ai_subscription_private.periods where user_id=$u" 'sandbox payment can never create a live entitlement'
assert "set role service_role; select public.ai_billing_sandbox_apply('$o',$version,'sub_fixture','cus_fixture','paid','in_paid_fixture','ch_paid_fixture',$start,$end,'evt_paid')" 'duplicate webhook idempotent'
assert "select count(*)=1 from ai_billing_sandbox.periods" 'duplicate does not grant another period'
assert "set role service_role; select not public.ai_billing_sandbox_apply('$o',$version,'sub_fixture','cus_fixture','unpaid',null,null,null,null,'evt_old')" 'stale concurrent update rejected by CAS'
version=$(q -c "select version from ai_billing_sandbox.orders where id='$o'")
assert "set role service_role; select public.ai_billing_sandbox_apply('$o',$version,'sub_fixture','cus_fixture','unpaid',null,null,null,null,'evt_failed')" 'failed payment suspends entitlement'
assert "set role service_role; select public.ai_billing_sandbox_status($u)->>'state'='payment_pending'" 'no paid credits while payment failed'
version=$(q -c "select version from ai_billing_sandbox.orders where id='$o'")
assert "set role service_role; select public.ai_billing_sandbox_apply('$o',$version,'sub_fixture','cus_fixture','paid','in_paid_fixture','ch_paid_fixture',$start,$end,'evt_recovered')" 'confirmed recovery restores original paid period'
assert "select count(*)=1 and bool_and(not revoked) from ai_billing_sandbox.periods" 'payment recovery does not reset or duplicate credits'
assert "set role service_role; select public.ai_billing_sandbox_risk('ch_paid_fixture','refund','evt_refund')" 'refund blocks underlying charge'
version=$(q -c "select version from ai_billing_sandbox.orders where id='$o'")
assert "set role service_role; select public.ai_billing_sandbox_apply('$o',$version,'sub_fixture','cus_fixture','paid','in_paid_fixture','ch_paid_fixture',$start,$end,'evt_late_paid')" 'late paid event processed but risk blocks entitlement'
assert "select bool_and(revoked) from ai_billing_sandbox.periods" 'late event cannot undo risk revocation'
# New billing period (future time) gets a new invoice, never a duplicate period.
next=$((end+2592000));version=$(q -c "select version from ai_billing_sandbox.orders where id='$o'")
assert "set role service_role; select public.ai_billing_sandbox_apply('$o',$version,'sub_fixture','cus_fixture','paid','in_renewal','ch_renewal',$end,$next,'evt_renewed')" 'paid renewal creates separate billing period'
assert "select count(*)=2 from ai_billing_sandbox.periods where order_id='$o'" 'only one allowance per paid invoice'
version=$(q -c "select version from ai_billing_sandbox.orders where id='$o'")
assert "set role service_role; select public.ai_billing_sandbox_apply('$o',$version,'sub_fixture','cus_fixture','terminal',null,null,null,null,'evt_cancel')" 'terminal cancellation closes order'
assert "set role service_role; select public.ai_billing_sandbox_status($u)->>'state'='subscription_required' and not public.ai_billing_sandbox_apply('$o',$version,'sub_fixture','cus_fixture','paid','in_renewal','ch_renewal',$end,$next,'evt_after_cancel')" 'late event cannot reopen canceled subscription'
# Fraud before the payment event is permanently remembered.
o2=$(q -c "set role service_role;select public.ai_billing_sandbox_begin($u2,'plus','$url')->>'id'")
assert "set role service_role; select public.ai_billing_sandbox_attach('$o2','cs_test_plus','complete','cus_plus','sub_plus') and public.ai_billing_sandbox_risk('ch_risk_early','early_fraud','evt_early')" 'risk can be recorded before invoice arrives'
v2=$(q -c "select version from ai_billing_sandbox.orders where id='$o2'")
assert "set role service_role; select public.ai_billing_sandbox_apply('$o2',$v2,'sub_plus','cus_plus','paid','in_plus','ch_risk_early',$start,$end,'evt_plus')" 'early fraud invoice reconciled without usable entitlement'
assert "set role service_role; select public.ai_billing_sandbox_status($u2)->>'state'='payment_pending'" 'early fraud blocks Plus entitlement'
echo 'All isolated Stripe sandbox billing SQL checks passed.'
