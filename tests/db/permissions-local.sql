-- Run with psql -v ON_ERROR_STOP=1 against a disposable empty database.
begin;
create role anon;
create role authenticated;
create schema private;
create schema auth;
create schema realtime;
grant usage on schema realtime,auth,private to authenticated;
create function auth.uid() returns uuid stable language sql as
  $$ select current_setting('fixture.uid')::uuid $$;
create function realtime.topic() returns text stable language sql as
  $$ select current_setting('fixture.topic') $$;
create function public.is_student(uuid) returns boolean language sql security definer as
  $$ select $1 = '00000000-0000-0000-0000-000000000001'::uuid $$;
grant execute on function public.is_student(uuid) to authenticated;
create function private.can_view_tutor_certificates(uuid) returns boolean language sql security definer as
  $$ select public.is_student(auth.uid()) $$;
create function public.can_view_tutor_certificates(uuid) returns boolean language sql as
  $$ select private.can_view_tutor_certificates($1) $$;
create function public.certificate_request_guard() returns trigger language plpgsql security definer as
  $$ begin if not public.is_student(new.student_id) then raise exception 'not a student'; end if; return new; end $$;
create function public._has_tutor_profile(uuid) returns boolean language sql as $$select true$$;
create function public.classroom_heartbeat(uuid,boolean) returns boolean language sql as $$select true$$;
create function public.classroom_leave(uuid) returns boolean language sql as $$select true$$;
create table public.certificate_access_requests(student_id uuid);
create trigger check_student before insert on public.certificate_access_requests
  for each row execute function public.certificate_request_guard();
create table public.sessions(id uuid primary key,student_id uuid,tutor_id uuid,status text);
create table realtime.messages(body text);
alter table realtime.messages enable row level security;
create policy classroom_participants_send on realtime.messages for insert to authenticated with check(false);
create policy classroom_participants_receive on realtime.messages for select to authenticated using(false);
grant select,insert on realtime.messages to authenticated;
grant select on public.sessions to authenticated;
grant insert on public.certificate_access_requests to authenticated;
insert into public.sessions select ('10000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,
  '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',
  case i when 1 then 'confirmed' when 2 then 'completed' else 'cancelled' end
  from generate_series(1,10000) i;
analyze public.sessions;
\ir ../../supabase/migrations/20261222010000_certificate_classroom_permissions.sql
set local role authenticated;
do $$
declare
  allowed boolean;
  topic text;
begin
  assert not has_function_privilege('authenticated','public.is_student(uuid)','execute');
  assert not has_function_privilege('anon','public.is_student(uuid)','execute');
  assert to_regclass('public.certificate_requests_student_idx') is not null;
  perform set_config('fixture.uid','00000000-0000-0000-0000-000000000001',true);
  assert public.can_view_tutor_certificates(null);
  insert into public.certificate_access_requests values(auth.uid());
  for person in 1..3 loop
    perform set_config('fixture.uid','00000000-0000-0000-0000-00000000000'||person,true);
    for room in 1..6 loop
      topic := case room when 4 then 'classroom:bad:key' when 5 then 'other:10000000-0000-0000-0000-000000000001'
        when 6 then 'classroom:10000000-0000-0000-0000-000000000001extra'
        else 'classroom:10000000-0000-0000-0000-00000000000'||room||':key' end;
      perform set_config('fixture.topic',topic,true);
      allowed := person <= 2 and room <= 2;
      begin
        insert into realtime.messages values('test');
        assert allowed;
      exception when insufficient_privilege then assert not allowed;
      end;
      assert (exists(select from realtime.messages)) = allowed;
    end loop;
  end loop;
end $$;
set local fixture.topic='classroom:10000000-0000-0000-0000-000000000001:key';
explain select * from realtime.messages;
rollback;
