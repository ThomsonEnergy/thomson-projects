-- Item 197: Job notes (projects.notes) are typed on the job page by anyone on staff, so nothing typed over is lost.
--   project_note_copies   the note as it was before each change, newest 20 per job. Written only by the trigger.
--   job_note_save()       saves a note only when nobody else has changed it since it was read.
-- No column on projects changes. Safe to run twice.

create table if not exists public.project_note_copies (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  notes text,                                   -- the note before this change (null: it was empty)
  changed_by uuid references public.profiles(id) on delete set null, -- null: the server (a client's words from the portal)
  changed_at timestamptz not null default now(), -- when this sitting started
  last_at timestamptz not null default now()     -- the last save in it
);
create index if not exists project_note_copies_project_idx on public.project_note_copies (project_id, changed_at desc);
create index if not exists project_note_copies_changed_by_idx on public.project_note_copies (changed_by);

alter table public.project_note_copies enable row level security;
revoke all on public.project_note_copies from anon, authenticated;
grant select on public.project_note_copies to authenticated;
grant all on public.project_note_copies to service_role;

drop policy if exists "Active staff only" on public.project_note_copies;
create policy "Active staff only" on public.project_note_copies as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "staff read project_note_copies" on public.project_note_copies;
create policy "staff read project_note_copies" on public.project_note_copies for select to authenticated using (true);

-- It saves as the person types, so one person's changes within 10 minutes share one copy. Wiping the note,
-- or most of it, and putting an old copy back always keep a copy of their own.
create or replace function public.trg_project_note_copy()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  last project_note_copies;
begin
  if new.notes is not distinct from old.notes then return null; end if;
  select * into last from project_note_copies where project_id = new.id order by changed_at desc limit 1;
  if last.id is not null and last.changed_by is not distinct from me and last.last_at > now() - interval '10 minutes'
     and length(coalesce(new.notes, '')) * 2 >= length(coalesce(old.notes, ''))
     and coalesce(current_setting('teops.note_new_copy', true), '') <> '1' then
    update project_note_copies set last_at = clock_timestamp() where id = last.id;
    return null;
  end if;
  insert into project_note_copies (project_id, notes, changed_by, changed_at, last_at)
    values (new.id, nullif(btrim(old.notes), ''), me, clock_timestamp(), clock_timestamp());
  delete from project_note_copies where id in (
    select id from project_note_copies where project_id = new.id order by changed_at desc offset 20);
  return null;
end;
$$;
revoke execute on function public.trg_project_note_copy() from public, anon, authenticated;
create or replace trigger project_note_copy
  after update of notes on public.projects
  for each row execute function public.trg_project_note_copy();

-- Runs as the caller, so who may change a job is decided where it is now. saved = false: someone else
-- changed it first, nothing was written, and notes is what is there now.
create or replace function public.job_note_save(p_project_id uuid, p_was text, p_now text, p_put_back boolean default false)
returns table (saved boolean, notes text)
language plpgsql
set search_path = public
as $$
#variable_conflict use_column
declare
  v_there text;
  v_now text := nullif(btrim(coalesce(p_now, ''), E' \t\r\n'), '');
begin
  if auth.uid() is null or not is_active_staff() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if length(v_now) > 100000 then raise exception 'That is too long for a job note.'; end if;
  select p.notes into v_there from projects p where p.id = p_project_id for update;
  if not found then raise exception 'Job not found.'; end if;
  if v_there is not distinct from v_now then return query select true, v_there; return; end if;
  if coalesce(v_there, '') <> coalesce(p_was, '') then return query select false, v_there; return; end if;
  perform set_config('teops.note_new_copy', case when p_put_back then '1' else '0' end, true);
  update projects p set notes = v_now where p.id = p_project_id;
  perform set_config('teops.note_new_copy', '0', true);
  return query select true, v_now;
end;
$$;
revoke execute on function public.job_note_save(uuid, text, text, boolean) from public, anon;
grant execute on function public.job_note_save(uuid, text, text, boolean) to authenticated;
