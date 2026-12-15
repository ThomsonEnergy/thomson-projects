// POST /.netlify/functions/create-variation
// Body: { projectId, type: 'do_and_charge' | 'fixed', description, workDate?, notes?,
//         startHours?, reason?, lines?, markupPercent?, entryId? }
// Any active staff member can log a "do and charge" variation (work done first,
// billed for what it took). It gets its own cost centre straight away so the team
// can pick it when clocking in on My Day. Only pricing roles can start a "fixed"
// variation (a price agreed up front, sent to the client to sign): it is saved as a
// draft with its priced lines and only becomes a stage on the job once the client
// approves it (accept-variation.js). With entryId, a fixed-price draft is rewritten
// instead (same checks). An approved one can be rewritten too (owner, 11 Dec 2026): its stage
// takes the new price, labour, materials and lines in one database step (variation_restage), never
// below what the stage has already invoiced.
// A server function because staff cannot create cost centres themselves, and the
// fixed-price lines are priced here from the Schedule of Rates and the markup
// (_shared/fixed-variation-lines.js), never from a figure the browser sends. Item 147: a do and charge
// one may carry an estimate (lines, pricing roles), the same priced lines, for the client to sign.

const { requireActiveUser } = require('./_shared/require-active-user');
const { priceFixedLines, stageFromFixedLines, r2 } = require('./_shared/fixed-variation-lines');
const { checkCreditFits } = require('./_shared/credit-room');
const { rateCardFor } = require('./_shared/rate-cards');
// the job plan (item 92) is loaded only when used, inside its own try: it can never stop a variation
const jobPlan = () => require('./_shared/job-plan');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return { statusCode: 403, body: JSON.stringify({ error: 'Not authorized' }) };
  const { supabaseAdmin, user } = auth;

  try {
    const { projectId, entryId, type, description, workDate, notes, startHours, reason, lines, markupPercent } = JSON.parse(event.body || '{}');
    if (!projectId || !description || !String(description).trim()) {
      return { statusCode: 400, body: JSON.stringify({ error: 'projectId and a description are required' }) };
    }
    if (type !== 'do_and_charge' && type !== 'fixed') {
      return { statusCode: 400, body: JSON.stringify({ error: 'type must be do_and_charge or fixed' }) };
    }

    const { data: profile } = await supabaseAdmin.from('profiles').select('role').eq('id', user.id).single();
    const isPricing = ['admin', 'finance', 'sales'].includes(profile?.role);
    if (type === 'fixed' && !isPricing) {
      return { statusCode: 403, body: JSON.stringify({ error: 'Only admin, finance and sales can set up a fixed-price variation.' }) };
    }

    const { data: project } = await supabaseAdmin.from('projects').select('id, job_number').eq('id', projectId).single();
    if (!project || !project.job_number) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Variations can only be added to a job.' }) };
    }

    const desc = String(description).trim();
    let fixedLinesForEstimate = [];

    // Item 147: a schedule of rates (do and charge) one can carry an estimate, priced like fixed-price
    // lines (pricing roles only). It is what the client reads when they sign; billing still uses the
    // hours and materials logged. With entryId it replaces the estimate of one not yet signed.
    if (type === 'do_and_charge' && Array.isArray(lines) && lines.length) {
      if (!isPricing) return { statusCode: 403, body: JSON.stringify({ error: 'Only admin, finance and sales can price an estimate.' }) };
      const { data: settings } = await supabaseAdmin.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle();
      const m = Number(markupPercent);
      const estimateLines = await priceFixedLines(supabaseAdmin, lines, Number.isFinite(m) && m >= 0 ? m : (Number(settings?.default_markup_percent) || 45), (await rateCardFor(supabaseAdmin, projectId)).factor);
      if (!estimateLines.length) return { statusCode: 400, body: JSON.stringify({ error: 'Add at least one line to the estimate.' }) };
      if (entryId) {
        const { data: saved, error: eErr } = await supabaseAdmin.from('job_variation_entries')
          .update({ description: desc, reason: String(reason || '').trim() || null, fixed_lines: estimateLines })
          .eq('id', entryId).eq('project_id', projectId).eq('variation_type', 'do_and_charge')
          .or('approval_status.is.null,approval_status.in.(draft,sent)').select('id, variation_number');
        if (eErr) throw eErr;
        if (!saved || !saved.length) return { statusCode: 409, body: JSON.stringify({ error: 'This variation has been signed or declined since the editor was opened, so its estimate cannot change. Reload the page.' }) };
        return { statusCode: 200, body: JSON.stringify({ ok: true, id: saved[0].id, number: saved[0].variation_number }) };
      }
      fixedLinesForEstimate = estimateLines;
    }

    let fixedLines = fixedLinesForEstimate;
    if (type === 'fixed') {
      let markup = Number(markupPercent);
      if (!Number.isFinite(markup) || markup < 0) {
        const { data: settings } = await supabaseAdmin.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle();
        markup = Number(settings?.default_markup_percent) || 45;
      }
      fixedLines = await priceFixedLines(supabaseAdmin, lines, markup, (await rateCardFor(supabaseAdmin, projectId)).factor);
      if (!fixedLines.length) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Add at least one priced line to a fixed-price variation.' }) };
      }
      // A total below $0 is a credit (item 136): fine while the job still has that much to invoice.
      const fixedTotal = r2(fixedLines.reduce((s, l) => s + l.amount, 0));
      if (fixedTotal === 0) {
        return { statusCode: 400, body: JSON.stringify({ error: 'This variation comes to $0.00. Change a line so there is something to charge or credit.' }) };
      }
      // an approved one: its own stage is left out of what the job has left (it is being replaced)
      const { data: current } = entryId ? await supabaseAdmin.from('job_variation_entries').select('id, approval_status, cost_centre_id').eq('id', entryId).eq('project_id', projectId).maybeSingle() : { data: null };
      const isApproved = current?.approval_status === 'approved';
      try { await checkCreditFits(supabaseAdmin, projectId, fixedTotal, isApproved ? { exceptCentreId: current.cost_centre_id } : undefined); } catch (e) {
        if (e.statusCode === 400) return { statusCode: 400, body: JSON.stringify({ error: e.message }) };
        throw e;
      }
      if (entryId && isApproved) {
        const { rows, labour, materialCost, markup: stageMarkup, total } = stageFromFixedLines(fixedLines);
        const { error: rErr } = await supabaseAdmin.rpc('variation_restage', {
          p_entry_id: entryId, p_actor: user.id, p_description: desc, p_reason: String(reason || '').trim(), p_fixed_lines: fixedLines,
          p_labour: labour, p_material_cost: materialCost, p_markup: stageMarkup, p_total: total, p_rows: rows,
        });
        if (rErr) return { statusCode: 400, body: JSON.stringify({ error: rErr.message }) };
        return { statusCode: 200, body: JSON.stringify({ ok: true, id: entryId }) };
      }
      if (entryId) {
        // Only a draft can be rewritten: once sent, approved or declined the lines are what the client
        // saw (and signed). The status is checked in the same write: no row back, no save.
        const { data: saved, error: uErr } = await supabaseAdmin.from('job_variation_entries')
          .update({ description: desc, reason: String(reason || '').trim() || null, fixed_lines: fixedLines })
          .eq('id', entryId).eq('project_id', projectId).eq('variation_type', 'fixed')
          .or('approval_status.is.null,approval_status.eq.draft').select('id, variation_number');
        if (uErr) throw uErr;
        if (!saved || !saved.length) {
          return { statusCode: 409, body: JSON.stringify({ error: 'This variation is no longer a draft (it has been sent, approved or declined since the editor was opened), so it cannot be changed. Close this and reload the page.' }) };
        }
        return { statusCode: 200, body: JSON.stringify({ ok: true, id: saved[0].id, number: saved[0].variation_number }) };
      }
    }

    const { data: lastNo } = await supabaseAdmin.from('job_variation_entries').select('variation_number').eq('project_id', projectId).order('variation_number', { ascending: false, nullsFirst: false }).limit(1);
    const number = ((lastNo || [])[0]?.variation_number || 0) + 1;
    const date = workDate || new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });

    const { data: entry, error: entErr } = await supabaseAdmin.from('job_variation_entries').insert({
      project_id: projectId, description: desc, work_date: date, created_by: user.id,
      materials: notes ? String(notes).trim() || null : null,
      variation_type: type, variation_number: number,
      reason: String(reason || '').trim() || null,
      fixed_lines: fixedLines,
      approval_status: type === 'fixed' ? 'draft' : null,
    }).select('id').single();
    if (entErr) throw entErr;

    if (type === 'do_and_charge') {
      const { data: settings } = await supabaseAdmin.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle();
      const { data: last } = await supabaseAdmin.from('cost_centres').select('sort_order').eq('project_id', projectId).order('sort_order', { ascending: false }).limit(1);
      const nextSort = ((last || [])[0]?.sort_order ?? -1) + 1;
      const { data: centre, error: ccErr } = await supabaseAdmin.from('cost_centres').insert({
        project_id: projectId, name: `Variation ${number}: ${desc}`.slice(0, 90), description: `Out-of-scope work logged ${date}`,
        sort_order: nextSort, markup_percent: Number(settings?.default_markup_percent) || 45, quoted_amount: 0,
        variation_entry_id: entry.id,
      }).select('id').single();
      if (ccErr) throw ccErr;
      await supabaseAdmin.from('job_variation_entries').update({ cost_centre_id: centre.id }).eq('id', entry.id);

      const hrs = Number(startHours);
      // its own bar on the Plan on the day it was worked (item 92); best effort
      try { await jobPlan().addVariationWindow(supabaseAdmin, { projectId, centreId: centre.id, hours: hrs > 0 ? hrs : 0, onDate: date, actorId: user.id }); } catch (e) { console.error('create-variation: could not add the variation to the plan', e.message); }
      if (hrs > 0) {
        await supabaseAdmin.from('job_variation_hours').insert({
          variation_id: entry.id, project_id: projectId, staff_id: user.id, work_date: date, hours: hrs, created_by: user.id,
        });
      }
    }

    return { statusCode: 200, body: JSON.stringify({ ok: true, id: entry.id, number }) };
  } catch (err) {
    console.error('create-variation error:', err.message);
    return { statusCode: 500, body: JSON.stringify({ ok: false, error: err.message }) };
  }
};
