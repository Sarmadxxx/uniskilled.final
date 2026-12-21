# Certificate and classroom database changes

This migration is independent of payment changes. Apply in staging first, as the schema owner in one transaction. Check the classroom policies exist, the classroom helpers and feed trigger helper are installed, and public.sessions.id is UUID. The owner check stops migration if certificate checks would lose their role lookup. The student index uses a normal index build, so schedule a quiet window if the request table is busy.

## Permission review

The connected database listed 14 client-callable security definer functions for signed-in accounts. Anonymous execution was disabled for all 14. This is a grant and dependency review, not a full authorization audit.

- The repository uses is_student through certificate visibility and request handling. Only those owner-run calls need to retain access. Verify any external clients before removing direct execution.
- Keep _has_tutor_profile available because the feed trigger runs under the caller’s privileges. Pin pg_temp last for it and the two classroom functions.
- Keep admin_list_users behind the existing is_admin check. Verify the admin dashboard and ordinary account denial after staging deployment.
- Keep account, notification, meeting link, review and language functions unchanged. Further restrictions require testing their user workflows.
- The four non-study tables without RLS policies already have service-only grants among the API roles reviewed. Do not add broad policies to silence advisor notices.

## Verification

Run psql -v ON_ERROR_STOP=1 -f tests/db/permissions-local.sql in an empty disposable database. The fixture uses synthetic roles, certificate checks and 10,000 sessions. Inspect the plan for sessions_pkey. It does not reproduce all production policies or measure live latency.

In staging, exercise certificate request and approval as distinct users. Verify a booked pair can send and receive classroom messages, strangers cannot, and a cancelled session cannot join. Check the Supabase advisors again. The classroom change preserves existing status and participant rules. It does not introduce new time limits.

For rollback restore the two classroom policy expressions from 20261013200000_classroom.sql, restore the previous search paths on the three helpers, grant execute on public.is_student(uuid) to authenticated if required, and remove only the newly created certificate_requests_student_idx. Do not rerun the entire historical migration because it also configures a testing switch.
