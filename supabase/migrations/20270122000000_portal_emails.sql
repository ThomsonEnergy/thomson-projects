-- Item 116 PR 1: network applications and CCEWs follow themselves from the portal emails.
-- dnsp_records becomes one row per portal case (Essential Connections case, Endeavour project),
-- written by the mailbox worker (_shared/portal-email-intake.js) from emails TEops already holds.
-- portal_email_log is the worker's memory: one row per portal email it has read, and the
-- "Pick the job" list on the DNSP page (outcome 'pick'). Safe to run twice.

alter table public.dnsp_records
  add column if not exists case_number text,
  add column if not exists kind text not null default 'application',
  add column if not exists portal_status text,
  add column if not exists portal_status_at timestamptz,
  add column if not exists customer_name text,
  add column if not exists site_address text,
  add column if not exists nmi text,
  add column if not exists approval_document_id uuid references public.project_documents(id) on delete set null,
  add column if not exists source text not null default 'manual',
  add column if not exists last_email_id uuid references public.emails(id) on delete set null,
  add column if not exists lodged_by uuid references public.profiles(id) on delete set null;

alter table public.dnsp_records drop constraint if exists dnsp_records_kind_check;
alter table public.dnsp_records add constraint dnsp_records_kind_check check (kind in ('application', 'itc'));
alter table public.dnsp_records drop constraint if exists dnsp_records_source_check;
alter table public.dnsp_records add constraint dnsp_records_source_check check (source in ('manual', 'email'));

-- one row per case per network, so two emails about one case never make two rows
create unique index if not exists dnsp_records_case_key on public.dnsp_records (dnsp_name, case_number) where case_number is not null;
create index if not exists idx_dnsp_records_approval_document_id on public.dnsp_records (approval_document_id);
create index if not exists idx_dnsp_records_last_email_id on public.dnsp_records (last_email_id);
create index if not exists idx_dnsp_records_lodged_by on public.dnsp_records (lodged_by);

create table if not exists public.portal_email_log (
  email_id uuid primary key references public.emails(id) on delete cascade,
  kind text not null check (kind in ('network', 'ccew', 'other')),
  outcome text not null check (outcome in ('working', 'filed', 'pick', 'ignored', 'error')),
  project_id uuid references public.projects(id) on delete set null,
  dnsp_record_id uuid references public.dnsp_records(id) on delete set null,
  detail jsonb not null default '{}'::jsonb,
  attempts integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_portal_email_log_project_id on public.portal_email_log (project_id);
create index if not exists idx_portal_email_log_dnsp_record_id on public.portal_email_log (dnsp_record_id);
create index if not exists idx_portal_email_log_outcome on public.portal_email_log (outcome) where outcome in ('pick', 'error', 'working');

alter table public.portal_email_log enable row level security;
-- Read by the DNSP page (the same people who see dnsp_records). Written only by the server
-- (service role), so there is no insert, update or delete policy.
drop policy if exists "Pricing roles read portal email log" on public.portal_email_log;
create policy "Pricing roles read portal email log" on public.portal_email_log
  for select to authenticated using ((select is_pricing_role()));
revoke all on public.portal_email_log from anon;
