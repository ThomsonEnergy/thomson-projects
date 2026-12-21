-- Item 62 (item 123 B1): the pipeline moves that only ran in the browser now run in the database, so
-- every route (job page, Tasks, My Day, the board, the server, SQL, a webhook) lands a job in the right
-- column, and every column change writes one activity line.
--
-- * job_tasks_sync_stage: a task added, ticked, unticked, made required or deleted re-runs the task gate
--   (Awaiting Our Action <-> Ready to Book, then Job Booked if someone is booked) and the handover check.
-- * projects_stage_rules (before update): a job at Client Handover with nothing left to do moves on to
--   Ready to Invoice; a no-quote job with an invoice moves from Client Handover or Ready to Invoice to
--   Awaiting Payment; a job at Awaiting Payment with every invoice paid moves to Complete. Runs when the
--   stage, NMI, serials or Formbay status change, so the clock-out "Complete" on a direct job lands at
--   Ready to Invoice by itself.
-- * invoices_sync_stage: an invoice added, paid or removed re-runs those rules on its job.
-- * projects_log_stage_move: every column change writes "Moved from X to Y" (with the reason when the
--   database made the move, changed_by null; else the person who moved it).
-- * One-off (owner's B, 21 Dec 2026): jobs in quote columns and every job after the work put right by the
--   same rules; jobs at Awaiting Our Action left as they are.
--   J7015 and J7031 (Awaiting Payment, invoiced in ServiceM8, no invoice in the app) are left for the owner.
-- Safe to run twice.

create or replace function public.pipeline_stage_label(p_stage text)
returns text
language sql
immutable
set search_path = public
as $$
  select case p_stage
    when 'lead' then 'Lead' when 'draft_quote' then 'Draft Quote' when 'quote_sent' then 'Quote Sent'
    when 'quote_approved' then 'Quote Approved' when 'deposit_paid' then 'Deposit Paid'
    when 'awaiting_action' then 'Awaiting Our Action' when 'awaiting_client_action' then 'Awaiting Client Action'
    when 'ready_to_book' then 'Ready to Book' when 'job_booked' then 'Job Booked'
    when 'job_not_complete' then 'Job Not Complete' when 'client_handover' then 'Client Handover'
    when 'ready_to_invoice' then 'Ready to Invoice' when 'awaiting_payment' then 'Invoice Sent - Awaiting Payment'
    when 'complete' then 'Complete' when 'archived' then 'Archived'
    else replace(coalesce(p_stage, ''), '_', ' ') end;
$$;

-- The handover rule (was checkAndAdvanceHandover in supabase-client.js): no open handover task; a solar
-- job also needs the NMI, panel and inverter serials and a Formbay status; a battery job the NMI and Formbay.
create or replace function public.project_handover_data_ready(p_template text, p_nmi text, p_panels text, p_inverters text, p_formbay text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case p_template
    when 'solar' then coalesce(trim(p_nmi), '') <> '' and coalesce(trim(p_panels), '') <> ''
                      and coalesce(trim(p_inverters), '') <> '' and coalesce(p_formbay, '') <> ''
    when 'battery' then coalesce(trim(p_nmi), '') <> '' and coalesce(p_formbay, '') <> ''
    else true end;
$$;

create or replace function public.project_is_no_quote(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select sum(quoted_amount) from public.cost_centres where project_id = p_project_id), 0) = 0;
$$;

revoke all on function public.project_is_no_quote(uuid) from public, anon, authenticated;

-- Before update on projects: walks a job along as far as the rules allow, at most three steps.
create or replace function public.projects_stage_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next text;
  v_reason text;
  v_has_invoice boolean;
  i int;
begin
  if new.job_number is null or new.pipeline_stage not in ('client_handover', 'ready_to_invoice', 'awaiting_payment') then
    return new;
  end if;
  for i in 1..3 loop
    v_next := null;
    v_has_invoice := exists (select 1 from public.invoices where project_id = new.id);
    if new.pipeline_stage in ('client_handover', 'ready_to_invoice') and v_has_invoice and public.project_is_no_quote(new.id) then
      v_next := 'awaiting_payment'; v_reason := 'a job with no quote has its invoice';
    elsif new.pipeline_stage = 'client_handover'
      and public.project_handover_data_ready(new.proposal_template, new.nmi, new.panel_serial_numbers, new.inverter_serial_numbers, new.formbay_lodgement_status)
      and not exists (select 1 from public.job_tasks where project_id = new.id and task_type = 'handover' and completed = false) then
      v_next := 'ready_to_invoice'; v_reason := 'nothing left to do at handover';
    elsif new.pipeline_stage = 'awaiting_payment' and v_has_invoice
      and not exists (select 1 from public.invoices where project_id = new.id and paid_at is null) then
      v_next := 'complete'; v_reason := 'every invoice is paid';
    end if;
    exit when v_next is null;
    new.pipeline_stage := v_next;
    perform set_config('teops.stage_reason', v_reason, true);
  end loop;
  return new;
end;
$$;

revoke all on function public.projects_stage_rules() from public, anon, authenticated;

drop trigger if exists projects_stage_rules on public.projects;
create trigger projects_stage_rules
  before update of pipeline_stage, nmi, panel_serial_numbers, inverter_serial_numbers, formbay_lodgement_status on public.projects
  for each row execute function public.projects_stage_rules();

-- Re-runs the rules on one job: the task gate while it is not booked yet, the before-update rules after the work.
create or replace function public.sync_project_stage(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stage text;
  v_target text;
begin
  if p_project_id is null then return; end if;
  select pipeline_stage into v_stage from public.projects where id = p_project_id and job_number is not null;
  if v_stage in ('awaiting_action', 'ready_to_book') then
    v_target := public.project_unbooked_stage(p_project_id);
    if v_target <> v_stage then
      perform set_config('teops.stage_reason', case when v_target = 'ready_to_book' then 'no required tasks open' else 'a required task is open' end, true);
      update public.projects set pipeline_stage = v_target where id = p_project_id and pipeline_stage = v_stage;
    end if;
    perform set_config('teops.stage_reason', 'someone is booked', true);
    perform public.sync_project_booked(p_project_id, false);
  elsif v_stage in ('client_handover', 'ready_to_invoice', 'awaiting_payment') then
    update public.projects set pipeline_stage = pipeline_stage where id = p_project_id; -- projects_stage_rules decides
  end if;
  perform set_config('teops.stage_reason', '', true);
end;
$$;

revoke all on function public.sync_project_stage(uuid) from public, anon, authenticated;

create or replace function public.job_tasks_sync_stage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then perform public.sync_project_stage(new.project_id); end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.project_id is distinct from new.project_id) then
    perform public.sync_project_stage(old.project_id);
  end if;
  return null;
end;
$$;

revoke all on function public.job_tasks_sync_stage() from public, anon, authenticated;

drop trigger if exists job_tasks_sync_stage on public.job_tasks;
create trigger job_tasks_sync_stage
  after insert or delete or update of completed, required_before_scheduling, task_type, project_id on public.job_tasks
  for each row execute function public.job_tasks_sync_stage();

create or replace function public.invoices_sync_stage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then perform public.sync_project_stage(new.project_id); end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.project_id is distinct from new.project_id) then
    perform public.sync_project_stage(old.project_id);
  end if;
  return null;
