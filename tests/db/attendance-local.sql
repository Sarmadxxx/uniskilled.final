-- Disposable empty PostgreSQL database only.
begin;
create role anon;
create role authenticated;
create role service_role;
create table public.classroom_attendance(id int primary key,session_id int,joined_at timestamptz);
create table public.disputes(session_id int,status text);
grant select,update,delete on public.classroom_attendance to service_role;
grant select on public.disputes to service_role;
\ir ../../supabase/migrations/20261222020000_attendance_retention.sql
insert into public.classroom_attendance
  select i,i,now() - interval '366 days' from generate_series(1,503) i;
insert into public.classroom_attendance values(504,504,now());
insert into public.disputes values(1,'open'),(2,'under_review'),(3,'resolved');
set local role service_role;
do $$
begin
  assert not has_function_privilege('authenticated','public.prune_expired_attendance()','execute');
  assert not has_function_privilege('anon','public.prune_expired_attendance()','execute');
  assert public.prune_expired_attendance()=500;
  assert public.prune_expired_attendance()=1;
  assert public.prune_expired_attendance()=0;
  assert (select array_agg(id order by id) from public.classroom_attendance)=array[1,2,504];
end $$;
reset role;
revoke select on public.disputes from service_role;
insert into public.classroom_attendance values(505,505,now()-interval '366 days');
set local role service_role;
do $$
begin
  begin
    perform public.prune_expired_attendance();
    raise exception 'expected lookup error';
  exception when insufficient_privilege then null;
  end;
  assert exists(select from public.classroom_attendance where id=505);
end $$;
rollback;
