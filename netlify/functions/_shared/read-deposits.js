// One pass over the Airwallex account (backlog item 1): new deposits are stored, each is matched to
// the invoices it pays, and matched ones are posted to Xero. Run every 15 minutes by
// read-deposits-background.js and by Check now on the Invoices page (payments-to-check.js).
//
// Until api_keys airwallex_deposits = 'on' it only suggests: every deposit waits in Payments to check
// with its match worked out, and a person presses OK (a new integration proves itself on production
// first). Once on, a sure match applies itself and only the unsure ones wait.
//
//   runReadDeposits(admin, { days }) -> { on, auto, added, matched, waiting, xero: { posted, failed, errors }, errors }
//
// Writes bank_deposits (new rows, suggestion). Payments are written by applyMatch / deposit_link_card.

const { readDeposits } = require('./airwallex-deposits');
const { suggestMatch, openInvoices, applyMatch } = require('./match-deposit');
const { postDepositToXero, postWaitingDeposits } = require('./push-payment-to-xero');

const short = (err) => String(err?.message || err).slice(0, 200);

// A card settlement is the card payments recorded when each customer paid (invoice_payments, source
// card, grouped by card_ref: an invoice and its interest invoice share one). It is sure only when, for
// every amount in the settlement, the card payments of that amount made in the 7 days before it are
// exactly as many as the settlement holds: one too few and a payment was never recorded here, one too
// many and there is no telling which it was. Either way it is left for Xero by hand.
const DAY = 86400000;
function suggestCard(deposit, items, waitingCards) {
  const landed = Date.parse(`${deposit.received_on}T23:59:59+11:00`);
  const inWindow = waitingCards.filter(g => { const t = Date.parse(g.created_at); return t <= landed && t >= landed - 8 * DAY; });
  const amounts = [...new Set((items || []).map(i => Math.round(i.amount * 100)))];
  if (!amounts.length) return null;
  const refs = [], splits = [];
  for (const cents of amounts) {
    const wanted = items.filter(i => Math.round(i.amount * 100) === cents).length;
    const found = inWindow.filter(g => Math.round(g.total * 100) === cents);
    if (found.length !== wanted) {
      return { sure: false, splits: [], why: found.length < wanted
        ? 'A card payment in this settlement was not recorded in TEops when the customer paid: reconcile this one in Xero by hand, then press Leave to Xero'
        : 'More than one card payment of the same amount could be in this settlement: reconcile this one in Xero by hand, then press Leave to Xero' };
    }
    found.forEach(g => { refs.push(g.card_ref); splits.push(...g.splits); });
  }
  return { sure: true, why: `Card payments for ${splits.map(s => s.invoice_number).join(', ')}, less the Airwallex fee`, card_refs: refs, splits };
}

async function waitingCardPayments(supabaseAdmin) {
  const { data, error } = await supabaseAdmin.from('invoice_payments').select('card_ref, amount, invoice_id, created_at, invoices(invoice_number)').eq('source', 'card').is('deposit_id', null).not('card_ref', 'is', null).order('created_at');
  if (error) throw error;
  const groups = new Map();
  for (const p of data || []) {
    if (!groups.has(p.card_ref)) groups.set(p.card_ref, { card_ref: p.card_ref, created_at: p.created_at, total: 0, splits: [] });
    const g = groups.get(p.card_ref);
    g.total = Math.round((g.total + Number(p.amount)) * 100) / 100;
    g.splits.push({ invoice_id: p.invoice_id, invoice_number: p.invoices?.invoice_number || '', amount: Number(p.amount) });
  }
  return [...groups.values()];
}

async function linkCard(supabaseAdmin, depositId, cardRefs) {
  const { error } = await supabaseAdmin.rpc('deposit_link_card', { p_deposit: depositId, p_card_refs: cardRefs });
  if (error) return { ok: false, error: error.message };
  await postDepositToXero(supabaseAdmin, depositId);
  return { ok: true };
}

