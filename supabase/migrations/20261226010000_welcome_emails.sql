-- One row per person who has had the welcome email (platform-reminders, section 4).
-- Server only: no policies, and no rights for visitors or signed-in users.
create table if not exists public.welcome_emails (
  user_id uuid primary key references public.users(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.welcome_emails enable row level security;
revoke all on public.welcome_emails from anon, authenticated;
grant select, insert, delete on public.welcome_emails to service_role;
-- Everyone who already has an account counts as welcomed.
insert into public.welcome_emails (user_id) select id from public.users on conflict do nothing;
