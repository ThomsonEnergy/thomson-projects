// POST /.netlify/functions/create-variation
// Body: { projectId, type: 'do_and_charge' | 'fixed', description, workDate?, notes?,
//         startHours?, reason?, lines?, markupPercent?, entryId?, changeApproved?, lineNotes? }
// Answers { ok, id, number, lines? } (lines: the priced lines of a fixed-price one or an estimate).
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
// Item 192 (the Variations tab's worksheet saves as you type): with entryId and no lines, a do and
// charge one takes a changed title, reason and notes (its stage is renamed with it); a fixed-price
// draft may be saved with no lines or a $0 total (it cannot be signed or approved like that, see
// variation-sign.js and _shared/approve-variation.js); the priced lines come back in the answer.
// With entryId only what is sent is changed: a description, reason, notes or workDate left out stays
// as it is, so a page left open never writes old words over newer ones. An approved fixed-price one
// sent with no lines (changeApproved) takes the new words and its stage the new name, at the same price.

const { requireActiveUser } = require('./_shared/require-active-user');
const { priceFixedLines, stageFromFixedLines, noteOf, r2 } = require('./_shared/fixed-variation-lines');
const { checkCreditFits } = require('./_shared/credit-room');
const { rateCardFor } = require('./_shared/rate-cards');
// the job plan (item 92) is loaded only when used, inside its own try: it can never stop a variation
const jobPlan = () => require('./_shared/job-plan');

