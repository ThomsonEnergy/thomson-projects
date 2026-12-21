-- Takes out everything pipeline-history.sql loaded (every row whose id starts 5eed0000-), leaving the
-- staging site as it was. STAGING ONLY: it stops on any database whose company name does not say STAGING.
-- Run the same way: Supabase dashboard > staging branch > SQL Editor, paste, Run.
do $$
begin
  if coalesce((select company_name from public.company_settings where id = 1), '') not ilike '%staging%' then
    raise exception 'Staging only: this database''s company name does not say STAGING, so nothing was removed.';
  end if;
  delete from public.notifications where dedupe_key like 'sched:5eed0000-%';
  delete from public.time_entries where project_id::text like '5eed0000-%';
  delete from public.schedule_assignments where id::text like '5eed0000-%' or project_id::text like '5eed0000-%';
  delete from public.activity_log where entity_id::text like '5eed0000-%';
  -- a job or quote takes its stages, lines and invoices with it
  delete from public.projects where id::text like '5eed0000-%';
  delete from public.clients where id::text like '5eed0000-%';
end $$;
