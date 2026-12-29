create function pg_temp.blocked(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when insufficient_privilege then return true; end $$;
create function pg_temp.ok(name text, v boolean) returns text language plpgsql as $$ begin if v is not true then raise exception 'FAILED: %', name; end if; return 'ok  ' || name; end $$;
set test.uid = '00000000-0000-0000-0000-00000000000a'; set role authenticated;
select pg_temp.ok('others'' ' || c || ' is closed', pg_temp.blocked(format('select %I from public.users', c)))
  from unnest(array['gender','country','city','bio','website_url','linkedin_url','github_url','timezone','language','last_seen_at','email_verified']) c;
select pg_temp.ok('a tutor''s gender is closed', pg_temp.blocked('select gender from public.tutor_profiles'));
select pg_temp.ok('names and photos still work (messages, booking)', (select count(*) from (select id, full_name, avatar_url, cover_url, created_at from public.users) x) = 2);
select pg_temp.ok('I read my own details, and only mine', (select array_agg(gender || country) from public.get_my_details()) = array['FemaleGermany']);
update public.users set gender = 'Other', country = 'France' where id = auth.uid();
select pg_temp.ok('I can still save them', (select gender || country from public.get_my_details()) = 'OtherFrance');
update public.users set country = 'X' where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.ok('a tutor''s published country still shows, unchanged', (select country from public.tutor_places) = 'Qatar');
set role anon; set test.uid = '';
select pg_temp.ok('visitors cannot call get_my_details', pg_temp.blocked('select * from public.get_my_details()'));
select pg_temp.ok('visitors still see a tutor''s country', (select country from public.tutor_places) = 'Qatar');
