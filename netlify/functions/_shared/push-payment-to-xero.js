// Posts a matched bank deposit to Xero so its bank line is one tap to reconcile (backlog item 1).
// Called by _shared/match-deposit.js straight after a match, by read-deposits-background.js for
// anything Xero refused earlier, and by payments-to-check.js (Post again, Undo).
//
// How it lands in Xero, the same for every deposit:
//   1. each invoice the deposit paid gets a Payment into the "Airwallex Clearing" account
//   2. one Receive money entry on the Airwallex bank account for exactly what landed: the customers'
//      money from Airwallex Clearing, less the Airwallex fee to Merchant Fees (Settings > Xero Mapping)
// so the bank feed line matches one entry, and Airwallex Clearing returns to zero (it only holds
// money a client paid over, until that credit is used on an invoice).
// If Xero will not take a fee as a minus line, the entry is posted for the net amount and the fee goes
// through a manual journal (Merchant Fees to Airwallex Clearing): the bank line is still one tap.
//
//   postDepositToXero(admin, depositId) -> { on, ok, posted, error }   never throws; what Xero refuses is
//     kept on the deposit (xero_error) or the payment, and the next run tries again
//   postWaitingDeposits(admin, { limit }) -> { on, posted, failed, errors }
//   removeDepositFromXero(admin, depositId)   throws when Xero will not let go (already reconciled)
//
// Writes invoice_payments.xero_payment_id / xero_error, bank_deposits.xero_* and the clearing row of
// xero_account_mapping.

const { xeroRequest } = require('./xero-client');
const { pushInvoiceToXero } = require('./push-invoice-to-xero');

const CLEARING_NAME = 'Airwallex Clearing';
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const short = (err) => String(err?.message || err).slice(0, 300);
// a real Xero id, not the 'by hand' mark payments-to-check.js leaves when a person did it in Xero themselves
const isXeroId = (v) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(String(v || ''));

async function xeroIsConnected(supabaseAdmin) {
  const { data } = await supabaseAdmin.from('api_keys').select('key_name').in('key_name', ['xero_client_id', 'xero_client_secret']);
  return (data || []).length === 2;
}

// The Xero accounts a posting needs. The clearing account is found by name, or added, the first time
// and its code kept on the mapping row; the bank account is the one bank account named Airwallex.
async function paymentAccounts(supabaseAdmin) {
  const { data: rows, error } = await supabaseAdmin.from('xero_account_mapping').select('id, category, xero_account_code, xero_tax_type').in('category', ['payments_clearing', 'merchant_fees']);
  if (error) throw error;
  const clearingRow = (rows || []).find(r => r.category === 'payments_clearing');
  const feeRow = (rows || []).find(r => r.category === 'merchant_fees');
  if (!clearingRow || !feeRow?.xero_account_code) throw new Error('Settings > Xero Mapping needs the two Payments rows (Airwallex Clearing and merchant fees)');

  const { Accounts: accounts = [] } = await xeroRequest('accounting', 'Accounts');
  const active = accounts.filter(a => a.Status === 'ACTIVE');
  const banks = active.filter(a => a.Type === 'BANK' && /airwallex/i.test(a.Name || '') && (!a.CurrencyCode || a.CurrencyCode === 'AUD'));
  if (banks.length !== 1) throw new Error(banks.length ? 'Xero has more than one AUD bank account named Airwallex: rename one so TEops can tell which takes customer payments' : 'Xero has no bank account with Airwallex in its name');

  let clearing = clearingRow.xero_account_code ? active.find(a => a.Code === clearingRow.xero_account_code) : active.find(a => (a.Name || '').trim().toLowerCase() === CLEARING_NAME.toLowerCase());
  if (!clearing && !clearingRow.xero_account_code) {
    const made = await xeroRequest('accounting', 'Accounts', {
      method: 'PUT',
      body: { Code: 'AWXCLEAR', Name: CLEARING_NAME, Type: 'CURRENT', TaxType: 'BASEXCLUDED', EnablePaymentsToAccount: true, Description: 'Customer payments on their way from Airwallex to the bank line. TEops posts both sides: it should sit at zero unless a client has paid over.' },
    });
    clearing = made.Accounts?.[0];
  }
  if (!clearing) throw new Error(`Xero has no account with the code ${clearingRow.xero_account_code} (Payments: Airwallex Clearing, Settings > Xero Mapping)`);
  if (clearing.EnablePaymentsToAccount === false) throw new Error(`In Xero, open the account ${clearing.Code} ${clearing.Name} and tick "Enable payments to this account"`);
  if (clearing.Code !== clearingRow.xero_account_code) {
    await supabaseAdmin.from('xero_account_mapping').update({ xero_account_code: clearing.Code }).eq('id', clearingRow.id);
  }
  return { bankAccountId: banks[0].AccountID, clearingCode: clearing.Code, feeCode: feeRow.xero_account_code, feeTax: feeRow.xero_tax_type || 'EXEMPTEXPENSES' };
}

