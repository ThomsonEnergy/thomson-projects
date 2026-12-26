// A fixed-price variation's lines (job_variation_entries.fixed_lines), priced the way a quote stage
// is (backlog item 43, 4 Nov 2026):
//   labour     hours x the rate tier's sell rate (the Schedule of Rates), or a typed rate when no
//              tier is picked (a prebuild's labour component carries its own rate)
//   materials  quantity x cost price x (1 + the variation's markup)
//   discount   dollars, or a percent of the lines above it, never marked up (item 136)
// A quantity below zero is a credit line, priced the same way as the charge it takes back.
// Priced here, on the server, from the tier's current rate at the job's charge rate level (factor,
// _shared/rate-cards.js), so the browser cannot send its own figure.
// Lines saved before 4 Nov 2026 have only { description, item_type, amount }: the amount is the sell
// price, quantity 1, markup 0. A prebuild's components share a prebuild_group_id and carry the
// prebuild's client description, which the client's document shows as one line. A line may carry an
// office only note (item 192).

const { rateAt } = require('./rate-cards');
const { splitDiscount, discountRows, r2 } = require('./variation-discount');

// A line's note (item 192): office only. It stays on the saved line and nowhere else: the client's page
// and PDF read the lines through get_variation_by_token, which takes it off, and the stage rows below
// never carry it.
const noteOf = (l) => { const note = String(l.note || '').trim().slice(0, 300); return note ? { note } : {}; };

async function priceFixedLines(supabaseAdmin, rawLines, markupPercent, factor = 1) {
  const markup = r2(markupPercent);
  const { data: tiers, error } = await supabaseAdmin.from('billable_rate_tiers').select('id, name, sell_rate');
  if (error) throw error;
  const tierById = Object.fromEntries((tiers || []).map(t => [t.id, t]));
  const raw = Array.isArray(rawLines) ? rawLines : [];
  const lines = raw.filter(l => l.item_type !== 'discount').map((l) => {
    const item_type = l.item_type === 'labour' ? 'labour' : 'material';
    const quantity = r2(l.quantity);
    const tier = item_type === 'labour' && l.rate_tier_id ? tierById[l.rate_tier_id] : null;
    const unit_cost = tier ? rateAt(tier.sell_rate, factor) : Math.abs(r2(l.unit_cost)); // a credit is a minus quantity, never a minus price
    const description = String(l.description || '').trim().slice(0, 300) || (tier ? tier.name : '');
    const amount = item_type === 'labour' ? r2(quantity * unit_cost) : r2(quantity * unit_cost * (1 + markup / 100));
    return {
      description, item_type, quantity, unit_cost, amount,
      rate_tier_id: tier ? tier.id : null,
      markup_percent: item_type === 'material' ? markup : 0,
      prebuild_group_id: l.prebuild_group_id ? String(l.prebuild_group_id).slice(0, 40) : null,
      prebuild_client_description: l.prebuild_client_description ? String(l.prebuild_client_description).trim().slice(0, 200) : null,
      ...noteOf(l),
    };
  }).filter(l => l.description && l.quantity !== 0 && l.amount !== 0);

  // Discounts come off what the lines above add up to, split between labour and materials in the
  // same proportion, so each sales account in Xero carries its share.
  const labourSub = r2(lines.filter(l => l.item_type === 'labour').reduce((s, l) => s + l.amount, 0));
  const materialSub = r2(lines.filter(l => l.item_type !== 'labour').reduce((s, l) => s + l.amount, 0));
  raw.filter(l => l.item_type === 'discount').forEach((l) => {
    const d = splitDiscount({ percent: l.discount_percent, dollars: l.amount, labourSub, materialSub });
    if (!d) return;
    lines.push({
      description: String(l.description || '').trim().slice(0, 300) || (d.percent ? `Discount ${d.percent}%` : 'Discount'),
      item_type: 'discount', quantity: 1, unit_cost: d.amount, amount: d.amount,
      discount_percent: d.percent, labour_amount: d.labour, material_amount: d.material,
      rate_tier_id: null, prebuild_group_id: null, prebuild_client_description: null,
      ...noteOf(l),
    });
  });
  return lines;
}

// What the approved variation's stage carries: the lines as line items with the quantity and unit
// cost they were priced at (so the job's Edit stages and costing read like a quoted stage), and the
// stage figures: labour sell, materials at cost, the markup, and the total the client agreed to.
// A discount becomes a labour row and a materials row (its two shares), the materials one taken
// back to cost so cost x markup still gives the stage's price.
function stageFromFixedLines(lines) {
  const list = Array.isArray(lines) ? lines : [];
  const priced = list.find(l => l.item_type === 'material' && l.markup_percent != null);
  const markup = priced ? r2(priced.markup_percent) : 0;
  const rows = list.flatMap((l) => (l.item_type === 'discount'
    ? discountRows({ description: l.description, labour: l.labour_amount, material: l.material_amount }, markup)
    : [{
      description: l.description, item_type: l.item_type === 'labour' ? 'labour' : 'material',
      quantity: l.quantity != null ? Number(l.quantity) || 1 : 1,
      unit_cost: l.unit_cost != null ? Number(l.unit_cost) || 0 : Number(l.amount) || 0,
      rate_tier_id: l.rate_tier_id || null,
      prebuild_group_id: l.prebuild_group_id || null,
      prebuild_client_description: l.prebuild_client_description || null,
    }])).map((r, i) => ({ ...r, sort_order: i }));
  const sumOf = (pick) => r2(list.reduce((s, l) => s + (Number(pick(l)) || 0), 0));
  const labour = sumOf(l => (l.item_type === 'discount' ? l.labour_amount : l.item_type === 'labour' ? l.amount : 0));
  const material = sumOf(l => (l.item_type === 'discount' ? l.material_amount : l.item_type === 'labour' ? 0 : l.amount));
  const materialCost = r2(rows.filter(r => r.item_type === 'material').reduce((s, r) => s + r.quantity * r.unit_cost, 0));
  return { rows, labour, material, materialCost, markup, total: r2(labour + material) };
}

module.exports = { priceFixedLines, stageFromFixedLines, noteOf, r2 };
