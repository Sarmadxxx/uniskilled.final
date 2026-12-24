-- Real free times: tutors set teaching hours, students see only hours that are really open,
-- and the database refuses a second request for a time that is already taken.

-- ── 1. Teaching hours: {"tue":[["16:00","20:00"]],"sat":[["10:00","12:30"],["14:00","18:00"]]}, in hours_zone ──
create function public.valid_teaching_hours(h jsonb) returns boolean
language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare d record; r jsonb; last text;
begin
  if h is null then return true; end if;
  if jsonb_typeof(h) <> 'object' or h = '{}'::jsonb then return false; end if;
  for d in select key, value from jsonb_each(h) loop
    if d.key not in ('mon','tue','wed','thu','fri','sat','sun') or jsonb_typeof(d.value) <> 'array'
       or jsonb_array_length(d.value) not between 1 and 3 then return false; end if;
    last := '';
    for r in select value from jsonb_array_elements(d.value) loop
      if jsonb_typeof(r) <> 'array' or jsonb_array_length(r) <> 2
         or coalesce(r->>0,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         or coalesce(r->>1,'') !~ '^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$'
         or (r->>0) collate "C" >= (r->>1) collate "C" or (r->>0) collate "C" < last collate "C" then return false; end if;
      last := r->>1;
    end loop;
  end loop;
  return true;
end $$;

alter table public.tutor_profiles
  add column teaching_hours jsonb,
  add column hours_zone text,
  add constraint teaching_hours_valid check (public.valid_teaching_hours(teaching_hours)),
  add constraint hours_zone_valid check (hours_zone is null or public.valid_timezone(hours_zone)),
  add constraint teaching_hours_need_zone check (teaching_hours is null or hours_zone is not null);
grant select (teaching_hours, hours_zone) on public.tutor_profiles to authenticated;

-- ── 2. One place that knows when a tutor teaches and when they are busy ──
create function private.tutor_zone(p_tutor uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(hours_zone, teaching_zone) from public.tutor_profiles where user_id = p_tutor), 'Europe/Berlin')
$$;

-- Teaching hours as real instants. No teaching days set = any day. A day without hours = 08:00 to 22:00.
create function private.tutor_open(p_tutor uuid, p_from date, p_days int) returns tstzmultirange
language sql stable security definer set search_path = '' as $$
  select coalesce(range_agg(tstzrange((d.day + w.a::interval) at time zone z.zone, (d.day + w.b::interval) at time zone z.zone)), '{}'::tstzmultirange)
  from public.tutor_profiles t
  cross join lateral (select private.tutor_zone(p_tutor) as zone) z
  cross join lateral (select p_from + i as day from generate_series(0, p_days) i) d
  cross join lateral (select (array['sun','mon','tue','wed','thu','fri','sat'])[extract(dow from d.day)::int + 1] as dow) k
  cross join lateral (
    select x->>0 as a, x->>1 as b from jsonb_array_elements(coalesce(t.teaching_hours->k.dow, '[["08:00","22:00"]]'::jsonb)) x) w
  where t.user_id = p_tutor and coalesce(t.is_active, true)
    and (t.availability is null or jsonb_typeof(t.availability) <> 'array' or t.availability = '[]'::jsonb or t.availability ? k.dow)
$$;

-- Lessons that hold their time: a request does too, until it is answered or released
create function private.tutor_lessons(p_tutor uuid, p_from timestamptz, p_to timestamptz, p_ignore uuid default null) returns tstzmultirange
language sql stable security definer set search_path = '' as $$
  select coalesce(range_agg(tstzrange(x.a, x.b)), '{}'::tstzmultirange) from (
    select starts_at a, ends_at b from public.sessions
      where tutor_id = p_tutor and status in ('pending','awaiting_payment','confirmed') and id is distinct from p_ignore
        and starts_at < p_to and ends_at > p_from
    union all
    select starts_at, ends_at from public.group_sessions
      where tutor_id = p_tutor and status = 'open' and starts_at < p_to and ends_at > p_from
  ) x where x.a < x.b
$$;

