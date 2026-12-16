-- Study Campus library (#/library): where each file or saved source stands, the page the student
-- stopped at, the highlights, and the cover picture's place in the private study-files bucket.
--
-- Only ADDS one optional column to two Study Campus tables. Nothing is renamed, removed or rewritten.
-- The existing owner-only access rules (study_own) and the study_guard trigger cover the new column too.
-- The website works without this column: until it exists, these details stay on the student's device and
-- move to the account the first time the page opens afterwards.

ALTER TABLE public.study_files
  ADD COLUMN IF NOT EXISTS library jsonb
  CHECK (library IS NULL OR (jsonb_typeof(library) = 'object' AND pg_column_size(library) <= 262144));

ALTER TABLE public.study_items
  ADD COLUMN IF NOT EXISTS library jsonb
  CHECK (library IS NULL OR (jsonb_typeof(library) = 'object' AND pg_column_size(library) <= 262144));
