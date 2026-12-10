// A discount on a variation (item 136): dollars ex GST, or a percent of what the variation's other
// lines add up to. Never marked up. One place for the sum, used by a fixed-price variation
// (_shared/fixed-variation-lines.js) and a do-and-charge one (_shared/variation-lines.js), so both
// take a discount off the same way. Writes nothing.

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// labourSub / materialSub: the sell totals of the other lines. Returns the discount as minus amounts:
// { percent, amount, labour, material }, labour + material = amount, or null when there is nothing to
// take off (no figure, or a percent of a total that is not above $0).
function splitDiscount({ percent, dollars, labourSub, materialSub }) {
  const sub = r2(labourSub + materialSub);
  const pct = Math.min(100, Math.abs(Number(percent) || 0));
  const off = pct ? (sub > 0 ? r2(sub * pct / 100) : 0) : Math.abs(r2(dollars));
  if (!(off > 0)) return null;
  // its share of labour: in proportion when there is a total to share across, else all on materials
  const share = sub > 0 ? Math.max(0, Math.min(1, labourSub / sub)) : 0;
  const labour = -r2(off * share) || 0; // never -0
  return { percent: pct || null, amount: -off, labour, material: r2(-off - labour) };
}

// The stage line items a discount becomes: a labour row and a materials row, each quantity 1. The
// materials row is taken back to cost (4 decimals), so cost x (1 + markup) gives its share again.
function discountRows({ description, labour, material }, markupPercent) {
  const rows = [];
  if (r2(labour) !== 0) rows.push({ description, item_type: 'labour', quantity: 1, unit_cost: r2(labour) });
  if (r2(material) !== 0) rows.push({ description, item_type: 'material', quantity: 1, unit_cost: Math.round((Number(material) / (1 + (Number(markupPercent) || 0) / 100)) * 10000) / 10000 });
  return rows;
}

module.exports = { splitDiscount, discountRows, r2 };