create function private.tutor_blocks(p_tutor uuid, p_from date, p_days int) returns tstzmultirange
language sql stable security definer set search_path = '' as $$
  select coalesce(range_agg(tstzrange(
      (case when b.all_day then b.blocked_date::timestamp else b.blocked_date + b.start_time end) at time zone z.zone,
      (case when b.all_day then b.blocked_date + interval '1 day' else b.blocked_date + b.end_time end) at time zone z.zone)), '{}'::tstzmultirange)
  from public.tutor_blocked_slots b cross join (select private.tutor_zone(p_tutor) as zone) z
  where b.tutor_id = p_tutor and b.blocked_date between p_from and p_from + p_days
    and (b.all_day or b.start_time < b.end_time)
$$;

-- Why this time can't be used: 'busy' (another lesson or request), 'blocked', 'hours', or null when it is free
create function private.tutor_time_problem(p_tutor uuid, p_start timestamptz, p_end timestamptz, p_ignore uuid default null, p_check_hours boolean default true) returns text
language plpgsql stable security definer set search_path = '' as $$
declare span tstzrange := tstzrange(p_start, p_end); d date := (p_start at time zone private.tutor_zone(p_tutor))::date - 1;
begin
  if private.tutor_lessons(p_tutor, p_start, p_end, p_ignore) && span then return 'busy'; end if;
  if private.tutor_blocks(p_tutor, d, 3) && span then return 'blocked'; end if;
  if p_check_hours and not private.tutor_open(p_tutor, d, 3) @> span then return 'hours'; end if;
  return null;
end $$;

