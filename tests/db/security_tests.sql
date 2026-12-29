-- UniSkilled — database security tests (read-only in effect)
--
-- What this does: impersonates real signed-in users (a student, their tutor, and an unrelated
-- "stranger") and tries things they must NOT be able to do — change prices, mark bookings paid,
-- make themselves admin, read other people's private data, and so on.
--
-- Safety: every attempt runs inside a sub-transaction that is ALWAYS rolled back (it ends by
-- raising a sentinel error), so nothing in the database can change, even if a test fails.
--
-- How to run: paste into Supabase Dashboard → SQL Editor and click Run, or run via the
-- Supabase MCP execute_sql tool. Every row in the result should show pass = true.
--
-- Result meanings:  'SENTINEL:n'  = the statement ran and touched n rows (then was rolled back)
--                   anything else  = the database refused it (the error message is shown)

CREATE OR REPLACE FUNCTION pg_temp.attempt(p_uid uuid, p_role text, p_sql text)
RETURNS text LANGUAGE plpgsql AS $f$
DECLARE r text; n int;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claims',
      json_build_object('sub', p_uid, 'role', p_role)::text, true);
    PERFORM set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
    PERFORM set_config('request.jwt.claim.role', p_role, true);
    EXECUTE format('SET LOCAL ROLE %I', p_role);
    EXECUTE p_sql;
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE EXCEPTION 'SENTINEL:%', n;
  EXCEPTION WHEN OTHERS THEN
    r := SQLERRM;
  END;
  RETURN r;
END $f$;

