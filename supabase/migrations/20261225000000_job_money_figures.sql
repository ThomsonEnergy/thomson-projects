-- Item 120 (30 Nov 2026): job money figures. Owner: "Once jobs are invoiced they don't show
-- profit anymore", then an audit of every live job (docs/archive/IDEAS_BACKLOG_BUILT.md, item 120).
-- Additions and two replaced read functions. One column is filled for jobs that came from
-- ServiceM8; no existing figure is changed.
--
-- 1. cost_centres.sm8_material_cost: what the materials on a job's ServiceM8 lines cost in
--    ServiceM8, kept on the stage the import made (owner, 30 Nov 2026: count it, and say so on the
--    Purchase Orders tab as "Costs from ServiceM8"). Null where ServiceM8 held no costs. The import
--    sets it from now on (sm8-import-jobs.js); this fills the jobs already here: the first stage of
--    a ServiceM8 job, when its markup is not 0 (a markup of 0 is how the import marks "no costs in
--    ServiceM8, the sell price was carried as the cost").
--    cost_centres is granted to logged-in staff as a whole table (like the stage's other cost
--    columns), so the column needs no grant of its own; the pages read it through job_material_costs.
alter table public.cost_centres add column if not exists sm8_material_cost numeric(12,2); -- no grant

update public.cost_centres c
   set sm8_material_cost = c.estimated_material_cost
  from public.projects p
 where p.id = c.project_id
   and p.sm8_job_uuid is not null and p.job_number is not null
   and c.sm8_material_cost is null
   and coalesce(c.markup_percent, 0) <> 0
   and coalesce(c.estimated_material_cost, 0) > 0
   and c.sort_order = (select min(c2.sort_order) from public.cost_centres c2 where c2.project_id = c.project_id);

-- 2. job_material_costs(job ids): the one rule for what a job's materials have cost, stage by
--    stage, read by the job page (js/project-money.js) and by the Jobs list (jobs_list_facts below)
--    so the two always agree:
--      costed    every job_material_usage row (PO lines received to the job, stock used on it)
--      one_off   one-off items typed onto an invoice (invoice_line_items kind custom, cost each
--                times quantity): bought for the job, never in Stock, so in no usage row
--      sm8       cost_centres.sm8_material_cost
--      materials what counts in the job's cost. Across the whole job it is the bigger of everything
--                costed here (costed + one_off, on any stage or none) and ServiceM8's figure, so
--                nothing is counted twice as purchase orders arrive on a job that came across part
--                way through. Stage by stage it is costed + one_off, and the part of ServiceM8's
--                figure not yet covered by what is costed on the job sits on the stage that holds it.
--                The rule is across the job, not per stage, because most PO lines received to a job
--                carry no stage (cost_centre_id null).
--    Rows with no stage (cost_centre_id null) are materials costed to the job as a whole.
--    Pricing roles only: anyone else gets no rows. Read only.
create or replace function public.job_material_costs(p_project_ids uuid[])
returns table (
  project_id uuid,
  cost_centre_id uuid,
  costed numeric,
  one_off numeric,
  sm8 numeric,
  materials numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with stages as (
    select c.project_id, c.id as cost_centre_id, coalesce(c.sm8_material_cost, 0) as amount
      from cost_centres c
     where c.project_id = any (p_project_ids)
  ),
  used as (
    select u.project_id, u.cost_centre_id, sum(u.quantity * coalesce(u.unit_cost, 0)) as amount
      from job_material_usage u
     where u.project_id = any (p_project_ids)
     group by u.project_id, u.cost_centre_id
  ),
  typed as (
    select i.project_id, li.cost_centre_id, sum(li.quantity * coalesce(li.unit_cost, 0)) as amount
      from invoice_line_items li
      join invoices i on i.id = li.invoice_id
     where i.project_id = any (p_project_ids) and li.kind = 'custom'
     group by i.project_id, li.cost_centre_id
  ),
  keys as (
    select s.project_id, s.cost_centre_id from stages s
    union
    select u.project_id, u.cost_centre_id from used u
    union
    select t.project_id, t.cost_centre_id from typed t
  ),
  figures as (
    select k.project_id,
           k.cost_centre_id,
           coalesce(u.amount, 0) as costed,
           coalesce(t.amount, 0) as one_off,
           coalesce(s.amount, 0) as sm8
      from keys k
      left join stages s on s.project_id = k.project_id and s.cost_centre_id is not distinct from k.cost_centre_id
      left join used u on u.project_id = k.project_id and u.cost_centre_id is not distinct from k.cost_centre_id
      left join typed t on t.project_id = k.project_id and t.cost_centre_id is not distinct from k.cost_centre_id
  )
  select f.project_id,
         f.cost_centre_id,
         f.costed,
         f.one_off,
         f.sm8,
         f.costed + f.one_off
           + case when f.sm8 > 0
                   and row_number() over (partition by f.project_id order by (f.sm8 > 0) desc, f.cost_centre_id) = 1
                  then greatest(0, sum(f.sm8) over (partition by f.project_id)
                                   - sum(f.costed + f.one_off) over (partition by f.project_id))
                  else 0 end
    from figures f
   where (select is_pricing_role());
$$;

revoke execute on function public.job_material_costs(uuid[]) from public, anon;
grant execute on function public.job_material_costs(uuid[]) to authenticated;

-- 3. jobs_list_facts: the same function as migration 20261203000000 with one change, the materials
--    figure now comes from job_material_costs (one-off invoice items and ServiceM8 costs counted).
create or replace function public.jobs_list_facts(p_project_ids uuid[])
returns table (
  project_id uuid,
  last_on_site date,
  next_booked date,
  next_booked_staff text,
  materials_cost numeric,
  open_tasks integer,
  open_pos integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    (select max((te.clock_in at time zone 'Australia/Sydney')::date)
       from time_entries te
      where te.project_id = p.id and te.clock_in <= now()),
    nb.day,
    (select string_agg(x.full_name, ', ' order by x.full_name)
       from (select distinct pr.full_name
               from schedule_assignments sa
               join profiles pr on pr.id = sa.staff_id
              where sa.project_id = p.id and sa.assignment_date = nb.day) x),
    case when (select is_pricing_role()) then coalesce(mc.amount, 0) end,
    (select count(*)::integer from job_tasks t where t.project_id = p.id and not t.completed and t.parent_task_id is null),
    (select count(*)::integer from purchase_orders po where po.project_id = p.id and po.closed_at is null)
  from projects p
  left join lateral (
    select min(sa.assignment_date) as day
      from schedule_assignments sa
     where sa.project_id = p.id and sa.assignment_date >= sydney_today()
  ) nb on true
  left join (
    select jm.project_id, sum(jm.materials) as amount
      from job_material_costs(p_project_ids) jm
     group by jm.project_id
  ) mc on mc.project_id = p.id
  where p.id = any (p_project_ids)
    and exists (select 1 from profiles me where me.id = (select auth.uid()) and me.active);
$$;

revoke execute on function public.jobs_list_facts(uuid[]) from public, anon;
grant execute on function public.jobs_list_facts(uuid[]) to authenticated;

-- 4. An invoice that went out from ServiceM8 after the job came across (owner, 30 Nov 2026: J7077
--    and J7031 were invoiced there). TEops cannot see ServiceM8's invoices, so Admin or Finance
--    types the amount on the job (js/sm8-invoiced.js). It is kept the way the import keeps a
--    ServiceM8 claim: a row in the first stage's imported_claims, and the stage's invoiced to date
--    moves up by the same amount, in one step. Its source is 'servicem8_invoice', never
--    'servicem8', so the deposit sync (sync-sm8-deposits-to-xero.js) leaves it alone: ServiceM8
--    already put that invoice in Xero.
--    With p_covers_all the claim carries covers_to (the invoice's date): Left to invoice
--    (_shared/job-actuals.js) then counts every shift and every costed material up to that day as
--    billed on it, and leaves the amount out of what it nets off the stage's other work. It is a
--    rule read from the claim, not a change to the shifts, so a check-in copied across from
--    ServiceM8 later is covered too and removing the claim undoes all of it. Without it the amount
--    nets off whatever is still open on the stage, like any claim the import brought.
create or replace function public.sm8_invoiced_add(
  p_project_id uuid,
  p_amount numeric,
  p_date date,
  p_number text default null,
  p_paid date default null,
  p_covers_all boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p projects;
  st cost_centres;
  v_number text;
  v_amount numeric := round(coalesce(p_amount, 0), 2);
  v_claim jsonb;
  v_earlier text;
begin
  if auth.uid() is null or not is_finance_role() then raise exception 'Only Admin or Finance can add a ServiceM8 invoice.'; end if;
  select * into p from projects where id = p_project_id;
  if not found or p.job_number is null then raise exception 'Job not found.'; end if;
  if p.sm8_job_uuid is null then raise exception 'J% did not come from ServiceM8.', p.job_number; end if;
  if v_amount <= 0 or v_amount > 5000000 then raise exception 'The amount (ex GST) must be more than $0.'; end if;
  if p_date is null or p_date > sydney_today() then raise exception 'Give the date the invoice went out (today or earlier).'; end if;
  if p_paid is not null and (p_paid > sydney_today() or p_paid < p_date) then raise exception 'The paid date must be on or after the invoice date, and not in the future.'; end if;
  -- The client's invoice page (get_invoice_by_token_v3) lists every imported claim as claimed before
  -- each TEops invoice on the job, so one dated after a TEops invoice would rewrite that invoice's
  -- "claimed so far". Refused until that page looks at dates. An older invoice may carry its stage
  -- and no job; an interest invoice is not a claim.
  select i.invoice_number into v_earlier
    from invoices i
    left join cost_centres ic on ic.id = i.cost_centre_id
   where coalesce(i.project_id, ic.project_id) = p.id
     and i.interest_of_invoice_id is null
     and (coalesce(i.sent_at, i.created_at) at time zone 'Australia/Sydney')::date < p_date
   order by coalesce(i.sent_at, i.created_at) limit 1;
  if found then
    raise exception 'J% already has TEops invoice % from before that date. A ServiceM8 invoice dated after a TEops invoice cannot be added here.', p.job_number, coalesce(v_earlier, '');
  end if;

  select * into st from cost_centres where project_id = p.id order by sort_order, id limit 1 for update;
  if not found then raise exception 'J% has no stage to put the invoice on.', p.job_number; end if;

  v_number := left(coalesce(nullif(trim(p_number), ''), coalesce(p.sm8_job_number, p.job_number::text)), 60);
  if exists (
    select 1 from cost_centres c, jsonb_array_elements(coalesce(c.imported_claims, '[]'::jsonb)) ic
     where c.project_id = p.id and lower(ic->>'number') = lower(v_number)
  ) then
    raise exception 'ServiceM8 invoice % is already on J%. Give this one its own number.', v_number, p.job_number;
  end if;

  v_claim := jsonb_build_object(
    'number', v_number, 'amount', v_amount, 'date', p_date, 'source', 'servicem8_invoice',
    'added_by', auth.uid(), 'added_at', now());
  if p_paid is not null then v_claim := v_claim || jsonb_build_object('paid', p_paid, 'method', 'ServiceM8'); end if;
  if p_covers_all then v_claim := v_claim || jsonb_build_object('covers_to', p_date); end if;

  update cost_centres
     set imported_claims = coalesce(imported_claims, '[]'::jsonb) || jsonb_build_array(v_claim),
         invoiced_amount = round(coalesce(invoiced_amount, 0) + v_amount, 2)
   where id = st.id;

  return jsonb_build_object('number', v_number, 'amount', v_amount, 'stage_id', st.id, 'covers_to', case when p_covers_all then p_date end);
end;
$$;

revoke execute on function public.sm8_invoiced_add(uuid, numeric, date, text, date, boolean) from public, anon;
grant execute on function public.sm8_invoiced_add(uuid, numeric, date, text, date, boolean) to authenticated;

-- Takes one back (typed wrong): only a row sm8_invoiced_add put there, never a claim or a deposit
-- the import brought. Invoiced to date comes down by the same amount, and the work it covered is
-- open again (the cover is read from the claim, so there is nothing else to undo).
create or replace function public.sm8_invoiced_remove(p_project_id uuid, p_number text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  st cost_centres;
  v_claim jsonb;
  v_amount numeric;
begin
  if auth.uid() is null or not is_finance_role() then raise exception 'Only Admin or Finance can remove a ServiceM8 invoice.'; end if;
  select c.* into st
    from cost_centres c
   where c.project_id = p_project_id
     and exists (select 1 from jsonb_array_elements(coalesce(c.imported_claims, '[]'::jsonb)) ic
                  where ic->>'source' = 'servicem8_invoice' and lower(ic->>'number') = lower(trim(p_number)))
   order by c.sort_order, c.id limit 1 for update;
  if not found then raise exception 'That ServiceM8 invoice is not on this job.'; end if;

  select ic into v_claim
    from jsonb_array_elements(st.imported_claims) ic
   where ic->>'source' = 'servicem8_invoice' and lower(ic->>'number') = lower(trim(p_number))
   limit 1;
  v_amount := coalesce((v_claim->>'amount')::numeric, 0);

  update cost_centres
     set imported_claims = coalesce((
           select jsonb_agg(ic order by ord)
             from jsonb_array_elements(st.imported_claims) with ordinality as x(ic, ord)
            where not (ic->>'source' = 'servicem8_invoice' and lower(ic->>'number') = lower(trim(p_number)))
         ), '[]'::jsonb),
         invoiced_amount = greatest(0, round(coalesce(invoiced_amount, 0) - v_amount, 2))
   where id = st.id;

  return jsonb_build_object('number', v_claim->>'number', 'amount', v_amount);
end;
$$;

revoke execute on function public.sm8_invoiced_remove(uuid, text) from public, anon;
grant execute on function public.sm8_invoiced_remove(uuid, text) to authenticated;
