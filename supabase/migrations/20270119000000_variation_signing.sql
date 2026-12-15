-- Item 147: variations signed on site (15 Dec 2026).
-- 1. A "schedule of rates" (do and charge) variation can now be signed by the client too: it uses the
--    same approval columns as a fixed-price one (approval_status sent -> approved, signed_by_name,
--    signature_data_url, approved_at), and its fixed_lines hold the estimate the client sees. It still
--    bills on the hours and materials logged; signing never makes a stage (it has one already).
-- 2. on_site_by: the staff member whose phone or tablet the client signs on ("Sign on this device").
--    Set by variation-sign.js, cleared when the variation is emailed instead.
-- 3. get_variation_by_token serves both kinds, and the schedule of rates for a do and charge one.
-- 4. A guard: a field role may still edit its own do and charge entry (description, notes), but never
--    the price, the signing or the approval. Those are written by the server only.
-- Safe to run twice.

-- a plain uuid, no foreign key: a second link to profiles would break every embed between the two tables
alter table public.job_variation_entries add column if not exists on_site_by uuid;

create or replace function public.get_variation_by_token(p_token uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  ve job_variation_entries%rowtype;
  p projects%rowtype;
  src_token text;
  v_pct numeric;
begin
  -- a fixed-price one from its draft on; a do and charge one only once it has been put up for signing
  -- (variation-sign.js makes it a draft before it is emailed, or sends it straight to a device on site)
  select * into ve from job_variation_entries
  where variation_token = p_token
    and ((variation_type = 'fixed' and coalesce(approval_status, 'draft') in ('draft', 'sent', 'approved', 'declined'))
      or (variation_type = 'do_and_charge' and approval_status in ('draft', 'sent', 'approved', 'declined')));
  if not found then
    return null;
  end if;
  select * into p from projects where id = ve.project_id;
  select coalesce((select s.quote_token from projects s where s.id = p.source_quote_id), p.quote_token) into src_token;
  select rc.percent into v_pct from rate_cards rc where rc.id = p.rate_card_id;

  return jsonb_build_object(
    'variation', jsonb_build_object(
      'id', ve.id, 'number', ve.variation_number, 'description', ve.description, 'reason', ve.reason,
      'type', ve.variation_type, 'on_site', ve.on_site_by is not null,
      'lines', ve.fixed_lines, 'approval_status', ve.approval_status, 'sent_at', ve.sent_at,
      'approved_at', ve.approved_at, 'signed_by_name', ve.signed_by_name,
      'signature_data_url', case when ve.approval_status = 'approved' then ve.signature_data_url else null end,
      'approval_method', ve.approval_method, 'approval_note', ve.approval_note,
      'declined_at', ve.declined_at, 'decline_reason', ve.decline_reason,
      'valid_until', ve.valid_until, 'expired', ve.expired,
      'job_number', p.job_number, 'job_name', p.name, 'client_name', p.client_name
    ),
    'quote', get_quote_by_token(src_token)::jsonb,
    -- the rates a do and charge variation is charged at: the job's level when it is over 100%, as quotes show it
    'rates', case when ve.variation_type = 'do_and_charge' then (
      select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'sell_rate', round(t.sell_rate * greatest(coalesce(v_pct, 100), 100) / 100, 2)) order by t.sort_order), '[]'::jsonb)
      from billable_rate_tiers t) else null end,
    'rates_reviewed_on', (select s.rates_reviewed_on from company_settings s where s.id = 1),
    'other_variations', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'number', o.variation_number, 'description', o.description, 'reason', o.reason,
        'lines', o.fixed_lines, 'approved_at', o.approved_at
      ) order by o.variation_number), '[]'::jsonb)
      from job_variation_entries o
      where o.project_id = ve.project_id and o.variation_type = 'fixed' and o.approval_status = 'approved' and o.id <> ve.id
    )
  );
end;
$function$;
revoke execute on function public.get_variation_by_token(uuid) from public;
grant execute on function public.get_variation_by_token(uuid) to anon, authenticated;

create or replace function public.guard_variation_entry_writes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- the server (service role) and migrations have no user; pricing roles set prices and approvals by hand
  if (select auth.uid()) is null or is_pricing_role() then return new; end if;
  if new.variation_type is distinct from old.variation_type or new.fixed_lines is distinct from old.fixed_lines
     or new.approval_status is distinct from old.approval_status or new.approved_at is distinct from old.approved_at
     or new.approval_method is distinct from old.approval_method or new.signed_by_name is distinct from old.signed_by_name
     or new.signature_data_url is distinct from old.signature_data_url or new.sent_at is distinct from old.sent_at
     or new.on_site_by is distinct from old.on_site_by or new.variation_token is distinct from old.variation_token
     or new.cost_centre_id is distinct from old.cost_centre_id or new.status is distinct from old.status then
    raise exception 'Only Admin, Finance or Sales can change the price, status or signing of a variation.';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_variation_entry_writes() from public, anon, authenticated;

drop trigger if exists aaa_guard_variation_entry_writes on public.job_variation_entries;
create trigger aaa_guard_variation_entry_writes before update on public.job_variation_entries
  for each row execute function public.guard_variation_entry_writes();