async function runReadDeposits(supabaseAdmin, { days = 7 } = {}) {
  const { data: keys } = await supabaseAdmin.from('api_keys').select('key_name, key_value').in('key_name', ['airwallex_client_id', 'airwallex_api_key', 'airwallex_deposits']);
  const has = (name) => (keys || []).some(k => k.key_name === name && k.key_value);
  if (!has('airwallex_client_id') || !has('airwallex_api_key')) return { on: false };
  const auto = (keys || []).some(k => k.key_name === 'airwallex_deposits' && String(k.key_value).trim().toLowerCase() === 'on');
  const out = { on: true, auto, added: 0, matched: 0, waiting: 0, errors: [] };

  const read = await readDeposits({ days });
  const byId = new Map(read.map(d => [d.airwallex_id, d]));
  if (read.length) {
    const { data: known, error } = await supabaseAdmin.from('bank_deposits').select('airwallex_id').in('airwallex_id', [...byId.keys()]);
    if (error) throw error;
    const seen = new Set((known || []).map(k => k.airwallex_id));
    const fresh = read.filter(d => !seen.has(d.airwallex_id)).map(d => ({
      airwallex_id: d.airwallex_id, kind: d.kind, amount: d.amount, fee: d.fee, received_on: d.received_on,
      payer_name: d.payer_name, reference: d.reference, raw: d.raw,
      status: d.own_money ? 'not_customer' : 'to_check', note: d.own_money ? 'A top up from our own bank account' : null,
    }));
    if (fresh.length) {
      // the unique airwallex_id means a deposit read twice (two runs at once) is still stored once
      const { data: added, error: insErr } = await supabaseAdmin.from('bank_deposits').upsert(fresh, { onConflict: 'airwallex_id', ignoreDuplicates: true }).select('id');
      if (insErr) throw insErr;
      out.added = (added || []).length;
    }
  }

  // every deposit still waiting gets its match worked out again: the invoice may have been raised since
  const { data: waiting, error: wErr } = await supabaseAdmin.from('bank_deposits').select('id, airwallex_id, kind, amount, fee, received_on, payer_name, reference, suggestion').eq('status', 'to_check').order('received_on').limit(200);
  if (wErr) throw wErr;
  if ((waiting || []).length) {
    const invoices = await openInvoices(supabaseAdmin);
    let cards = await waitingCardPayments(supabaseAdmin);
    for (const dep of waiting) {
      try {
        let suggestion;
        if (dep.kind === 'card') {
          const live = byId.get(dep.airwallex_id);
          const items = live ? live.items : (dep.suggestion?.items || []);
          suggestion = live?.other_items
            ? { sure: false, why: 'This settlement holds a refund or a dispute as well as payments: reconcile it in Xero by hand', splits: [], items }
            : { ...(suggestCard(dep, items, cards) || { sure: false, why: 'No card payments found for this settlement', splits: [] }), items };
        } else {
          suggestion = suggestMatch(dep, invoices);
        }
        if (JSON.stringify(suggestion || null) !== JSON.stringify(dep.suggestion || null)) {
          await supabaseAdmin.from('bank_deposits').update({ suggestion: suggestion || null }).eq('id', dep.id).eq('status', 'to_check');
        }
        if (!auto || !suggestion?.sure) { out.waiting += 1; continue; }
        const result = dep.kind === 'card'
          ? await linkCard(supabaseAdmin, dep.id, suggestion.card_refs)
          : await applyMatch(supabaseAdmin, dep.id, suggestion.splits, { actorLabel: 'the bank deposit' });
        if (!result.ok) { out.waiting += 1; out.errors.push(`${dep.airwallex_id}: ${short(result.error)}`); continue; }
        out.matched += 1;
        // what this one used is gone for the next deposit in the same pass
        if (dep.kind === 'card') cards = cards.filter(g => !suggestion.card_refs.includes(g.card_ref));
        else suggestion.splits.forEach(s => { const inv = invoices.find(i => i.id === s.invoice_id); if (inv) inv.owing = Math.round((inv.owing - s.amount) * 100) / 100; });
      } catch (err) {
        out.waiting += 1;
        out.errors.push(`${dep.airwallex_id}: ${short(err)}`);
      }
    }
  }

  out.xero = await postWaitingDeposits(supabaseAdmin, { limit: 10 });
  return out;
}

module.exports = { runReadDeposits, linkCard };
