#!/usr/bin/env bash
# Never point this destructive fixture at a real DB. The CI job starts a disposable Postgres service.
set -euo pipefail
[[ "${AI_QUOTA_CI_ISOLATED:-}" == yes && "${PGHOST:-}" == 127.0.0.1 && "${PGDATABASE:-}" == ai_quota_ci ]] || {
  echo 'Refusing to run outside the isolated AI quota test database.' >&2; exit 1;
}
cd "$(dirname "$0")/../.."
psqlq() { psql -X -qAt -v ON_ERROR_STOP=1 --no-password "$@"; }
[[ "$(psqlq -c "select current_database() = 'ai_quota_ci' and to_regclass('auth.users') is null and to_regnamespace('ai_syllabus_private') is null")" == t ]] || { echo 'Refusing to run against a non-empty DB.' >&2; exit 1; }
psqlq <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users select md5('ai-ci-user-'||i)::uuid from generate_series(1,30) i;
SQL
psqlq -f docs/ai-syllabus-quota-proposed.sql
psqlq <<'SQL'
insert into ai_syllabus_private.access
select id,'synthetic',now()+interval '1 hour' from auth.users
where id not in (md5('ai-ci-user-29')::uuid,md5('ai-ci-user-30')::uuid);
insert into ai_syllabus_private.access values(md5('ai-ci-user-30')::uuid,'synthetic',now()-interval '1 minute');
SQL

assert() { local result; result="$(psqlq -c "$1")"; [[ "$result" == t ]] || { echo "Assertion failed: $2 (got $result)" >&2; exit 1; }; echo "PASS: $2"; }
assert "select not has_schema_privilege('anon','ai_syllabus_private','USAGE') and not has_schema_privilege('authenticated','ai_syllabus_private','USAGE')" "client roles cannot access private schema"
assert "select not has_function_privilege('anon','public.ai_syllabus_preview_status(uuid,text)','EXECUTE') and not has_function_privilege('authenticated','public.ai_syllabus_preview_status(uuid,text)','EXECUTE') and not has_function_privilege('anon','public.ai_syllabus_preview_reserve(uuid,text,uuid)','EXECUTE') and not has_function_privilege('authenticated','public.ai_syllabus_preview_reserve(uuid,text,uuid)','EXECUTE')" "client roles cannot invoke quota RPCs"
assert "select bool_and(relrowsecurity) from pg_class where oid in ('ai_syllabus_private.access'::regclass,'ai_syllabus_private.requests'::regclass)" "RLS on both quota tables"
assert "select has_table_privilege('service_role','ai_syllabus_private.requests','INSERT') and not has_table_privilege('service_role','ai_syllabus_private.requests','DELETE') and not has_table_privilege('service_role','ai_syllabus_private.access','UPDATE')" "service role cannot refund reservations or change allowlist through table grants"
assert "select not bool_or(prosecdef) from pg_proc where oid in ('public.ai_syllabus_preview_status(uuid,text)'::regprocedure,'public.ai_syllabus_preview_reserve(uuid,text,uuid)'::regprocedure)" "RPCs do not escalate through SECURITY DEFINER"
for role in anon authenticated; do
  if psqlq -c "set role $role; select public.ai_syllabus_preview_reserve(md5('ai-ci-user-1')::uuid,'synthetic',md5('unauthorized')::uuid)" >/dev/null 2>&1; then
    echo "$role unexpectedly invoked reserve" >&2; exit 1
  fi
