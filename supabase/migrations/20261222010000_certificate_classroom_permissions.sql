-- Keep the role lookup internal to the owner-run certificate checks.
-- Older installations have the visibility function directly in public.
do $$
declare
  visibility regprocedure := coalesce(to_regprocedure('private.can_view_tutor_certificates(uuid)'),
                                      to_regprocedure('public.can_view_tutor_certificates(uuid)'));
begin
  if (select count(*) from pg_proc p
      where p.oid in (visibility, 'public.certificate_request_guard()'::regprocedure)
        and p.prosecdef and p.proowner = (select proowner from pg_proc where oid='public.is_student(uuid)'::regprocedure)
     ) <> 2 then
    raise exception 'Verify certificate function owners and execution mode before revoking access';
  end if;
end $$;

revoke execute on function public.is_student(uuid) from public, anon, authenticated;
alter function public._has_tutor_profile(uuid) set search_path = public, pg_temp;
alter function public.classroom_heartbeat(uuid,boolean) set search_path = public, pg_temp;
alter function public.classroom_leave(uuid) set search_path = public, pg_temp;

-- The existing unique index begins with tutor_id and cannot efficiently serve
-- student-only lookups or the student foreign key during account deletion.
create index if not exists certificate_requests_student_idx
  on public.certificate_access_requests (student_id);

-- Keep the existing policy roles and commands. Evaluate stable identity and topic
-- as statement-level init plans. Compare UUIDs directly so the sessions PK can serve the lookup.
-- Reject malformed topics without attempting an invalid cast.
alter policy classroom_participants_receive on realtime.messages using (
  exists (select 1 from public.sessions s
    where s.id = (select substring(realtime.topic() from
      '^classroom:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?::|$)')::uuid)
      and (select auth.uid()) in (s.tutor_id,s.student_id)
      and s.status in ('confirmed','completed'))
);
alter policy classroom_participants_send on realtime.messages with check (
  exists (select 1 from public.sessions s
    where s.id = (select substring(realtime.topic() from
      '^classroom:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?::|$)')::uuid)
      and (select auth.uid()) in (s.tutor_id,s.student_id)
      and s.status in ('confirmed','completed'))
);
