-- Syllabus on the Study Campus home page (22 Dec 2026). No AI and no outside service.
--
--   study_syllabi     the student's own syllabus per course (private, owner only)
--   course_syllabi    the shared library: weekly topics and dates per university + course. No file, no
--                     uploader name. Nobody reads this table directly; syllabus_find() returns only what
--                     matches the signed-in student's own university.
--   syllabus_reports  "This isn't right": two different students hide a shared syllabus
--   syllabus_unis     other spellings of a university, so "TU Berlin" and "Technische Universität Berlin" meet
--
-- Only ADDS objects. No existing table, function, policy or row is changed.

-- ── University names ────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.syllabus_unis (
  alias_key text PRIMARY KEY CHECK (alias_key = public.course_key(alias_key)),
  uni_key   text NOT NULL CHECK (uni_key = public.course_key(uni_key))
);
ALTER TABLE public.syllabus_unis ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.syllabus_unis FROM PUBLIC, anon, authenticated;
INSERT INTO public.syllabus_unis (alias_key, uni_key)
-- Keys go through course_key() twice: with this database's language rules the Turkish "İ" needs the second pass
-- to give the same key as the website ("İstanbul" -> "istanbul").
SELECT public.course_key(public.course_key(a)), public.course_key(public.course_key(u)) FROM (VALUES
  ('TU Berlin','Technische Universität Berlin'),('Technical University of Berlin','Technische Universität Berlin'),('Technical University Berlin','Technische Universität Berlin'),
  ('FU Berlin','Freie Universität Berlin'),('Free University of Berlin','Freie Universität Berlin'),('Free University Berlin','Freie Universität Berlin'),
  ('HU Berlin','Humboldt-Universität zu Berlin'),('Humboldt University','Humboldt-Universität zu Berlin'),('Humboldt University of Berlin','Humboldt-Universität zu Berlin'),('Humboldt Universität','Humboldt-Universität zu Berlin'),
  ('TUM','Technische Universität München'),('TU München','Technische Universität München'),('TU Munich','Technische Universität München'),('Technical University of Munich','Technische Universität München'),
  ('LMU','Ludwig-Maximilians-Universität München'),('LMU München','Ludwig-Maximilians-Universität München'),('LMU Munich','Ludwig-Maximilians-Universität München'),('University of Munich','Ludwig-Maximilians-Universität München'),
  ('RWTH','RWTH Aachen'),('RWTH Aachen University','RWTH Aachen'),
  ('UCL','University College London'),('LSE','London School of Economics'),('London School of Economics and Political Science','London School of Economics'),
  ('Kings College London','King''s College London'),('KCL','King''s College London'),
  ('QU','Qatar University'),('University of Qatar','Qatar University'),('جامعة قطر','Qatar University'),
  ('HBKU','Hamad Bin Khalifa University'),('KSU','King Saud University'),('جامعة الملك سعود','King Saud University'),
  ('UAEU','United Arab Emirates University'),('UAE University','United Arab Emirates University'),
  ('University of Petra','Petra University'),('جامعة البترا','Petra University'),('Jordan University','University of Jordan'),('الجامعة الأردنية','University of Jordan'),
  ('Bilgi University','Istanbul Bilgi University'),('İstanbul Bilgi Üniversitesi','Istanbul Bilgi University')
) v(a, u) ON CONFLICT DO NOTHING;