done
echo 'PASS: actual client role calls denied'
assert "set role service_role; select public.ai_syllabus_preview_status(md5('ai-ci-user-29')::uuid,'synthetic') is null and public.ai_syllabus_preview_status(md5('ai-ci-user-30')::uuid,'synthetic') is null and public.ai_syllabus_preview_status(md5('ai-ci-user-1')::uuid,'paid_private') is null" "uninvited, expired and wrong-mode accounts denied"
assert "set role service_role; select public.ai_syllabus_preview_reserve(md5('ai-ci-user-1')::uuid,'synthetic',md5('request-1')::uuid)" "authorized reservation succeeds"
assert "set role service_role; select not public.ai_syllabus_preview_reserve(md5('ai-ci-user-1')::uuid,'synthetic',md5('request-1')::uuid) and not public.ai_syllabus_preview_reserve(md5('ai-ci-user-1')::uuid,'synthetic',md5('request-2')::uuid)" "duplicate and immediate second attempt rejected"
assert "select count(*)=1 from ai_syllabus_private.requests" "rejected requests did not reserve budget"
assert "set role service_role; select (public.ai_syllabus_preview_status(md5('ai-ci-user-1')::uuid,'synthetic')->>'remainingDay')::int=2 and (public.ai_syllabus_preview_status(md5('ai-ci-user-1')::uuid,'synthetic')->>'remainingMonth')::int=19" "quota remaining reflects reservation"

# Isolate concurrent platform-day-limit scenario (all accounts fictional).
psqlq -c 'truncate ai_syllabus_private.requests'
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
pids=()
for i in $(seq 1 20); do
  psqlq -c "set role service_role; select public.ai_syllabus_preview_reserve(md5('ai-ci-user-'||$i)::uuid,'synthetic',md5('concurrent-'||$i)::uuid)" >"$tmp/$i" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
count_true="$(grep -l '^t$' "$tmp"/* | wc -l)"
count_false="$(grep -l '^f$' "$tmp"/* | wc -l)"
[[ "$count_true" == 10 && "$count_false" == 10 ]] || { echo "Concurrent cap failure: $count_true accepted, $count_false rejected" >&2; exit 1; }
assert "select count(*)=10 from ai_syllabus_private.requests" "20 concurrent accounts cannot exceed 10 platform attempts"
assert "set role service_role; select (public.ai_syllabus_preview_status(md5('ai-ci-user-25')::uuid,'synthetic')->>'remainingDay')::int=0" "platform day limit visible to unused account"

# Seed explicit rows to verify month counters independently of API calls.
psqlq -c "truncate ai_syllabus_private.requests; insert into ai_syllabus_private.requests select md5('month-'||i)::uuid,md5('ai-ci-user-1')::uuid,date_trunc('month',now() at time zone 'UTC') at time zone 'UTC' from generate_series(1,20) i"
assert "set role service_role; select (public.ai_syllabus_preview_status(md5('ai-ci-user-1')::uuid,'synthetic')->>'remainingMonth')::int=0 and not public.ai_syllabus_preview_reserve(md5('ai-ci-user-1')::uuid,'synthetic',md5('over-user-month')::uuid)" "20 individual monthly attempts enforced"
psqlq -c "insert into ai_syllabus_private.requests select md5('global-month-'||i)::uuid,md5('ai-ci-user-2')::uuid,date_trunc('month',now() at time zone 'UTC') at time zone 'UTC' from generate_series(1,80) i"
assert "set role service_role; select (public.ai_syllabus_preview_status(md5('ai-ci-user-25')::uuid,'synthetic')->>'remainingMonth')::int=0 and not public.ai_syllabus_preview_reserve(md5('ai-ci-user-25')::uuid,'synthetic',md5('over-global-month')::uuid)" "100 global monthly attempts enforced"
assert "set role service_role; set time zone 'Pacific/Honolulu'; select (public.ai_syllabus_preview_status(md5('ai-ci-user-25')::uuid,'synthetic')->>'remainingMonth')::int=0" "quota month uses UTC rather than database session timezone"
psqlq -c "delete from auth.users where id=md5('ai-ci-user-1')::uuid"
assert "select count(*)=100 from ai_syllabus_private.requests" "account deletion does not refill global quota"
assert "set role service_role; select public.ai_syllabus_preview_status(md5('ai-ci-user-1')::uuid,'synthetic') is null" "account deletion revokes access"
echo 'All isolated AI quota checks passed.'
