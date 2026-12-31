-- Semesters (20261231141522_study_terms.sql): private to their owner, and a course only joins its own student's semester.
-- Run after setup.sql, the Study HQ release 1 migration and the study_terms migration.
BEGIN;
INSERT INTO public.users (id) VALUES ('00000000-0000-4000-8000-0000000000a1'), ('00000000-0000-4000-8000-0000000000b2') ON CONFLICT DO NOTHING;
INSERT INTO public.study_terms (id, user_id, name, starts, ends) VALUES
  ('00000000-0000-4000-8000-00000000a111', '00000000-0000-4000-8000-0000000000a1', 'Summer', '2026-04-01', '2026-07-31'),
  ('00000000-0000-4000-8000-00000000b222', '00000000-0000-4000-8000-0000000000b2', 'Summer', '2026-04-01', '2026-07-31');
INSERT INTO public.study_courses (id, user_id, name) VALUES ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 'STAT 201');
UPDATE public.study_courses SET archived = true, term_id = '00000000-0000-4000-8000-00000000a111' WHERE id = '00000000-0000-4000-8000-0000000000c1';
DO $$ BEGIN
  BEGIN UPDATE public.study_courses SET term_id = '00000000-0000-4000-8000-00000000b222' WHERE id = '00000000-0000-4000-8000-0000000000c1'; RAISE EXCEPTION 'FAIL: joined another student''s semester';
  EXCEPTION WHEN foreign_key_violation THEN RAISE NOTICE 'ok: another student''s semester is refused'; END;
  BEGIN INSERT INTO public.study_terms (user_id, name, starts, ends) VALUES ('00000000-0000-4000-8000-0000000000a1', 'x', '2026-02-01', '2026-01-01'); RAISE EXCEPTION 'FAIL: ends before it starts';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: dates must be in order'; END;
END $$;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true), set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.study_terms) <> 1 THEN RAISE EXCEPTION 'FAIL: sees % semesters', (SELECT count(*) FROM public.study_terms); END IF;
  BEGIN INSERT INTO public.study_terms (user_id, name, starts, ends) VALUES ('00000000-0000-4000-8000-0000000000b2', 'x', '2026-01-01', '2026-02-01'); RAISE EXCEPTION 'FAIL: wrote for another student';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: only own semesters'; END;
  DELETE FROM public.study_terms;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF (SELECT term_id IS NOT NULL OR user_id IS NULL FROM public.study_courses WHERE id = '00000000-0000-4000-8000-0000000000c1') THEN RAISE EXCEPTION 'FAIL: deleting a semester must keep its course'; END IF;
  IF (SELECT count(*) FROM public.study_terms) <> 1 THEN RAISE EXCEPTION 'FAIL: deleted another student''s semester'; END IF;
  RAISE NOTICE 'ok: a deleted semester keeps its courses';
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN PERFORM 1 FROM public.study_terms; RAISE EXCEPTION 'FAIL: anon can read'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: visitors have no access'; END $$;
ROLLBACK;
