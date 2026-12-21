-- Item 167 part A (21 Dec 2026, Cooper): a contact whose role is Other gets a typed role ("Neighbour with
-- the key"), shown in place of "Other" on the badge, Key people and the activity line. Written by
-- public/js/job-contacts.js; copied to the job by _shared/create-job-from-quote.js and to a copy by
-- js/quote-duplicate.js. 40 characters at most, the same as the box. No RLS change: job_contacts'
-- policies already cover every column. Safe to run twice.

alter table public.job_contacts add column if not exists role_label text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'job_contacts_role_label_length' and conrelid = 'public.job_contacts'::regclass
  ) then
    alter table public.job_contacts
      add constraint job_contacts_role_label_length check (role_label is null or char_length(role_label) <= 40);
  end if;
end $$;
