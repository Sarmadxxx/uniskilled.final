do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
create schema auth; create schema private; grant usage on schema auth, public, private to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table public.users (id uuid primary key, full_name text, avatar_url text, cover_url text, created_at timestamptz default now(), suspended_at timestamptz,
  gender varchar, country varchar, city varchar, bio text, website_url text, linkedin_url text, github_url text, timezone varchar, language varchar, last_seen_at timestamptz, email_verified boolean);
create table public.tutor_profiles (user_id uuid primary key, bio text, gender varchar, country varchar);
-- The same policies and column grants as the live database (29 Dec 2026)
alter table public.users enable row level security; alter table public.tutor_profiles enable row level security;
create policy a on public.users for select to authenticated using (true);
create policy b on public.users for update to authenticated using (id = auth.uid());
create policy c on public.tutor_profiles for select using (true);
create policy d on public.tutor_profiles for update to authenticated using (user_id = auth.uid());
grant select (id, full_name, avatar_url, cover_url, created_at, suspended_at, gender, country, city, bio, website_url, linkedin_url, github_url, timezone, language, last_seen_at, email_verified), update on public.users to authenticated;
grant select (user_id, bio, gender, country) on public.tutor_profiles to authenticated; grant select (user_id, bio, country) on public.tutor_profiles to anon; grant update on public.tutor_profiles to authenticated;
create view public.tutor_places as select u.id, u.country from public.users u join public.tutor_profiles t on t.user_id = u.id; -- like public_tutors: runs as its owner
grant select on public.tutor_places to anon, authenticated;
insert into public.users (id, full_name, gender, country) values ('00000000-0000-0000-0000-00000000000a', 'Student', 'Female', 'Germany'), ('00000000-0000-0000-0000-00000000000b', 'Tutor', 'Male', 'Qatar');
insert into public.tutor_profiles values ('00000000-0000-0000-0000-00000000000b', 'Hi', 'Male', 'Qatar');
