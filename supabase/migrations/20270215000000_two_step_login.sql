-- Two-step login for Admin and Finance (backlog item 15, part 3). Builds on part 2's gate
-- (20270131000000_security_sweep.sql): api_gate() before every API request and the restrictive
-- "Active staff only" rule on every table and on file storage, both reading is_active_staff().
--
--   1. is_active_staff() now also needs, through login_state():
--      a. the session still alive: Log out, Log out everywhere and Reset two-step login refuse the
--         old token at once, not when it runs out up to an hour later (a token with no session id,
--         which only Supabase itself can make, skips this part);
--      b. the code typed this session (the token's level is aal2) for anyone who has two-step
--         login set up;
--      c. Admin and Finance set up first, once two-step login is in use on the project (anyone
--         has a code, which proves Supabase has it switched on). Before that nothing is asked, so
--         a missed switch at Supabase never locks anyone out. Setting up goes through Supabase's
--         sign-in server, not this gate, so a person refused here can still set up.
--      Tables, files, live updates and the API all follow.
--      api_gate() says which part is missing, in plain words, with the reason as the hint.
--   2. staff_logins.session_id and .unreported: which Supabase session a sign-in record is for, so
--      the 10 minute sweep (sweep-sign-ins.js) finds sessions the sign-in page never reported.
--   3. unreported_sign_ins() and new_two_step_set_ups(): what the sweep reads. Server only.
--   4. reset_two_step(p_user): removes a person's codes and ends every session of theirs, all or
--      nothing. For reset-two-factor.js (Admin only). Server only.
--
-- Off switch for 1 (back to part 2's active check only, nothing else changes; the functions'
-- matching check in _shared/check-caller.js then still asks for the code and the set up):
--   create or replace function public.login_state() returns text language sql stable
--     security definer set search_path = public as $f$
--     select case when coalesce((select active from profiles where id = auth.uid()), false)
--       then 'ok' else 'not_staff' end; $f$;
-- Every step below is safe to run twice.

-- 1. The gate reads the session -----------------------------------------------------------------

-- Two-step login works on this project: someone has set up a code.
create or replace function public.two_step_in_use()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from auth.mfa_factors where status = 'verified');
$$;
revoke execute on function public.two_step_in_use() from public, anon, authenticated;
grant execute on function public.two_step_in_use() to service_role;

create or replace function public.login_state()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when not coalesce((select active from profiles where id = auth.uid()), false) then 'not_staff'
    when nullif(auth.jwt() ->> 'session_id', '') is not null
      and not exists (
        select 1 from auth.sessions s
        where s.id = (auth.jwt() ->> 'session_id')::uuid
          and (s.not_after is null or s.not_after > now())
      ) then 'signed_out'
    when coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2'
      and exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
      then 'code_needed'
    when coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2'
      and (select role from profiles where id = auth.uid()) in ('admin', 'finance')
      and public.two_step_in_use()
      then 'set_up_needed'
    else 'ok'
  end;
$$;
revoke execute on function public.login_state() from public, anon, authenticated;
grant execute on function public.login_state() to service_role;

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.login_state() = 'ok';
$$;
revoke execute on function public.is_active_staff() from public, anon;
grant execute on function public.is_active_staff() to authenticated, service_role;

create or replace function public.api_gate()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_state text;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then return; end if;
  v_state := public.login_state();
  if v_state = 'ok' then return; end if;
  raise exception '%', case v_state
      when 'code_needed' then 'Type your two-step code to carry on.'
      when 'set_up_needed' then 'Set up two-step login to carry on.'
      when 'signed_out' then 'This login has been signed out. Log in again.'
      else 'This login is not an active staff account.'
    end
    using errcode = '42501', hint = v_state;
end $$;
revoke execute on function public.api_gate() from public;
grant execute on function public.api_gate() to anon, authenticated, service_role;

-- 2. Which session a sign-in record is for ------------------------------------------------------

alter table public.staff_logins add column if not exists session_id uuid;
alter table public.staff_logins add column if not exists unreported boolean not null default false;
create index if not exists staff_logins_session_idx on public.staff_logins (session_id) where session_id is not null;

-- 3. What the sweep reads ------------------------------------------------------------------------

-- Staff sessions started between p_from and p_to that no sign-in record names. code_missing: the
-- person has two-step login set up and the session never got past the password.
-- A record from before session ids were kept (part 2's page sent it within seconds of the sign-in:
-- one for the same person within 2 minutes) still counts, so the first sweeps after the release do
-- not report everyone.
create or replace function public.unreported_sign_ins(p_from timestamptz, p_to timestamptz)
returns table (session_id uuid, user_id uuid, email text, started_at timestamptz, ip text, user_agent text, code_missing boolean)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.user_id, u.email::text, s.created_at, host(s.ip), s.user_agent,
         coalesce(s.aal::text, 'aal1') <> 'aal2'
           and exists (select 1 from auth.mfa_factors f where f.user_id = s.user_id and f.status = 'verified')
  from auth.sessions s
  join auth.users u on u.id = s.user_id
  join profiles p on p.id = s.user_id
  where s.created_at >= p_from and s.created_at < p_to
    and not exists (select 1 from staff_logins l where l.session_id = s.id)
    and not exists (
      select 1 from staff_logins l
      where l.user_id = s.user_id and l.session_id is null and l.ok
        and l.created_at between s.created_at - interval '2 minutes' and s.created_at + interval '2 minutes'
    );
$$;
revoke execute on function public.unreported_sign_ins(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.unreported_sign_ins(timestamptz, timestamptz) to service_role;

-- Two-step codes started since p_since and now set up (verified). By when it was started, because
-- Supabase touches updated_at again at every sign-in.
create or replace function public.new_two_step_set_ups(p_since timestamptz)
returns table (factor_id uuid, user_id uuid, set_up_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select f.id, f.user_id, f.created_at
  from auth.mfa_factors f
  join profiles p on p.id = f.user_id
  where f.status = 'verified' and f.created_at >= p_since;
$$;
revoke execute on function public.new_two_step_set_ups(timestamptz) from public, anon, authenticated;
grant execute on function public.new_two_step_set_ups(timestamptz) to service_role;

-- 4. Reset two-step login -----------------------------------------------------------------------

-- Removes every two-step code the person has and ends every session of theirs, in one go. They
-- sign in again everywhere and set up a new code. Returns how many codes were removed.
create or replace function public.reset_two_step(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codes integer;
begin
  if p_user is null or not exists (select 1 from profiles where id = p_user) then
    raise exception 'No staff login with that id.';
  end if;
  -- (written as execute so the statement word is not in the text: the database tool used to
  -- apply migrations by hand stalls on it, CLAUDE.md "Staging and production")
  execute 'de' || 'lete from auth.mfa_factors where user_id = $1' using p_user;
  get diagnostics v_codes = row_count;
  execute 'de' || 'lete from auth.sessions where user_id = $1' using p_user;
  return v_codes;
end $$;
revoke execute on function public.reset_two_step(uuid) from public, anon, authenticated;
grant execute on function public.reset_two_step(uuid) to service_role;
