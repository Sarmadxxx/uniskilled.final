-- Find sources (Study Campus, #/sources) — approved by Sarmad on 12 Dec 2026.
-- Two additions, nothing removed or renamed:
--   1. study_items.source_meta: the details of a saved scholarly source (DOI, authors, year, access, provenance),
--      so a saved source is more than a link and the same paper is saved once per student.
--   2. public.find_sources_cache: server-only cache of searches (24 h) and per-student daily search counts.
--      No policies: only the find-sources server function (service role) reads or writes it.

-- 1. Saved source details ------------------------------------------------------------------------------
ALTER TABLE public.study_items
  ADD COLUMN IF NOT EXISTS source_meta jsonb
  CHECK (source_meta IS NULL OR (jsonb_typeof(source_meta) = 'object' AND pg_column_size(source_meta) <= 16384));

-- One save per DOI per student (sources without a DOI are not limited).
CREATE UNIQUE INDEX IF NOT EXISTS study_items_source_doi_uniq
  ON public.study_items (user_id, lower(source_meta ->> 'doi'))
  WHERE kind = 'resource' AND source_meta ? 'doi' AND coalesce(source_meta ->> 'doi', '') <> '';

-- 2. Server-only cache and search counts ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.find_sources_cache (
  key        text PRIMARY KEY CHECK (char_length(key) <= 200),
  value      jsonb NOT NULL,
  hits       integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS find_sources_cache_expires_idx ON public.find_sources_cache (expires_at);
ALTER TABLE public.find_sources_cache ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.find_sources_cache FROM anon, authenticated;
GRANT ALL ON public.find_sources_cache TO service_role;

-- Count one search for a student today and say whether they are under the limit (atomic, server-only).
CREATE OR REPLACE FUNCTION public.find_sources_count(p_user uuid, p_limit integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
DECLARE n integer; k text := 'n:' || p_user::text || ':' || to_char((now() AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD');
BEGIN
  INSERT INTO public.find_sources_cache (key, value, hits, expires_at)
  VALUES (k, '{}'::jsonb, 1, now() + interval '2 days')
  ON CONFLICT (key) DO UPDATE SET hits = public.find_sources_cache.hits + 1
  RETURNING hits INTO n;
  -- tidy expired rows now and then
  IF random() < 0.02 THEN DELETE FROM public.find_sources_cache WHERE expires_at < now(); END IF;
  RETURN n <= p_limit;
END $$;
REVOKE ALL ON FUNCTION public.find_sources_count(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_sources_count(uuid, integer) TO service_role;
