-- Local-only stand-in for the parts of the live database that free times rely on. NEVER run on production.
-- Run everything with: bash tests/db/free-times-local/run.sh
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;
CREATE SCHEMA private; CREATE SCHEMA storage;
GRANT USAGE ON SCHEMA public, private TO anon, authenticated, service_role;
CREATE TABLE storage.objects (id uuid, version text, name text, bucket_id text);
CREATE TABLE private.academic_reviews (tutor_id uuid, object_id uuid, object_version text, claim jsonb);
CREATE FUNCTION public._is_plain_end_user() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('test.role', true),'') = 'authenticated' $$;
CREATE FUNCTION public.valid_timezone(tz text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = tz) $$;
CREATE TABLE public.tutor_profiles (user_id uuid PRIMARY KEY, is_active boolean DEFAULT true, availability jsonb, session_length text, certificates jsonb, teaching_start time, teaching_zone text);
CREATE TABLE public.tutor_blocked_slots (id uuid DEFAULT gen_random_uuid(), tutor_id uuid, blocked_date date, all_day boolean DEFAULT true, start_time time, end_time time, reason text);
CREATE TABLE public.group_sessions (id uuid DEFAULT gen_random_uuid(), tutor_id uuid, status text DEFAULT 'open', starts_at timestamptz, ends_at timestamptz);
CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tutor_id uuid, student_id uuid, status text DEFAULT 'pending', payment_status text,
  scheduled_date date, scheduled_time time, duration_minutes int DEFAULT 60, timezone text DEFAULT 'Europe/Berlin', starts_at timestamptz, ends_at timestamptz);
CREATE FUNCTION public.a0_compute_session_times() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  NEW.starts_at := (NEW.scheduled_date + NEW.scheduled_time) AT TIME ZONE NEW.timezone;
  NEW.ends_at := NEW.starts_at + make_interval(mins => NEW.duration_minutes); RETURN NEW; END $$;
CREATE TRIGGER a0_compute_session_times BEFORE INSERT OR UPDATE ON public.sessions FOR EACH ROW EXECUTE FUNCTION public.a0_compute_session_times();
-- the clash check of the live a_guard_sessions (accepting a request)
CREATE FUNCTION public.a_guard_sessions() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF TG_OP='UPDATE' AND OLD.status='pending' AND NEW.status='awaiting_payment' AND EXISTS (SELECT 1 FROM public.sessions o WHERE o.tutor_id=NEW.tutor_id AND o.id<>NEW.id
     AND o.status IN ('awaiting_payment','confirmed') AND o.starts_at<NEW.ends_at AND o.ends_at>NEW.starts_at) THEN RAISE EXCEPTION 'You already have a session booked at that time.' USING ERRCODE='42501'; END IF;
  RETURN NEW; END $$;
CREATE TRIGGER a_guard_sessions BEFORE INSERT OR UPDATE ON public.sessions FOR EACH ROW EXECUTE FUNCTION public.a_guard_sessions();
CREATE FUNCTION private.profile_highlights(p_tutor uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
