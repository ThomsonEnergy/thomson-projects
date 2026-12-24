// POST /api/create-invoice
// Body: { projectId, claims: [{ costCentreId, labourAmount, materialAmount, stcAmount, claimPercent, items? }],
//         variationEntryIds? (logged variations being billed on this invoice), notes? (item 59: the
//         "Work completed" note, written from the site notes by generate-invoice-notes.js and edited) }
// items (do-and-charge invoice builder): Stock materials, prebuilds and labour
// lines (item 41: hours x $/hr per clocked shift, naming the shifts billed)
// added straight onto this invoice under that cost centre -
// [{ kind: 'material' | 'prebuild' | 'labour', materialId?, prebuildId?, quantity, unitPrice?, description?,
//    staffId?, rateTierId?, timeEntryIds? }].
// Priced by _shared/invoice-items.js (a job under a commercial agreement, item 48, gets one more
// labour line per claim, the agreement's percent off that claim's labour, and the invoice records
// what it was made from in invoices.commercial_agreement) and added on top of the claim's
// labour/material amounts; each is recorded in invoice_line_items, and a
// Stock material is taken out of the warehouse and costed to the job
// (job_material_usage), same as any other draw from Stock. A shift already
// on an invoice is refused. Nothing is priced or moved until the request
// is otherwise valid.
// One invoice, one row per cost centre included (a single-stage claim is
// just claims.length === 1) - either a % of that stage's quote (the
// normal claim panel) or, for a no-quote job (proposal_template
// 'direct_job'), whatever's actually accrued (see
// get-invoiceable-actuals.js / openInvoiceActualCostsPanel). Standalone
// invoices with no job behind them at all have been removed - every
// invoice now comes from an actual job, even a quote-free one, since
// dashboard.html's "+ New job (no quote)" makes starting one trivial.
// Invoice numbers are always auto-assigned server-side, never accepted
// from the caller. Pricing roles only.

