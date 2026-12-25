-- Item 231: marking up a PDF again saves over it, so the database keeps the version before each save.
--   project_document_versions   the file, page names and plan counts a document had before. Written only by the trigger.
-- No column on project_documents changes. Safe to run twice.

create table if not exists public.project_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.project_documents(id) on delete cascade,
  file_path text not null,
  page_names jsonb,
  plan_summary jsonb,
  replaced_by uuid references public.profiles(id) on delete set null, -- null: the server
  replaced_at timestamptz not null default now()
);
create index if not exists project_document_versions_document_idx on public.project_document_versions (document_id, replaced_at desc);
create index if not exists project_document_versions_replaced_by_idx on public.project_document_versions (replaced_by);

alter table public.project_document_versions enable row level security;
revoke all on public.project_document_versions from anon, authenticated;
grant select on public.project_document_versions to authenticated;
grant all on public.project_document_versions to service_role;

drop policy if exists "Active staff only" on public.project_document_versions;
create policy "Active staff only" on public.project_document_versions as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "staff read project_document_versions" on public.project_document_versions;
create policy "staff read project_document_versions" on public.project_document_versions for select to authenticated using (true);

create or replace function public.keep_document_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.project_document_versions (document_id, file_path, page_names, plan_summary, replaced_by)
  values (old.id, old.file_path, old.page_names, old.plan_summary, auth.uid());
  return new;
end;
$$;
revoke execute on function public.keep_document_version() from public, anon, authenticated;

drop trigger if exists keep_document_version on public.project_documents;
create trigger keep_document_version after update of file_path on public.project_documents
  for each row when (old.file_path is distinct from new.file_path) execute function public.keep_document_version();
