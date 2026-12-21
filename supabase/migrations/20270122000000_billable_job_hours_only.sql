-- Item 156 (bug, 21 Dec 2026): billable is job hours only.
-- time_entries.billable (item 41, 20261127145316) defaulted to true on every entry, so admin,
-- maintenance, TAFE and quoting time read as billable. The existing category trigger now also
-- sets the tick: no job or a non-job category is never billable, and a shift moved onto a job
-- from non-job time becomes billable. A job shift unticked on the invoice stays unticked.
-- Safe to run twice.

create or replace function public.time_entries_no_job_means_office()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.project_id is null and new.time_category = 'job' then
    new.time_category := 'admin';
  end if;
  if new.project_id is null or new.time_category <> 'job' then
    new.billable := false;
  elsif tg_op = 'UPDATE' and (old.project_id is null or old.time_category <> 'job') then
    new.billable := true;
  end if;
  return new;
end;
$$;

-- Also fire when only the tick changes, so non-job time can never be ticked billable.
create or replace trigger time_entries_category_fix
  before insert or update of project_id, time_category, billable on public.time_entries
  for each row execute function public.time_entries_no_job_means_office();

-- The old entries.
update public.time_entries
set billable = false
where billable and (project_id is null or time_category <> 'job');
