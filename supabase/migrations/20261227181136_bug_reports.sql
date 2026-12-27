-- Bug reports contain only a deliberately submitted description and bounded diagnostic labels.
-- Members cannot access this table directly. The edge verifies their JWT, derives tenant ownership,
-- rate-limits submission, and lets only an authenticated admin session read or change status.
begin;
create table public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  submission_id uuid not null,
  description text not null check (char_length(btrim(description)) between 10 and 2000),
  screen text not null check (screen in ('home','studio','pending','approved','archive','accounting','glass','settings','stats','calendar','unknown')),
  app_version text not null check (app_version ~ '^[A-Za-z0-9._-]{1,80}$'),
  status text not null default 'new' check (status in ('new','in_review','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, submission_id)
);
create index bug_reports_status_created_idx on public.bug_reports(status, created_at desc, id);
create index bug_reports_created_idx on public.bug_reports(created_at desc, id);
alter table public.bug_reports enable row level security;
revoke all on table public.bug_reports from public, anon, authenticated;
grant select, insert, update on table public.bug_reports to service_role;
commit;
