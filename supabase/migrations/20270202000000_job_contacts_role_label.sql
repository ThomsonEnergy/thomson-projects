-- Item 167 part A (21 Dec 2026, Cooper): a typed role for a contact whose role is Other ("Neighbour
-- with the key"), shown in place of "Other" on the Contacts tab and the Key people card
-- (js/job-contacts.js). Safe to run twice.
--
-- The role key itself does not change: job_contacts_side_role still lists the same keys ("renter"
-- stays the key, the page reads it as Tenant), so no row moves and that check is left alone. Null
-- on every row that exists today. No RLS change: the table's policies cover the new column.

alter table public.job_contacts add column if not exists role_label text;

do $$ begin
  if not exists (select 1 from pg_constraint
                  where conname = 'job_contacts_role_label_length' and conrelid = 'public.job_contacts'::regclass) then
    alter table public.job_contacts
      add constraint job_contacts_role_label_length check (char_length(role_label) <= 40);
  end if;
end $$;

comment on column public.job_contacts.role_label is
  'Item 167: the role a person typed when the role is Other, 40 characters at most. Null: show the role''s own name.';
