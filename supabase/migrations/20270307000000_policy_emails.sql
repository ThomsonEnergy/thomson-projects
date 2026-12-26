-- Item 157 part G: a required policy emails itself to staff, so it reaches people who are not
-- opening TEops (a surveillance notice's 14 days run from the day each person gets it).
--   policy_emails   who was sent which version of which policy, to what address, and when.
--                   Written only by the server (sweep-policy-emails.js); Admin and the person read it.
-- Policies already waiting on the day this starts are marked as not emailed, so starting it
-- sends nothing by itself: only a policy loaded or published afterwards, or a new login, does.
-- Safe to run twice (the marking happens only when the table is first made).

do $$
begin
  if to_regclass('public.policy_emails') is null then
    create table public.policy_emails (
      id uuid primary key default gen_random_uuid(),
      document_id uuid not null references public.onboarding_documents(id) on delete cascade,
      document_version integer not null,
      profile_id uuid not null references public.profiles(id) on delete cascade,
      sent_to text not null,
      sent_at timestamptz not null default now(),
      unique (document_id, document_version, profile_id)
    );

    insert into public.policy_emails (document_id, document_version, profile_id, sent_to)
    select d.id, d.version, p.id, 'not emailed: was already waiting when policy emails began'
    from public.onboarding_documents d
    cross join public.profiles p
    where not d.is_contract and d.is_required and d.consent_type is null
      and not exists (
        select 1 from public.onboarding_document_signatures s
        where s.profile_id = p.id and s.document_id = d.id and s.document_version >= d.version
      );
  end if;
end $$;

create index if not exists policy_emails_profile_id_idx on public.policy_emails (profile_id);

alter table public.policy_emails enable row level security;
revoke all on public.policy_emails from anon, authenticated;
grant select on public.policy_emails to authenticated;
grant all on public.policy_emails to service_role;

drop policy if exists "Active staff only" on public.policy_emails;
create policy "Active staff only" on public.policy_emails as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "Admin or own policy emails" on public.policy_emails;
create policy "Admin or own policy emails" on public.policy_emails for select to authenticated
  using ((select public.is_admin()) or profile_id = (select auth.uid()));
