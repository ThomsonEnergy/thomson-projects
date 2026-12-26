// POST /.netlify/functions/bill-variations
// Body: { projectId, items: [{ id, total? }] }
// Pricing roles only. Prices each chosen do-and-charge variation onto its own
// stage (cost centre, created when the variation was logged - it is what the team
// clocks time to): the clocked hours (a split entry's share included, the unpaid
// break taken off, see _shared/variation-lines.js), the logged hours, Stock
// materials and prebuild items become that stage's line items and its quoted amount. Returns the claim to
// put on an invoice for it. Because it is a stage, the invoice, the client's
// invoice page, balance due and the Xero push all work for a variation exactly as
// they do for any quoted stage. The markup and any changed rate or cost are the ones saved on the
// Variations tab's worksheet (job_variation_pricing, item 192): a markup or rate sent by the browser
// is ignored. total is what the invoice panel showed for it: only ever a check, so an invoice is never
// made for a figure the person did not see (someone changed the worksheet since the panel opened: 409,
// nothing priced, the panel reads the prices again). A variation that comes to less than $0 is a credit (item 136): its
// stage is priced below zero and no claim comes back for it, because create-invoice.js takes every
// waiting credit off the invoice by itself. The stage never appears on the client's quote
// (only approved fixed-price variations do).
//
// Safe to repeat: a variation already priced (an earlier attempt priced it but the
// invoice didn't get created) returns what is left to claim on its stage instead of
// pricing it again. The variation itself is only marked billed by create-invoice.js,
// once the invoice exists.