// One invoice payment into the clearing account. The invoice goes to Xero first if it is not there.
// generation: what makes a second posting of the same thing a new request to Xero (a match that was
// undone and made again), while a retry of the same posting stays the same request.
async function postPayment(supabaseAdmin, payment, accounts, reference, generation) {
  const { data: inv, error } = await supabaseAdmin.from('invoices').select('id, invoice_number, xero_invoice_id').eq('id', payment.invoice_id).single();
  if (error) throw error;
  let xeroInvoiceId = inv.xero_invoice_id;
  if (!xeroInvoiceId) ({ xeroInvoiceId } = await pushInvoiceToXero(supabaseAdmin, inv.id, { actorLabel: 'the payment' }));
  const result = await xeroRequest('accounting', 'Payments', {
    method: 'PUT', idempotencyKey: `teops-pay-${payment.id}-${generation}`,
    body: { Invoice: { InvoiceID: xeroInvoiceId }, Account: { Code: accounts.clearingCode }, Date: payment.paid_on, Amount: r2(payment.amount), Reference: String(reference || inv.invoice_number).slice(0, 250) },
  });
  const xeroPaymentId = result.Payments?.[0]?.PaymentID;
  if (!xeroPaymentId) throw new Error('Xero did not return a payment');
  await supabaseAdmin.from('invoice_payments').update({ xero_payment_id: xeroPaymentId, xero_error: null }).eq('id', payment.id);
  return { xeroInvoiceId, invoiceNumber: inv.invoice_number };
}

// The Receive money entry that matches the bank line.
async function postBankEntry(supabaseAdmin, deposit, accounts, { contactId, invoiceNumbers }) {
  const paid = r2(Number(deposit.amount) + Number(deposit.fee));
  const fee = r2(deposit.fee);
  const reference = String(deposit.reference || deposit.airwallex_id).slice(0, 250);
  const what = `${deposit.kind === 'card' ? 'Card payments' : 'Bank transfer'}${deposit.payer_name ? ` from ${deposit.payer_name}` : ''}: ${invoiceNumbers.join(', ') || 'customer payment'}`.slice(0, 400);
  const entry = (lines) => ({
    Type: 'RECEIVE', Contact: contactId ? { ContactID: contactId } : { Name: 'Airwallex' }, BankAccount: { AccountID: accounts.bankAccountId },
    Date: deposit.received_on, Reference: reference, LineAmountTypes: 'Inclusive', Status: 'AUTHORISED', LineItems: lines,
  });
  const clearingLine = (amount) => ({ Description: what, Quantity: 1, UnitAmount: amount, AccountCode: accounts.clearingCode, TaxType: 'BASEXCLUDED' });
  const feeText = `Airwallex fee ${deposit.airwallex_id}`;
  const generation = String(deposit.decided_at || '').replace(/\D/g, '').slice(0, 17);
  const send = (lines, key) => xeroRequest('accounting', 'BankTransactions', { method: 'PUT', idempotencyKey: `teops-dep-${deposit.id}-${generation}-${key}`, body: { BankTransactions: [entry(lines)] } });

  let result, journalId = null;
  if (fee < 0.01) {
    result = await send([clearingLine(paid)], 'a');
  } else {
    try {
      result = await send([clearingLine(paid), { Description: feeText, Quantity: 1, UnitAmount: -fee, AccountCode: accounts.feeCode, TaxType: accounts.feeTax }], 'a');
    } catch (err) {
      // only when Xero refused the entry as written: after a timeout or a server error it may have
      // been made, so that is tried again as it was, next run
      if (err.status !== 400) throw err;
      // Xero would not take the minus line: the net amount from clearing, and the fee by journal
      console.error(`postBankEntry: ${deposit.airwallex_id} with a fee line refused (${short(err)}), posting the fee by journal`);
      result = await send([clearingLine(r2(deposit.amount))], 'b');
      const journal = await xeroRequest('accounting', 'ManualJournals', {
        method: 'PUT', idempotencyKey: `teops-dep-${deposit.id}-${generation}-fee`,
        body: { Narration: feeText, Date: deposit.received_on, Status: 'POSTED', LineAmountTypes: 'Inclusive', JournalLines: [
          { LineAmount: fee, AccountCode: accounts.feeCode, TaxType: accounts.feeTax, Description: feeText },
          { LineAmount: -fee, AccountCode: accounts.clearingCode, TaxType: 'BASEXCLUDED', Description: feeText },
        ] },
      });
      journalId = journal.ManualJournals?.[0]?.ManualJournalID || null;
    }
  }
  const bankTransactionId = result.BankTransactions?.[0]?.BankTransactionID;
  if (!bankTransactionId) throw new Error('Xero did not return the bank entry');
  await supabaseAdmin.from('bank_deposits').update({ xero_bank_transaction_id: bankTransactionId, xero_fee_transaction_id: journalId, xero_error: null }).eq('id', deposit.id);
}

