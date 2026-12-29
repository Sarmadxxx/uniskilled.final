-- Step 2 of 2 (after the site version that uses get_my_details() is live): signed-in people could read these
-- details of every other person. No page shows them; what a tutor publishes still comes from public_tutors.
-- Saving is unaffected (UPDATE stays granted, limited to the person's own row).
revoke select (gender, country, city, bio, website_url, linkedin_url, github_url, timezone, language, last_seen_at, email_verified)
  on public.users from authenticated;
revoke select (gender) on public.tutor_profiles from anon, authenticated;
