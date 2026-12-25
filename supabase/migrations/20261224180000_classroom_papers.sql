-- Shared paper: the copy of a lesson's pages kept with the lesson.
-- NOT APPLIED YET. The classroom page works without it (pages then stay on each person's device).
--
-- 1. classroom_papers: one row per lesson with everything drawn, typed and noted together.
-- 2. classroom_paper_save(): the only way to write it. Refuses to overwrite a newer copy.
-- 3. classroom-files: private storage for the PDFs and photos used on the pages.
-- Only the lesson's tutor and student (and an admin, read-only) can reach any of it.

create table if not exists public.classroom_papers (
  session_id uuid primary key references public.sessions(id) on delete cascade,
  rev        integer not null default 1,
  doc        jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint classroom_papers_size check (octet_length(doc::text) <= 8000000)
);
alter table public.classroom_papers enable row level security;

-- Is the signed-in person the tutor or student of this paid lesson?
create or replace function public.classroom_member(p_session_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sessions s
                  where s.id::text = p_session_id
                    and auth.uid() in (s.tutor_id, s.student_id)
                    and s.status::text in ('confirmed', 'completed'));
$$;
revoke all on function public.classroom_member(text) from public, anon;
grant execute on function public.classroom_member(text) to authenticated;

drop policy if exists classroom_papers_read on public.classroom_papers;
create policy classroom_papers_read on public.classroom_papers for select to authenticated
  using (public.classroom_member(session_id::text) or public.is_admin());
revoke all on public.classroom_papers from anon, authenticated;
grant select on public.classroom_papers to authenticated;

-- Saves the paper. p_rev is the revision the page last saw (0 = none). Returns the new revision,
-- or null when the other person saved in between: the page then merges both and tries again.
create or replace function public.classroom_paper_save(p_session_id uuid, p_rev integer, p_doc jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  if auth.uid() is null or not public.classroom_member(p_session_id::text) then
    raise exception 'Not part of this lesson' using errcode = '42501';
  end if;
  if p_doc is null or jsonb_typeof(p_doc) <> 'array' then
    raise exception 'Invalid paper' using errcode = '22023';
  end if;
  if coalesce(p_rev, 0) = 0 then
    insert into public.classroom_papers (session_id, doc, updated_by) values (p_session_id, p_doc, auth.uid())
      on conflict (session_id) do nothing returning rev into v;
  else
    update public.classroom_papers set doc = p_doc, rev = rev + 1, updated_at = now(), updated_by = auth.uid()
     where session_id = p_session_id and rev = p_rev returning rev into v;
  end if;
  return v;
end $$;
revoke all on function public.classroom_paper_save(uuid, integer, jsonb) from public, anon;
grant execute on function public.classroom_paper_save(uuid, integer, jsonb) to authenticated;

-- Files: classroom-files/<lesson id>/<SHA-256 fingerprint>. Never public, 25 MB each, 40 per lesson.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('classroom-files', 'classroom-files', false, 26214400, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.classroom_file_room(p_session_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) < 40 from storage.objects o where o.bucket_id = 'classroom-files' and o.name like p_session_id || '/%';
$$;
revoke all on function public.classroom_file_room(text) from public, anon;
grant execute on function public.classroom_file_room(text) to authenticated;

drop policy if exists classroom_files_read on storage.objects;
create policy classroom_files_read on storage.objects for select to authenticated
  using (bucket_id = 'classroom-files' and public.classroom_member(split_part(name, '/', 1)));
drop policy if exists classroom_files_add on storage.objects;
create policy classroom_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'classroom-files' and name ~ '^[0-9a-f-]{36}/[0-9a-f]{64}$'
              and public.classroom_member(split_part(name, '/', 1)) and public.classroom_file_room(split_part(name, '/', 1)));
-- No update or delete rules: a file in a lesson cannot be replaced or removed from the page.
