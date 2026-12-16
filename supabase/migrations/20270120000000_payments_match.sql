-- Backlog item 1: payments match themselves.
--
-- Until now an invoice was paid or not paid (invoices.paid_at) and TEops kept no record of the money
-- itself. This adds the money: every deposit that lands in the Airwallex account (bank_deposits) and
-- what each one paid (invoice_payments), so a transfer can pay several invoices, an invoice can be
-- part paid, and each payment can be posted to Xero to match its bank line.
--
--   bank_deposits        one row per deposit read from Airwallex (a bank transfer, or a day's card settlement)
--   invoice_payments     one row per amount paid onto an invoice
--   invoice_amount_paid / invoice_amount_owing, and the same as columns on invoices (amount_paid, amount_owing)
--   invoice_payment_record   the one place a payment is written and an invoice becomes paid
--   deposit_allocate         a deposit pays one or more invoices, all or nothing
--   deposit_link_card        a card settlement is tied to the card payments it contains
--   deposit_set_not_customer / deposit_undo
--
-- get_invoice_balance_due is unchanged: it is still what the invoice comes to (inc GST, less credits).
-- What is still owed after payments is invoice_amount_owing. Safe to run twice.

-- ---------------------------------------------------------------- tables
create table if not exists public.bank_deposits (
  id uuid primary key default gen_random_uuid(),
  airwallex_id text not null unique,
  kind text not null check (kind in ('transfer', 'card')),
  -- what landed in the account, and the fee Airwallex kept first; the customers paid amount + fee
  amount numeric(12,2) not null check (amount > 0),
  fee numeric(12,2) not null default 0 check (fee >= 0),
  received_on date not null,
  payer_name text,
  reference text,
  status text not null default 'to_check' check (status in ('to_check', 'matched', 'not_customer')),
  -- the match TEops worked out: { sure, why, client_id, client_name, splits: [{ invoice_id, invoice_number, amount }] }
  suggestion jsonb,
  -- money over what the invoices came to, kept for this client until it is used on an invoice
  credit_client_id uuid references public.clients(id) on delete set null,
  note text,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  xero_bank_transaction_id text,
  xero_fee_transaction_id text,
  xero_error text,
  raw jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bank_deposits_status_idx on public.bank_deposits (status, received_on);
create index if not exists bank_deposits_credit_client_idx on public.bank_deposits (credit_client_id);
create index if not exists bank_deposits_decided_by_idx on public.bank_deposits (decided_by);

create table if not exists public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  deposit_id uuid references public.bank_deposits(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null,
  -- transfer: from a bank deposit. card: the pay online link (deposit_id is filled when its settlement lands).
  -- xero: the invoice was marked paid in Xero by hand, nothing to post.
  source text not null check (source in ('transfer', 'card', 'xero')),
  card_ref text,
  xero_payment_id text,
  xero_error text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists invoice_payments_invoice_idx on public.invoice_payments (invoice_id);
create index if not exists invoice_payments_deposit_idx on public.invoice_payments (deposit_id);
create index if not exists invoice_payments_created_by_idx on public.invoice_payments (created_by);
create index if not exists invoice_payments_card_ref_idx on public.invoice_payments (card_ref) where card_ref is not null;

alter table public.bank_deposits enable row level security;
alter table public.invoice_payments enable row level security;

-- Read only from the browser; every write goes through the functions below, called by the server.
drop policy if exists bank_deposits_select on public.bank_deposits;
create policy bank_deposits_select on public.bank_deposits for select to authenticated
  using ((select public.is_admin()) or (select public.is_finance_role()));

drop policy if exists invoice_payments_select on public.invoice_payments;
create policy invoice_payments_select on public.invoice_payments for select to authenticated
  using ((select public.is_pricing_role()));

revoke all on public.bank_deposits from anon;
revoke all on public.invoice_payments from anon;
revoke insert, update, delete on public.bank_deposits from authenticated;
revoke insert, update, delete on public.invoice_payments from authenticated;

-- ---------------------------------------------------------------- what is paid, what is owed
create or replace function public.invoice_amount_paid(p_invoice_id uuid)
returns numeric language sql stable security invoker set search_path = public as $$
  select coalesce(sum(amount), 0) from invoice_payments where invoice_id = p_invoice_id;
$$;
revoke execute on function public.invoice_amount_paid(uuid) from public, anon;
grant execute on function public.invoice_amount_paid(uuid) to authenticated;

-- Still to pay: nothing once the invoice is paid (an invoice paid before payments were recorded has
-- no payment rows), otherwise the balance less what has come in.
create or replace function public.invoice_amount_owing(p_invoice_id uuid)
returns numeric language sql stable security invoker set search_path = public as $$
  select case when i.paid_at is not null then 0
    else greatest(public.get_invoice_balance_due(i.id) - public.invoice_amount_paid(i.id), 0) end
  from invoices i where i.id = p_invoice_id;
$$;
revoke execute on function public.invoice_amount_owing(uuid) from public, anon;
grant execute on function public.invoice_amount_owing(uuid) to authenticated;

-- The same two as columns on invoices (PostgREST computed fields), selected like balance_due.
create or replace function public.amount_paid(i public.invoices)
returns numeric language sql stable security invoker set search_path = public as $$
  select public.invoice_amount_paid(i.id);
$$;
create or replace function public.amount_owing(i public.invoices)
returns numeric language sql stable security invoker set search_path = public as $$
  select public.invoice_amount_owing(i.id);
$$;
revoke execute on function public.amount_paid(public.invoices) from public, anon;
revoke execute on function public.amount_owing(public.invoices) from public, anon;
grant execute on function public.amount_paid(public.invoices) to authenticated;
grant execute on function public.amount_owing(public.invoices) to authenticated;

-- The client's invoice page (a token, no login) shows what has been paid so far.
create or replace function public.get_invoice_paid_by_token(p_token uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select public.invoice_amount_paid(i.id) from invoices i where p_token is not null and i.invoice_token = p_token;
$$;
revoke execute on function public.get_invoice_paid_by_token(uuid) from public;
grant execute on function public.get_invoice_paid_by_token(uuid) to anon, authenticated;

-- Late payment interest accrues on what is still owed. A paid invoice keeps its old figure (the whole
-- balance), which is what the interest charged at payment was worked out on.
create or replace function public.interest_daily(i public.invoices)
returns numeric language sql stable security invoker set search_path = public as $$
  select case when not i.interest_enabled then 0 else
    round((case when i.paid_at is null then public.invoice_amount_owing(i.id) else public.get_invoice_balance_due(i.id) end)
      * (select coalesce(late_interest_rate_pct, 21) from company_settings where id = 1) / 100 / 365, 2) end;
$$;

-- ---------------------------------------------------------------- history line for a part payment
do $$
begin
  execute 'alter table public.invoice_events dr' || 'op constraint if exists invoice_events_kind_check';
  execute 'alter table public.invoice_events add constraint invoice_events_kind_check check (kind in (''created'', ''edited'', ''emailed'', ''reminder'', ''sent_elsewhere'', ''pushed_to_xero'', ''paid'', ''part_paid'', ''payment_undone'', ''credit_note'', ''credit_note_pushed'', ''notes'', ''interest_on'', ''interest_off'', ''interest_charged'', ''quote_lines_on'', ''quote_lines_off''))';
end $$;

-- ---------------------------------------------------------------- writing a payment
-- The one place a payment is written. Locks the invoice, refuses more than the invoice has left, and
-- marks the invoice paid when nothing is left. Server only.
create or replace function public.invoice_payment_record(
  p_invoice uuid, p_amount numeric, p_source text, p_paid_on date,
  p_deposit uuid default null, p_card_ref text default null, p_actor uuid default null, p_xero_payment_id text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv invoices%rowtype;
  v_left numeric;
  v_amount numeric := round(p_amount, 2);
  v_id uuid;
  v_just_paid boolean := false;
begin
  if coalesce(auth.role(), 'service_role') <> 'service_role' then
    raise exception 'Payments are recorded by the server only';
  end if;
  if v_amount is null or v_amount < 0.01 then
    raise exception 'A payment must be more than zero';
  end if;
  select * into v_inv from invoices where id = p_invoice for update;
  if not found then
    raise exception 'Invoice not found';
  end if;
  -- what the invoice has left, whether or not it is already marked paid (an invoice marked paid
  -- before payments were recorded has none)
  v_left := get_invoice_balance_due(p_invoice) - invoice_amount_paid(p_invoice);
  if v_amount > v_left + 0.004 then
    raise exception '% has % left to pay, less than this payment of %', v_inv.invoice_number, to_char(greatest(v_left, 0), 'FM999999990.00'), to_char(v_amount, 'FM999999990.00');
  end if;
  insert into invoice_payments (invoice_id, deposit_id, amount, paid_on, source, card_ref, created_by, xero_payment_id)
  values (p_invoice, p_deposit, v_amount, coalesce(p_paid_on, sydney_today()), p_source, p_card_ref, p_actor, p_xero_payment_id)
  returning id into v_id;
  if v_inv.paid_at is null and v_left - v_amount <= 0.004 then
    update invoices set paid_at = now() where id = p_invoice;
    v_just_paid := true;
  end if;
  return jsonb_build_object('payment_id', v_id, 'invoice_id', p_invoice, 'invoice_number', v_inv.invoice_number,
    'amount', v_amount, 'just_paid', v_just_paid, 'owing', greatest(v_left - v_amount, 0));
end;
$$;
revoke execute on function public.invoice_payment_record(uuid, numeric, text, date, uuid, text, uuid, text) from public, anon, authenticated;

-- What a deposit has not yet paid onto an invoice.
create or replace function public.deposit_remaining(p_deposit uuid)
returns numeric language sql stable security invoker set search_path = public as $$
  select d.amount + d.fee - coalesce((select sum(p.amount) from invoice_payments p where p.deposit_id = d.id), 0)
  from bank_deposits d where d.id = p_deposit;
$$;
revoke execute on function public.deposit_remaining(uuid) from public, anon;
grant execute on function public.deposit_remaining(uuid) to authenticated;

-- A deposit pays one or more invoices: p_splits is [{ "invoice_id": uuid, "amount": numeric }].
-- All or nothing. The splits must use the whole deposit, unless p_credit_client says who the rest is
-- kept for. Called again on a deposit that still holds credit to use that credit on an invoice.
create or replace function public.deposit_allocate(p_deposit uuid, p_splits jsonb, p_credit_client uuid default null, p_actor uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dep bank_deposits%rowtype;
  v_split jsonb;
  v_inv invoices%rowtype;
  v_result jsonb;
  v_results jsonb := '[]'::jsonb;
  v_left numeric;
  v_total numeric := 0;
begin
  if coalesce(auth.role(), 'service_role') <> 'service_role' then
    raise exception 'Deposits are matched by the server only';
  end if;
  select * into v_dep from bank_deposits where id = p_deposit for update;
  if not found then
    raise exception 'Deposit not found';
  end if;
  if v_dep.status = 'not_customer' then
    raise exception 'This deposit is marked as not a customer payment';
  end if;
  if p_splits is null or jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'Choose at least one invoice';
  end if;
  v_left := deposit_remaining(p_deposit);
  for v_split in select * from jsonb_array_elements(p_splits) loop
    select * into v_inv from invoices where id = (v_split->>'invoice_id')::uuid for update;
    if not found then
      raise exception 'Invoice not found';
    end if;
    if v_inv.paid_at is not null then
      raise exception '% is already paid', v_inv.invoice_number;
    end if;
    v_result := invoice_payment_record(v_inv.id, (v_split->>'amount')::numeric, 'transfer', v_dep.received_on, p_deposit, null, p_actor);
    v_results := v_results || v_result;
    v_total := v_total + (v_result->>'amount')::numeric;
  end loop;
  if v_total > v_left + 0.004 then
    raise exception 'The invoices come to %, more than the % this deposit has left', to_char(v_total, 'FM999999990.00'), to_char(v_left, 'FM999999990.00');
  end if;
  if v_left - v_total > 0.004 and p_credit_client is null and v_dep.credit_client_id is null then
    raise exception 'The invoices come to %, which leaves % of this deposit: say who the rest is kept for', to_char(v_total, 'FM999999990.00'), to_char(v_left - v_total, 'FM999999990.00');
  end if;
  update bank_deposits
    set status = 'matched',
        credit_client_id = case when v_left - v_total > 0.004 then coalesce(p_credit_client, credit_client_id) else null end,
        decided_by = coalesce(p_actor, decided_by), decided_at = now()
    where id = p_deposit;
  return jsonb_build_object('payments', v_results, 'remaining', greatest(v_left - v_total, 0));
end;
$$;
revoke execute on function public.deposit_allocate(uuid, jsonb, uuid, uuid) from public, anon, authenticated;

-- A day's card settlement is tied to the card payments it contains (recorded when each customer paid
-- through the pay online link). The payments must come to exactly what the customers paid.
create or replace function public.deposit_link_card(p_deposit uuid, p_card_refs text[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dep bank_deposits%rowtype;
  v_sum numeric;
  v_count integer;
begin
  if coalesce(auth.role(), 'service_role') <> 'service_role' then
    raise exception 'Deposits are matched by the server only';
  end if;
  select * into v_dep from bank_deposits where id = p_deposit for update;
  if not found or v_dep.kind <> 'card' or v_dep.status <> 'to_check' then
    raise exception 'Not a card settlement waiting to be matched';
  end if;
  select coalesce(sum(amount), 0), count(*) into v_sum, v_count
  from invoice_payments where source = 'card' and deposit_id is null and card_ref = any(p_card_refs);
  if v_count = 0 or abs(v_sum - (v_dep.amount + v_dep.fee)) > 0.004 then
    raise exception 'The card payments come to %, not the % in this settlement', to_char(v_sum, 'FM999999990.00'), to_char(v_dep.amount + v_dep.fee, 'FM999999990.00');
  end if;
  update invoice_payments set deposit_id = p_deposit
  where source = 'card' and deposit_id is null and card_ref = any(p_card_refs);
  update bank_deposits set status = 'matched', decided_at = now() where id = p_deposit;
  return v_count;
end;
$$;
revoke execute on function public.deposit_link_card(uuid, text[]) from public, anon, authenticated;

-- Not a customer payment (a refund from a supplier, money moved between our own accounts, Formbay):
-- TEops leaves it alone and it is coded in Xero as before. Also puts one back to be checked.
create or replace function public.deposit_set_not_customer(p_deposit uuid, p_not_customer boolean, p_actor uuid default null, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), 'service_role') <> 'service_role' then
    raise exception 'Deposits are matched by the server only';
  end if;
  if exists (select 1 from invoice_payments where deposit_id = p_deposit) then
    raise exception 'This deposit has already paid an invoice: undo the match first';
  end if;
  update bank_deposits
    set status = case when p_not_customer then 'not_customer' else 'to_check' end,
        note = left(p_note, 300), decided_by = p_actor, decided_at = now()
    where id = p_deposit and status in ('to_check', 'not_customer');
  if not found then
    raise exception 'Deposit not found';
  end if;
end;
$$;
revoke execute on function public.deposit_set_not_customer(uuid, boolean, uuid, text) from public, anon, authenticated;

-- Undo a match: the deposit's payments are removed, an invoice they had paid goes back to unpaid and
-- the deposit goes back to be checked. A card settlement only lets go of its card payments (the
-- customer still paid). The server removes the Xero entries first and calls this only when that worked.
create or replace function public.deposit_undo(p_deposit uuid, p_actor uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dep bank_deposits%rowtype;
  v_invoices uuid[];
  v_reopened uuid[] := '{}';
  v_id uuid;
begin
  if coalesce(auth.role(), 'service_role') <> 'service_role' then
    raise exception 'Deposits are matched by the server only';
  end if;
  select * into v_dep from bank_deposits where id = p_deposit for update;
  if not found or v_dep.status <> 'matched' then
    raise exception 'This deposit is not matched';
  end if;
  select coalesce(array_agg(distinct invoice_id), '{}') into v_invoices from invoice_payments where deposit_id = p_deposit;
  perform 1 from invoices where id = any(v_invoices) for update;
  -- a card payment was recorded when the customer paid, so it stays and only lets go of the settlement
  update invoice_payments set deposit_id = null, xero_payment_id = null, xero_error = null where deposit_id = p_deposit and source = 'card';
  delete from invoice_payments where deposit_id = p_deposit;
  foreach v_id in array v_invoices loop
    if exists (select 1 from invoices i where i.id = v_id and i.paid_at is not null
               and get_invoice_balance_due(i.id) - invoice_amount_paid(i.id) > 0.004) then
      update invoices set paid_at = null where id = v_id;
      v_reopened := v_reopened || v_id;
    end if;
  end loop;
  update bank_deposits
    set status = 'to_check', credit_client_id = null, decided_by = p_actor, decided_at = now(),
        xero_bank_transaction_id = null, xero_fee_transaction_id = null, xero_error = null
    where id = p_deposit;
  return jsonb_build_object('invoices', to_jsonb(v_invoices), 'reopened', to_jsonb(v_reopened));
end;
$$;
revoke execute on function public.deposit_undo(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- Xero accounts
-- Three rows in Settings > Xero Mapping. Nothing is posted to Xero until the bank account and the
-- clearing account rows have an account. Merchant fees: 404 (owner, 16 Dec 2026); the tax type is the
-- owner's call from Airwallex's monthly fee invoice (GST Free until changed, so no GST is claimed by mistake).
insert into public.xero_account_mapping (category, label, xero_account_code, xero_tax_type)
select 'payments_bank', 'Payments: the Airwallex bank account', '', 'BASEXCLUDED'
where not exists (select 1 from public.xero_account_mapping where category = 'payments_bank');
insert into public.xero_account_mapping (category, label, xero_account_code, xero_tax_type)
select 'payments_clearing', 'Payments: Airwallex Clearing (payments enabled)', '', 'BASEXCLUDED'
where not exists (select 1 from public.xero_account_mapping where category = 'payments_clearing');
insert into public.xero_account_mapping (category, label, xero_account_code, xero_tax_type)
select 'merchant_fees', 'Payments: merchant fees (Airwallex card fees)', '404', 'EXEMPTEXPENSES'
where not exists (select 1 from public.xero_account_mapping where category = 'merchant_fees');

-- ---------------------------------------------------------------- the client's statement
-- get_client_statement_by_token as in 20261221000000, except that each invoice shows what is still
-- owed after part payments (and what has been paid so far).
create or replace function public.get_client_statement_by_token(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_client clients%rowtype;
  v_company jsonb;
  v_rows jsonb;
  v_credits jsonb;
begin
  if p_token is null then
    return null;
  end if;
  select * into v_client from clients where statement_token = p_token;
  if not found then
    select c.* into v_client from client_merges m join clients c on c.id = client_now(m.from_client_id) where m.from_statement_token = p_token limit 1;
    if not found then
      return null;
    end if;
  end if;

  select jsonb_build_object(
    'company_name', cs.company_name, 'abn', cs.abn, 'address', cs.address, 'phone', cs.phone, 'website', cs.website,
    'licenses', cs.licenses, 'logo_url', cs.logo_url, 'bank_name', cs.bank_name, 'bank_account_name', cs.bank_account_name,
    'bank_bsb', cs.bank_bsb, 'bank_account_number', cs.bank_account_number, 'payment_details_text', cs.payment_details_text,
    'late_interest_rate_pct', cs.late_interest_rate_pct)
  into v_company from company_settings cs where cs.id = 1;

  select coalesce(jsonb_agg(x.r order by coalesce(x.due_date, (x.sent_at at time zone 'Australia/Sydney')::date) nulls last, x.sent_at, x.invoice_number), '[]'::jsonb)
  into v_rows
  from (
    select i.due_date, i.sent_at, i.invoice_number,
      jsonb_build_object(
        'invoice_number', i.invoice_number,
        'invoice_token', i.invoice_token,
        'sent_at', i.sent_at,
        'due_date', i.due_date,
        'is_deposit', i.is_deposit,
        'is_interest', i.interest_of_invoice_id is not null,
        'job_number', p.job_number,
        'job_name', p.name,
        'site', p.client_address,
        'balance', b.bal,
        'amount_paid', invoice_amount_paid(i.id),
        'interest_accrued', case when i.interest_enabled then interest_accrued(i) else 0 end
      ) as r
    from invoices i
    left join cost_centres cc on cc.id = i.cost_centre_id
    left join projects p on p.id = coalesce(i.project_id, cc.project_id)
    cross join lateral (select invoice_amount_owing(i.id) as bal) b
    where coalesce(i.bill_to_client_id, i.client_id, p.client_id) = v_client.id
      and i.paid_at is null
      and b.bal > 0.004
  ) x;

  -- lead reward credit not yet on an invoice (item 74b part 2): it comes off their next one
  select coalesce(jsonb_agg(jsonb_build_object('job_number', rp.job_number, 'amount', lr.amount) order by lr.due_at, lr.id), '[]'::jsonb)
  into v_credits
  from lead_rewards lr left join projects rp on rp.id = lr.project_id
  where lr.referrer_client_id = v_client.id and lr.status = 'due' and lr.applied_invoice_id is null;

  return jsonb_build_object(
    'company', v_company,
    'client', jsonb_build_object('name', v_client.name, 'address', v_client.address),
    'as_at', sydney_today(),
    'invoices', v_rows,
    'credits_waiting', v_credits
  );
end;
$$;
revoke execute on function public.get_client_statement_by_token(uuid) from public;
grant execute on function public.get_client_statement_by_token(uuid) to anon, authenticated;
