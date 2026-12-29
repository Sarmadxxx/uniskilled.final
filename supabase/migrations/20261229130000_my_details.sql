-- Step 1 of 2: a person reads their own gender, country and city through this function (tutor profile, edit form).
-- Safe on its own: nothing is taken away yet. Step 2 closes direct reading once the site uses this.
create function public.get_my_details() returns table (gender text, country text, city text)
language sql stable security definer set search_path = '' as $$
  select u.gender::text, u.country::text, u.city::text from public.users u where u.id = (select auth.uid())
$$;
revoke all on function public.get_my_details() from public, anon;
grant execute on function public.get_my_details() to authenticated;
