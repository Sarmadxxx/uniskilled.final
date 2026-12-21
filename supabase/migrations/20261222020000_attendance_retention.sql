-- Service job only. Keep the existing 365-day cutoff and 500-row batch.
create or replace function public.prune_expired_attendance()
returns integer language sql security invoker set search_path = public, pg_temp as $$
  with eligible as (
    select a.id from public.classroom_attendance a
    where a.joined_at < statement_timestamp() - interval '8760 hours'
      and not exists (
        select 1 from public.disputes d where d.session_id = a.session_id
          and d.status in ('open','under_review')
      )
    order by a.joined_at, a.id
    limit 500 for update of a skip locked
  ), removed as (
    delete from public.classroom_attendance a using eligible e
    where a.id=e.id returning a.id
  )
  select count(*)::integer from removed;
$$;
revoke all on function public.prune_expired_attendance() from public, anon, authenticated;
grant execute on function public.prune_expired_attendance() to service_role;
