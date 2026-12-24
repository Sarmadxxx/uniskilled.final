#!/bin/sh
# Applies the shared-paper migration twice to an empty local PostgreSQL and runs its permission tests.
# Usage: DATABASE=postgresql://localhost/throwaway tests/db/classroom_papers_local.sh   (never a real database)
set -e
case "$DATABASE" in *supabase*) echo "Refusing to run on a real database"; exit 1;; esac
P="psql -v ON_ERROR_STOP=1 -q $DATABASE"
$P <<'S'
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
create schema auth; create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
create function public.is_admin() returns boolean language sql stable as $f$ select false $f$;
create table public.sessions(id uuid primary key, tutor_id uuid, student_id uuid, status text);
alter table public.sessions enable row level security;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, unique(bucket_id, name));
alter table storage.objects enable row level security;
grant usage on schema auth, storage, public to anon, authenticated; grant all on storage.objects to anon, authenticated;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || x)::uuid from unnest(array['a','b','c']) x;
insert into public.sessions values ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000b','confirmed'),
 ('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000b','awaiting_payment');
S
cd "$(dirname "$0")/../.."
$P -f supabase/migrations/20261224180000_classroom_papers.sql 2>/dev/null
$P -f supabase/migrations/20261224180000_classroom_papers.sql 2>/dev/null
psql -q "$DATABASE" -f tests/db/classroom_papers_tests.sql
