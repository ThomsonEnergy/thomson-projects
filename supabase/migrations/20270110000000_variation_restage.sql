-- Approved fixed-price variations can be edited, and the approval date can be set (owner, 11 Dec 2026,
-- J7081 Variation 1: a credit line saved as a charge, approved by phone on install day, 9 Dec).
--   1  job_variation_entries.changed_after_approval_at / _by: when and who last changed an approved
--      variation's lines (shown on the job page under the lines).
--   2  variation_restage: rewrites an approved variation's lines and its stage (price, labour, materials
--      at cost, markup, line items) in one step. The lines are priced by the server
--      (_shared/fixed-variation-lines.js) before this is called; this checks the variation is still
--      approved and the new price is not below what its stage has already invoiced. Server only.
-- Safe to run twice.

alter table public.job_variation_entries add column if not exists changed_after_approval_at timestamptz;
-- a plain id, no foreign key: a second key to profiles would break the embeds that name created_by
alter table public.job_variation_entries add column if not exists changed_after_approval_by uuid;

create or replace function public.variation_restage(
  p_entry_id uuid, p_actor uuid, p_description text, p_reason text, p_fixed_lines jsonb,
  p_labour numeric, p_material_cost numeric, p_markup numeric, p_total numeric, p_rows jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e job_variation_entries;
  c cost_centres;
  v_name text;
begin
  select * into e from job_variation_entries where id = p_entry_id for update;
  if e.id is null or e.variation_type <> 'fixed' then raise exception 'Variation not found.'; end if;
  if e.approval_status <> 'approved' or e.cost_centre_id is null then raise exception 'Only an approved variation is changed this way.'; end if;
  select * into c from cost_centres where id = e.cost_centre_id for update;
  if c.id is null then raise exception 'This variation''s stage is no longer on the job.'; end if;
  if coalesce(p_total, 0) = 0 then raise exception 'This variation comes to $0.00. Change a line so there is something to charge or credit.'; end if;
  if coalesce(c.invoiced_amount, 0) > 0.004 and p_total < c.invoiced_amount - 0.004 then
    raise exception '% has already been invoiced for $% ex GST, so it cannot come to less than that. Raise a credit note for the difference.',
      'Variation ' || coalesce(e.variation_number::text, ''), to_char(c.invoiced_amount, 'FM999G999G990D00');
  end if;
  if coalesce(c.invoiced_amount, 0) < -0.004 then raise exception 'This credit has already come off an invoice, so it cannot be changed.'; end if;

  v_name := left(regexp_replace('Variation ' || coalesce(e.variation_number::text, '') || ': ' || trim(p_description), '\s+:', ':'), 90);
  update job_variation_entries
     set description = trim(p_description), reason = nullif(trim(coalesce(p_reason, '')), ''), fixed_lines = p_fixed_lines,
         changed_after_approval_at = now(), changed_after_approval_by = p_actor
   where id = e.id;
  update cost_centres
     set name = v_name, description = coalesce(nullif(trim(coalesce(p_reason, '')), ''), trim(p_description)),
         estimated_labour_cost = p_labour, estimated_material_cost = p_material_cost, markup_percent = p_markup, quoted_amount = p_total
   where id = c.id;
  delete from cost_centre_line_items where cost_centre_id = c.id;
  insert into cost_centre_line_items (cost_centre_id, description, item_type, quantity, unit_cost, sort_order, rate_tier_id, prebuild_group_id, prebuild_client_description)
  select c.id, r.description, r.item_type, r.quantity, r.unit_cost, r.sort_order, r.rate_tier_id, r.prebuild_group_id, r.prebuild_client_description
    from jsonb_to_recordset(p_rows) as r(description text, item_type text, quantity numeric, unit_cost numeric, sort_order integer,
                                         rate_tier_id uuid, prebuild_group_id uuid, prebuild_client_description text);
  insert into activity_log (entity_type, entity_id, action, description, changed_by)
  values ('project', e.project_id, 'variation_changed',
          format('%s changed after approval: now $%s ex GST (was $%s)', v_name, to_char(p_total, 'FM999G999G990D00'), to_char(c.quoted_amount, 'FM999G999G990D00')), p_actor);
end;
$$;
revoke execute on function public.variation_restage(uuid, uuid, text, text, jsonb, numeric, numeric, numeric, numeric, jsonb) from public, anon, authenticated;