async function postDepositToXero(supabaseAdmin, depositId) {
  let step = 'Xero';
  try {
    if (!(await xeroIsConnected(supabaseAdmin))) return { on: false, ok: false, posted: 0 };
    const { data: deposit, error } = await supabaseAdmin.from('bank_deposits').select('id, airwallex_id, kind, amount, fee, received_on, payer_name, reference, status, decided_at, xero_bank_transaction_id').eq('id', depositId).single();
    if (error) throw error;
    if (deposit.status !== 'matched') return { on: true, ok: false, posted: 0, error: 'Not matched' };
    const { data: payments, error: pErr } = await supabaseAdmin.from('invoice_payments').select('id, invoice_id, amount, paid_on, source, xero_payment_id, invoices(invoice_number, xero_invoice_id)').eq('deposit_id', depositId).order('created_at');
    if (pErr) throw pErr;
    const accounts = await paymentAccounts(supabaseAdmin);

    let posted = 0, firstXeroInvoiceId = (payments || []).find(p => p.invoices?.xero_invoice_id)?.invoices.xero_invoice_id || null;
    const failures = [];
    for (const payment of payments || []) {
      if (payment.xero_payment_id) continue;
      step = payment.invoices?.invoice_number || 'a payment';
      try {
        // a transfer's payment is a new row each time it is matched; a card payment is the same row
        // tied to its settlement again, so the time of the match tells the two postings apart
        const generation = payment.source === 'card' ? String(deposit.decided_at || '').replace(/\D/g, '').slice(0, 17) : '0';
        const done = await postPayment(supabaseAdmin, payment, accounts, deposit.reference || deposit.airwallex_id, generation);
        firstXeroInvoiceId = firstXeroInvoiceId || done.xeroInvoiceId;
        posted += 1;
      } catch (err) {
        failures.push(`${step}: ${short(err)}`);
        await supabaseAdmin.from('invoice_payments').update({ xero_error: short(err) }).eq('id', payment.id);
      }
    }
    if (failures.length) throw new Error(failures.join('; '));

    if (!deposit.xero_bank_transaction_id) {
      step = 'the bank entry';
      // a transfer is filed under the client it came from; a day of card payments under Airwallex
      let contactId = null;
      if (deposit.kind === 'transfer' && firstXeroInvoiceId) {
        const found = await xeroRequest('accounting', `Invoices/${firstXeroInvoiceId}`);
        contactId = found.Invoices?.[0]?.Contact?.ContactID || null;
      }
      await postBankEntry(supabaseAdmin, deposit, accounts, { contactId, invoiceNumbers: [...new Set((payments || []).map(p => p.invoices?.invoice_number).filter(Boolean))] });
      posted += 1;
    } else {
      await supabaseAdmin.from('bank_deposits').update({ xero_error: null }).eq('id', depositId).not('xero_error', 'is', null);
    }
    return { on: true, ok: true, posted };
  } catch (err) {
    console.error('postDepositToXero:', depositId, step, short(err));
    await supabaseAdmin.from('bank_deposits').update({ xero_error: short(err) }).eq('id', depositId);
    return { on: true, ok: false, posted: 0, error: short(err) };
  }
}

