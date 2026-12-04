-- Personal review links (backlog item 74b point 7, Part A; owner's "Yes build part A", 3 Dec 2026).
--
-- Each staff member's own link (staff_referral_links, the same token as refer.html?s=) also opens
-- review.html?s=<token>: a thank you and one button to our Google review box. The review and its
-- photos are left on Google, never in TEops (owner, 3 Dec 2026).
--
--  * review_link_taps: one row each time the page is opened from a staff link: whose link, when,
--    the job that person was clocked in to at that moment (worked out by the server, null when they
--    were not on a job), and when the customer pressed "Write a Google review". Part B (later)
--    matches the reviews read from Google to these rows before any bonus is paid; nothing here is
--    money. A job that is later merged keeps its taps on the old job row (Part B follows
--    projects.merged_into_project_id).
--  * Only the server writes it (get-review-request.js, submit-review.js). A person reads their own
--    rows; pricing roles read them all (the Reviews page).
-- Additions only.

create table if not exists public.review_link_taps (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  opened_at timestamptz not null default now(),
  google_clicked_at timestamptz
);
create index if not exists review_link_taps_profile on public.review_link_taps (profile_id, opened_at desc);
create index if not exists review_link_taps_project on public.review_link_taps (project_id);

alter table public.review_link_taps enable row level security;
revoke all on public.review_link_taps from public, anon, authenticated;
grant select on public.review_link_taps to authenticated;
drop policy if exists "Own review link taps, or pricing roles" on public.review_link_taps;
create policy "Own review link taps, or pricing roles" on public.review_link_taps
  for select to authenticated using (profile_id = (select auth.uid()) or (select is_pricing_role()));