const { requirePricingRole } = require('./_shared/require-pricing-role');
const { loadVariationLines, computeTotals, r2 } = require('./_shared/variation-lines');
const { discountRows } = require('./_shared/variation-discount');
const { checkCreditFits } = require('./_shared/credit-room');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requirePricingRole(event);
  if (!auth) return { statusCode: 403, body: JSON.stringify({ error: 'Not authorized' }) };
  const { supabaseAdmin, user } = auth;

  try {
    const { projectId, items } = JSON.parse(event.body || '{}');
    if (!projectId || !Array.isArray(items) || !items.length) {
      return { statusCode: 400, body: JSON.stringify({ error: 'projectId and at least one variation are required' }) };
    }

    const ids = items.map(i => i.id);
    const { variations } = await loadVariationLines(supabaseAdmin, projectId, { ids });
    const byId = Object.fromEntries(variations.map(v => [v.id, v]));

    const totalOf = (item) => { const v = byId[item.id]; return v && !v.priced ? computeTotals(v.lines, v.overrides, v.markup).total : 0; };
    const moved = items.map((item) => ({ v: byId[item.id], shown: Number(item.total), now: totalOf(item) }))
      .find(x => x.v && !x.v.priced && Number.isFinite(x.shown) && Math.abs(x.shown - x.now) > 0.005);
    if (moved) {
      return { statusCode: 409, body: JSON.stringify({ ok: false, changed: true, error: `"${moved.v.description}" has changed on the Variations tab since this panel opened: it was $${moved.shown.toFixed(2)}, it is now $${moved.now.toFixed(2)}. Nothing was invoiced. Check the new figure, then create the invoice.` }) };
    }
    // charges before credits, so a credit is checked against a job that already carries this invoice's work
    const inOrder = items.slice().sort((a, b) => totalOf(b) - totalOf(a));

    const claims = [];
    for (const item of inOrder) {
      const v = byId[item.id];
      if (!v) throw new Error('A selected variation was not found, is not a do-and-charge variation, or has already been billed.');

      // Already priced by an earlier attempt: hand back what is left to claim.
      if (v.priced) {
        const { data: centre } = await supabaseAdmin.from('cost_centres').select('id, quoted_amount, estimated_labour_cost, invoiced_amount').eq('id', v.costCentreId).single();
        const remaining = r2((Number(centre.quoted_amount) || 0) - (Number(centre.invoiced_amount) || 0));
        if (remaining > 0.004) {
          // untouched: its own labour figure (materials may be below 0 when it carries a credit line); part invoiced: labour first
          const labour = Number(centre.invoiced_amount) ? Math.min(r2(Number(centre.estimated_labour_cost) || 0), remaining) : r2(Number(centre.estimated_labour_cost) || 0);
          claims.push({ variationId: v.id, costCentreId: centre.id, labourAmount: labour, materialAmount: r2(remaining - labour), claimPercent: 100 });
        }
        continue;
      }

      const markup = v.markup;
      const totals = computeTotals(v.lines, v.overrides, markup);
      if (totals.missing.length) {
        throw new Error(`"${v.description}": set a price for ${totals.missing.map(l => l.description).join(', ')} on the Variations tab first.`);
      }
      if (totals.total === 0) {
        throw new Error(`"${v.description}" has nothing to bill yet - clock time to it or add hours / materials first (or mark it No charge).`);
      }
      await checkCreditFits(supabaseAdmin, projectId, totals.total, { exceptCentreId: v.costCentreId });

      // Its stage normally exists already; make one if an older entry somehow has none.
      let centreId = v.costCentreId;
      if (!centreId) {
        const { data: last } = await supabaseAdmin.from('cost_centres').select('sort_order').eq('project_id', projectId).order('sort_order', { ascending: false }).limit(1);
        const nextSort = ((last || [])[0]?.sort_order ?? -1) + 1;
        const { data: created, error: ccErr } = await supabaseAdmin.from('cost_centres').insert({
          project_id: projectId, name: `Variation ${v.number || ''}: ${v.description}`.slice(0, 90), sort_order: nextSort,
          description: `Out-of-scope work logged ${v.workDate}`, variation_entry_id: v.id,
        }).select('id').single();
        if (ccErr) throw ccErr;
        centreId = created.id;
        await supabaseAdmin.from('job_variation_entries').update({ cost_centre_id: centreId }).eq('id', v.id);
      }

      const { error: ccUpErr } = await supabaseAdmin.from('cost_centres').update({
        estimated_labour_cost: totals.labour,
        estimated_material_cost: totals.materialCost,
        markup_percent: markup,
        quoted_amount: totals.total,
      }).eq('id', centreId);
      if (ccUpErr) throw ccUpErr;

      await supabaseAdmin.from('cost_centre_line_items').delete().eq('cost_centre_id', centreId);
      const ordered = [...v.lines.filter(l => l.itemType === 'labour'), ...v.lines.filter(l => l.itemType !== 'labour')];
      const o = v.overrides;
      const lineRows = [
        ...ordered.filter(l => l.itemType !== 'discount').map((l) => {
          const unit = o[l.key] != null && o[l.key] !== '' ? Number(o[l.key]) : l.unitCost;
          return { description: l.description, item_type: l.itemType, quantity: l.quantity, unit_cost: unit };
        }),
        ...totals.discounts.flatMap(d => discountRows(d, markup)),
      ].map((r, i) => ({ cost_centre_id: centreId, ...r, sort_order: i }));
      const { error: liErr } = await supabaseAdmin.from('cost_centre_line_items').insert(lineRows);
      if (liErr) throw liErr;

      // Stock materials were already taken out of the warehouse when they were added
      // to the variation - record the real cost against the job now, as for any
      // other material drawn from stock.
      const usageRows = v.lines.filter(l => l.source === 'material' && l.materialId && l.quantity > 0).map(l => ({
        project_id: projectId, cost_centre_id: centreId, material_id: l.materialId,
        quantity: l.quantity, unit_cost: l.unitCost ?? 0, source: 'from_stock', created_by: user.id,
      }));
      if (usageRows.length) await supabaseAdmin.from('job_material_usage').insert(usageRows);

      // a credit has no claim of its own: create-invoice.js takes it off the invoice
      if (totals.total > 0) claims.push({ variationId: v.id, costCentreId: centreId, labourAmount: totals.labour, materialAmount: totals.material, claimPercent: 100 });
    }

    return { statusCode: 200, body: JSON.stringify({ ok: true, claims }) };
  } catch (err) {
    console.error('bill-variations error:', err.message);
    return { statusCode: 500, body: JSON.stringify({ ok: false, error: err.message }) };
  }
};