-- "The University of Vienna" = "University of Vienna"; then known other spellings.
CREATE OR REPLACE FUNCTION public.syllabus_uni_key(p text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH k AS (SELECT public.course_key(public.course_key(regexp_replace(btrim(coalesce(p, '')), '^the\s+', '', 'i'))) AS k)
  SELECT coalesce((SELECT u.uni_key FROM public.syllabus_unis u WHERE u.alias_key = k.k), k.k) FROM k
$$;

-- Keeps only the known fields, plain text and safe lengths. Lines with links or email addresses are dropped.
CREATE OR REPLACE FUNCTION public.syllabus_clean(p jsonb, p_kind text) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT coalesce(jsonb_agg(CASE WHEN p_kind = 'weeks'
      THEN jsonb_strip_nulls(jsonb_build_object('n', (x->>'n')::int, 'title', t.v, 'date', d.v))
      ELSE jsonb_strip_nulls(jsonb_build_object('title', t.v, 'date', d.v,
             'kind', CASE WHEN x->>'kind' = 'exam' THEN 'exam' ELSE 'assignment' END,
             'weight', CASE WHEN x->>'weight' ~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' AND (x->>'weight')::numeric BETWEEN 0 AND 100 THEN (x->>'weight')::numeric END)) END ORDER BY ord), '[]'::jsonb)
  FROM (SELECT x, ord FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p) = 'array' THEN p ELSE '[]'::jsonb END) WITH ORDINALITY e(x, ord) WHERE jsonb_typeof(x) = 'object' LIMIT 60) s
  CROSS JOIN LATERAL (SELECT nullif(left(btrim(regexp_replace(coalesce(x->>'title', ''), '[[:cntrl:]]+', ' ', 'g')), 200), '') AS v) t
  CROSS JOIN LATERAL (SELECT CASE WHEN x->>'date' ~ '^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN x->>'date' END AS v) d
  WHERE t.v IS NOT NULL AND t.v !~* '(https?://|www\.|\S+@\S+\.\S+)'
    AND (p_kind <> 'weeks' OR x->>'n' ~ '^[0-9]{1,2}$') AND (p_kind = 'weeks' OR d.v IS NOT NULL)
$$;

-- ── The student's own syllabi ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.course_syllabi (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university  text NOT NULL CHECK (char_length(university) BETWEEN 2 AND 150),
  uni_key     text NOT NULL,
  label       text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 120),
  keys        text[] NOT NULL CHECK (cardinality(keys) BETWEEN 1 AND 4),
  semester    text CHECK (semester IS NULL OR char_length(semester) <= 40),
  starts      date,
  weeks       jsonb NOT NULL DEFAULT '[]',
  dates       jsonb NOT NULL DEFAULT '[]',
  origin      text NOT NULL DEFAULT 'student' CHECK (origin IN ('student', 'official')),
  contributor uuid REFERENCES public.users(id) ON DELETE SET NULL,
  source_url  text CHECK (source_url IS NULL OR (source_url LIKE 'https://%' AND char_length(source_url) <= 500)),
  hidden      boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (contributor, uni_key, label),
  CHECK (origin <> 'official' OR source_url IS NOT NULL)               -- official topics always name their page
);
CREATE UNIQUE INDEX IF NOT EXISTS course_syllabi_official_idx ON public.course_syllabi (uni_key, label) WHERE origin = 'official';
CREATE INDEX IF NOT EXISTS course_syllabi_find_idx ON public.course_syllabi USING gin (keys);
CREATE INDEX IF NOT EXISTS course_syllabi_uni_idx ON public.course_syllabi (uni_key);
ALTER TABLE public.course_syllabi ENABLE ROW LEVEL SECURITY;          -- no policy: functions only
REVOKE ALL ON public.course_syllabi FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.study_syllabi (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE CASCADE,
  course_label text NOT NULL CHECK (char_length(btrim(course_label)) BETWEEN 1 AND 120),
  course_key   text GENERATED ALWAYS AS (public.course_key(course_label)) STORED,
  semester     text CHECK (semester IS NULL OR char_length(semester) <= 40),
  starts       date,
  weeks        jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(weeks) = 'array' AND pg_column_size(weeks) <= 40000),
  dates        jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(dates) = 'array' AND pg_column_size(dates) <= 40000),
  origin       text NOT NULL DEFAULT 'own' CHECK (origin IN ('own', 'student', 'official')),
  shared_id    uuid REFERENCES public.course_syllabi(id) ON DELETE SET NULL,
  source_url   text CHECK (source_url IS NULL OR (source_url LIKE 'https://%' AND char_length(source_url) <= 500)),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, course_key)
);
ALTER TABLE public.study_syllabi ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.study_syllabi FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_syllabi TO authenticated;
DROP POLICY IF EXISTS study_own ON public.study_syllabi;
CREATE POLICY study_own ON public.study_syllabi FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.syllabus_reports (
  shared_id  uuid NOT NULL REFERENCES public.course_syllabi(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (shared_id, user_id)
);
ALTER TABLE public.syllabus_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.syllabus_reports FROM PUBLIC, anon, authenticated;

-- ── What the website may do ─────────────────────────────────────────────────────────────────────
-- The signed-in person's own university: from their student profile, else (tutors) their tutor profile.
CREATE OR REPLACE FUNCTION public.syllabus_my_uni() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce((SELECT nullif(btrim(university), '') FROM public.student_profiles WHERE user_id = auth.uid() LIMIT 1),
                  (SELECT nullif(btrim(location), '')   FROM public.tutor_profiles   WHERE user_id = auth.uid() LIMIT 1))
$$;

-- Shared syllabi for my courses at my university, best first: added by a student (weeks
-- and dates, newest first), then the university's own topic list. Never says who shared it.
CREATE OR REPLACE FUNCTION public.syllabus_find(p_keys text[])
RETURNS TABLE (id uuid, label text, keys text[], semester text, starts date, weeks jsonb, dates jsonb, origin text, source_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.id, s.label, s.keys, s.semester, s.starts, s.weeks, s.dates, s.origin, s.source_url
  FROM public.course_syllabi s
  WHERE auth.uid() IS NOT NULL AND cardinality(p_keys) BETWEEN 1 AND 120
    AND s.uni_key = public.syllabus_uni_key(public.syllabus_my_uni()) AND s.keys && p_keys AND NOT s.hidden
    AND NOT EXISTS (SELECT 1 FROM public.syllabus_reports r WHERE r.shared_id = s.id AND r.user_id = auth.uid())
  ORDER BY (s.origin = 'official'), s.updated_at DESC LIMIT 60
$$;

-- Share my own saved syllabus with students of the same course at my university.
CREATE OR REPLACE FUNCTION public.syllabus_share(p_id uuid, p_keys text[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE me uuid := auth.uid(); mine public.study_syllabi; uni text; w jsonb; d jsonb; ks text[]; out_id uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in.'; END IF;
  SELECT * INTO mine FROM public.study_syllabi WHERE id = p_id AND user_id = me AND origin = 'own';
  IF NOT FOUND THEN RAISE EXCEPTION 'Only your own syllabus can be shared.'; END IF;
  uni := left(public.syllabus_my_uni(), 150);
  IF uni IS NULL OR public.course_key(uni) IS NULL THEN RAISE EXCEPTION 'Add your university first.'; END IF;
  w := public.syllabus_clean(mine.weeks, 'weeks'); d := public.syllabus_clean(mine.dates, 'dates');
  IF jsonb_array_length(w) < 3 THEN RAISE EXCEPTION 'A shared syllabus needs at least 3 weeks.'; END IF;
  SELECT array_agg(DISTINCT k) INTO ks FROM (SELECT public.course_key(public.course_key(x)) k FROM unnest(p_keys || mine.course_label) x) q
    WHERE char_length(k) BETWEEN 3 AND 120;
  IF ks IS NULL OR cardinality(ks) > 4 THEN RAISE EXCEPTION 'Course name not usable.'; END IF;
  IF (SELECT count(*) FROM public.course_syllabi WHERE contributor = me AND created_at > now() - interval '1 day') >= 15 THEN
    RAISE EXCEPTION 'That is enough for today. Please share more tomorrow.'; END IF;
  INSERT INTO public.course_syllabi AS c (university, uni_key, label, keys, semester, starts, weeks, dates, contributor)
  VALUES (uni, public.syllabus_uni_key(uni), btrim(mine.course_label), ks, mine.semester, mine.starts, w, d, me)
  ON CONFLICT (contributor, uni_key, label) DO UPDATE SET keys = excluded.keys, semester = excluded.semester, starts = excluded.starts,
    weeks = excluded.weeks, dates = excluded.dates, updated_at = now()
  RETURNING c.id INTO out_id;
  UPDATE public.study_syllabi SET shared_id = out_id WHERE id = mine.id;
  RETURN out_id;
END $$;

-- "This isn't right": hidden for me at once, for everybody after two different students said so.
CREATE OR REPLACE FUNCTION public.syllabus_report(p_shared uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.course_syllabi WHERE id = p_shared AND uni_key = public.syllabus_uni_key(public.syllabus_my_uni())) THEN RETURN; END IF;
  INSERT INTO public.syllabus_reports (shared_id, user_id) VALUES (p_shared, auth.uid()) ON CONFLICT DO NOTHING;
  UPDATE public.course_syllabi SET hidden = true
   WHERE id = p_shared AND origin = 'student' AND (SELECT count(*) FROM public.syllabus_reports WHERE shared_id = p_shared) >= 2;
END $$;

REVOKE ALL ON FUNCTION public.syllabus_uni_key(text), public.syllabus_clean(jsonb, text), public.syllabus_my_uni(),
  public.syllabus_find(text[]), public.syllabus_share(uuid, text[]), public.syllabus_report(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.syllabus_find(text[]), public.syllabus_share(uuid, text[]), public.syllabus_report(uuid) TO authenticated;
