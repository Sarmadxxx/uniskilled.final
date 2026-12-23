-- The sign-up page recognises a university from the email address (23 Dec 2026).
-- Visitors may read two public columns; the read rule (university_domains_read) already exists. Nobody can write.
GRANT SELECT (domain, name) ON public.university_domains TO anon, authenticated;
