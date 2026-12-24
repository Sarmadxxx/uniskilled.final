#!/usr/bin/env bash
# Local tests for real free times, including two students booking the same time at the same moment.
set -euo pipefail
cd "$(dirname "$0")"; DB=free_times_test
dropdb --if-exists $DB; createdb $DB
psql -qd $DB -v ON_ERROR_STOP=1 -f setup.sql -f ../../../supabase/migrations/20261224164011_real_free_times.sql
psql -qd $DB -f tests.sql
psql -qd $DB -c "delete from public.sessions"
for i in $(seq 20); do
  psql -qd $DB -c "set test.role='authenticated'; begin; insert into public.sessions(tutor_id,student_id,scheduled_date,scheduled_time) select '00000000-0000-0000-0000-00000000000b',gen_random_uuid(),current_date+30,'12:00'; select pg_sleep(0.05); commit" >/dev/null 2>&1 &
done; wait || true
n=$(psql -Atd $DB -c "select count(*) from public.sessions"); echo "20 students, same time, same moment: $n booking"; test "$n" = 1
dropdb $DB
