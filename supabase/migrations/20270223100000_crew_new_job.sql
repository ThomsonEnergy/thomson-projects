-- Item 226: a crew login can add a job with no quote from My Day again.
-- The guard asked for an empty deposit_percent, but that column is never empty (not null, default 10),
-- so every crew job was refused. It now asks for the standard 10.
-- The same function as in 20261222000000, with that one test changed. Safe to run twice.
create or replace function public.guard_projects_writes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_allowed text[] := array['pipeline_stage', 'ccew_file_path', 'ccew_not_required_reason', 'nmi', 'panel_serial_numbers',
                            'inverter_serial_numbers', 'notes', 'needs_site_visit'];
  v_key text;
begin
  -- land_site_inspection (item 112) fills blank pre-quote answers for whoever did the inspection,
  -- a field role included. It switches this on for its own transaction; the page cannot.
  if tg_op = 'UPDATE' and coalesce(current_setting('teops.inspection_landing', true), '') = 'on' then
    return new;
  end if;

  -- the server (service role) and migrations have no user: nothing to guard
  if v_uid is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if not is_pricing_role() then
      raise exception 'Only Admin, Finance or Sales can delete a job or quote.';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if not is_pricing_role() then
      -- a job with no quote (My Day "+ New job") is the only kind a field role can add. 10 is what the
      -- deposit_percent column gives every new row, so any other number is one somebody picked.
      if new.proposal_template is distinct from 'direct_job' or new.pipeline_stage is distinct from 'ready_to_book'
         or new.quote_number is not null or coalesce(new.stc_total, 0) <> 0 or coalesce(new.bstc_total, 0) <> 0
         or new.deposit_percent is distinct from 10 or new.roi_inputs is not null or new.bill_reading is not null
         or new.approved_at is not null or new.send_gate_override_at is not null then
        raise exception 'Only Admin, Finance or Sales can create a quote. You can add a job with no quote.';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE
  if is_pricing_role() then
    if not is_finance_role()
       and (new.send_gate_override_reason is distinct from old.send_gate_override_reason
            or new.send_gate_override_at is distinct from old.send_gate_override_at) then
      raise exception 'Only Admin or Finance can override the ready-to-send check.';
    end if;
    return new;
  end if;

  -- a field role: only the site columns may change
  for v_key in select key from jsonb_each(to_jsonb(new)) loop
    if not (v_key = any (v_allowed)) and (to_jsonb(new) -> v_key) is distinct from (to_jsonb(old) -> v_key) then
      raise exception 'Only Admin, Finance or Sales can change % on a job or quote.', v_key;
    end if;
  end loop;
  -- job_booked: only ever set by sync_project_booked (a clock-in or booking), and projects_job_booked_gate
  -- refuses it without one
  if new.pipeline_stage is distinct from old.pipeline_stage
     and new.pipeline_stage not in ('client_handover', 'job_not_complete', 'ready_to_invoice', 'awaiting_action', 'ready_to_book', 'quote_sent', 'job_booked') then
    raise exception 'That stage move needs Admin, Finance or Sales.';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_projects_writes() from public, anon, authenticated;
