// Matching a bank deposit to the invoices it pays (backlog item 1). Used by the worker
// read-deposits-background.js (every new deposit) and payments-to-check.js (a person presses OK).
//
//   openInvoices(admin)              every unpaid invoice with money still owed, with its client:
//                                    [{ id, invoice_number, owing, client_id, client_name, job_number, due }]
//   suggestMatch(deposit, invoices)  pure: works out what a transfer pays
//     deposit: { amount, fee, payer_name, reference }
//     -> { sure, why, client_id, client_name, splits: [{ invoice_id, invoice_number, amount }] } or null
//     sure is true only when the whole deposit lands on invoices with nothing left over AND either the
//     reference names them, or the payer is one client and exactly one set of their invoices adds up.
//     Anything else is a suggestion for a person to check (oldest invoice first).
//   applyMatch(admin, depositId, splits, { creditClientId, actorId, actorLabel })
//     writes the payments in one database call (deposit_allocate: all or nothing), then the history
//     lines, PDFs and job moves, then posts to Xero. -> { ok, paid: [numbers], partPaid: [numbers], remaining, error }
//
// Writes invoice_payments, invoices.paid_at and bank_deposits through deposit_allocate only.

const { afterInvoicePaid, afterPartPayment } = require('./invoice-paid');
const { moneyText } = require('./invoice-events');
const { postDepositToXero } = require('./push-payment-to-xero');

const cents = (n) => Math.round((Number(n) || 0) * 100);
const dollars = (c) => c / 100;
// words that say nothing about who paid
const NAME_NOISE = new Set(['pty', 'ltd', 'limited', 'the', 'and', 'trust', 'trustee', 'for', 'atf', 'mr', 'mrs', 'ms', 'dr', 'co', 'company', 'group', 'holdings', 'family', 'super', 'fund']);
const nameWords = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 1 && !NAME_NOISE.has(w));

// The payer is this client when every word of the shorter name is in the longer one, and that is at
// least two words or one long one ("J Smith" alone is not enough to be sure of anything).
function sameName(payer, client) {
  const a = nameWords(payer), b = nameWords(client);
  if (!a.length || !b.length) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (!short.every(w => long.includes(w))) return false;
  return short.length >= 2 || short[0].length >= 6;
}

