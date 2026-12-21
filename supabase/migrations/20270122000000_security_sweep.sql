-- Security sweep, part 2 (backlog item 15, 21 Dec 2026). Safe to run twice.
--
--   1. A login only works while its profile is active:
--        a. api_gate(): the API runs it before every request and refuses a login with no active
--           staff profile, whatever table, view or function it asks for (now and in future).
--           To switch it off in an emergency:
--             alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
--           The setting lives on the role, not in a backup: after a restore into a new project
--           run the "alter role authenticator set" line below again. Never remove api_gate()
--           without resetting the setting first (every API request would fail).
--        b. one extra rule on every table and on the file buckets (a restrictive policy, so it is
--           ANDed with whatever the table already allows), for the two doors that do not go
--           through the API gate: live updates (Realtime) and file storage.
--   2. Backup tables in public get row security (the server still reads them).
--   3. A person's signed HR documents are theirs, Admin's and Finance's.
--   4. Every file bucket has a size limit; the picture buckets a type list; the two public picture
--      buckets are listed by logged-in staff only (their links still open).
--   5. Trigger functions are not callable through the API.
--   6. staff_logins: every staff sign-in and wrong password, written by the server (record-login.js).
--   7. The public lead and call-request forms take 5 an hour from one address and 60 an hour in all.
--   8. A portal temporary password runs out (portal_accounts.temp_expires_at, set by the invite).

-- Adding a rule to a table locks it for a moment. Give up rather than queue behind something slow
-- (run it again: every step is safe to repeat).
set local lock_timeout = '5s';

-- 1. Active staff only ---------------------------------------------------------------------------

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select active from profiles where id = auth.uid()), false);
$$;
revoke execute on function public.is_active_staff() from public, anon;
grant execute on function public.is_active_staff() to authenticated, service_role;

-- a. The gate. PostgREST calls it after it has switched to the caller's role and before the
-- request itself (the db-pre-request setting, stored on the authenticator role). Visitors (anon)
-- and the server (service_role) pass straight through.
-- To switch it off in an emergency:
--   alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
create or replace function public.api_gate()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' and not public.is_active_staff() then
    raise exception 'This login is not an active staff account.' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.api_gate() from public;
grant execute on function public.api_gate() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.api_gate';
notify pgrst, 'reload config';

-- b. Every table in public that has row security gets the same extra rule. A table made later needs
-- the same two lines (CLAUDE.md, Delivery standards); this block can be run again to catch any.
do $$
declare t record;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.policyname <> 'Active staff only')
  loop
    execute format('drop policy if exists "Active staff only" on public.%I', t.relname);
    execute format('create policy "Active staff only" on public.%I as restrictive for all to authenticated using ((select public.is_active_staff())) with check ((select public.is_active_staff()))', t.relname);
  end loop;
end $$;

drop policy if exists "Active staff only" on storage.objects;
create policy "Active staff only" on storage.objects as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- 2. Backup tables left in public ----------------------------------------------------------------

do $$
declare t record;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  loop
    execute format('alter table public.%I enable row level security', t.relname);
  end loop;
end $$;

-- 3. Signed HR documents -------------------------------------------------------------------------

drop policy if exists "Signed documents are private" on storage.objects;
create policy "Signed documents are private" on storage.objects as restrictive for select to authenticated
  using (
    bucket_id <> 'project-documents'
    or (storage.foldername(name))[1] is distinct from 'signed-documents'
    or (storage.foldername(name))[2] = (select auth.uid())::text
    or (select public.is_finance_role())
  );

-- 4. Buckets -------------------------------------------------------------------------------------
-- Limits sit well above the biggest file each bucket holds today (a 290 MB job video, a 92 MB
-- site video), so nothing a person does now is refused.

update storage.buckets set file_size_limit = 524288000 where id = 'project-documents' and file_size_limit is null;
update storage.buckets set file_size_limit = 2147483648 where id = 'meeting-audio' and file_size_limit is null; -- a two hour recording
update storage.buckets set file_size_limit = 262144000 where id = 'site-photos' and file_size_limit is null;
update storage.buckets set file_size_limit = 104857600 where id in ('knowledge-files', 'email-attachments', 'staff-files') and file_size_limit is null;
update storage.buckets set file_size_limit = 26214400 where id = 'proposal-photos' and file_size_limit is null;
update storage.buckets set allowed_mime_types = array['image/*'] where id = 'proposal-photos' and allowed_mime_types is null;
update storage.buckets set allowed_mime_types = array['image/*', 'video/*', 'application/pdf'] where id = 'site-photos' and allowed_mime_types is null;

