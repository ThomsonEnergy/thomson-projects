-- Item 186: Knowledge entries are edited in place by everyone, so nothing typed over or deleted is lost.
--   knowledge_versions    the text as it was before each person's edit (newest 20 per entry), and every
--                         deleted entry whole, so it can be brought back. Written only by triggers.
--   knowledge_photos      photos in an entry, each with an optional caption.
--   knowledge_favourites  each person's own starred entries.
--   kb_add_line()         puts one line on the end of an entry, on top of whatever is there now.
--   kb_restore_version(), kb_restore_deleted(), kb_remove_deleted()
-- Deleting an entry is now held by the database to whoever added it and the pricing roles.
-- Safe to run twice.

-- 1. Who changed an entry last --------------------------------------------------------------------
-- No foreign key on purpose: a second link from entries to profiles makes "profiles(full_name)" ambiguous
-- for the API, which would empty the Knowledge page for anyone on it between this and the new page going live.
alter table public.knowledge_entries add column if not exists updated_by uuid;

-- 2. Tables ---------------------------------------------------------------------------------------
-- entry_id has no foreign key on purpose: the history outlives the entry.
create table if not exists public.knowledge_versions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null,
  kind text not null check (kind in ('edit', 'deleted')),
  title text,
  category text,
  content text,          -- edit: null when that edit did not touch the text
  row_data jsonb,        -- deleted: the whole entry
  photos jsonb,          -- deleted: its photo rows
  changed_by uuid references public.profiles(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists knowledge_versions_entry_idx on public.knowledge_versions (entry_id, changed_at desc);
create index if not exists knowledge_versions_changed_by_idx on public.knowledge_versions (changed_by);
create index if not exists knowledge_versions_deleted_idx on public.knowledge_versions (changed_at desc) where kind = 'deleted';

create table if not exists public.knowledge_photos (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.knowledge_entries(id) on delete cascade,
  file_path text not null,
  caption text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists knowledge_photos_entry_idx on public.knowledge_photos (entry_id, created_at);
create index if not exists knowledge_photos_created_by_idx on public.knowledge_photos (created_by);

-- Its own id as the key, not (user_id, entry_id): that would be the same second link to profiles.
create table if not exists public.knowledge_favourites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_id uuid not null references public.knowledge_entries(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, entry_id)
);
create index if not exists knowledge_favourites_entry_idx on public.knowledge_favourites (entry_id);

alter table public.knowledge_versions enable row level security;
alter table public.knowledge_photos enable row level security;
alter table public.knowledge_favourites enable row level security;

revoke all on public.knowledge_versions, public.knowledge_photos, public.knowledge_favourites from anon, authenticated;
grant select on public.knowledge_versions to authenticated;
grant select, insert, delete on public.knowledge_photos to authenticated;
grant update (caption) on public.knowledge_photos to authenticated;
grant select, insert, delete on public.knowledge_favourites to authenticated;
grant all on public.knowledge_versions, public.knowledge_photos, public.knowledge_favourites to service_role;

-- 3. Who may do what ------------------------------------------------------------------------------
drop policy if exists "Active staff only" on public.knowledge_versions;
create policy "Active staff only" on public.knowledge_versions as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "Active staff only" on public.knowledge_photos;
create policy "Active staff only" on public.knowledge_photos as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "Active staff only" on public.knowledge_favourites;
create policy "Active staff only" on public.knowledge_favourites as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

drop policy if exists "staff read knowledge_versions" on public.knowledge_versions;
create policy "staff read knowledge_versions" on public.knowledge_versions for select to authenticated using (true);

drop policy if exists "staff read knowledge_photos" on public.knowledge_photos;
create policy "staff read knowledge_photos" on public.knowledge_photos for select to authenticated using (true);
drop policy if exists "staff add knowledge_photos" on public.knowledge_photos;
create policy "staff add knowledge_photos" on public.knowledge_photos for insert to authenticated
  with check (created_by = (select auth.uid()));
drop policy if exists "staff caption knowledge_photos" on public.knowledge_photos;
create policy "staff caption knowledge_photos" on public.knowledge_photos for update to authenticated
  using (true) with check (true);
drop policy if exists "adder or pricing deletes knowledge_photos" on public.knowledge_photos;
create policy "adder or pricing deletes knowledge_photos" on public.knowledge_photos for delete to authenticated
  using (created_by = (select auth.uid()) or (select public.is_pricing_role()));

drop policy if exists "own knowledge_favourites read" on public.knowledge_favourites;
create policy "own knowledge_favourites read" on public.knowledge_favourites for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "own knowledge_favourites add" on public.knowledge_favourites;
create policy "own knowledge_favourites add" on public.knowledge_favourites for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "own knowledge_favourites remove" on public.knowledge_favourites;
create policy "own knowledge_favourites remove" on public.knowledge_favourites for delete to authenticated
  using (user_id = (select auth.uid()));

-- One policy for everything becomes one per action: everyone reads, adds and edits; delete is narrower.
drop policy if exists "staff read knowledge_entries" on public.knowledge_entries;
create policy "staff read knowledge_entries" on public.knowledge_entries for select to authenticated using (true);
drop policy if exists "staff add knowledge_entries" on public.knowledge_entries;
create policy "staff add knowledge_entries" on public.knowledge_entries for insert to authenticated
  with check (created_by = (select auth.uid()));
drop policy if exists "staff edit knowledge_entries" on public.knowledge_entries;
create policy "staff edit knowledge_entries" on public.knowledge_entries for update to authenticated
  using (true) with check (true);
drop policy if exists "adder or pricing deletes knowledge_entries" on public.knowledge_entries;
create policy "adder or pricing deletes knowledge_entries" on public.knowledge_entries for delete to authenticated
  using (created_by = (select auth.uid()) or (select public.is_pricing_role()));
drop policy if exists "staff full access on knowledge_entries" on public.knowledge_entries;

-- 4. Keeping the old copy -------------------------------------------------------------------------
-- Before an edit: stamp who and when, keep who added it as it was, and save the text as it stood.
-- Autosave writes every second or so, so one person's edits within 10 minutes share one old copy.
-- The server (no signed-in person: the PDF reader, the website reader) makes no copy.
create or replace function public.trg_kb_keep_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  last knowledge_versions;
begin
  if (new.title, new.category, new.content) is not distinct from (old.title, old.category, old.content) then
    if me is not null then
      new.created_by := old.created_by;
      new.updated_by := old.updated_by;
      new.updated_at := old.updated_at;
    end if;
    return new;
  end if;
  new.updated_at := now();
  if me is null then return new; end if;
  new.created_by := old.created_by;
  new.updated_by := me;

  select * into last from knowledge_versions
   where entry_id = old.id and kind = 'edit' order by changed_at desc limit 1;
  if last.id is not null and last.changed_by = me and last.changed_at > now() - interval '10 minutes'
     and coalesce(current_setting('teops.kb_new_version', true), '') <> '1' then
    -- same sitting: the copy is already there, only add the text if this is the first change to it
    if last.content is null and new.content is distinct from old.content then
      update knowledge_versions set content = old.content where id = last.id;
    end if;
    return new;
  end if;

  insert into knowledge_versions (entry_id, kind, title, category, content, changed_by, changed_at)
    values (old.id, 'edit', old.title, old.category,
            case when new.content is distinct from old.content then old.content end, me, clock_timestamp());
  delete from knowledge_versions where id in (
    select id from knowledge_versions where entry_id = old.id and kind = 'edit' order by changed_at desc offset 20);
  return new;
end;
$$;
revoke execute on function public.trg_kb_keep_version() from public, anon, authenticated;
create or replace trigger kb_keep_version
  before update on public.knowledge_entries
  for each row execute function public.trg_kb_keep_version();

-- Before a delete: keep the whole entry and its photo rows (the files stay in storage).
create or replace function public.trg_kb_keep_deleted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into knowledge_versions (entry_id, kind, title, category, content, row_data, photos, changed_by)
    values (old.id, 'deleted', old.title, old.category, old.content, to_jsonb(old) - 'content',
            (select jsonb_agg(to_jsonb(p) order by p.created_at) from knowledge_photos p where p.entry_id = old.id),
            auth.uid());
  return old;
end;
$$;
revoke execute on function public.trg_kb_keep_deleted() from public, anon, authenticated;
create or replace trigger kb_keep_deleted
  before delete on public.knowledge_entries
  for each row execute function public.trg_kb_keep_deleted();

-- 5. Functions the page calls ---------------------------------------------------------------------
-- Runs as the caller: the policies above decide. Sent again after a lost answer, the line is not added twice.
create or replace function public.kb_add_line(p_entry_id uuid, p_line text)
returns table (content text, updated_at timestamptz)
language plpgsql
set search_path = public
as $$
#variable_conflict use_column
declare
  e knowledge_entries;
  v_line text := btrim(coalesce(p_line, ''), E' \t\r\n');
  v_text text;
begin
  if v_line = '' then raise exception 'Type something first.'; end if;
  if length(v_line) > 5000 then raise exception 'That is too long for one line.'; end if;
  select * into e from knowledge_entries where id = p_entry_id for update;
  if e.id is null then raise exception 'This entry has been deleted.'; end if;
  if e.entry_type = 'file' and coalesce(e.file_name, '') ~* '\.pdf$' then
    raise exception 'A line cannot be added to a PDF.';
  end if;
  v_text := rtrim(coalesce(e.content, ''), E' \t\r\n');
  if v_text = v_line or right(v_text, length(v_line) + 1) = E'\n' || v_line then
    return query select e.content, e.updated_at;
    return;
  end if;
  return query
    update knowledge_entries k
       set content = case when v_text = '' then v_line else v_text || E'\n' || v_line end
     where k.id = p_entry_id
    returning k.content, k.updated_at;
end;
$$;
revoke execute on function public.kb_add_line(uuid, text) from public, anon;
grant execute on function public.kb_add_line(uuid, text) to authenticated;

-- Puts an old copy back. What is there now becomes an old copy itself, so this can be undone too.
-- A copy with no text of its own (only the title changed that time) takes it from the next one that has it.
create or replace function public.kb_restore_version(p_version_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v knowledge_versions;
  v_text text;
begin
  select * into v from knowledge_versions where id = p_version_id and kind = 'edit';
  if v.id is null then raise exception 'That old copy is no longer there.'; end if;
  select content into v_text from knowledge_versions
   where entry_id = v.entry_id and kind = 'edit' and changed_at >= v.changed_at and content is not null
   order by changed_at limit 1;
  perform set_config('teops.kb_new_version', '1', true);
  update knowledge_entries set title = v.title, category = v.category, content = coalesce(v_text, content)
   where id = v.entry_id;
  if not found then raise exception 'This entry has been deleted. Bring it back first.'; end if;
  perform set_config('teops.kb_new_version', '0', true);
end;
$$;
revoke execute on function public.kb_restore_version(uuid) from public, anon;
grant execute on function public.kb_restore_version(uuid) to authenticated;

-- Brings a deleted entry back under its old id. Any active staff member may.
create or replace function public.kb_restore_deleted(p_version_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v knowledge_versions;
  e knowledge_entries;
begin
  if not is_active_staff() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select * into v from knowledge_versions where id = p_version_id and kind = 'deleted' for update;
  if v.id is null then raise exception 'That entry has already been brought back or removed.'; end if;
  e := jsonb_populate_record(null::knowledge_entries, v.row_data);
  e.content := v.content;
  if not exists (select 1 from profiles where id = e.created_by) then e.created_by := null; end if;
  insert into knowledge_entries select e.*;
  insert into knowledge_photos (id, entry_id, file_path, caption, created_by, created_at)
    select p.id, p.entry_id, p.file_path, p.caption, (select pr.id from profiles pr where pr.id = p.created_by), p.created_at
      from jsonb_populate_recordset(null::knowledge_photos, coalesce(v.photos, '[]'::jsonb)) p;
  delete from knowledge_versions where id = v.id;
  return e.id;
end;
$$;
revoke execute on function public.kb_restore_deleted(uuid) from public, anon;
grant execute on function public.kb_restore_deleted(uuid) to authenticated;

-- Removes a deleted entry for good, with its old copies. Pricing roles only. Gives back the files to remove.
create or replace function public.kb_remove_deleted(p_version_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v knowledge_versions;
  v_files text[];
begin
  if not (is_active_staff() and is_pricing_role()) then
    raise exception 'Only Admin, Finance or Sales can remove an entry for good.' using errcode = '42501';
  end if;
  select * into v from knowledge_versions where id = p_version_id and kind = 'deleted' for update;
  if v.id is null then raise exception 'That entry has already been brought back or removed.'; end if;
  select array_agg(f) into v_files from (
    select v.row_data ->> 'file_path' as f
    union
    select p ->> 'file_path' from jsonb_array_elements(coalesce(v.photos, '[]'::jsonb)) p
  ) x where f is not null;
  delete from knowledge_versions where entry_id = v.entry_id;
  return coalesce(v_files, '{}');
end;
$$;
revoke execute on function public.kb_remove_deleted(uuid) from public, anon;
grant execute on function public.kb_remove_deleted(uuid) to authenticated;

notify pgrst, 'reload schema';
