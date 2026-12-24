\set ON_ERROR_STOP 1
\pset pager off
set timezone = 'UTC';
set test.role = 'authenticated';
create temp table r (n serial, name text, ok boolean);
-- next Tuesday, at least 3 days away
create temp table k as select (current_date + 3 + ((2 - extract(dow from current_date + 3)::int + 7) % 7))::date as tue;
create function pg_temp.book(t uuid, d date, h time, m int default 60, z text default 'Europe/Berlin') returns text language plpgsql as $$
begin insert into public.sessions(tutor_id,student_id,scheduled_date,scheduled_time,duration_minutes,timezone) values (t,gen_random_uuid(),d,h,m,z); return 'ok';
exception when others then return sqlstate; end $$;
create function pg_temp.bad(h jsonb) returns boolean language sql as $$ select not public.valid_teaching_hours(h) $$;
\set A '\'00000000-0000-0000-0000-00000000000a\''
\set B '\'00000000-0000-0000-0000-00000000000b\''
\set C '\'00000000-0000-0000-0000-00000000000c\''
insert into public.tutor_profiles(user_id,availability,teaching_hours,hours_zone) values (:A,'["tue","sat"]','{"tue":[["16:00","20:00"]]}','Europe/Berlin');
insert into public.tutor_profiles(user_id,availability) values (:B,null);
insert into public.tutor_profiles(user_id,availability,teaching_hours,hours_zone,teaching_start,teaching_zone,session_length) values (:C,'["tue"]','{"tue":[["18:00","24:00"]]}','Asia/Qatar','19:00','Asia/Qatar','60');

insert into r(name,ok) select 'hours: well-formed accepted', public.valid_teaching_hours('{"mon":[["09:00","12:00"],["13:30","24:00"]]}');
insert into r(name,ok) select 'hours: malformed refused', bool_and(pg_temp.bad(x::jsonb)) from unnest(array['{}','[]','{"mon":[]}','{"xyz":[["09:00","10:00"]]}','{"mon":[["10:00","09:00"]]}','{"mon":[["09:00","12:00"],["11:00","13:00"]]}','{"mon":[["9:00","12:00"]]}','{"mon":[["09:00"]]}','{"mon":[["24:00","24:00"]]}','{"mon":"09:00"}','{"mon":[[null,"10:00"]]}','{"mon":["09:00","10:00"]}']) x;
insert into r(name,ok) select 'before teaching hours refused', pg_temp.book(:A,tue,'15:00')='USK02' from k;
insert into r(name,ok) select 'running past the end refused', pg_temp.book(:A,tue,'19:30')='USK02' from k;
insert into r(name,ok) select 'not a teaching day refused', pg_temp.book(:A,tue+1,'17:00')='USK02' from k;
insert into r(name,ok) select 'inside teaching hours accepted', pg_temp.book(:A,tue,'17:00')='ok' from k;
insert into r(name,ok) select 'same time refused', pg_temp.book(:A,tue,'17:00')='USK01' from k;
insert into r(name,ok) select 'overlap refused', pg_temp.book(:A,tue,'16:30')='USK01' from k;
insert into r(name,ok) select 'same moment from another time zone refused', pg_temp.book(:A,((tue+time '17:00') at time zone 'Europe/Berlin' at time zone 'Asia/Qatar')::date,((tue+time '17:00') at time zone 'Europe/Berlin' at time zone 'Asia/Qatar')::time,60,'Asia/Qatar')='USK01' from k;
insert into r(name,ok) select 'back to back accepted', pg_temp.book(:A,tue,'18:00')='ok' and pg_temp.book(:A,tue,'16:00')='ok' from k;
insert into r(name,ok) select 'last start of the day accepted, in the student''s own zone', pg_temp.book(:A,((tue+time '19:00') at time zone 'Europe/Berlin' at time zone 'America/New_York')::date,((tue+time '19:00') at time zone 'Europe/Berlin' at time zone 'America/New_York')::time,60,'America/New_York')='ok' from k;
insert into r(name,ok) select 'teaching day without its own hours uses 08:00 to 22:00', pg_temp.book(:A,tue+4,'08:00')='ok' and pg_temp.book(:A,tue+4,'21:30')='USK02' and pg_temp.book(:A,tue+4,'07:00')='USK02' from k;
insert into r(name,ok) select 'a full day is not free but is still open', not exists (select 1 from jsonb_array_elements(f->'free') x where (x->>0)::timestamptz::date=tue) and exists (select 1 from jsonb_array_elements(f->'open') x where (x->>0)::timestamptz::date=tue) from k, public.tutor_free_times(:A) f;
delete from public.sessions where tutor_id=:A;
insert into r(name,ok) select 'a cancelled lesson gives the time back', pg_temp.book(:A,tue,'17:00')='ok' from k;
update public.sessions set status='cancelled' where tutor_id=:A;
insert into r(name,ok) select 'then it can be booked again', pg_temp.book(:A,tue,'17:00')='ok' from k;