-- ── 3. What the booking page shows: open and free stretches only, never whose lesson it is or why a time is blocked ──
create function private.tutor_free_times(p_tutor uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare zone text := private.tutor_zone(p_tutor); d date := (now() at time zone zone)::date - 1;
  days constant int := 122; o tstzmultirange; f tstzmultirange;
begin
  o := private.tutor_open(p_tutor, d, days);
  f := o * tstzmultirange(tstzrange(now(), null)) - private.tutor_blocks(p_tutor, d, days) - private.tutor_lessons(p_tutor, now(), now() + make_interval(days => days + 2));
  return jsonb_build_object(
    'zone', zone,
    'hours_set', exists (select 1 from public.tutor_profiles where user_id = p_tutor and teaching_hours is not null),
    'open', coalesce((select jsonb_agg(jsonb_build_array(lower(r), upper(r)) order by lower(r)) from unnest(o) r where upper(r) > now()), '[]'::jsonb),
    'free', coalesce((select jsonb_agg(jsonb_build_array(lower(r), upper(r)) order by lower(r)) from unnest(f) r), '[]'::jsonb));
end $$;
create function public.tutor_free_times(p_tutor uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.tutor_free_times(p_tutor) $$;

-- For the reschedule-session Edge Function (service role only)
create function public.tutor_time_problem(p_tutor uuid, p_start timestamptz, p_end timestamptz, p_ignore uuid, p_check_hours boolean) returns text
language sql stable security invoker set search_path = '' as $$ select private.tutor_time_problem(p_tutor, p_start, p_end, p_ignore, p_check_hours) $$;

-- ── 4. The guarantee: two people can't get the same time, even in the same second ──
-- Named a2_… so it runs after the times are computed and before a_guard_sessions, whose own clash check then runs under the lock.
create function public.a2_session_slot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare problem text;
begin
  if new.tutor_id is null or new.starts_at is null or new.ends_at is null then return new; end if;

  if tg_op = 'INSERT' then
    if not public._is_plain_end_user() then return new; end if;
    perform pg_advisory_xact_lock(hashtextextended('tutor-slot:' || new.tutor_id::text, 0));
    problem := private.tutor_time_problem(new.tutor_id, new.starts_at, new.ends_at);
    if problem = 'busy' then
      raise exception 'Someone else just took this time. Please choose another one.' using errcode = 'USK01';
    elsif problem is not null then
      raise exception 'The tutor isn''t free at this time. Please choose another one.' using errcode = 'USK02';
    end if;
    return new;
  end if;

  -- Accepting a request, or moving a lesson. Never on payment: a paid lesson must always be recorded.
  if (new.status = 'awaiting_payment' and old.status is distinct from new.status)
     or (new.starts_at, new.ends_at) is distinct from (old.starts_at, old.ends_at) then
    perform pg_advisory_xact_lock(hashtextextended('tutor-slot:' || new.tutor_id::text, 0));
    if (new.starts_at, new.ends_at) is distinct from (old.starts_at, old.ends_at)
       and new.status in ('awaiting_payment','confirmed')
       and exists (select 1 from public.sessions o where o.tutor_id = new.tutor_id and o.id <> new.id
         and o.status in ('awaiting_payment','confirmed') and o.starts_at < new.ends_at and o.ends_at > new.starts_at) then
      raise exception 'The tutor already has a session at that time.' using errcode = 'USK01';
    end if;
  end if;
  return new;
end $$;
create trigger a2_session_slot before insert or update on public.sessions
  for each row execute function public.a2_session_slot();

-- ── 5. "Next appointment" on the tutor profile follows the same rules ──
create or replace function private.profile_highlights(p_tutor uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  t record; mins int; slot timestamptz; badges jsonb; first_day date; free tstzmultirange;
begin
  select teaching_start,teaching_zone,availability,session_length,certificates into t
    from public.tutor_profiles where user_id=p_tutor and is_active is true;
  if not found then return '{}'::jsonb; end if;
  select jsonb_agg(encode(sha256(convert_to(concat_ws(chr(31),c.doc->>'subject',coalesce(c.doc->>'grade',''),c.doc->>'fileUrl'),'UTF8')),'hex')) into badges
  from private.academic_reviews r
  join storage.objects o on o.id=r.object_id and o.version=r.object_version
  join jsonb_array_elements(case when jsonb_typeof(t.certificates)='array'
    then t.certificates else '[]'::jsonb end) c(doc)
    on c.doc=r.claim and c.doc->>'fileUrl'='private:'||o.name
  where r.tutor_id=p_tutor and o.bucket_id='tutor-certificates'
    and strpos(c.doc->>'subject',chr(31))=0 and strpos(coalesce(c.doc->>'grade',''),chr(31))=0
    and split_part(o.name,'/',1)=p_tutor::text;
  mins := case t.session_length when '90' then 90 when '120' then 120 else 60 end;
  if t.teaching_start is not null then
    first_day := (now() at time zone t.teaching_zone)::date;
    free := private.tutor_open(p_tutor,first_day-1,62) - private.tutor_blocks(p_tutor,first_day-1,62)
      - private.tutor_lessons(p_tutor,now(),now()+interval '63 days');
    select min(candidate) into slot from (
      select d, (d+t.teaching_start) at time zone t.teaching_zone as candidate
      from (select first_day+i as d from generate_series(0,59) i) dates
      where t.availability ? (array['sun','mon','tue','wed','thu','fri','sat'])[extract(dow from d)::int+1]
    ) candidates
    where candidate >= now()+interval '2 hours'
      and (candidate at time zone t.teaching_zone)=d+t.teaching_start
      and ((candidate+make_interval(mins=>mins)) at time zone t.teaching_zone)=d+t.teaching_start+make_interval(mins=>mins) and d+t.teaching_start+make_interval(mins=>mins)<d+1
      and tstzrange(candidate,candidate+make_interval(mins=>mins)) <@ free;
  end if;
  return jsonb_build_object('verified',coalesce(badges,'[]'::jsonb),'slot',slot,'minutes',mins);
end $$;

-- ── 6. Who may call what ──
revoke all on function private.tutor_zone(uuid), private.tutor_open(uuid,date,int), private.tutor_lessons(uuid,timestamptz,timestamptz,uuid),
  private.tutor_blocks(uuid,date,int), private.tutor_time_problem(uuid,timestamptz,timestamptz,uuid,boolean), private.tutor_free_times(uuid),
  public.tutor_free_times(uuid), public.tutor_time_problem(uuid,timestamptz,timestamptz,uuid,boolean), public.a2_session_slot(), public.valid_teaching_hours(jsonb)
  from public, anon, authenticated;
grant execute on function private.tutor_free_times(uuid), public.tutor_free_times(uuid), public.valid_teaching_hours(jsonb) to authenticated;
grant execute on function public.valid_teaching_hours(jsonb), public.tutor_time_problem(uuid,timestamptz,timestamptz,uuid,boolean),
  private.tutor_time_problem(uuid,timestamptz,timestamptz,uuid,boolean), public.tutor_free_times(uuid), private.tutor_free_times(uuid) to service_role;