end;
$$;

revoke all on function public.invoices_sync_stage() from public, anon, authenticated;

drop trigger if exists invoices_sync_stage on public.invoices;
create trigger invoices_sync_stage
  after insert or delete or update of paid_at, project_id on public.invoices
  for each row execute function public.invoices_sync_stage();

-- One activity line for every column change.
create or replace function public.projects_log_stage_move()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := nullif(current_setting('teops.stage_reason', true), '');
begin
  if new.pipeline_stage is distinct from old.pipeline_stage then
    insert into public.activity_log (entity_type, entity_id, action, description, changed_by)
    values ('project', new.id, 'stage_moved',
      'Moved from ' || public.pipeline_stage_label(old.pipeline_stage) || ' to ' || public.pipeline_stage_label(new.pipeline_stage)
        || coalesce(': ' || v_reason, ''),
      case when v_reason is null then (select auth.uid()) end);
  end if;
  perform set_config('teops.stage_reason', '', true); -- a later move in the same transaction gives its own
  return null;
end;
$$;

revoke all on function public.projects_log_stage_move() from public, anon, authenticated;

drop trigger if exists projects_log_stage_move on public.projects;
create trigger projects_log_stage_move
  after update of pipeline_stage on public.projects
  for each row execute function public.projects_log_stage_move();

-- One-off: put every open job right by the same rules (safe to run again: it finds nothing the second time).
do $$
declare r record;
begin
  -- Jobs sitting in quote columns go to Ready to Book (or Awaiting Our Action if a required task is open).
  perform set_config('teops.stage_reason', 'a job is not a quote', true);
  update public.projects p set pipeline_stage = public.project_unbooked_stage(p.id)
    where p.job_number is not null and p.merged_into_project_id is null and p.pipeline_stage in ('lead', 'draft_quote', 'quote_sent');
  -- The handover, invoice and paid rules on every open job after the work. Jobs at Awaiting Our Action
  -- are left as they are (owner, 21 Dec 2026): they move the next time one of their tasks changes.
  for r in select id from public.projects
    where job_number is not null and merged_into_project_id is null
      and pipeline_stage in ('client_handover', 'ready_to_invoice', 'awaiting_payment')
      and job_number not in (7015, 7031)
  loop
    perform public.sync_project_stage(r.id);
  end loop;
  perform set_config('teops.stage_reason', '', true);
end $$;