// Matched deposits with something still to post: the bank entry, or a payment (credit used later).
// Newest first, so a few that Xero keeps refusing cannot hold up today's.
async function postWaitingDeposits(supabaseAdmin, { limit = 10 } = {}) {
  if (!(await xeroIsConnected(supabaseAdmin))) return { on: false, posted: 0, failed: 0, errors: [] };
  const [{ data: noEntry }, { data: noPayment }] = await Promise.all([
    supabaseAdmin.from('bank_deposits').select('id').eq('status', 'matched').is('xero_bank_transaction_id', null).order('received_on', { ascending: false }).limit(limit),
    supabaseAdmin.from('invoice_payments').select('deposit_id').not('deposit_id', 'is', null).is('xero_payment_id', null).order('created_at', { ascending: false }).limit(limit),
  ]);
  const ids = [...new Set([...(noEntry || []).map(d => d.id), ...(noPayment || []).map(p => p.deposit_id)])].slice(0, limit);
  const out = { on: true, posted: 0, failed: 0, errors: [] };
  for (const id of ids) {
    const r = await postDepositToXero(supabaseAdmin, id);
    if (r.ok) out.posted += r.posted ? 1 : 0;
    else if (r.error && r.error !== 'Not matched') { out.failed += 1; out.errors.push(r.error); }
  }
  return out;
}

// Before a match is undone: take its entries back out of Xero. Xero refuses once the bank line has
// been reconciled against them, and then the undo stops with Xero's reason.
async function removeDepositFromXero(supabaseAdmin, depositId) {
  const { data: deposit, error } = await supabaseAdmin.from('bank_deposits').select('id, xero_bank_transaction_id, xero_fee_transaction_id').eq('id', depositId).single();
  if (error) throw error;
  const { data: payments } = await supabaseAdmin.from('invoice_payments').select('id, xero_payment_id').eq('deposit_id', depositId).not('xero_payment_id', 'is', null);
  try {
    if (isXeroId(deposit.xero_bank_transaction_id)) {
      await xeroRequest('accounting', `BankTransactions/${deposit.xero_bank_transaction_id}`, { method: 'POST', body: { BankTransactions: [{ BankTransactionID: deposit.xero_bank_transaction_id, Status: 'DELETED' }] } });
      await supabaseAdmin.from('bank_deposits').update({ xero_bank_transaction_id: null }).eq('id', depositId);
    }
    if (isXeroId(deposit.xero_fee_transaction_id)) {
      await xeroRequest('accounting', `ManualJournals/${deposit.xero_fee_transaction_id}`, { method: 'POST', body: { ManualJournals: [{ ManualJournalID: deposit.xero_fee_transaction_id, Status: 'VOIDED' }] } });
      await supabaseAdmin.from('bank_deposits').update({ xero_fee_transaction_id: null }).eq('id', depositId);
    }
    for (const payment of (payments || []).filter(p => isXeroId(p.xero_payment_id))) {
      await xeroRequest('accounting', `Payments/${payment.xero_payment_id}`, { method: 'POST', body: { Status: 'DELETED' } });
      await supabaseAdmin.from('invoice_payments').update({ xero_payment_id: null }).eq('id', payment.id);
    }
  } catch (err) {
    throw new Error(`Xero would not remove this payment (${short(err)}). If the bank line is already reconciled in Xero, open it there, choose Remove and Redo, then press Undo again.`);
  }
}

module.exports = { postDepositToXero, postWaitingDeposits, removeDepositFromXero };
