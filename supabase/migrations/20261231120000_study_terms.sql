-- My courses: earlier semesters (Study Campus). Approved by Sarmad on 31 Dec 2026, NOT yet applied to production.
-- Only ADDS one private table and one optional column. No existing row, policy or function is changed.
-- The website works without it: until the table exists, semester names stay on the student's device
-- (the courses themselves are already marked with study_courses.archived).

CREATE TABLE IF NOT EXISTS public.study_terms (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  starts     date NOT NULL,
  ends       date NOT NULL CHECK (ends > starts),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);
CREATE INDEX IF NOT EXISTS study_terms_user_idx ON public.study_terms (user_id, starts);
ALTER TABLE public.study_terms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.study_terms FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_terms TO authenticated;
GRANT ALL ON public.study_terms TO service_role;
DROP POLICY IF EXISTS study_own ON public.study_terms;
CREATE POLICY study_own ON public.study_terms FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- A course can only point at a semester of the same student; deleting the semester keeps the course.
ALTER TABLE public.study_courses ADD COLUMN IF NOT EXISTS term_id uuid;
ALTER TABLE public.study_courses DROP CONSTRAINT IF EXISTS study_courses_term_fk;
ALTER TABLE public.study_courses ADD CONSTRAINT study_courses_term_fk
  FOREIGN KEY (term_id, user_id) REFERENCES public.study_terms (id, user_id) ON DELETE SET NULL (term_id);
CREATE INDEX IF NOT EXISTS study_courses_term_idx ON public.study_courses (term_id) WHERE term_id IS NOT NULL;