-- blocks are in the tutor's zone
insert into public.tutor_blocked_slots(tutor_id,blocked_date,all_day,start_time,end_time,reason) select :C,tue,false,'20:00','21:00','secret' from k;
insert into r(name,ok) select 'block follows the tutor''s clock (20:00 Doha)', pg_temp.book(:C,((tue+time '20:00') at time zone 'Asia/Qatar' at time zone 'Europe/Berlin')::date,((tue+time '20:00') at time zone 'Asia/Qatar' at time zone 'Europe/Berlin')::time)='USK02' from k;
insert into r(name,ok) select 'up to midnight accepted', pg_temp.book(:C,tue,'23:00',60,'Asia/Qatar')='ok' from k;
insert into r(name,ok) select 'across midnight refused', pg_temp.book(:C,tue,'23:30',60,'Asia/Qatar') in ('USK01','USK02') from k;
insert into r(name,ok) select 'no reason, name or id leaks', f::text not like '%secret%' and (select count(*) from jsonb_object_keys(f))=4 from public.tutor_free_times(:C) f;
insert into r(name,ok) select 'next appointment is on the right weekday and hour', extract(dow from s at time zone 'Asia/Qatar')=2 and (s at time zone 'Asia/Qatar')::time='19:00' from (select (private.profile_highlights(:C)->>'slot')::timestamptz s) x;
insert into public.tutor_blocked_slots(tutor_id,blocked_date) select :B,tue from k;
insert into r(name,ok) select 'whole day blocked; other days any time 08 to 22', pg_temp.book(:B,tue,'12:00')='USK02' and pg_temp.book(:B,tue+1,'12:00')='ok' from k;
insert into public.group_sessions(tutor_id,starts_at,ends_at) select :B,(tue+2+time '10:00') at time zone 'Europe/Berlin',(tue+2+time '11:00') at time zone 'Europe/Berlin' from k;
insert into r(name,ok) select 'group lesson holds its time', pg_temp.book(:B,tue+2,'10:30')='USK01' from k;

-- accepting, moving, paying (as the server)
set test.role = '';
insert into public.sessions(id,tutor_id,status,scheduled_date,scheduled_time) select '00000000-0000-0000-0000-000000000001',:B,'confirmed',tue+7,'10:00' from k;
insert into public.sessions(id,tutor_id,status,scheduled_date,scheduled_time) select '00000000-0000-0000-0000-000000000002',:B,'awaiting_payment',tue+7,'12:00' from k;
do $$ begin update public.sessions set scheduled_time='10:30' where id='00000000-0000-0000-0000-000000000002'; insert into r(name,ok) values ('moving onto another lesson refused',false);
exception when sqlstate 'USK01' then insert into r(name,ok) values ('moving onto another lesson refused',true); end $$;
do $$ begin update public.sessions set scheduled_time='06:00' where id='00000000-0000-0000-0000-000000000002'; insert into r(name,ok) values ('an agreed move outside teaching hours is allowed',true); end $$;
insert into public.sessions(id,tutor_id,status,scheduled_date,scheduled_time) select '00000000-0000-0000-0000-000000000003',:B,'awaiting_payment',tue+7,'10:00' from k;
update public.sessions set status='confirmed',payment_status='paid' where id='00000000-0000-0000-0000-000000000003';
insert into r(name,ok) values ('a payment is always recorded, even on a clash',true);
insert into r(name,ok) select 'reschedule helper: names the problem', public.tutor_time_problem(:B,(tue+7+time '10:00') at time zone 'Europe/Berlin',(tue+7+time '11:00') at time zone 'Europe/Berlin',null,true)='busy' and public.tutor_time_problem(:B,(tue+8+time '05:00') at time zone 'Europe/Berlin',(tue+8+time '06:00') at time zone 'Europe/Berlin',null,true)='hours' and public.tutor_time_problem(:B,(tue+8+time '05:00') at time zone 'Europe/Berlin',(tue+8+time '06:00') at time zone 'Europe/Berlin',null,false) is null from k;

-- daylight saving: 16:00 stays 16:00 on the tutor's clock on both sides of the change
insert into r(name,ok) select 'teaching hours survive the clock change', bool_and((lower(x) at time zone 'Europe/Berlin')::time='16:00') from unnest(private.tutor_open(:A,'2027-03-20',14)) x where extract(dow from lower(x))=2;

-- who may call what
insert into r(name,ok) select 'access', has_function_privilege('authenticated','public.tutor_free_times(uuid)','execute') and not has_function_privilege('anon','public.tutor_free_times(uuid)','execute')
  and not has_function_privilege('authenticated','public.tutor_time_problem(uuid,timestamptz,timestamptz,uuid,boolean)','execute') and not has_function_privilege('authenticated','private.tutor_lessons(uuid,timestamptz,timestamptz,uuid)','execute');
set role authenticated; select jsonb_array_length(public.tutor_free_times('00000000-0000-0000-0000-00000000000a')->'free') > 10 as works_as_student; reset role;
select name, ok from r order by n;
do $$ begin if exists (select 1 from r where ok is not true) then raise exception 'FAILED'; end if; end $$;
