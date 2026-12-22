-- Tutors opt in to one repeating appointment on each selected teaching day.
alter table public.tutor_profiles
  add column teaching_start time,
  add column teaching_zone text,
  add constraint teaching_clock_valid check (
    (teaching_start is null and teaching_zone is null) or
    (teaching_start is not null and teaching_start < time '24:00'
      and extract(second from teaching_start)=0 and teaching_zone is not null
      and public.valid_timezone(teaching_zone)));
grant select(teaching_start, teaching_zone) on public.tutor_profiles to authenticated;

-- Only trusted reviewers using the database console may record approval.
-- Pin the exact claim and the underlying object version, never a tutor-editable flag.
create table private.academic_reviews (
  tutor_id uuid not null references public.tutor_profiles(user_id) on delete cascade,
  object_id uuid not null,
  object_version text not null,
  claim jsonb not null,
  reviewed_at timestamptz not null default now(),
  reviewer text not null check (length(trim(reviewer)) > 0),
  primary key (tutor_id,object_id)
);
alter table private.academic_reviews enable row level security;
revoke all on private.academic_reviews from public, anon, authenticated;

create function private.profile_highlights(p_tutor uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  t record; mins int; slot timestamptz; badges jsonb; first_day date;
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
    select min(candidate) into slot from (
      select d, (d+t.teaching_start) at time zone t.teaching_zone as candidate
      from (select first_day+i as d from generate_series(0,59) i) dates
      where t.availability ? (array['sun','mon','tue','wed','thu','fri','sat'])[extract(dow from d)::int]
    ) candidates
    where candidate >= now()+interval '2 hours'
      and (candidate at time zone t.teaching_zone)=d+t.teaching_start
      and ((candidate+make_interval(mins=>mins)) at time zone t.teaching_zone)=d+t.teaching_start+make_interval(mins=>mins) and d+t.teaching_start+make_interval(mins=>mins)<d+1
      and not exists (select 1 from public.tutor_blocked_slots b
        where b.tutor_id=p_tutor and b.blocked_date=d and (b.all_day or
          (b.start_time<t.teaching_start+make_interval(mins=>mins) and b.end_time>t.teaching_start)))
      and not exists (select 1 from public.sessions s where s.tutor_id=p_tutor
        and s.status not in ('declined','cancelled','payment_expired','completed')
        and s.starts_at<candidate+make_interval(mins=>mins) and s.ends_at>candidate)
      and not exists (select 1 from public.group_sessions g where g.tutor_id=p_tutor
        and g.status='open' and g.starts_at<candidate+make_interval(mins=>mins) and g.ends_at>candidate);
  end if;
  return jsonb_build_object('verified',coalesce(badges,'[]'::jsonb),'slot',slot,'minutes',mins);
end $$;
create function public.profile_highlights(p_tutor uuid) returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.profile_highlights(p_tutor) $$;
revoke all on function private.profile_highlights(uuid), public.profile_highlights(uuid) from public;
grant execute on function private.profile_highlights(uuid), public.profile_highlights(uuid) to anon,authenticated;