const crypto = require('crypto');
const { requirePricingRole } = require('./_shared/require-pricing-role');
const { computeDueDate } = require('./_shared/compute-due-date');
const { priceInvoiceItems, commercialAgreementRow, adjustWarehouseStockAdmin, r2 } = require('./_shared/invoice-items');
const { rateCardFor } = require('./_shared/rate-cards');
const { logInvoiceEvent } = require('./_shared/invoice-events');
const { creditNewInvoice } = require('./_shared/lead-rewards');
const { setServicePrices } = require('./_shared/service-invoice-prices');
const { takeWaitingCredits, moneyText } = require('./_shared/credit-room');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const auth = await requirePricingRole(event);
  if (!auth) {
    return { statusCode: 403, body: JSON.stringify({ error: 'Not authorized' }) };
  }
  const { supabaseAdmin, user, role } = auth;

  const undo = { supabaseAdmin: null, invoiceId: null, usageIds: [], stock: [], added: [] };
  try {
    const { projectId, claims, sentAt, dueDate: overrideDueDate, billToClientId, variationEntryIds, billable, notBillable, notes, showLines } = JSON.parse(event.body || '{}');

    if (!projectId || !Array.isArray(claims) || !claims.length) {
      return { statusCode: 400, body: JSON.stringify({ error: 'projectId and at least one claim are required' }) };
    }

    const { data: allCentres } = await supabaseAdmin.from('cost_centres').select('id, name, sort_order, quoted_amount, invoiced_amount, estimated_labour_cost, estimated_material_cost, markup_percent, bill_group, variation_entry_id').eq('project_id', projectId);
    if (claims.some(c => c.costCentreId && !(allCentres || []).some(cc => cc.id === c.costCentreId))) {
      return { statusCode: 400, body: JSON.stringify({ error: 'A cost centre on this invoice does not belong to this job.' }) };
    }

    // Items are priced here (server side, from Stock / the prebuild library)
    // and added on top of whatever labour / materials the claim carries.
    // Labour tiers at the job's surcharge level (item 46); a commercial agreement (item 48) is not in
    // the $/hr: it is one minus line per claim on the labour lines, worked out here, never sent by the panel.
    // A price list job (item 109): its sheet's lines go on at the price list price; only Admin and
    // Finance can type another (item 213, _shared/service-invoice-prices.js).
    const servicePrices = await setServicePrices(supabaseAdmin, projectId, claims, { role, stageName: (id) => (allCentres || []).find(cc => cc.id === id)?.name || '' });
    if (servicePrices.error) return { statusCode: 400, body: JSON.stringify({ error: servicePrices.error }) };
    const rateCard = await rateCardFor(supabaseAdmin, projectId);
    let agreementTotal = 0;
    const pricedClaims = await Promise.all(claims.map(async (c) => {
      const centre = (allCentres || []).find(cc => cc.id === c.costCentreId);
      const priced = await priceInvoiceItems(supabaseAdmin, c.items, centre?.markup_percent ?? 45, rateCard.labourFactor);
      const agreement = commercialAgreementRow(priced.labour, rateCard, priced.rows.length);
      if (agreement) {
        priced.rows.push(agreement);
        priced.labour = r2(priced.labour + agreement.labour_amount);
        agreementTotal = r2(agreementTotal - agreement.labour_amount);
      }
      return { c, priced };
    }));
    // Labour lines (item 41) name the clocked shifts they bill: each must be on this job
    // and not already on an invoice, so a shift can never be billed twice.
    const billedEntryIds = [...new Set(pricedClaims.flatMap(({ priced }) => priced.rows.flatMap(r => r.time_entry_ids || [])))];
    if (billedEntryIds.length) {
      const [{ data: ownEntries }, { data: alreadyBilled }] = await Promise.all([
        supabaseAdmin.from('time_entries').select('id').eq('project_id', projectId).in('id', billedEntryIds),
        supabaseAdmin.from('invoice_line_items').select('id, invoices!inner(project_id)').eq('invoices.project_id', projectId).overlaps('time_entry_ids', billedEntryIds).limit(1),
      ]);
      if ((ownEntries || []).length !== billedEntryIds.length) {
        return { statusCode: 400, body: JSON.stringify({ error: 'A shift on this invoice is not on this job.' }) };
      }
      if ((alreadyBilled || []).length) {
        return { statusCode: 400, body: JSON.stringify({ error: 'A shift on this invoice has already been billed. Close the panel and open it again.' }) };
      }
    }
    // Materials billed from what is already costed to the job (item 41): same checks.
    const billedUsageIds = [...new Set(pricedClaims.flatMap(({ priced }) => priced.rows.map(r => r.job_material_usage_id).filter(Boolean)))];
    if (billedUsageIds.length) {
      const [{ data: ownUsage }, { data: usageBilled }] = await Promise.all([
        supabaseAdmin.from('job_material_usage').select('id').eq('project_id', projectId).in('id', billedUsageIds),
        supabaseAdmin.from('invoice_line_items').select('id').in('job_material_usage_id', billedUsageIds).limit(1),
      ]);
      if ((ownUsage || []).length !== billedUsageIds.length) {
        return { statusCode: 400, body: JSON.stringify({ error: 'A material on this invoice is not costed to this job.' }) };
      }
      if ((usageBilled || []).length) {
        return { statusCode: 400, body: JSON.stringify({ error: 'A material on this invoice has already been billed. Close the panel and open it again.' }) };
      }
    }
    const claimRows = pricedClaims
      .map(({ c, priced }) => ({
        cost_centre_id: c.costCentreId,
        labour_amount: r2((Number(c.labourAmount) || 0) + priced.labour),
        material_amount: r2((Number(c.materialAmount) || 0) + priced.material),
        stc_amount: Number(c.stcAmount) || 0,
        bstc_amount: Number(c.bstcAmount) || 0, // battery credit, kept apart from the solar one
        claim_percent: c.claimPercent != null ? Number(c.claimPercent) : null,
        description: String(c.description || '').trim().slice(0, 1000) || null, // what the client's invoice says this stage's claim is for (item 124)
        _items: priced.rows,
      }))
      .filter(c => c.cost_centre_id && (c.labour_amount + c.material_amount + c.stc_amount + c.bstc_amount) > 0);
    if (!claimRows.length) {
      return { statusCode: 400, body: JSON.stringify({ error: 'At least one cost centre needs a non-zero claim amount' }) };
    }
    // Server-side limits (the panel limits them too): no claim below zero, and a quoted stage can't
    // be claimed past what is left of it (a cent of rounding allowed). Bug review M9. One part of a
    // claim may be below zero only on a stage that carries a credit line or a discount (item 136):
    // its labour or its materials are themselves below zero.
    const partBelowZeroOk = (c) => {
      const centre = (allCentres || []).find(cc => cc.id === c.cost_centre_id);
      return (c.labour_amount >= 0 || Number(centre?.estimated_labour_cost) < 0) && (c.material_amount >= 0 || Number(centre?.estimated_material_cost) < 0);
    };
    // A stage priced below zero is a credit: it is never claimed from the panel, it is taken off below.
    const onCreditStage = (c) => Number((allCentres || []).find(cc => cc.id === c.cost_centre_id)?.quoted_amount) < 0;
    if (claimRows.some(c => r2(c.labour_amount + c.material_amount) < 0 || c.stc_amount < 0 || c.bstc_amount < 0 || !partBelowZeroOk(c) || onCreditStage(c))) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Claim amounts can not be negative.' }) };
    }
    // Stock / prebuild items added on the invoice are extra on top, so only the typed claim is limited.
    // Estimates and time-and-materials jobs bill actuals, which can run past the estimate: not limited.
    const { data: jobForCap } = await supabaseAdmin.from('projects').select('proposal_template, stc_total, bstc_total, client_id').eq('id', projectId).maybeSingle();
    const capped = !['quick_estimate', 'direct_job'].includes(jobForCap?.proposal_template);
    for (const { c } of (capped ? pricedClaims : [])) {
      const centre = (allCentres || []).find(cc => cc.id === c.costCentreId);
      const quoted = Number(centre?.quoted_amount) || 0;
      if (centre && quoted > 0) {
        const left = r2(quoted - (Number(centre.invoiced_amount) || 0));
        if (r2((Number(c.labourAmount) || 0) + (Number(c.materialAmount) || 0)) > left + 0.01) {
          return { statusCode: 400, body: JSON.stringify({ error: `${centre.name}: only $${left.toFixed(2)} is left to claim on this stage.` }) };
        }
      }
    }

    const totalStc = claimRows.reduce((s, c) => s + c.stc_amount, 0);
    const totalBstc = claimRows.reduce((s, c) => s + c.bstc_amount, 0);
    // the work carries GST for everyone, a certificate credit carries it for a company client only.
    const creditClientId = billToClientId || jobForCap?.client_id || null;
    const { data: creditClient } = creditClientId
      ? await supabaseAdmin.from('clients').select('client_type').eq('id', creditClientId).maybeSingle()
      : { data: null };
    const creditIncGst = (n) => (creditClient?.client_type === 'company' ? r2(n * 1.1) : r2(n));
    const certificatesIncGst = r2(creditIncGst(totalStc) + creditIncGst(totalBstc));

    // Credit variations (item 136): a stage priced below $0 comes off, whole, the first invoice big
    // enough to hold it. Nobody ticks it: every waiting credit that still leaves this invoice above $0
    // (and above its certificate credits) is added here, in stage order (_shared/credit-room.js).
    const credits = takeWaitingCredits({ centres: allCentres, claimRows, certificatesIncGst });
    claimRows.push(...credits.rows);
    // A credit left waiting must still fit on a later invoice: this one may not use up the job.
    if (capped && credits.stillWaiting < 0 && !(r2(credits.leftAfter + credits.stillWaiting) > 0)) {
      return { statusCode: 400, body: JSON.stringify({ error: `A credit of ${moneyText(-credits.stillWaiting)} ex GST is waiting to come off this job. This invoice is too small to carry it, and it would leave only ${moneyText(credits.leftAfter)} to invoice afterwards. Claim more than ${moneyText(-credits.stillWaiting)} on this invoice so the credit comes off it, or claim less so it fits on the next one.` }) };
    }

    const totalLabour = claimRows.reduce((s, c) => s + c.labour_amount, 0);
    const totalMaterial = claimRows.reduce((s, c) => s + c.material_amount, 0);
    const totalAmount = totalLabour + totalMaterial;
    // An invoice is work with a credit on it, never a credit on its own, and never less than nothing (Xero
    // refuses a negative invoice and the pay link would charge a negative balance). Bug review M7.
    if (r2(totalAmount) <= 0) {
      return { statusCode: 400, body: JSON.stringify({ error: 'An invoice needs labour or materials on it. A credit on its own is not an invoice.' }) };
    }
    if (certificatesIncGst > r2(totalAmount * 1.1) + 0.01) {
      return { statusCode: 400, body: JSON.stringify({ error: 'The STC and BSTC credits on this claim are more than the work claimed, so the invoice would be negative. Claim more of the stage with the credits, or less credit.' }) };
    }
    // The credits are the quote's (projects.stc_total and bstc_total): a claim can carry at most what is left of
    // each after every earlier claim and credit note on the job, the same figure the claim panel shows
    // (quoteCreditSummary in project.html, where a credit note gives the credit back). A failed read here
    // refuses the claim, it never loosens the cap.
    if (totalStc > 0 || totalBstc > 0) {
      const centreIds = (allCentres || []).map(cc => cc.id);
      const [{ data: byProject, error: byProjectErr }, { data: byCentre, error: byCentreErr }] = await Promise.all([
        supabaseAdmin.from('invoices').select('id, stc_amount, bstc_amount').eq('project_id', projectId),
        centreIds.length ? supabaseAdmin.from('invoices').select('id, stc_amount, bstc_amount').in('cost_centre_id', centreIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (byProjectErr) throw byProjectErr;
      if (byCentreErr) throw byCentreErr;
      const seen = new Set();
      const jobInvoices = [...(byProject || []), ...(byCentre || [])].filter(inv => !seen.has(inv.id) && seen.add(inv.id));
      const invoiceIds = jobInvoices.map(inv => inv.id);
      const { data: credited, error: creditedErr } = invoiceIds.length
        ? await supabaseAdmin.from('credit_note_claims').select('stc_amount, bstc_amount, credit_notes!inner(invoice_id)').in('credit_notes.invoice_id', invoiceIds)
        : { data: [], error: null };
      if (creditedErr) throw creditedErr;
      const sum = (rows, key) => (rows || []).reduce((s, row) => s + (Number(row[key]) || 0), 0);
      const stcLeft = Math.max(0, r2((Number(jobForCap?.stc_total) || 0) - sum(jobInvoices, 'stc_amount') + sum(credited, 'stc_amount')));
      const bstcLeft = Math.max(0, r2((Number(jobForCap?.bstc_total) || 0) - sum(jobInvoices, 'bstc_amount') + sum(credited, 'bstc_amount')));
      if (r2(totalStc) > stcLeft + 0.01) {
        return { statusCode: 400, body: JSON.stringify({ error: `Only $${stcLeft.toFixed(2)} of the STC credit is left to claim on this job.` }) };
      }
      if (r2(totalBstc) > bstcLeft + 0.01) {
        return { statusCode: 400, body: JSON.stringify({ error: `Only $${bstcLeft.toFixed(2)} of the BSTC credit is left to claim on this job.` }) };
      }
    }

    // Always auto-assigned, never user-typed - a manually-entered number
    // could collide with or skip the real sequence.
    const { data: drawnNumber, error: numErr } = await supabaseAdmin.rpc('get_next_number_serverside', { counter_name: 'invoice' });
    if (numErr) throw numErr;
    const { data: companySettings } = await supabaseAdmin.from('company_settings').select('invoice_number_prefix').eq('id', 1).single();
    const invoiceNumberStr = `${companySettings?.invoice_number_prefix || 'SI'}${drawnNumber}`;

    const projectTotal = (allCentres || []).reduce((s, c) => s + (Number(c.quoted_amount) || 0), 0);
    // Null (not a misleading 0%/100%) when there's no quote behind this job
    // at all (a direct/no-quote job) - there's nothing for a % to mean.
    const overallClaimPercent = projectTotal > 0 ? Math.round((totalAmount / projectTotal) * 10000) / 100 : null;

    // "Final claim" if this invoice brings every stage to fully invoiced -
    // meaningless for a no-quote job (quoted_amount is always 0 there, so
    // this would trivially call EVERY invoice "Final claim" even when
    // there's plenty more to invoice later), so that's never a final
    // claim, always "Progress claim N" instead. Otherwise N is how many
    // non-deposit invoices this job already has, +1. Counted in JS rather
    // than a .neq() filter so a null description (every progress claim
    // raised before this label existed) still correctly counts as "not
    // the deposit", not gets silently excluded by SQL's
    // null != 'Deposit' => null semantics.
    const isFinalClaim = projectTotal > 0 && (allCentres || []).every(c => {
      const claimedForThisCentre = claimRows.find(cr => cr.cost_centre_id === c.id);
      const newInvoiced = (Number(c.invoiced_amount) || 0) + (claimedForThisCentre ? claimedForThisCentre.labour_amount + claimedForThisCentre.material_amount : 0);
      const quoted = Number(c.quoted_amount) || 0;
      return quoted < 0 ? newInvoiced <= quoted + 0.01 : newInvoiced >= quoted - 0.01; // a credit stage is done once it has come off
    });

    const { data: projectRow } = await supabaseAdmin.from('projects').select('client_id').eq('id', projectId).single();
    // What the agreement line was made from, for the note under the invoice's totals (item 48).
    let commercialAgreement = null;
    if (agreementTotal > 0) {
      const { data: agreementClient } = projectRow?.client_id
        ? await supabaseAdmin.from('clients').select('agreement_sent_at').eq('id', projectRow.client_id).maybeSingle()
        : { data: null };
      commercialAgreement = { name: rateCard.name, percent_off: rateCard.percentOff, amount: agreementTotal, sent_at: agreementClient?.agreement_sent_at || null };
    }

    let claimLabel;
    if (projectTotal <= 0) {
      // No quote to claim against (a no-quote job, or a job brought across from ServiceM8 at $0):
      // name the invoice after the cost centres
      // it covers (e.g. "Disconnect" or "Disconnect + Reconnect"), which is
      // also what the Xero reference reads ("Job 7000 - Disconnect").
      claimLabel = claimRows
        .map(c => (allCentres || []).find(cc => cc.id === c.cost_centre_id))
        .sort((a, b) => (a?.sort_order || 0) - (b?.sort_order || 0))
        // cost centres that bill as one block (cost_centres.bill_group, item 109) are named once
        .map(cc => cc?.bill_group || cc?.name || 'Work')
        .filter((name, i, all) => all.indexOf(name) === i)
        .join(' + ')
        .slice(0, 200);
    } else if (isFinalClaim) {
      claimLabel = 'Final claim';
    } else {
      // an interest invoice (item 66) is not a claim, so it does not count
      const { data: priorInvoices } = await supabaseAdmin.from('invoices').select('description').eq('project_id', projectId).is('interest_of_invoice_id', null);
      // Claims invoiced before the job came across from ServiceM8 count too (cost_centres.imported_claims, item 45).
      const { data: importedRows } = await supabaseAdmin.from('cost_centres').select('imported_claims').eq('project_id', projectId);
      const importedCount = (importedRows || []).reduce((n, c) => n + (Array.isArray(c.imported_claims) ? c.imported_claims.length : 0), 0);
      const priorProgressCount = (priorInvoices || []).filter(inv => inv.description !== 'Deposit' && inv.description !== 'Final claim').length + importedCount;
      claimLabel = `Progress claim ${priorProgressCount + 1}`;
    }

    const invoiceToken = crypto.randomUUID();
    const invoiceDate = sentAt ? new Date(sentAt).toISOString() : new Date().toISOString();

    // Due date defaults from the client's own payment terms (COD unless
    // they're set up as net 7/14/30), but whoever's raising the invoice
    // can override it below.
    let dueDate = overrideDueDate || null;
    if (!dueDate) {
      const resolvedClientId = projectRow?.client_id;
      const { data: client } = resolvedClientId
        ? await supabaseAdmin.from('clients').select('payment_terms').eq('id', resolvedClientId).maybeSingle()
        : { data: null };
      // Count terms from the Sydney calendar date (the UTC date is yesterday before 10/11am).
      dueDate = computeDueDate(client?.payment_terms || 'cod', new Date(invoiceDate).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }));
    }

    // If anything after the invoice row fails, take back what was done so far (no half-made invoice
    // with a used SI number and no claims, no stock taken out for nothing). Bug review M9.
    undo.supabaseAdmin = supabaseAdmin;
    const { data: insertedInvoice, error: insErr } = await supabaseAdmin
      .from('invoices')
      .insert({
        project_id: projectId,
        cost_centre_id: null, // stage detail always lives in invoice_claims now
        client_id: null,
        description: claimLabel,
        invoice_number: invoiceNumberStr,
        invoice_token: invoiceToken,
        labour_amount: totalLabour,
        material_amount: totalMaterial,
        stc_amount: totalStc,
        bstc_amount: totalBstc,
        claim_percent: overallClaimPercent,
        sent_at: invoiceDate,
        due_date: dueDate,
        created_by: user.id,
        bill_to_client_id: billToClientId || null,
        commercial_agreement: commercialAgreement,
        notes: String(notes || '').trim().slice(0, 2000) || null, // "Work completed" (item 59), printed above the terms
        show_quote_lines: showLines === true, // Show every line (item 124): off unless ticked, the client sees each stage's name, description and amount
      })
      .select('id')
      .single();
    if (insErr) throw insErr;
    undo.invoiceId = insertedInvoice.id;

    const { data: insertedClaims, error: claimsErr } = await supabaseAdmin
      .from('invoice_claims')
      .insert(claimRows.map(({ _items, ...c }) => ({ ...c, invoice_id: insertedInvoice.id })))
      .select('id, cost_centre_id');
    if (claimsErr) throw claimsErr;

    // Items added in the invoice builder: Stock comes out of the warehouse
    // and is costed to the job, then each item is recorded against its claim.
    for (const c of claimRows) {
      if (!c._items.length) continue;
      const claimId = (insertedClaims || []).find(ic => ic.cost_centre_id === c.cost_centre_id)?.id || null;
      const itemRows = [];
      for (const item of c._items) {
        let usageId = item.job_material_usage_id || null;
        if (item.kind === 'material' && item.material_id && !usageId) {
          const { data: usage, error: usageErr } = await supabaseAdmin.from('job_material_usage').insert({
            project_id: projectId, cost_centre_id: c.cost_centre_id, material_id: item.material_id,
            quantity: item.quantity, unit_cost: item.unit_cost, source: 'from_stock', created_by: user.id,
            invoice_id: insertedInvoice.id, // this invoice made the row: an edit may resize or put it back (item 64)
          }).select('id').single();
          if (usageErr) throw usageErr;
          usageId = usage.id;
          undo.usageIds.push(usage.id);
          await adjustWarehouseStockAdmin(supabaseAdmin, item.material_id, -Number(item.quantity));
          undo.stock.push({ materialId: item.material_id, qty: Number(item.quantity) });
        }
        itemRows.push({
          ...item, invoice_id: insertedInvoice.id, invoice_claim_id: claimId, cost_centre_id: c.cost_centre_id,
          job_material_usage_id: usageId, created_by: user.id,
        });
      }
      const { error: itemsErr } = await supabaseAdmin.from('invoice_line_items').insert(itemRows);
      if (itemsErr) throw itemsErr;
    }

    // Added in one step in the database, so two invoices raised at once can't lose one.
    for (const c of claimRows) {
      const { error: addErr } = await supabaseAdmin.rpc('add_invoiced_amount', { p_centre_id: c.cost_centre_id, p_amount: r2(c.labour_amount + c.material_amount) });
      if (addErr) throw addErr;
      undo.added.push({ centreId: c.cost_centre_id, amount: r2(c.labour_amount + c.material_amount) });
    }
    undo.invoiceId = null; // done: nothing to take back from here on

    // The Bill ticks from the panel (item 41): rows unticked are marked not billable on the job so
    // they stay off the next invoice; rows ticked are billable again. Only this job's rows, and
    // never a reason to fail an invoice that already exists.
    try {
      const ids = (o, k) => [...new Set((Array.isArray(o?.[k]) ? o[k] : []).filter(v => typeof v === 'string'))];
      const marks = [
        ['time_entries', ids(notBillable, 'timeEntryIds'), false], ['time_entries', ids(billable, 'timeEntryIds'), true],
        ['job_material_usage', ids(notBillable, 'usageIds'), false], ['job_material_usage', ids(billable, 'usageIds'), true],
      ];
      for (const [table, list, value] of marks) {
        if (!list.length) continue;
        const { error: markErr } = await supabaseAdmin.from(table).update({ billable: value }).eq('project_id', projectId).in('id', list);
        if (markErr) throw markErr;
      }
    } catch (markErr) {
      console.error('create-invoice billable marks failed:', markErr.message);
    }

    // Logged variations (bill-variations.js made each one a stage, claimed above)
    // are now billed on this invoice, and so is a credit variation this invoice took off.
    const billedEntryIdsNow = [...new Set([...(Array.isArray(variationEntryIds) ? variationEntryIds : []), ...credits.entryIds])];
    if (billedEntryIdsNow.length) {
      await supabaseAdmin.from('job_variation_entries').update({
        status: 'billed', invoice_id: insertedInvoice.id, status_changed_by: user.id, status_changed_at: new Date().toISOString(),
      }).in('id', billedEntryIdsNow).eq('project_id', projectId);
    }

    // The final claim landing once the work is done (Client Handover or Ready to Invoice) is the
    // "invoice sent" moment the board is waiting on; a progress claim raised mid-install does not
    // touch the stage. A job with no quote moves on any invoice: the database does that (item 62).
    if (isFinalClaim) {
      await supabaseAdmin.from('projects').update({ pipeline_stage: 'awaiting_payment' }).eq('id', projectId).in('pipeline_stage', ['client_handover', 'ready_to_invoice']);
    }

    // No Airwallex payment link is created here. It's generated on demand
    // the moment the client actually clicks "Pay online" on the invoice
    // page (see get-or-create-payment-link.js) - two deliberate reasons:
    // the amount gets computed fresh at that exact moment rather than
    // cached from invoice creation, and no Airwallex object ever gets
    // created for the (likely common) case of a client who just pays by
    // bank transfer and never clicks the button at all.

    await logInvoiceEvent(supabaseAdmin, { invoiceId: insertedInvoice.id, kind: 'created', actorId: user.id, detail: `${claimLabel || 'Invoice'}: ${claimRows.length} stage${claimRows.length === 1 ? '' : 's'}${servicePrices.words.length ? `, price list price changed (${servicePrices.words.join('; ')})` : ''}` });

    // A lead reward credit the client it is billed to has waiting comes off this invoice by itself (item
    // 74b part 2). Never throws, and does nothing for a client with no credit waiting.
    await creditNewInvoice(supabaseAdmin, insertedInvoice.id);

    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true, invoiceId: insertedInvoice.id, invoiceNumber: invoiceNumberStr, invoiceToken }),
    };
  } catch (err) {
    console.error(err);
    if (undo.invoiceId && undo.supabaseAdmin) {
      const db = undo.supabaseAdmin;
      try {
        for (const a of undo.added) await db.rpc('add_invoiced_amount', { p_centre_id: a.centreId, p_amount: -a.amount });
        for (const st of undo.stock) await adjustWarehouseStockAdmin(db, st.materialId, st.qty);
        await db.from('invoice_line_items').delete().eq('invoice_id', undo.invoiceId);
        if (undo.usageIds.length) await db.from('job_material_usage').delete().in('id', undo.usageIds);
        await db.from('invoice_claims').delete().eq('invoice_id', undo.invoiceId);
        await db.from('invoices').delete().eq('id', undo.invoiceId);
      } catch (undoErr) {
        console.error('create-invoice: could not take back the part-made invoice', undo.invoiceId, undoErr.message);
      }
    }
    return { statusCode: 500, body: JSON.stringify({ ok: false, error: err.message }) };
  }
};
