-- Shared paper permissions, tried as real people. Run on a throwaway database only (see the header of
-- tests/db/classroom_papers_local.sh). Every line must say PASS.
\set QUIET 1
\set ON_ERROR_STOP 1
create schema testkit;
create function testkit.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(u, ''), false) $$;
create function testkit.try(q text) returns text language plpgsql as $$ declare r text; begin execute q into r; return coalesce(r, 'null'); exception when others then return 'ERR ' || sqlstate; end $$;
grant usage on schema testkit to public;
\pset tuples_only on
set role authenticated;
\set L '''11111111-1111-1111-1111-111111111111'''
\set U '''22222222-2222-2222-2222-222222222222'''
\set H '''/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'''
create temp table t(n int generated always as identity, name text, got text, want text);
select testkit.as_user('00000000-0000-0000-0000-00000000000a') \g /dev/null
insert into t(name, got, want) values
 ('tutor saves first copy', testkit.try('select public.classroom_paper_save(' || quote_literal(:L) || ', 0, ''[1]'')'), '1'),
 ('second "first copy" is refused, not overwritten', testkit.try('select public.classroom_paper_save(' || quote_literal(:L) || ', 0, ''[2]'')'), 'null');
select testkit.as_user('00000000-0000-0000-0000-00000000000b') \g /dev/null
insert into t(name, got, want) values
 ('student reads it', testkit.try('select doc::text from public.classroom_papers'), '[1]'),
 ('student saves on top', testkit.try('select public.classroom_paper_save(' || quote_literal(:L) || ', 1, ''[1,2]'')'), '2'),
 ('an old revision is refused', testkit.try('select public.classroom_paper_save(' || quote_literal(:L) || ', 1, ''[9]'')'), 'null'),
 ('not a list is refused', testkit.try('select public.classroom_paper_save(' || quote_literal(:L) || ', 2, ''{}'')'), 'ERR 22023'),
 ('writing the table directly is refused', testkit.try('update public.classroom_papers set doc = ''[]'' returning 1'), 'ERR 42501'),
 ('unpaid lesson is refused', testkit.try('select public.classroom_paper_save(' || quote_literal(:U) || ', 0, ''[1]'')'), 'ERR 42501'),
 ('student adds a file', testkit.try('insert into storage.objects(bucket_id,name) values (''classroom-files'',' || quote_literal(:L || :H) || ') returning 1'), '1'),
 ('odd file names are refused', testkit.try('insert into storage.objects(bucket_id,name) values (''classroom-files'',' || quote_literal(:L || '/../x.html') || ') returning 1'), 'ERR 42501'),
 ('files cannot be deleted', testkit.try('with d as (delete from storage.objects returning 1) select count(*) from d'), '0');
select testkit.as_user('00000000-0000-0000-0000-00000000000c') \g /dev/null
insert into t(name, got, want) values
 ('a stranger reads nothing', testkit.try('select count(*) from public.classroom_papers'), '0'),
 ('a stranger cannot save', testkit.try('select public.classroom_paper_save(' || quote_literal(:L) || ', 2, ''[]'')'), 'ERR 42501'),
 ('a stranger sees no files', testkit.try('select count(*) from storage.objects'), '0'),
 ('a stranger cannot add files', testkit.try('insert into storage.objects(bucket_id,name) values (''classroom-files'',' || quote_literal(:L || replace(:H, 'a', 'b')) || ') returning 1'), 'ERR 42501');
select testkit.as_user('00000000-0000-0000-0000-00000000000b') \g /dev/null
select testkit.try('insert into storage.objects(bucket_id,name) values (''classroom-files'',' || quote_literal(:L || '/' || lpad(to_hex(i), 64, '0')) || ') returning 1') from generate_series(1, 45) i \g /dev/null
insert into t(name, got, want) values ('at most 40 files per lesson', testkit.try('select count(*) from storage.objects'), '40');
create temp table keep as select * from t;
grant all on keep to public;
reset role; set role anon;
select testkit.as_user(null) \g /dev/null
select case when testkit.try('select count(*) from public.classroom_papers') = 'ERR 42501' and testkit.try('select public.classroom_member(''x'')') = 'ERR 42501' then 'PASS' else 'FAIL' end || '  signed-out visitors get nothing';
reset role;
select case when got = want then 'PASS' else 'FAIL' end || '  ' || name || case when got = want then '' else ' (got ' || got || ')' end from keep order by n;
