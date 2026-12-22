-- Syllabus library: access and matching, on a local Postgres. Every row must show pass = t.
--   createdb syl_test; psql -d syl_test -f setup.sql -f <release1 migration> -f syllabus_tests.sql  (this file loads the syllabus migration)
CREATE TABLE public.student_profiles (user_id uuid UNIQUE REFERENCES public.users(id) ON DELETE CASCADE, university text);
CREATE TABLE public.tutor_profiles (user_id uuid UNIQUE REFERENCES public.users(id) ON DELETE CASCADE, location text);
INSERT INTO public.users VALUES ('33333333-3333-3333-3333-333333333333','c@x'),('44444444-4444-4444-4444-444444444444','d@x'),('55555555-5555-5555-5555-555555555555','e@x');
INSERT INTO public.student_profiles VALUES ('11111111-1111-1111-1111-111111111111','TU Berlin'),('22222222-2222-2222-2222-222222222222','Technische Universität Berlin'),
  ('33333333-3333-3333-3333-333333333333','Qatar University'),('44444444-4444-4444-4444-444444444444','the technical university of berlin');
\ir ../../../supabase/migrations/20261222220000_study_syllabus.sql
\ir ../../../supabase/migrations/20261222220000_study_syllabus.sql
CREATE TEMP TABLE res (n serial, test text, pass boolean); GRANT ALL ON res TO PUBLIC; GRANT ALL ON SEQUENCE res_n_seq TO PUBLIC;
CREATE FUNCTION pg_temp.fails(p text) RETURNS text LANGUAGE plpgsql AS $f$ BEGIN EXECUTE p; RETURN NULL; EXCEPTION WHEN OTHERS THEN RETURN SQLERRM; END $f$;
CREATE FUNCTION pg_temp.me(p text) RETURNS void LANGUAGE sql AS $f$ SELECT set_config('request.jwt.claim.sub', p, false) $f$;
SET ROLE authenticated;
SELECT pg_temp.me('11111111-1111-1111-1111-111111111111') \g /dev/null
INSERT INTO public.study_syllabi (course_label, weeks, dates) VALUES ('STAT 201 Statistics II',
  '[{"n":1,"title":"Intro","evil":"x"},{"n":2,"title":"See https://spam.example"},{"n":3,"title":"Probability","date":"2026-10-26"},{"n":4,"title":"Mail me a@b.de"},{"n":5,"title":"Tests"}]',
  '[{"title":"Midterm","date":"2026-12-01","kind":"exam","weight":30},{"title":"No date"},{"title":"Essay","date":"2026-12-09","weight":900}]');
SELECT public.syllabus_share((SELECT id FROM public.study_syllabi), ARRAY['STAT 201','Statistics II']) \g /dev/null
INSERT INTO res (test, pass) SELECT 'share marks my copy', shared_id IS NOT NULL FROM public.study_syllabi;
INSERT INTO res (test, pass) SELECT 'library table is not readable', pg_temp.fails('SELECT 1 FROM public.course_syllabi') ILIKE '%permission denied%';
INSERT INTO res (test, pass) SELECT 'reports are not readable', pg_temp.fails('SELECT 1 FROM public.syllabus_reports') ILIKE '%permission denied%';
INSERT INTO res (test, pass) SELECT 'helper functions are not callable', pg_temp.fails('SELECT public.syllabus_my_uni()') ILIKE '%permission denied%';
SELECT pg_temp.me('22222222-2222-2222-2222-222222222222') \g /dev/null
INSERT INTO res (test, pass) SELECT 'other spelling of the university finds it by code', count(*) = 1 FROM public.syllabus_find(ARRAY['stat201']);
INSERT INTO res (test, pass) SELECT 'found by name too', count(*) = 1 FROM public.syllabus_find(ARRAY['statisticsii']);
INSERT INTO res (test, pass) SELECT 'other course finds nothing', count(*) = 0 FROM public.syllabus_find(ARRAY['stat202']);
INSERT INTO res (test, pass) SELECT 'links, emails and unknown fields are removed', jsonb_array_length(weeks) = 3 AND weeks::text !~ 'evil|spam|@' FROM public.syllabus_find(ARRAY['stat201']);
INSERT INTO res (test, pass) SELECT 'dates cleaned', jsonb_array_length(dates) = 2 AND dates->0->>'weight' = '30' AND dates->1->>'weight' IS NULL FROM public.syllabus_find(ARRAY['stat201']);
INSERT INTO res (test, pass) SELECT 'nobody sees my private copy', count(*) = 0 FROM public.study_syllabi;
INSERT INTO res (test, pass) SELECT 'cannot save as someone else', pg_temp.fails($$INSERT INTO public.study_syllabi (user_id, course_label) VALUES ('11111111-1111-1111-1111-111111111111','x')$$) ILIKE '%row-level%';
INSERT INTO public.study_syllabi (course_label, weeks, origin) VALUES ('BIO 1','[{"n":1,"title":"a"},{"n":2,"title":"b"},{"n":3,"title":"c"}]','student');
INSERT INTO res (test, pass) SELECT 'a copy from the library cannot be shared again as mine', pg_temp.fails($$SELECT public.syllabus_share((SELECT id FROM public.study_syllabi WHERE course_label='BIO 1'), ARRAY['BIO 1'])$$) ILIKE '%own syllabus%';
SELECT public.syllabus_report((SELECT id FROM public.syllabus_find(ARRAY['stat201']))) \g /dev/null
INSERT INTO res (test, pass) SELECT 'reported: gone for me', count(*) = 0 FROM public.syllabus_find(ARRAY['stat201']);
SELECT pg_temp.me('33333333-3333-3333-3333-333333333333') \g /dev/null
INSERT INTO res (test, pass) SELECT 'another university finds nothing', count(*) = 0 FROM public.syllabus_find(ARRAY['stat201']);
SELECT pg_temp.me('55555555-5555-5555-5555-555555555555') \g /dev/null
INSERT INTO res (test, pass) SELECT 'no university, no result', count(*) = 0 FROM public.syllabus_find(ARRAY['stat201']);
SELECT pg_temp.me('44444444-4444-4444-4444-444444444444') \g /dev/null
INSERT INTO res (test, pass) SELECT 'one report does not hide it for others', count(*) = 1 FROM public.syllabus_find(ARRAY['stat201']);
SELECT public.syllabus_report((SELECT id FROM public.syllabus_find(ARRAY['stat201']))) \g /dev/null
RESET ROLE;
INSERT INTO res (test, pass) SELECT 'two reports hide it for everybody', hidden FROM public.course_syllabi;
SET ROLE anon;
INSERT INTO res (test, pass) SELECT 'visitors cannot search', pg_temp.fails($$SELECT * FROM public.syllabus_find(ARRAY['stat201'])$$) ILIKE '%permission denied%';
RESET ROLE;
DELETE FROM public.users WHERE id = '11111111-1111-1111-1111-111111111111';
INSERT INTO res (test, pass) SELECT 'account deleted: private copy gone, shared topics stay without a name', (SELECT count(*) FROM public.study_syllabi WHERE user_id='11111111-1111-1111-1111-111111111111') = 0 AND contributor IS NULL FROM public.course_syllabi;
SELECT test, pass FROM res ORDER BY n;