// Invoice numbers a reference names: "SI3042", "si 3042", "INV-3042"; a bare "3042" counts only as a hint.
function namedInvoices(reference, invoices) {
  const text = String(reference || '').toUpperCase();
  const squashed = text.replace(/[\s\-_.#/]+/g, '');
  const bare = new Set(text.match(/\d{3,7}/g) || []);
  const named = [], hinted = [];
  for (const inv of invoices) {
    const number = String(inv.invoice_number || '').toUpperCase().replace(/[\s\-_.#/]+/g, '');
    const digits = (number.match(/\d+$/) || [''])[0];
    if (!digits) continue;
    // the number in full, not as part of a longer one (SI304 is not named by SI3042)
    let isNamed = false;
    for (let at = squashed.indexOf(number); at !== -1 && !isNamed; at = squashed.indexOf(number, at + 1)) {
      isNamed = !/\d/.test(squashed[at + number.length] || '');
    }
    if (isNamed) named.push(inv);
    else if (bare.has(digits) || bare.has(String(Number(digits)))) hinted.push(inv);
  }
  return { named, hinted };
}

// every set of these invoices that adds up to the amount exactly (at most 14 invoices are tried)
function setsThatAddUp(invoices, amountCents) {
  const list = invoices.slice(0, 14);
  const found = [];
  const walk = (i, left, picked) => {
    if (left === 0 && picked.length) { found.push(picked.slice()); return; }
    if (left < 0 || i >= list.length || found.length > 1) return;
    picked.push(list[i]); walk(i + 1, left - cents(list[i].owing), picked); picked.pop();
    walk(i + 1, left, picked);
  };
  walk(0, amountCents, []);
  return found;
}

// oldest invoice first until the money runs out
function oldestFirst(invoices, amountCents) {
  const splits = [];
  let left = amountCents;
  for (const inv of invoices.slice().sort((a, b) => String(a.due || '').localeCompare(String(b.due || '')) || String(a.invoice_number).localeCompare(String(b.invoice_number), undefined, { numeric: true }))) {
    if (left <= 0) break;
    const take = Math.min(left, cents(inv.owing));
    if (take > 0) { splits.push({ invoice_id: inv.id, invoice_number: inv.invoice_number, amount: dollars(take) }); left -= take; }
  }
  return { splits, left };
}
const full = (list) => list.map(inv => ({ invoice_id: inv.id, invoice_number: inv.invoice_number, amount: dollars(cents(inv.owing)) }));
const withClient = (list, rest) => ({ client_id: list[0]?.client_id || null, client_name: list[0]?.client_name || null, ...rest });

function suggestMatch(deposit, invoices) {
  const paid = cents(deposit.amount) + cents(deposit.fee);
  const open = (invoices || []).filter(inv => cents(inv.owing) > 0);
  if (paid <= 0 || !open.length) return null;

  const { named, hinted } = namedInvoices(deposit.reference, open);
  if (named.length) {
    const total = named.reduce((sum, inv) => sum + cents(inv.owing), 0);
    if (total === paid) return withClient(named, { sure: true, why: `The reference names ${named.map(i => i.invoice_number).join(' and ')} and the amount is exact`, splits: full(named) });
    const { splits, left } = oldestFirst(named, paid);
    const short = total - paid;
    return withClient(named, {
      sure: false, splits,
      why: short > 0 ? `The reference names ${named.map(i => i.invoice_number).join(' and ')} but it is ${moneyText(dollars(short))} short`
        : `The reference names ${named.map(i => i.invoice_number).join(' and ')} but it is ${moneyText(dollars(left))} over`,
    });
  }

  const clients = [...new Set(open.filter(inv => inv.client_id && sameName(deposit.payer_name, inv.client_name)).map(inv => inv.client_id))];
  if (clients.length === 1) {
    const theirs = open.filter(inv => inv.client_id === clients[0]);
    const sets = setsThatAddUp(theirs, paid);
    // more unpaid invoices than are tried: a set that adds up may not be the only one
    if (sets.length === 1 && theirs.length <= 14) return withClient(theirs, { sure: true, why: `From ${theirs[0].client_name}, and the amount is exactly ${sets[0].map(i => i.invoice_number).join(' plus ')}`, splits: full(sets[0]) });
    if (sets.length) return withClient(theirs, { sure: false, why: `From ${theirs[0].client_name}: the amount fits more than one set of their invoices`, splits: full(sets[0]) });
    const { splits, left } = oldestFirst(theirs, paid);
    return withClient(theirs, { sure: false, splits, why: left > 0 ? `From ${theirs[0].client_name}: ${moneyText(dollars(left))} more than they owe` : `From ${theirs[0].client_name}: does not add up to whole invoices, oldest first` });
  }

  // nobody we can name: a bare number in the reference, or one invoice anywhere for exactly this amount
  const exact = (hinted.length ? hinted : open).filter(inv => cents(inv.owing) === paid);
  if (exact.length === 1) return withClient(exact, { sure: false, why: hinted.length ? `The reference has the number of ${exact[0].invoice_number} and the amount is exact` : `The amount is exactly ${exact[0].invoice_number}, but the payer's name does not match the client`, splits: full(exact) });
  return null;
}

async function openInvoices(supabaseAdmin) {
  const { data, error } = await supabaseAdmin
    .from('invoices')
    .select('id, invoice_number, due_date, sent_at, amount_owing, bill_to_client_id, client_id, cost_centres(projects(client_id, job_number)), projects(client_id, job_number)')
    .is('paid_at', null)
    .order('sent_at', { ascending: true })
    .limit(2000);
  if (error) throw error;
  const rows = (data || []).map(inv => {
    const project = inv.projects || inv.cost_centres?.projects || null;
    return {
      id: inv.id, invoice_number: inv.invoice_number, owing: Number(inv.amount_owing) || 0,
      client_id: inv.bill_to_client_id || inv.client_id || project?.client_id || null,
      job_number: project?.job_number || null, due: inv.due_date || String(inv.sent_at || '').slice(0, 10),
    };
  }).filter(inv => inv.owing > 0.004);
  const ids = [...new Set(rows.map(r => r.client_id).filter(Boolean))];
  const names = {};
  if (ids.length) {
    const { data: clients, error: cErr } = await supabaseAdmin.from('clients').select('id, name').in('id', ids);
    if (cErr) throw cErr;
    (clients || []).forEach(c => { names[c.id] = c.name; });
  }
  return rows.map(r => ({ ...r, client_name: names[r.client_id] || null }));
}

async function applyMatch(supabaseAdmin, depositId, splits, { creditClientId = null, actorId = null, actorLabel = null } = {}) {
  const clean = (splits || []).map(s => ({ invoice_id: s.invoice_id, amount: dollars(cents(s.amount)) })).filter(s => s.invoice_id && s.amount > 0);
  const { data, error } = await supabaseAdmin.rpc('deposit_allocate', { p_deposit: depositId, p_splits: clean, p_credit_client: creditClientId, p_actor: actorId });
  if (error) return { ok: false, error: error.message };
  const { data: dep } = await supabaseAdmin.from('bank_deposits').select('payer_name, received_on').eq('id', depositId).maybeSingle();
  const from = dep?.payer_name ? `from ${dep.payer_name}` : 'by bank transfer';
  const paid = [], partPaid = [];
  for (const p of data.payments || []) {
    if (p.just_paid) {
      paid.push(p.invoice_number);
      await afterInvoicePaid(supabaseAdmin, p.invoice_id, { actorId, actorLabel, detail: `Paid by bank transfer (${moneyText(p.amount)} ${from})`, pdfWaitMs: 1500 });
    } else {
      partPaid.push(p.invoice_number);
      await afterPartPayment(supabaseAdmin, p.invoice_id, { amount: p.amount, owing: p.owing, actorId, actorLabel, from });
    }
  }
  // Xero last and never in the way: what it refuses shows on the deposit with Post again
  await postDepositToXero(supabaseAdmin, depositId);
  return { ok: true, paid, partPaid, remaining: Number(data.remaining) || 0 };
}

module.exports = { suggestMatch, openInvoices, applyMatch };
