// POST /.netlify/functions/payments-to-check   (Admin and Finance only)
// Everything a person does with a bank deposit in Payments to check on the Invoices page (backlog
// item 1, js/payments-to-check.js). The rules live in the database (deposit_allocate and friends) and
// in _shared/match-deposit.js; this file checks who is asking and passes it on.
//
//   { action: 'list' }                       -> { deposits, invoices, auto }  what is waiting, with the unpaid invoices to choose from
//   { action: 'ok', depositId, splits, creditClientId }   the deposit pays these invoices: [{ invoice_id, amount }];
//                                               a card settlement with its payments found needs no splits
//   { action: 'leave', depositId, note }     not a customer payment, or already done in Xero by hand: TEops leaves it alone
//   { action: 'back', depositId }            a left deposit comes back to be checked
//   { action: 'undo', depositId }            take a match back (out of Xero first)
//   { action: 'post', depositId }            try Xero again
//   { action: 'xero_by_hand', depositId }    it is in Xero already, stop trying to post it
//   { action: 'check_now' }                  read Airwallex now instead of waiting for the next 15 minutes

const { requireFinanceRole } = require('./_shared/require-finance-role');
const { openInvoices, applyMatch } = require('./_shared/match-deposit');
const { runReadDeposits, linkCard } = require('./_shared/read-deposits');
const { postDepositToXero, removeDepositFromXero } = require('./_shared/push-payment-to-xero');
const { logInvoiceEvents } = require('./_shared/invoice-events');
const { regenerateInvoicePdf } = require('./_shared/regenerate-invoice-pdf');

const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });
const DEPOSIT_FIELDS = 'id, airwallex_id, kind, amount, fee, received_on, payer_name, reference, status, suggestion, credit_client_id, note, decided_at, xero_bank_transaction_id, xero_error, invoice_payments(amount, xero_payment_id, xero_error, invoices(invoice_number))';

async function list(supabaseAdmin) {
  const since = new Date(Date.now() - 14 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const [waiting, recent, invoices, flag] = await Promise.all([
    // waiting for a person, holding credit, or refused by Xero: always shown
    supabaseAdmin.from('bank_deposits').select(DEPOSIT_FIELDS).or('status.eq.to_check,credit_client_id.not.is.null,xero_error.not.is.null').order('received_on', { ascending: false }).limit(200),
    // the last fortnight's decisions, so a wrong one can be undone
    supabaseAdmin.from('bank_deposits').select(DEPOSIT_FIELDS).neq('status', 'to_check').gte('received_on', since).order('received_on', { ascending: false }).limit(60),
    openInvoices(supabaseAdmin),
    supabaseAdmin.from('api_keys').select('key_value').eq('key_name', 'airwallex_deposits').maybeSingle(),
  ]);
  if (waiting.error) throw waiting.error;
  if (recent.error) throw recent.error;
  const seen = new Set();
  const deposits = [...waiting.data, ...recent.data].filter(d => !seen.has(d.id) && seen.add(d.id)).map(d => {
    const paid = (d.invoice_payments || []).reduce((sum, p) => sum + Number(p.amount), 0);
    return { ...d, remaining: Math.max(0, Math.round((Number(d.amount) + Number(d.fee) - paid) * 100) / 100) };
  });
  return { deposits, invoices, auto: String(flag.data?.key_value || '').trim().toLowerCase() === 'on' };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
  const auth = await requireFinanceRole(event);
  if (!auth) return json(403, { error: 'Payments are matched by Admin and Finance only.' });
  const { supabaseAdmin, user } = auth;

  try {
    const { action, depositId, splits, creditClientId, note } = JSON.parse(event.body || '{}');
    if (action === 'list') return json(200, { ok: true, ...(await list(supabaseAdmin)) });
    if (action === 'check_now') {
      const r = await runReadDeposits(supabaseAdmin);
      return json(200, { ok: true, on: r.on, added: r.added || 0, matched: r.matched || 0 });
    }
    if (!depositId) return json(400, { error: 'depositId is required' });
    const { data: deposit, error } = await supabaseAdmin.from('bank_deposits').select('id, kind, status, suggestion').eq('id', depositId).maybeSingle();
    if (error) throw error;
    if (!deposit) return json(404, { error: 'Deposit not found' });

    if (action === 'ok') {
      const cardRefs = deposit.kind === 'card' && deposit.status === 'to_check' && deposit.suggestion?.sure ? deposit.suggestion.card_refs : null;
      const result = cardRefs && !(splits || []).length
        ? await linkCard(supabaseAdmin, depositId, cardRefs)
        : await applyMatch(supabaseAdmin, depositId, splits, { creditClientId: creditClientId || null, actorId: user.id });
      return result.ok ? json(200, result) : json(400, { error: result.error });
    }
    if (action === 'leave' || action === 'back') {
      const { error: rpcErr } = await supabaseAdmin.rpc('deposit_set_not_customer', { p_deposit: depositId, p_not_customer: action === 'leave', p_actor: user.id, p_note: note || null });
      return rpcErr ? json(400, { error: rpcErr.message }) : json(200, { ok: true });
    }
    if (action === 'undo') {
      await removeDepositFromXero(supabaseAdmin, depositId);
      const { data: undone, error: rpcErr } = await supabaseAdmin.rpc('deposit_undo', { p_deposit: depositId, p_actor: user.id });
      if (rpcErr) return json(400, { error: rpcErr.message });
      // only a transfer's payments are removed; a card settlement just lets go of payments that stay
      if (deposit.kind !== 'card' || (undone.reopened || []).length) {
        await logInvoiceEvents(supabaseAdmin, (undone.invoices || []).map(invoiceId => ({ invoiceId, kind: 'payment_undone', actorId: user.id, detail: (undone.reopened || []).includes(invoiceId) ? 'Payment match undone: the invoice is unpaid again. The job was not moved back a stage: check it.' : 'Payment match undone' })));
        // the stored PDFs lose their PAID stamp or part paid figures
        await Promise.all((undone.invoices || []).map(invoiceId => regenerateInvoicePdf(invoiceId, 1500)));
      }
      return json(200, { ok: true });
    }
    if (action === 'post') {
      const r = await postDepositToXero(supabaseAdmin, depositId);
      return r.ok ? json(200, { ok: true }) : json(400, { error: r.on ? r.error : 'Xero is not connected (Settings > API Keys).' });
    }
    if (action === 'xero_by_hand') {
      if (deposit.status !== 'matched') return json(400, { error: 'This deposit is not matched.' });
      await supabaseAdmin.from('invoice_payments').update({ xero_payment_id: 'by hand', xero_error: null }).eq('deposit_id', depositId).is('xero_payment_id', null);
      await supabaseAdmin.from('bank_deposits').update({ xero_error: null }).eq('id', depositId);
      await supabaseAdmin.from('bank_deposits').update({ xero_bank_transaction_id: 'by hand' }).eq('id', depositId).is('xero_bank_transaction_id', null);
      return json(200, { ok: true });
    }
    return json(400, { error: 'Unknown action' });
  } catch (err) {
    console.error('payments-to-check error:', err.message);
    return json(500, { error: err.message });
  }
};
