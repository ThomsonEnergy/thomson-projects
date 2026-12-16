// Reads the money that has landed in the Airwallex account (backlog item 1). Read only: two GET
// calls, nothing here can move money. Used by read-deposits-background.js.
//
//   readDeposits({ days }) -> [{ airwallex_id, kind, amount, fee, received_on, payer_name, reference,
//                                own_money, other_items, items, raw }]
//     kind 'transfer': one bank transfer into the account (GET /api/v1/deposits, status SETTLED).
//       own_money is true for a top up from our own linked bank account (a direct debit deposit).
//     kind 'card': one day's card settlement, the batch Airwallex pays into the account after its fees
//       (GET /api/v1/financial_transactions, status SETTLED, grouped by batch_id). amount is what
//       landed (the net), fee what Airwallex kept, items the customer payments in it [{ amount }],
//       other_items true when the batch holds anything that is not a customer payment (a refund, a dispute).
//
// Field names are as Airwallex documents them (amount, net, fee, batch_id, source_type,
// transaction_type, settled_at; payer.name, reference). raw keeps what Airwallex sent, so a field
// that turns out to be named differently can be seen in bank_deposits.raw and fixed here.

const { airwallexRequest } = require('./airwallex-client');

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sydneyDay = (iso) => new Date(iso || Date.now()).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });

async function listAll(path, params) {
  const items = [];
  for (let page = 0; page < 20; page += 1) {
    const query = new URLSearchParams({ ...params, page_num: String(page), page_size: '100' }).toString();
    const result = await airwallexRequest(`${path}?${query}`);
    items.push(...(result.items || []));
    if (!result.has_more) break;
  }
  return items;
}

function transferFrom(d) {
  if (String(d.status || '').toUpperCase() !== 'SETTLED' || String(d.currency || 'AUD').toUpperCase() !== 'AUD') return null;
  const amount = r2(d.amount);
  if (!d.id || amount <= 0) return null;
  const payer = d.payer || {};
  return {
    airwallex_id: String(d.id), kind: 'transfer', amount, fee: 0,
    received_on: sydneyDay(d.settled_at || d.created_at),
    payer_name: String(payer.name || payer.business_name || payer.bank_account?.account_name || '').trim().slice(0, 200) || null,
    reference: String(d.reference || d.remitter_reference || d.statement_ref || '').trim().slice(0, 200) || null,
    own_money: !!d.funding_source_id || /DIRECT_DEBIT/i.test(String(d.type || d.deposit_type || '')),
    other_items: false, items: [], raw: d,
  };
}

function cardSettlements(transactions) {
  const batches = new Map();
  for (const t of transactions) {
    if (!t.batch_id || String(t.status || '').toUpperCase() !== 'SETTLED' || String(t.currency || 'AUD').toUpperCase() !== 'AUD') continue;
    if (!batches.has(t.batch_id)) batches.set(t.batch_id, []);
    batches.get(t.batch_id).push(t);
  }
  const out = [];
  for (const [batchId, list] of batches) {
    const isPayment = (t) => /PAYMENT/i.test(String(t.transaction_type || '')) && !/REFUND|DISPUTE|CHARGEBACK/i.test(`${t.transaction_type} ${t.source_type}`) && Number(t.amount) > 0;
    const net = r2(list.reduce((sum, t) => sum + Number(t.net != null ? t.net : t.amount), 0));
    const gross = r2(list.reduce((sum, t) => sum + (isPayment(t) ? Number(t.amount) : Number(t.net != null ? t.net : t.amount)), 0));
    if (net <= 0) continue;
    const settled = list.map(t => t.settled_at).filter(Boolean).sort().pop();
    out.push({
      airwallex_id: String(batchId), kind: 'card', amount: net, fee: Math.max(0, r2(gross - net)),
      received_on: sydneyDay(settled || list[0].created_at), payer_name: null, reference: `Daily settlement ${batchId}`,
      own_money: false, other_items: list.some(t => !isPayment(t)),
      items: list.filter(isPayment).map(t => ({ amount: r2(t.amount), source_id: t.source_id || null })),
      raw: { batch_id: batchId, transactions: list },
    });
  }
  return out;
}

async function readDeposits({ days = 7 } = {}) {
  const from = new Date(Date.now() - days * 86400000).toISOString();
  const [deposits, transactions] = await Promise.all([
    listAll('deposits', { from_created_at: from }),
    listAll('financial_transactions', { from_created_at: from, status: 'SETTLED' }),
  ]);
  return [...deposits.map(transferFrom).filter(Boolean), ...cardSettlements(transactions)];
}

module.exports = { readDeposits, transferFrom, cardSettlements };