drop policy if exists "public can view proposal photos" on storage.objects;
drop policy if exists "public can view site photos" on storage.objects;
drop policy if exists "staff can view proposal photos" on storage.objects;
create policy "staff can view proposal photos" on storage.objects for select to authenticated
  using (bucket_id = 'proposal-photos');
drop policy if exists "staff can view site photos" on storage.objects;
create policy "staff can view site photos" on storage.objects for select to authenticated
  using (bucket_id = 'site-photos');

-- 5. Trigger functions ---------------------------------------------------------------------------

revoke execute on function public.assign_job_number_on_approval() from public, anon, authenticated;
revoke execute on function public.guard_profiles_writes() from public, anon, authenticated;
revoke execute on function public.trg_contract_signed() from public, anon, authenticated;
revoke execute on function public.trg_onboarding_signature_consent() from public, anon, authenticated;

-- 6. Staff sign-ins ------------------------------------------------------------------------------

create table if not exists public.staff_logins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  email text,
  ok boolean not null,
  new_device boolean not null default false,
  device text,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists staff_logins_user_idx on public.staff_logins (user_id, created_at desc);
create index if not exists staff_logins_email_idx on public.staff_logins (email, created_at desc);
create index if not exists staff_logins_ip_idx on public.staff_logins (ip, created_at desc);
alter table public.staff_logins enable row level security;

drop policy if exists "Admin reads staff logins" on public.staff_logins;
create policy "Admin reads staff logins" on public.staff_logins for select to authenticated
  using ((select public.is_admin()));
drop policy if exists "Active staff only" on public.staff_logins;
create policy "Active staff only" on public.staff_logins as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- 7. Public forms --------------------------------------------------------------------------------
-- The website's enquiry form and call booker write straight to leads and callback_requests as a
-- visitor. Each write is counted against the visitor's address (kept one day): 5 an hour from one
-- address, 60 an hour in all. Staff and the server are never counted. When the overall limit is
-- reached Admin is told, once an hour, because real enquiries are being turned away until it clears.

create table if not exists public.public_form_hits (
  id bigint generated always as identity primary key,
  form text not null,
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists public_form_hits_idx on public.public_form_hits (form, created_at desc);
alter table public.public_form_hits enable row level security; -- no policies: only this trigger reads it

create or replace function public.limit_public_form()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_headers jsonb;
  v_ip text;
  v_mine int;
  v_all int;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'anon' then return new; end if;
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then v_headers := null;
  end;
  -- Cloudflare's header cannot be set by the visitor; the forwarded-for list is the fallback
  v_ip := coalesce(nullif(v_headers ->> 'cf-connecting-ip', ''), nullif(trim(split_part(v_headers ->> 'x-forwarded-for', ',', 1)), ''));
  delete from public_form_hits where created_at < now() - interval '1 day';
  -- no readable address: only the overall limit applies (never one shared count for everybody)
  select count(*) filter (where v_ip is not null and ip = v_ip), count(*) into v_mine, v_all
  from public_form_hits where form = tg_table_name and created_at > now() - interval '1 hour';
  if v_mine >= 5 or v_all >= 60 then
    raise exception 'We are getting a lot of enquiries right now. Please call us on 0455 415 464.' using errcode = '42501';
  end if;
  insert into public_form_hits (form, ip) values (tg_table_name, v_ip);
  if v_all + 1 >= 60 then
    perform create_notification(p.id, 'security', 'The website enquiry form has hit its hourly limit',
      '60 enquiries in an hour. More are being told to call until the hour clears. Check Leads for junk.',
      '/leads.html', null, 'form_limit:' || tg_table_name || ':' || to_char(now(), 'YYYY-MM-DD-HH24'))
    from profiles p where p.role = 'admin' and p.active;
  end if;
  return new;
end $$;
revoke execute on function public.limit_public_form() from public, anon, authenticated;

drop trigger if exists limit_public_form on public.leads;
create trigger limit_public_form before insert on public.leads
  for each row execute function public.limit_public_form();
drop trigger if exists limit_public_form on public.callback_requests;
create trigger limit_public_form before insert on public.callback_requests
  for each row execute function public.limit_public_form();

-- 8. Portal temporary passwords ------------------------------------------------------------------
-- Set by the invite (7 days). Accounts invited before this and never logged in to can only hold
-- the emailed temporary password, so they get the same week, counted from now. An account that
-- has been logged in to is left alone (null: no end date): after a code login it can be holding
-- the client's own password until they pick a new one.

alter table public.portal_accounts add column if not exists temp_expires_at timestamptz;
update public.portal_accounts set temp_expires_at = now() + interval '7 days'
 where must_change and temp_expires_at is null and last_login_at is null and welcome_sent_at is not null;