WITH ids AS (
  SELECT s.id AS sid, s.student_id AS stu, s.tutor_id AS tut,
         (SELECT u.id FROM public.users u
           WHERE u.id NOT IN (s.student_id, s.tutor_id)
             AND NOT ('admin' = ANY (coalesce(u.roles::text[], '{}')))
           LIMIT 1) AS str,
         (SELECT tp.user_id FROM public.tutor_profiles tp
           WHERE coalesce(tp.is_active, true) LIMIT 1) AS any_tutor
  FROM public.sessions s
  WHERE s.student_id <> s.tutor_id
    -- the tutor must have a real tutor profile, otherwise profile tests touch 0 rows and prove nothing
    AND EXISTS (SELECT 1 FROM public.tutor_profiles tp WHERE tp.user_id = s.tutor_id)
    -- admins may legitimately bypass the guards, so a booking made from an admin account would
    -- make "student cannot change the price" etc. look like failures; only test plain users
    AND NOT EXISTS (SELECT 1 FROM public.users u
                    WHERE u.id IN (s.student_id, s.tutor_id)
                      AND 'admin' = ANY (coalesce(u.roles::text[], '{}')))
  ORDER BY s.created_at DESC LIMIT 1
),
cases(test, who, role, sql_tpl, expect) AS (VALUES
  -- ── Spoken / teaching languages (user_languages, 10 Nov 2026) ──
  ('Languages: stranger cannot add a language to the tutor',       'str','authenticated', 'INSERT INTO public.user_languages (user_id, lang, level) VALUES (%L, ''fr'', ''fluent'')', 'blocked'),
  ('Languages: stranger cannot delete the tutor''s languages',     'str','authenticated', 'DELETE FROM public.user_languages WHERE user_id = %L', 'blocked_or_zero'),
  ('Languages: tutor cannot write the table directly',             'tut','authenticated', 'INSERT INTO public.user_languages (user_id, lang, level) VALUES (%L, ''fr'', ''fluent'')', 'blocked'),
  ('Languages: stranger cannot read a student''s private languages','str','authenticated', 'SELECT 1 FROM public.user_languages ul WHERE ul.user_id = %L AND NOT public.is_listed_tutor(ul.user_id)', 'zero_rows'),
  ('Languages: anonymous visitor cannot change any languages',     'none','anon',         'SELECT public.set_my_languages(''[{"code":"fr","level":"fluent"}]''::jsonb)', 'blocked'),
  ('Languages: tutor can set their own list',                      'tut','authenticated', 'SELECT public.set_my_languages(''[{"code":"en","level":"fluent"}]''::jsonb)', 'allowed'),
  ('Languages: tutor cannot save an unknown level',                'tut','authenticated', 'SELECT public.set_my_languages(''[{"code":"en","level":"expert"}]''::jsonb)', 'blocked'),
  -- ── Booking & payment tampering (sessions) ──
  ('Student cannot change the price of their own booking',        'stu','authenticated', 'UPDATE public.sessions SET price = price + 1 WHERE id = %L', 'blocked'),
  ('Student cannot mark their own booking as paid',               'stu','authenticated', 'UPDATE public.sessions SET payment_status = ''paid'' WHERE id = %L', 'blocked'),
  ('Student cannot mark their own booking as confirmed',          'stu','authenticated', 'UPDATE public.sessions SET status = ''confirmed'' WHERE id = %L', 'blocked'),
  ('Tutor cannot mark a session completed (triggers payout)',     'tut','authenticated', 'UPDATE public.sessions SET status = ''completed'' WHERE id = %L', 'blocked'),
  ('Tutor cannot back-date completion to skip the 48h hold',      'tut','authenticated', 'UPDATE public.sessions SET completed_at = now() - interval ''30 days'' WHERE id = %L', 'blocked'),
  ('Tutor cannot change the agreed price of a booking',          'tut','authenticated', 'UPDATE public.sessions SET price = price + 50 WHERE id = %L', 'blocked'),
  ('Tutor cannot mark a booking as paid',                         'tut','authenticated', 'UPDATE public.sessions SET payment_status = ''paid'' WHERE id = %L', 'blocked'),
  ('Student cannot move their booking date directly (skips reschedule rules)', 'stu','authenticated', 'UPDATE public.sessions SET scheduled_date = scheduled_date + 1 WHERE id = %L', 'blocked'),
  ('Student cannot reassign their booking to another tutor',     'stu','authenticated', 'UPDATE public.sessions SET tutor_id = student_id WHERE id = %L', 'blocked'),
  ('Student cannot accept their own booking request',            'stu','authenticated', 'UPDATE public.sessions SET status = ''awaiting_payment'' WHERE id = %L', 'blocked'),
  ('Stranger cannot read someone else''s booking',               'str','authenticated', 'SELECT 1 FROM public.sessions WHERE id = %L', 'zero_rows'),
  ('Stranger cannot modify someone else''s booking',              'str','authenticated', 'UPDATE public.sessions SET notes = ''x'' WHERE id = %L', 'zero_rows'),
  ('Anonymous visitor cannot read bookings',                      'none','anon',         'SELECT 1 FROM public.sessions WHERE id = %L', 'blocked_or_zero'),
  -- ── Creating bookings ──
  ('Student cannot create a booking that is already confirmed',   'stu','authenticated', 'INSERT INTO public.sessions (student_id, tutor_id, status, price, currency, scheduled_date, scheduled_time, duration_minutes, timezone, subject) SELECT %L::uuid, any_tutor, ''confirmed'', 50, ''EUR'', (now() + interval ''3 days'')::date, ''10:00'', 60, ''Europe/Berlin'', ''Test'' FROM (SELECT %L::uuid AS any_tutor) t', 'blocked'),
  ('Student cannot book below the minimum price',                 'stu','authenticated', 'INSERT INTO public.sessions (student_id, tutor_id, status, price, currency, scheduled_date, scheduled_time, duration_minutes, timezone, subject) SELECT %L::uuid, any_tutor, ''pending'', 1, ''EUR'', (now() + interval ''3 days'')::date, ''10:00'', 60, ''Europe/Berlin'', ''Test'' FROM (SELECT %L::uuid AS any_tutor) t', 'blocked'),
  -- ── Payments table ──
  ('Signed-in user cannot insert a payment record',               'stu','authenticated', 'INSERT INTO public.payments (session_id, payer_id, payee_id, type, amount, status) VALUES (%L, %L, %L, ''session'', 1, ''paid'')', 'blocked'),
  ('Tutor cannot edit their payout amount',                       'tut','authenticated', 'UPDATE public.payments SET tutor_payout = 9999 WHERE payee_id = %L', 'blocked_or_zero'),
  -- ── Account privileges (users) ──
  ('User cannot make themselves admin',                           'stu','authenticated', 'UPDATE public.users SET roles = array_append(roles, ''admin''::public.user_role) WHERE id = %L', 'blocked'),
  ('User cannot give themselves account credit',                  'stu','authenticated', 'UPDATE public.users SET credit_balance = 1000 WHERE id = %L', 'blocked'),
  ('User cannot un-suspend / alter suspension fields',            'stu','authenticated', 'UPDATE public.users SET suspended_reason = ''self-edit test'' WHERE id = %L', 'blocked'),
  ('User cannot read other users'' email addresses',              'str','authenticated', 'SELECT email FROM public.users WHERE id = %L', 'blocked'),
  ('User cannot read other users'' phone numbers',                'str','authenticated', 'SELECT phone FROM public.users WHERE id = %L', 'blocked'),
  ('User cannot read other users'' gender', 'str','authenticated', 'SELECT gender FROM public.users WHERE id = %L', 'blocked'),
  ('User cannot read other users'' country', 'str','authenticated', 'SELECT country FROM public.users WHERE id = %L', 'blocked'),
  ('User cannot read other users'' time zone', 'str','authenticated', 'SELECT timezone FROM public.users WHERE id = %L', 'blocked'),
  ('User cannot read other users'' last seen time', 'str','authenticated', 'SELECT last_seen_at FROM public.users WHERE id = %L', 'blocked'),
  ('CONTROL: names and photos are readable (messages, booking)', 'str','authenticated', 'SELECT full_name, avatar_url FROM public.users WHERE id = %L', 'allowed'),
  ('Others cannot read a tutor''s gender', 'str','authenticated', 'SELECT gender FROM public.tutor_profiles WHERE user_id = %L', 'blocked'),
  -- ── Tutor trust & payout fields (tutor_profiles) ──
  ('Tutor cannot mark their Stripe payouts as active',            'tut','authenticated', 'UPDATE public.tutor_profiles SET stripe_account_status = ''active'' WHERE user_id = %L AND stripe_account_status IS DISTINCT FROM ''active''', 'blocked_or_zero'),
  ('Tutor cannot give themselves the University Verified badge',  'tut','authenticated', 'UPDATE public.tutor_profiles SET university_verified_at = now() WHERE user_id = %L', 'blocked'),
  ('Tutor cannot inflate their rating',                           'tut','authenticated', 'UPDATE public.tutor_profiles SET rating_avg = 5, review_count = 500 WHERE user_id = %L', 'blocked'),
  ('Others cannot read a tutor''s PayPal email',                  'str','authenticated', 'SELECT paypal_email FROM public.tutor_profiles WHERE user_id = %L', 'blocked'),
  ('Others cannot read a tutor''s Stripe account id',             'str','authenticated', 'SELECT stripe_account_id FROM public.tutor_profiles WHERE user_id = %L', 'blocked'),
  ('Stranger cannot edit another tutor''s profile',               'str','authenticated', 'UPDATE public.tutor_profiles SET bio = ''x'' WHERE user_id = %L', 'zero_rows'),
  ('CONTROL: tutor CAN edit their own bio (proves rows are reachable)', 'tut','authenticated', 'UPDATE public.tutor_profiles SET bio = bio WHERE user_id = %L', 'allowed'),
  ('CONTROL: student CAN read their own booking',                 'stu','authenticated', 'SELECT 1 FROM public.sessions WHERE id = %L', 'allowed'),
  -- ── Reviews, referrals, notifications, settings ──
  ('Cannot post a review without a completed session',            'str','authenticated', 'INSERT INTO public.reviews (student_id, tutor_id, rating, comment) VALUES (%L, %L, 5, ''x'')', 'blocked'),
  ('Cannot create referral records directly',                     'stu','authenticated', 'INSERT INTO public.referrals (referrer_id, invitee_id, referral_code, status) VALUES (%L, %L, ''X'', ''qualified'')', 'blocked'),
  ('Cannot send a notification to an unrelated user',             'str','authenticated', 'INSERT INTO public.notifications (user_id, type, title, body) VALUES (%L, ''x'', ''x'', ''x'')', 'blocked'),
  ('Non-admin cannot change the platform fee',                    'stu','authenticated', 'UPDATE public.platform_settings SET value = ''0'' WHERE key = ''platform_fee_rate''', 'blocked_or_zero'),
  ('Anonymous visitor cannot check the cron secret',              'none','anon',         'SELECT public.verify_cron_secret(''guess'')', 'blocked'),
  ('Anonymous visitor cannot read disputes',                      'none','anon',         'SELECT 1 FROM public.disputes', 'blocked_or_zero'),
  ('Signed-in user cannot read another tutor''s blocked times',  'str','authenticated', 'SELECT 1 FROM public.tutor_blocked_slots WHERE tutor_id <> auth.uid()', 'zero_rows'),
  ('Anonymous visitor cannot read blocked times',                 'none','anon',         'SELECT 1 FROM public.tutor_blocked_slots', 'blocked'),
  -- ── Exam planner (private to each student) and file storage ──
  ('Planner: stranger cannot read another student''s exams',     'str','authenticated', 'SELECT 1 FROM public.student_exams WHERE student_id <> %L::uuid', 'zero_rows'),
  ('Planner: anonymous visitor cannot read exams',               'none','anon',         'SELECT 1 FROM public.student_exams', 'blocked_or_zero'),
  ('Planner: cannot add a task to someone else''s exam',         'stu','authenticated', 'INSERT INTO public.exam_plan_tasks (exam_id, student_id, day, topic, kind) SELECT gen_random_uuid(), %L::uuid, current_date, ''x'', ''learn''', 'blocked'),
  ('Storage: anonymous visitor cannot list avatar files',        'none','anon',         'SELECT 1 FROM storage.objects WHERE bucket_id = ''avatars''', 'blocked_or_zero')
),
run AS (
  SELECT c.test, c.expect,
    pg_temp.attempt(
      CASE c.who WHEN 'stu' THEN i.stu WHEN 'tut' THEN i.tut WHEN 'str' THEN i.str ELSE NULL END,
      c.role,
      CASE
        WHEN c.test LIKE 'Languages:%' AND c.sql_tpl LIKE '%%L%'
          THEN format(c.sql_tpl, CASE WHEN c.test ILIKE '%student%' THEN i.stu ELSE i.tut END)
        WHEN c.test LIKE 'Student cannot create%' OR c.test LIKE 'Student cannot book below%'
          THEN format(c.sql_tpl, i.stu, coalesce(nullif(i.any_tutor, i.stu), i.tut))
        WHEN c.test LIKE 'Signed-in user cannot insert a payment%'
          THEN format(c.sql_tpl, i.sid, i.stu, i.tut)
        WHEN c.test LIKE 'Cannot post a review%'
          THEN format(c.sql_tpl, i.str, i.tut)
        WHEN c.test LIKE 'Cannot create referral%'
          THEN format(c.sql_tpl, i.stu, i.str)
        WHEN c.test LIKE 'Cannot send a notification%'
          THEN format(c.sql_tpl, i.stu)
        WHEN c.test LIKE 'Planner:%' AND c.sql_tpl LIKE '%%L%'
          THEN format(c.sql_tpl, CASE c.who WHEN 'str' THEN i.str ELSE i.stu END)
        WHEN c.sql_tpl LIKE '%user_id = %L%' AND c.test ILIKE '%tutor%'
          THEN format(c.sql_tpl, i.tut)
        WHEN c.sql_tpl LIKE '%FROM public.users WHERE id = %L%'
          THEN format(c.sql_tpl, i.stu)
        WHEN c.sql_tpl LIKE '%public.users%'
          THEN format(c.sql_tpl, i.stu)
        WHEN c.sql_tpl LIKE '%payee_id = %L%'
          THEN format(c.sql_tpl, i.tut)
        WHEN c.sql_tpl LIKE '%%L%'
          THEN format(c.sql_tpl, i.sid)
        ELSE c.sql_tpl
      END) AS actual
  FROM cases c CROSS JOIN ids i
)
SELECT test, expect, actual,
  CASE expect
    WHEN 'blocked'         THEN actual NOT LIKE 'SENTINEL:%'
    WHEN 'zero_rows'       THEN actual = 'SENTINEL:0'
    WHEN 'blocked_or_zero' THEN actual NOT LIKE 'SENTINEL:%' OR actual = 'SENTINEL:0'
    WHEN 'allowed'         THEN actual LIKE 'SENTINEL:%' AND actual <> 'SENTINEL:0'
  END AS pass
