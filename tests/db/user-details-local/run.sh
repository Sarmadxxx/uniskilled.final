#!/usr/bin/env bash
# Local test of the two "my details" migrations: others can't read them, owners can read and save their own.
set -euo pipefail
cd "$(dirname "$0")"; DB=user_details_test; M=../../../supabase/migrations
dropdb --if-exists $DB; createdb $DB
psql -qd $DB -v ON_ERROR_STOP=1 -f setup.sql -f $M/20261229130000_my_details.sql -f $M/20261229140000_private_user_details.sql
psql -qAtd $DB -v ON_ERROR_STOP=1 -f tests.sql
dropdb $DB
