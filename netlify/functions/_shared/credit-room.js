// A variation that comes out below $0 is a credit (item 136). It comes off an invoice, so it can only
// be as big as what the job still has to invoice: past that it would need a credit note. One place
// for that sum, used when a credit variation is saved or approved (create-variation.js,
// _shared/approve-variation.js), priced (bill-variations.js) and invoiced (create-invoice.js: which
// waiting credits an invoice takes, takeWaitingCredits).
// Reads cost_centres, writes nothing.

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const moneyText = (n) => `${Number(n) < 0 ? '-' : ''}$${Math.abs(Number(n) || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// What is left on one stage, ex GST: above 0 still to invoice, below 0 a credit still to come off.
function stageLeft(centre) {
  const quoted = Number(centre?.quoted_amount) || 0;
  const left = r2(quoted - (Number(centre?.invoiced_amount) || 0));
  if (quoted > 0) return Math.max(0, left);
  if (quoted < 0) return centre.variation_entry_id ? Math.min(0, left) : 0; // only a variation's stage is a credit that takes itself off
  return 0; // a stage with no price (billed on actuals) has nothing quoted left
}

// What the job has left to invoice with every waiting credit already taken off.
async function jobLeftToInvoice(supabaseAdmin, projectId, { exceptCentreId = null } = {}) {
  const { data, error } = await supabaseAdmin.from('cost_centres').select('id, quoted_amount, invoiced_amount, variation_entry_id').eq('project_id', projectId);
  if (error) throw error;
  return r2((data || []).filter(c => c.id !== exceptCentreId).reduce((s, c) => s + stageLeft(c), 0));
}

// Throws (statusCode 400) when a credit of this size (a minus figure) cannot come off an invoice.
async function checkCreditFits(supabaseAdmin, projectId, credit, opts) {
  if (!(credit < 0)) return;
  const left = await jobLeftToInvoice(supabaseAdmin, projectId, opts);
  if (r2(left + credit) > 0) return;
  const e = new Error(`This comes to a credit of ${moneyText(-credit)} ex GST, and the job has ${moneyText(left)} left to invoice. A credit comes off the next invoice, so it has to be less than what is left. For more than that, raise a credit note on the invoice already sent.`);
  e.statusCode = 400;
  throw e;
}

// Which waiting credits an invoice takes (create-invoice.js). centres: the job's stages; claimRows: the
// claims already on the invoice ({ cost_centre_id, labour_amount, material_amount }); certificatesIncGst:
// its STC and BSTC credits. A credit stage comes off whole, in stage order, while the invoice stays
// above $0 and above its certificate credits. Returns { rows: the claim rows to add, entryIds: the
// variations they belong to, stillWaiting: credit left for a later invoice (0 or below), leftAfter:
// what the quoted stages still have to invoice once this invoice exists }.
function takeWaitingCredits({ centres, claimRows, certificatesIncGst = 0 }) {
  const list = centres || [];
  const onInvoice = (id) => claimRows.find(c => c.cost_centre_id === id);
  let work = r2(claimRows.reduce((s, c) => s + c.labour_amount + c.material_amount, 0));
  const rows = [], entryIds = [];
  let stillWaiting = 0;
  list.filter(cc => stageLeft(cc) < -0.004 && !onInvoice(cc.id)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).forEach((cc) => {
    const credit = stageLeft(cc);
    const after = r2(work + credit);
    if (!(after > 0) || certificatesIncGst > r2(after * 1.1) + 0.01) { stillWaiting = r2(stillWaiting + credit); return; }
    // its own labour and materials shares (either may be above zero on a credit that also carries work)
    const labour = r2((Number(cc.estimated_labour_cost) || 0) * (credit / Number(cc.quoted_amount)));
    rows.push({ cost_centre_id: cc.id, labour_amount: labour, material_amount: r2(credit - labour), stc_amount: 0, bstc_amount: 0, claim_percent: 100, description: null, _items: [] });
    entryIds.push(cc.variation_entry_id);
    work = after;
  });
  const leftAfter = r2(list.filter(cc => Number(cc.quoted_amount) > 0).reduce((s, cc) => {
    const c = onInvoice(cc.id);
    return s + Math.max(0, stageLeft(cc) - (c ? c.labour_amount + c.material_amount : 0));
  }, 0));
  return { rows, entryIds, stillWaiting, leftAfter };
}

module.exports = { checkCreditFits, takeWaitingCredits, moneyText };
