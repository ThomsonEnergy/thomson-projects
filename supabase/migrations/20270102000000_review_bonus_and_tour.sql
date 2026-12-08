-- The $5 Google review bonus and the first login tour (backlog item 134, 8 Dec 2026).
--
--   1. staff_bonuses takes a second kind, 'review': $5 (company_settings.staff_review_amount) for a
--      Google review that came from a staff member's own review link. TEops cannot read Google yet,
--      so an admin confirms the review is on Google and presses the button on the Reviews page:
--      staff_review_bonus_pay(tap). One per link open, one per job.
--   2. profiles.tour_seen_at: the "how to use TEops" tour opens once, on the first Home page after
--      onboarding. Everyone already onboarded is marked as seen, so only new hires get it.
--   3. The Lead Bonus Scheme policy gets a Google reviews section and goes to the next version, so
--      everyone signs it at their next login.
--
-- Safe to run twice.

-- 1. The review bonus --------------------------------------------------------------------------
alter table public.company_settings add column if not exists staff_review_amount numeric(10,2) not null default 5;

alter table public.staff_bonuses add column if not exists review_tap_id uuid references public.review_link_taps(id) on delete set null;
create unique index if not exists staff_bonuses_one_per_tap on public.staff_bonuses (review_tap_id) where review_tap_id is not null and status <> 'cancelled';

do $$ begin
  alter table public.staff_bonuses drop constraint if exists staff_bonuses_kind_check;
  alter table public.staff_bonuses add constraint staff_bonuses_kind_check check (kind in ('link', 'review'));
end $$;

-- An admin has seen the review on Google: the bonus is owed at once and the person is told.
-- Refused when that link open already has one, or another open for the same job does (one review
-- per customer). The amount is fixed at today's setting.
create or replace function public.staff_review_bonus_pay(p_tap uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare t review_link_taps; v_amount numeric(10,2); v_id uuid; v_active boolean;
begin
  if not is_admin() then raise exception 'Only an admin can pay a review bonus.'; end if;
  select * into t from review_link_taps where id = p_tap for update;
  if not found then raise exception 'That review link open was not found.'; end if;
  select active into v_active from profiles where id = t.profile_id;
  if not coalesce(v_active, false) then raise exception 'This person no longer works here.'; end if;
  if exists (select 1 from staff_bonuses where review_tap_id = p_tap and status <> 'cancelled') then
    raise exception 'A review bonus is already recorded for this one.';
  end if;
  if t.project_id is not null and exists (
    select 1 from staff_bonuses b join review_link_taps o on o.id = b.review_tap_id
     where b.kind = 'review' and b.status <> 'cancelled' and o.project_id = t.project_id) then
    raise exception 'A review bonus is already recorded for this job. One review per customer.';
  end if;
  select staff_review_amount into v_amount from company_settings where id = 1;
  if coalesce(v_amount, 0) <= 0 then raise exception 'The review bonus is set to $0 in Settings, Lead rewards.'; end if;

  insert into staff_bonuses (profile_id, kind, review_tap_id, quote_total, amount, status, due_at)
  values (t.profile_id, 'review', p_tap, 0, v_amount, 'due', now())
  returning id into v_id;
  perform create_notification(t.profile_id, 'lead',
    format('Review bonus owed to you: $%s', to_char(v_amount, 'FM999,999,990.00')),
    'A customer posted a Google review from your link. It is on your balance: Home, My link.',
    '/home.html', auth.uid(), 'staff-review-bonus:' || v_id);
  return v_id;
end $$;
revoke execute on function public.staff_review_bonus_pay(uuid) from public, anon;
grant execute on function public.staff_review_bonus_pay(uuid) to authenticated;

-- 2. The tour ----------------------------------------------------------------------------------
do $$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'profiles' and column_name = 'tour_seen_at') then
    alter table public.profiles add column tour_seen_at timestamptz;
    update public.profiles set tour_seen_at = now() where onboarding_completed_at is not null;
  end if;
end $$;

grant select (tour_seen_at) on public.profiles to authenticated;

-- The person closed or finished the tour: never opened by itself again.
create or replace function public.tour_done()
returns void
language sql
security definer
set search_path = public
as $$
  update profiles set tour_seen_at = now() where id = auth.uid() and tour_seen_at is null;
$$;
revoke execute on function public.tour_done() from public, anon;
grant execute on function public.tour_done() to authenticated;

-- 3. The policy --------------------------------------------------------------------------------
do $$ begin
  update public.onboarding_documents
     set version = coalesce(version, 1) + 1,
         body = replace(replace(replace(replace(replace(body,
           E'\n\n1. Your link\n',
           E'\n* A customer posts a Google review from your own review link: $5, whatever the rating.\n\n1. Your link\n'),
           E'\n\n3. How it is paid\n',
           E'\n\n3. Google reviews\n* You have your own review link and QR code in TEops (Home, My link, My review link). When a customer is happy with the job, show them the QR code or send them the link. It opens a short page with one button that takes them to Google.\n* $5 for every customer who posts a Google review from your link, whatever the rating they give. One review per customer. Ask them to add photos of the finished work.\n* The office checks the review is on Google, then the $5 is added to your balance.\n* Never ask a customer for a particular rating, never offer them anything for a review, never write one yourself or have family or friends who are not customers write one, and never talk a customer out of leaving one. An honest review is what we pay for.\n\n4. How it is paid\n'),
           E'\n\n4. The rules\n', E'\n\n5. The rules\n'),
           E'\n\n5. Signing\n', E'\n\n6. Signing\n'),
           'for any lead or job not yet won', 'for any lead, job or review not yet won or posted')
   where title = 'Thomson Energy Lead Bonus Scheme (Staff)'
     and body not like '%3. Google reviews%';
end $$;
