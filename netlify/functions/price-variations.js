// POST /.netlify/functions/price-variations
// Body: { projectId, variationId? }
// Pricing roles only. What each logged variation that is still "to bill" is
// worth right now (labour at each person's sell rate, Stock materials at cost
// plus the stage markup, prebuilds at their own price), so the invoice panel
// and the Variations tab's worksheet (variationId: that one alone, item 192) can
// show it before anything is created. Nothing is written here - see
// bill-variations.js for that. A variation that has already been turned into a
// stage (but whose invoice didn't get made) isn't listed: it already shows
// up as a normal stage with a balance to claim. Only do-and-charge variations
// are priced here; a fixed-price one is already a stage once the client signs it.
// Each line carries its key (staff:<id>, mat:<row id>, pb:<row id>:<component id>, disc:<row id>,
// legacy), and totals name the lines with no price yet (missing) and each discount's shares.

const { requirePricingRole } = require('./_shared/require-pricing-role');
const { loadVariationLines, computeTotals } = require('./_shared/variation-lines');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requirePricingRole(event);
  if (!auth) return { statusCode: 403, body: JSON.stringify({ error: 'Not authorized' }) };
  const { supabaseAdmin } = auth;

  try {
    const { projectId, variationId } = JSON.parse(event.body || '{}');
    if (!projectId) return { statusCode: 400, body: JSON.stringify({ error: 'projectId is required' }) };

    const { defaultMarkup, variations } = await loadVariationLines(supabaseAdmin, projectId, variationId ? { ids: [variationId] } : {});
    const out = variations
      .filter(v => !v.priced)
      .map((v) => {
        const markup = defaultMarkup;
        const t = computeTotals(v.lines, {}, markup);
        return {
          id: v.id, description: v.description, workDate: v.workDate, estimate: v.estimate, signedBy: v.signedBy, markup,
          lines: v.lines.map(l => ({ key: l.key, itemType: l.itemType, source: l.source, description: l.description, quantity: l.quantity, unitCost: l.unitCost, baseCost: l.unitCost, percent: l.percent ?? null })),
          totals: { labour: t.labour, material: t.material, materialCost: t.materialCost, total: t.total, missing: t.missing.map(l => l.key), discounts: t.discounts },
        };
      });

    return { statusCode: 200, body: JSON.stringify({ ok: true, defaultMarkup, variations: out }) };
  } catch (err) {
    console.error('price-variations error:', err.message);
    return { statusCode: 500, body: JSON.stringify({ ok: false, error: err.message }) };
  }
};
