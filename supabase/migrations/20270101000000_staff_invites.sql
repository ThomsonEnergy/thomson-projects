-- New hire join link (backlog item 131, 8 Dec 2026).
--
-- An admin types the bare details of a new hire (name, start date, type, hourly rate) and gets one
-- private link to text them. The link lives 24 hours and dies the moment it is used. The new hire
-- sets their own password on it, which makes their login and profile; they then go through the
-- normal onboarding. When onboarding is finished, Finance is told to onboard them in Xero and link
-- them in TEops.
--
--   1. staff_invites: one row per link. Only the hash of the link's code is stored.
--   2. staff_invite_finish(): makes the profile and the contract from an invite, all or nothing.
--   3. A trigger on profiles: first-time onboarding finished and not in Xero yet -> tell Finance.
--
-- Safe to run twice.

-- 1. The invites -------------------------------------------------------------------------------
create table if not exists public.staff_invites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  full_name text not null,
  mobile_number text,
  email text,
  role text not null default 'staff' check (role in ('admin', 'finance', 'sales', 'staff')),
  job_title text,
  employment_type text not null default 'casual' check (employment_type in ('full_time', 'part_time', 'casual')),
  employment_start_date date,
  ordinary_rate numeric(10,2),
  rate_1_5x numeric(10,2),
  rate_2x numeric(10,2),
  rate_2_5x numeric(10,2),
  contract_body text,
  contract_answers jsonb not null default '{}'::jsonb,
  contract_ready boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  claiming_at timestamptz,
  used_at timestamptz,
  cancelled_at timestamptz,
  profile_id uuid references public.profiles(id) on delete set null
);
create index if not exists staff_invites_created_by on public.staff_invites (created_by);
create index if not exists staff_invites_profile on public.staff_invites (profile_id);

alter table public.staff_invites enable row level security;
revoke all on public.staff_invites from public, anon, authenticated;
grant select on public.staff_invites to authenticated;

-- Admins see the list of links they have out (it holds pay rates, so nobody else). Every write goes
-- through the Netlify functions (create-staff-invite, join-claim) with the service role.
drop policy if exists staff_invites_admin_select on public.staff_invites;
create policy staff_invites_admin_select on public.staff_invites
  for select to authenticated using ((select public.is_admin()));

-- 2. Use an invite -----------------------------------------------------------------------------
-- Called by join-claim (service role only) once the login exists. One transaction: the profile with
-- the role, start date, type and pay rates from the invite, the contract the admin checked, and the
-- invite marked used so the link is dead (the hash stays, so the link can say "already used").
create or replace function public.staff_invite_finish(p_invite uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare i staff_invites;
begin
  select * into i from staff_invites where id = p_invite for update;
  if not found or i.used_at is not null or i.cancelled_at is not null or i.expires_at <= now() then
    raise exception 'This link is no longer open.';
  end if;

  insert into profiles (id, role, full_name, active, mobile_number, job_title, employment_type,
                        employment_start_date, pay_type, has_probationary_period,
                        ordinary_rate, rate_1_5x, rate_2x, rate_2_5x)
  values (p_user, i.role, i.full_name, true, i.mobile_number, i.job_title, i.employment_type,
          i.employment_start_date, 'hourly', i.employment_type <> 'casual',
          i.ordinary_rate, i.rate_1_5x, i.rate_2x, i.rate_2_5x)
  on conflict (id) do update set
    role = excluded.role, full_name = excluded.full_name, active = true,
    mobile_number = excluded.mobile_number, job_title = excluded.job_title,
    employment_type = excluded.employment_type, employment_start_date = excluded.employment_start_date,
    pay_type = excluded.pay_type, has_probationary_period = excluded.has_probationary_period,
    ordinary_rate = excluded.ordinary_rate, rate_1_5x = excluded.rate_1_5x,
    rate_2x = excluded.rate_2x, rate_2_5x = excluded.rate_2_5x;

  if coalesce(i.contract_body, '') <> '' then
    insert into employee_contracts (profile_id, generated_body, answers, status)
    values (p_user, i.contract_body, i.contract_answers, case when i.contract_ready then 'ready_to_sign' else 'draft' end)
    on conflict (profile_id) do nothing;
  end if;

  update staff_invites
     set used_at = now(), profile_id = p_user, claiming_at = null
   where id = p_invite;
end $$;
revoke execute on function public.staff_invite_finish(uuid, uuid) from public, anon, authenticated;
grant execute on function public.staff_invite_finish(uuid, uuid) to service_role;

-- 3. Tell Finance when a new person has finished onboarding ---------------------------------------
-- First-time onboarding only (a re-issue for a pay rise is not a new Xero employee), and only when
-- they are not linked to Xero yet. Goes to every active Finance login; if there is none, to Admin,
-- so it is never lost.
create or replace function public.trg_notify_xero_onboarding()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare r record; v_role text := 'finance';
begin
  if old.onboarding_completed_at is not null or new.onboarding_completed_at is null then return new; end if;
  if new.xero_employee_id is not null or old.onboarding_reissue_reason is not null then return new; end if;
  if not exists (select 1 from profiles where active and role = 'finance' and id <> new.id) then v_role := 'admin'; end if;
  for r in select id from profiles where active and role = v_role and id <> new.id loop
    perform create_notification(
      r.id, 'staff_xero',
      coalesce(nullif(btrim(new.full_name), ''), 'A new employee') || ' needs to be onboarded in Xero and linked in TEops',
      'They have finished their TEops onboarding. Send their Xero invite, then link them on their staff page.',
      '/staff.html?id=' || new.id::text, new.id, 'staff_xero:' || new.id::text);
  end loop;
  return new;
end $$;
revoke execute on function public.trg_notify_xero_onboarding() from public, anon, authenticated;

drop trigger if exists notify_xero_onboarding on public.profiles;
create trigger notify_xero_onboarding
  after update of onboarding_completed_at on public.profiles
  for each row execute function public.trg_notify_xero_onboarding();
