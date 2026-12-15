-- Item 143: leave counts working days only.
-- A part-timer with no fixed days (owner, 15 Dec 2026: "only works 2-3 days a week ... but any
-- day Mon-Fri") says how many days of the request they would have worked. Empty = every weekday
-- in the request that is not a public holiday, which is how a full-timer's leave is counted.
-- Safe to run twice.
alter table public.leave_requests
  add column if not exists work_days numeric(4,1);

alter table public.leave_requests drop constraint if exists leave_requests_work_days_whole_days;
alter table public.leave_requests add constraint leave_requests_work_days_whole_days
  check (work_days is null or (work_days >= 0 and work_days <= 400 and hours is null));

comment on column public.leave_requests.work_days is
  'Days of this request the person would have worked, for people with no fixed days (item 143). Empty = every weekday that is not a public holiday.';