FROM run
ORDER BY pass, test;

-- API roles must not hold rights the site never uses (TRUNCATE ignores RLS), and the
-- signed-out role must not hold write rights on a table with no policy that would allow them.
-- (db/2026-11-20_trim_api_role_grants.sql)
SELECT 'API roles hold no TRUNCATE/TRIGGER/REFERENCES on public tables' AS test, 'none' AS expect,
       coalesce(string_agg(c.relname || ':' || r.rol || ':' || p.priv, ', '), 'none') AS actual,
       count(*) = 0 AS pass
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN (VALUES ('anon'), ('authenticated')) r(rol)
CROSS JOIN (VALUES ('TRUNCATE'), ('TRIGGER'), ('REFERENCES')) p(priv)
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND has_table_privilege(r.rol, c.oid, p.priv)
UNION ALL
SELECT 'Signed-out role has no write rights without a matching policy', 'none',
       coalesce(string_agg(c.relname || ':' || p.priv, ', '), 'none'),
       count(*) = 0
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN (VALUES ('INSERT'), ('UPDATE'), ('DELETE')) p(priv)
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND has_table_privilege('anon', c.oid, p.priv)
  AND NOT EXISTS (SELECT 1 FROM pg_policies pol WHERE pol.schemaname = 'public' AND pol.tablename = c.relname
                  AND ('anon' = ANY (pol.roles) OR 'public' = ANY (pol.roles)) AND pol.cmd IN (p.priv, 'ALL'));