const stageName = (number, desc) => `Variation ${number || ''}: ${desc}`.slice(0, 90);
const reply = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return { statusCode: 403, body: JSON.stringify({ error: 'Not authorized' }) };
  const { supabaseAdmin, user } = auth;

  try {
    const { projectId, entryId, type, description, workDate, notes, startHours, reason, lines, markupPercent, changeApproved, lineNotes } = JSON.parse(event.body || '{}');
    const desc = description === undefined ? undefined : String(description).trim();
    if (!projectId || (desc === undefined ? !entryId : !desc)) {
      return { statusCode: 400, body: JSON.stringify({ error: 'projectId and a description are required' }) };
    }
    if (workDate && !/^\d{4}-\d\d-\d\d$/.test(String(workDate))) {
      return reply(400, { error: 'The date must be a day, like 2026-12-25.' });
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

    // notes are office only (the materials column); like every word, left alone when the caller does not send them
    const notesPatch = notes === undefined ? {} : { materials: String(notes || '').trim() || null };
    const reasonText = reason === undefined ? undefined : String(reason || '').trim() || null;
    // what the client reads, and the day of the work: only the ones that were sent
    const wordsPatch = { ...(desc === undefined ? {} : { description: desc }), ...(reasonText === undefined ? {} : { reason: reasonText }), ...(entryId && workDate ? { work_date: workDate } : {}) };
    const renameStage = (centreId, entry) => (desc === undefined || !centreId ? null
      : supabaseAdmin.from('cost_centres').update({ name: stageName(entry.variation_number, desc) }).eq('id', centreId).eq('variation_entry_id', entry.id));
    let fixedLinesForEstimate = [];

    // Item 192: the title, reason and notes of a do and charge one, changed on the worksheet. The
    // person who logged it (while it is to bill) or a pricing role. Once the client has signed or
    // declined it, or it is on an invoice, the title and reason are what they read: only notes change.
    if (type === 'do_and_charge' && entryId && !Array.isArray(lines)) {
      const { data: cur } = await supabaseAdmin.from('job_variation_entries')
        .select('id, description, reason, work_date, status, approval_status, created_by, cost_centre_id, variation_number')
        .eq('id', entryId).eq('project_id', projectId).eq('variation_type', 'do_and_charge').maybeSingle();
      if (!cur) return reply(404, { error: 'Variation not found.' });
      if (!isPricing && !(cur.created_by === user.id && cur.status === 'to_bill')) {
        return reply(403, { error: 'Only the person who logged this variation (while it is still to bill), or Admin, Finance or Sales, can change it.' });
      }
      const wordsChanged = Object.keys(wordsPatch).some(k => (wordsPatch[k] || null) !== (cur[k] || null));
      const locked = ['approved', 'declined'].includes(cur.approval_status) || cur.status === 'billed';
      const patch = { ...notesPatch, ...(wordsChanged && !locked ? wordsPatch : {}) };
      if (Object.keys(patch).length) {
        const { error: dErr } = await supabaseAdmin.from('job_variation_entries').update(patch).eq('id', cur.id);
        if (dErr) throw dErr;
      }
      if (patch.description && patch.description !== cur.description) await renameStage(cur.cost_centre_id, cur);
      if (wordsChanged && locked) {
        return reply(409, { error: `This variation ${cur.status === 'billed' ? 'is on an invoice' : 'has been signed or declined by the client'}, so its title, date and reason stay as they are.${notes === undefined ? '' : ' The notes were saved.'}` });
      }
      return reply(200, { ok: true, id: cur.id, number: cur.variation_number });
    }

    // Item 147: a schedule of rates (do and charge) one can carry an estimate, priced like fixed-price
    // lines (pricing roles only). It is what the client reads when they sign; billing still uses the
    // hours and materials logged. With entryId it replaces the estimate of one not yet signed.
    // With entryId an empty list takes the estimate off again (item 192).
    if (type === 'do_and_charge' && Array.isArray(lines) && (lines.length || entryId)) {
      if (!isPricing) return { statusCode: 403, body: JSON.stringify({ error: 'Only admin, finance and sales can price an estimate.' }) };
      const { data: settings } = await supabaseAdmin.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle();
      const m = Number(markupPercent);
      const estimateLines = await priceFixedLines(supabaseAdmin, lines, Number.isFinite(m) && m >= 0 ? m : (Number(settings?.default_markup_percent) || 45), (await rateCardFor(supabaseAdmin, projectId)).factor);
      if (!estimateLines.length && !entryId) return { statusCode: 400, body: JSON.stringify({ error: 'Add at least one line to the estimate.' }) };
      if (entryId) {
        const { data: saved, error: eErr } = await supabaseAdmin.from('job_variation_entries')
          .update({ ...wordsPatch, fixed_lines: estimateLines, ...notesPatch })
          .eq('id', entryId).eq('project_id', projectId).eq('variation_type', 'do_and_charge').eq('status', 'to_bill')
          .or('approval_status.is.null,approval_status.in.(draft,sent)').select('id, variation_number, cost_centre_id');
        if (eErr) throw eErr;
        if (!saved || !saved.length) return { statusCode: 409, body: JSON.stringify({ error: 'This variation has been signed, declined or billed since it was opened, so its estimate cannot change. Reload the page.' }) };
        await renameStage(saved[0].cost_centre_id, saved[0]);
        return { statusCode: 200, body: JSON.stringify({ ok: true, id: saved[0].id, number: saved[0].variation_number, lines: estimateLines }) };
      }
      fixedLinesForEstimate = estimateLines;
    }

    // Item 192: a fixed-price draft's title, reason and notes alone (no lines sent): its lines stay as
    // they are, so a worksheet that only changed the words never writes over lines priced elsewhere.
    // An approved one (changeApproved, Save changes on the worksheet): the new words go on it and on its
    // stage, and nothing is priced again, so a changed title never moves the price to today's rates.
    if (type === 'fixed' && entryId && !Array.isArray(lines)) {
      const patch = { ...wordsPatch, ...notesPatch };
      const reworded = changeApproved && Object.keys(wordsPatch).length > 0;
      // lineNotes: the office note of each line of an approved one, in the lines' order. They go onto the
      // lines as saved, so a note never prices a signed variation again at today's rates.
      if (changeApproved && Array.isArray(lineNotes)) {
        const { data: now } = await supabaseAdmin.from('job_variation_entries').select('fixed_lines').eq('id', entryId).eq('project_id', projectId).eq('approval_status', 'approved').maybeSingle();
        const kept = Array.isArray(now?.fixed_lines) ? now.fixed_lines : null;
        if (!kept || kept.length !== lineNotes.length) return reply(409, { error: 'This variation\'s lines have changed since it was opened, so the notes were not saved. Reload the page.' });
        patch.fixed_lines = kept.map(({ note, ...l }, i) => ({ ...l, ...noteOf({ note: lineNotes[i] }) }));
      }
      const { data: was } = reworded ? await supabaseAdmin.from('job_variation_entries').select('description, reason, work_date').eq('id', entryId).eq('project_id', projectId).maybeSingle() : { data: null };
      if (reworded) Object.assign(patch, { changed_after_approval_at: new Date().toISOString(), changed_after_approval_by: user.id });
      let write = supabaseAdmin.from('job_variation_entries').update(patch).eq('id', entryId).eq('project_id', projectId).eq('variation_type', 'fixed');
      write = changeApproved ? write.eq('approval_status', 'approved') : write.or('approval_status.is.null,approval_status.eq.draft');
      const { data: saved, error: wErr } = Object.keys(patch).length ? await write.select('id, variation_number, cost_centre_id, description, reason') : { data: [{ id: entryId }] };
      if (wErr) throw wErr;
      if (!saved || !saved.length) return reply(409, { error: `This variation is no longer ${changeApproved ? 'approved' : 'a draft (it has been sent, approved or declined since it was opened)'}, so it was not changed. Reload the page.` });
      if (reworded && saved[0].cost_centre_id) {
        const { error: sErr } = await supabaseAdmin.from('cost_centres')
          .update({ name: stageName(saved[0].variation_number, saved[0].description), description: saved[0].reason || saved[0].description })
          .eq('id', saved[0].cost_centre_id).eq('variation_entry_id', saved[0].id);
        if (sErr) throw sErr;
      }
      // what the client signed is kept in the job's log, as a changed price is (variation_restage)
      const changedWords = reworded && was ? Object.keys(wordsPatch).filter(k => (wordsPatch[k] || null) !== (was[k] || null)).map(k => `${{ description: 'title', reason: 'reason', work_date: 'date' }[k]} was "${was[k] || ''}"`) : [];
      if (changedWords.length) {
        await supabaseAdmin.from('activity_log').insert({ entity_type: 'project', entity_id: projectId, action: 'variation_changed', description: `Variation ${saved[0].variation_number || ''} reworded after approval, same price: ${changedWords.join(', ')}`.slice(0, 900), changed_by: user.id });
      }
      return reply(200, { ok: true, id: saved[0].id, number: saved[0].variation_number });
    }

    let fixedLines = fixedLinesForEstimate;
    if (type === 'fixed') {
      let markup = Number(markupPercent);
      if (!Number.isFinite(markup) || markup < 0) {
        const { data: settings } = await supabaseAdmin.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle();
        markup = Number(settings?.default_markup_percent) || 45;
      }
      fixedLines = await priceFixedLines(supabaseAdmin, lines, markup, (await rateCardFor(supabaseAdmin, projectId)).factor);
      // an approved one: its own stage is left out of what the job has left (it is being replaced)
      const { data: current } = entryId ? await supabaseAdmin.from('job_variation_entries').select('id, description, reason, approval_status, cost_centre_id').eq('id', entryId).eq('project_id', projectId).maybeSingle() : { data: null };
      const isApproved = current?.approval_status === 'approved';
      // Only Save changes on the worksheet (changeApproved) reprices a stage the client has signed for.
      // A worksheet left open as a draft that saves after the signing is told so instead.
      if (isApproved && !changeApproved) {
        return { statusCode: 409, body: JSON.stringify({ error: 'This variation has been approved since it was opened, so it was not changed. Reload the page.' }) };
      }
      // A draft is saved as it is typed (item 192), so it may have no lines or come to $0 for now.
      // An approved one is a stage on the job: it always carries a price.
      if (isApproved && !fixedLines.length) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Add at least one priced line to a fixed-price variation.' }) };
      }
      // A total below $0 is a credit (item 136): fine while the job still has that much to invoice.
      const fixedTotal = r2(fixedLines.reduce((s, l) => s + l.amount, 0));
      if (isApproved && fixedTotal === 0) {
        return { statusCode: 400, body: JSON.stringify({ error: 'This variation comes to $0.00. Change a line so there is something to charge or credit.' }) };
      }
      if (fixedTotal !== 0) {
        try { await checkCreditFits(supabaseAdmin, projectId, fixedTotal, isApproved ? { exceptCentreId: current.cost_centre_id } : undefined); } catch (e) {
          if (e.statusCode === 400) return { statusCode: 400, body: JSON.stringify({ error: e.message }) };
          throw e;
        }
      }
      if (entryId && isApproved) {
        const { rows, labour, materialCost, markup: stageMarkup, total } = stageFromFixedLines(fixedLines);
        const { error: rErr } = await supabaseAdmin.rpc('variation_restage', {
          p_entry_id: entryId, p_actor: user.id, p_description: desc ?? current.description, p_reason: (reasonText === undefined ? current.reason : reasonText) || '', p_fixed_lines: fixedLines,
          p_labour: labour, p_material_cost: materialCost, p_markup: stageMarkup, p_total: total, p_rows: rows,
        });
        if (rErr) return { statusCode: 400, body: JSON.stringify({ error: rErr.message }) };
        const rest = { ...notesPatch, ...(workDate ? { work_date: workDate } : {}) };
        if (Object.keys(rest).length) {
          const { error: nErr } = await supabaseAdmin.from('job_variation_entries').update(rest).eq('id', entryId);
          if (nErr) throw nErr;
        }
        return { statusCode: 200, body: JSON.stringify({ ok: true, id: entryId, lines: fixedLines }) };
      }
      if (entryId) {
        // Only a draft can be rewritten: once sent, approved or declined the lines are what the client
        // saw (and signed). The status is checked in the same write: no row back, no save.
        const { data: saved, error: uErr } = await supabaseAdmin.from('job_variation_entries')
          .update({ ...wordsPatch, fixed_lines: fixedLines, ...notesPatch })
          .eq('id', entryId).eq('project_id', projectId).eq('variation_type', 'fixed')
          .or('approval_status.is.null,approval_status.eq.draft').select('id, variation_number');
        if (uErr) throw uErr;
        if (!saved || !saved.length) {
          return { statusCode: 409, body: JSON.stringify({ error: 'This variation is no longer a draft (it has been sent, approved or declined since the editor was opened), so it cannot be changed. Close this and reload the page.' }) };
        }
        return { statusCode: 200, body: JSON.stringify({ ok: true, id: saved[0].id, number: saved[0].variation_number, lines: fixedLines }) };
      }
    }

    const { data: lastNo } = await supabaseAdmin.from('job_variation_entries').select('variation_number').eq('project_id', projectId).order('variation_number', { ascending: false, nullsFirst: false }).limit(1);
    const number = ((lastNo || [])[0]?.variation_number || 0) + 1;
    const date = workDate || new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });

    const { data: entry, error: entErr } = await supabaseAdmin.from('job_variation_entries').insert({
      project_id: projectId, description: desc, work_date: date, created_by: user.id,
      materials: notes ? String(notes).trim() || null : null,
      variation_type: type, variation_number: number,
      reason: reasonText || null,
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
