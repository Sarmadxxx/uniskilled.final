-- A tutor's blocked times and the reasons they wrote are theirs alone. The public profile only needs the dates of fully blocked days.
create function private.tutor_blocked_days(p_tutor uuid) returns setof date
language sql stable security definer set search_path = '' as $$
  select distinct blocked_date from public.tutor_blocked_slots
  where tutor_id = p_tutor and all_day and blocked_date between current_date - 1 and current_date + 60
$$;
create function public.tutor_blocked_days(p_tutor uuid) returns setof date
language sql stable security invoker set search_path = '' as $$ select private.tutor_blocked_days(p_tutor) $$;
revoke all on function private.tutor_blocked_days(uuid), public.tutor_blocked_days(uuid) from public;
grant execute on function private.tutor_blocked_days(uuid), public.tutor_blocked_days(uuid) to anon, authenticated;

drop policy tbs_select_public on public.tutor_blocked_slots;
create policy tbs_select_own_or_admin on public.tutor_blocked_slots for select to authenticated
  using (tutor_id = (select auth.uid()) or (select public.is_admin()));
revoke select on public.tutor_blocked_slots from anon;
