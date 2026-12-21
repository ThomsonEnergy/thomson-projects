// Shared by accept-quote.js (client approves online) and
// manually-approve-quote.js (staff records a verbal/email/phone
// approval) - both need to do exactly the same thing: freeze the quote
// as an approved historical record, and spin up a brand new project row
// as the actual job, with its own copy of every stage/line item/photo
// group.
//
// The new row is inserted the same way a Direct Job is (job_number left
// unset) so the same database trigger that already assigns a job number
// to a fresh Direct Job does it here too - nothing new to draw or risk
// double-assigning. Unlike a Direct Job though, this doesn't start at
// pipeline_stage 'job_booked' - it starts at 'quote_approved' and lets
// the deposit-paid webhook (or, if no deposit is required at all,
// advanceToActionOrReady immediately below) carry it on from there.
//
// Deposit invoicing is ported from the old accept-quote.js (back when
// approving just flipped job_number on the same row) - same proportional-
// across-stages distribution, just raised against the new job's own
// fresh cost_centres instead of the quote's.
//
// Order (bug review F43): the job, its copies and the deposit come first
// and the quote is marked approved last. An attempt that stops part way
// (the deposit threw, say) leaves a job at quote_approved with no deposit,
// and the next approval click finishes the missing steps instead of
// handing back a job that never gets its deposit.

const crypto = require('crypto');
const { computeDueDate } = require('./compute-due-date');
const { logInvoiceEvents } = require('./invoice-events');
const { creditNewInvoice } = require('./lead-rewards');
const { createDefaultJobTasks } = require('./create-default-job-tasks');
const { advanceToActionOrReady } = require('./advance-job-stage');
const { entryHours } = require('./compute-labour-cost');
// the job plan (item 92) is loaded only when used, inside its own try: it can never stop this path
const jobPlan = () => require('./job-plan');

// Same split as project.html's splitLabourMaterial: labour vs materials by
// what each sells for (labour is already a sell total; materials are a
// cost, marked up by the stage's markup%), so the deposit posts to the
// right Xero income lines.
function splitLabourMaterial(centre, amount) {
  const labourSell = Number(centre.estimated_labour_cost) || 0;
  const materialSell = (Number(centre.estimated_material_cost) || 0) * (1 + (Number(centre.markup_percent) || 0) / 100);
  const sellTotal = labourSell + materialSell;
  const labourShare = sellTotal > 0 ? labourSell / sellTotal : 1;
  const labourAmount = Math.round(amount * labourShare * 100) / 100;
  const materialAmount = Math.round((amount - labourAmount) * 100) / 100;
  return { labourAmount, materialAmount };
}

async function raiseDepositInvoice(supabaseAdmin, job, centres, approvedBy) {
  const depositPercent = Number(job.deposit_percent) || 0;
  const totalQuoted = centres.reduce((s, c) => s + (Number(c.quoted_amount) || 0), 0);
  if (!(depositPercent > 0) || !(totalQuoted > 0)) return null;
  if (job.proposal_template === 'quick_estimate') return null;

  const depositTotal = Math.round(totalQuoted * (depositPercent / 100) * 100) / 100;
  const claimRows = centres
    .map(c => {
      const share = Number(c.quoted_amount) / totalQuoted;
      const amount = Math.round(depositTotal * share * 100) / 100;
      const { labourAmount, materialAmount } = splitLabourMaterial(c, amount);
      return { cost_centre_id: c.id, labour_amount: labourAmount, material_amount: materialAmount, stc_amount: 0, bstc_amount: 0, claim_percent: depositPercent };
    })
    .filter(c => c.labour_amount + c.material_amount > 0);
  if (!claimRows.length) return null;

  const totalLabour = claimRows.reduce((s, c) => s + c.labour_amount, 0);
  const totalMaterial = claimRows.reduce((s, c) => s + c.material_amount, 0);

  const { data: drawnNumber, error: numErr } = await supabaseAdmin.rpc('get_next_number_serverside', { counter_name: 'invoice' });
  if (numErr) throw numErr;
  const { data: companySettings } = await supabaseAdmin.from('company_settings').select('invoice_number_prefix').eq('id', 1).single();
  const invoiceNumberStr = `${companySettings?.invoice_number_prefix || 'SI'}${drawnNumber}`;
  const invoiceToken = crypto.randomUUID();
  const invoiceDate = new Date().toISOString();

  const { data: client } = job.client_id
    ? await supabaseAdmin.from('clients').select('payment_terms').eq('id', job.client_id).maybeSingle()
    : { data: null };
  const dueDate = computeDueDate(client?.payment_terms || 'cod', new Date(invoiceDate).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }));

  const { data: insertedInvoice, error: insErr } = await supabaseAdmin
    .from('invoices')
    .insert({
      project_id: job.id,
      cost_centre_id: null,
      client_id: null,
      description: 'Deposit',
      is_deposit: true,
      invoice_number: invoiceNumberStr,
      invoice_token: invoiceToken,
      labour_amount: totalLabour,
      material_amount: totalMaterial,
      stc_amount: 0,
      bstc_amount: 0,
      claim_percent: depositPercent,
      sent_at: invoiceDate,
      due_date: dueDate,
    })
    .select('id')
    .single();
  if (insErr) throw insErr;

  // All or nothing from here: a failed step takes the part-made deposit back (its claims, the stage
  // amounts and the invoice row), so the next approval click can raise it whole (F43).
  const added = [];
  try {
    const { error: claimsErr } = await supabaseAdmin
      .from('invoice_claims')
      .insert(claimRows.map(c => ({ ...c, invoice_id: insertedInvoice.id })));
    if (claimsErr) throw claimsErr;

    // Added in one database step (add_invoiced_amount, migration 20261101000000), the way create-invoice.js does it.
    for (const c of claimRows) {
      const amount = Math.round((c.labour_amount + c.material_amount) * 100) / 100;
      const { error: addErr } = await supabaseAdmin.rpc('add_invoiced_amount', { p_centre_id: c.cost_centre_id, p_amount: amount });
      if (addErr) throw addErr;
      added.push({ centreId: c.cost_centre_id, amount });
    }
  } catch (err) {
    try {
      for (const a of added) await supabaseAdmin.rpc('add_invoiced_amount', { p_centre_id: a.centreId, p_amount: -a.amount });
      await supabaseAdmin.from('invoice_claims').delete().eq('invoice_id', insertedInvoice.id);
      await supabaseAdmin.from('invoices').delete().eq('id', insertedInvoice.id);
    } catch (undoErr) {
      console.error('create-job-from-quote: could not take back the part-made deposit invoice', insertedInvoice.id, undoErr.message);
    }
    throw err;
  }

  // approved online: the client lands on this invoice straight after accepting (quote.html), so it is sent
  await logInvoiceEvents(supabaseAdmin, [
    { invoiceId: insertedInvoice.id, kind: 'created', actorId: approvedBy, actorLabel: approvedBy ? null : 'the quote approval', detail: `Deposit invoice (${depositPercent}%) made when the quote was approved` },
    approvedBy ? null : { invoiceId: insertedInvoice.id, kind: 'sent_elsewhere', actorLabel: 'the quote approval', detail: 'Shown to the client on the quote approval page' },
  ]);
  // a lead reward credit this client has waiting comes off the deposit invoice by itself (item 74b part 2); never throws
  await creditNewInvoice(supabaseAdmin, insertedInvoice.id);
  return invoiceToken;
}

// Time clocked on the quote (a site visit, a make safe before the client said yes), Stock drawn
// against it and purchase orders raised on it are costs of the job, so they go with it (4 Nov 2026,
// J7057 was approved with 10 hours left behind on Q1006). Each row is re-pointed at the job's copy of
// its stage. Idempotent: once moved, nothing is left on the quote for a retry to find.
// A quote with options (item 133) carries from every option, whichever one was accepted: a site
// visit clocked on the main quote is a cost of the job made from its alternative. A stage on
// another option maps to the job's stage of the same name, else the cost sits on the job itself.
const fmtHours = (h) => `${Math.round(h * 100) / 100}h`;

async function optionGroupStages(supabaseAdmin, quote, stageIdMap) {
  const main = quote.alternative_of || quote.id;
  const { data: others } = await supabaseAdmin.from('projects').select('id, cost_centres(id, name)')
    .or(`id.eq.${main},alternative_of.eq.${main}`).is('job_number', null).neq('id', quote.id);
  const key = (name) => String(name || '').trim().toLowerCase();
  const byName = {};
  (quote.cost_centres || []).forEach((s) => { if (stageIdMap[s.id] && !byName[key(s.name)]) byName[key(s.name)] = stageIdMap[s.id]; });
  const map = { ...stageIdMap };
  (others || []).forEach((o) => (o.cost_centres || []).forEach((s) => { if (byName[key(s.name)]) map[s.id] = byName[key(s.name)]; }));
  return { quoteIds: [quote.id, ...(others || []).map((o) => o.id)], stageIdMap: map };
}

async function carryQuoteCosts(supabaseAdmin, quote, job, ownStageIdMap) {
  const { quoteIds, stageIdMap } = await optionGroupStages(supabaseAdmin, quote, ownStageIdMap);
  const mapStage = (id) => (id && stageIdMap[id]) || null;
  const moved = { shifts: 0, hours: 0, draws: 0, pos: 0 };

  const { data: shifts, error: tErr } = await supabaseAdmin.from('time_entries')
    .select('id, cost_centre_id, selected_cost_centre_ids, clock_in, clock_out, break_minutes').in('project_id', quoteIds);
  if (tErr) throw tErr;
  for (const t of shifts || []) {
    const picked = (t.selected_cost_centre_ids || []).map(mapStage).filter(Boolean);
    const { error } = await supabaseAdmin.from('time_entries').update({
      project_id: job.id, cost_centre_id: mapStage(t.cost_centre_id), selected_cost_centre_ids: picked.length ? picked : null,
    }).eq('id', t.id);
    if (error) throw error;
    moved.shifts += 1;
    moved.hours += entryHours(t);
  }

  for (const table of ['job_material_usage', 'purchase_orders']) {
    const { data: rows, error: rErr } = await supabaseAdmin.from(table).select('id, cost_centre_id').in('project_id', quoteIds);
    if (rErr) throw rErr;
    for (const r of rows || []) {
      const { error } = await supabaseAdmin.from(table).update({ project_id: job.id, cost_centre_id: mapStage(r.cost_centre_id) }).eq('id', r.id);
      if (error) throw error;
      moved[table === 'purchase_orders' ? 'pos' : 'draws'] += 1;
    }
  }

  // Supplier price requests and the quotes that came back (item 81) follow the job, with their
  // files, so Approve on the job's Supplier quotes tab makes the PO on the job.
  for (const table of ['supplier_quote_requests', 'supplier_quotes']) {
    const { error } = await supabaseAdmin.from(table).update({ project_id: job.id }).in('project_id', quoteIds);
    if (error) throw error;
  }
  const { data: sqDocs } = await supabaseAdmin.from('supplier_quotes').select('document_id').eq('project_id', job.id).not('document_id', 'is', null);
  const sqDocIds = [...new Set((sqDocs || []).map(d => d.document_id))];
  if (sqDocIds.length) {
    const { error } = await supabaseAdmin.from('project_documents').update({ project_id: job.id }).in('id', sqDocIds);
    if (error) throw error;
  }

  const parts = [];
  if (moved.shifts) parts.push(`${moved.shifts} shift${moved.shifts === 1 ? '' : 's'} (${fmtHours(moved.hours)})`);
  if (moved.draws) parts.push(`${moved.draws} Stock draw${moved.draws === 1 ? '' : 's'}`);
  if (moved.pos) parts.push(`${moved.pos} purchase order${moved.pos === 1 ? '' : 's'}`);
  if (parts.length) {
    const { error: logErr } = await supabaseAdmin.from('activity_log').insert({
      entity_type: 'project', entity_id: job.id, action: 'costs_carried_over',
      description: `${parts.join(', ')} carried over from Q${quote.quote_number || ''}`,
    });
    if (logErr) console.error('create-job-from-quote: activity log failed', logErr.message); // the move itself is done
  }
}

// The quote becomes the frozen approved record. pipeline_stage: 'archived'
// takes it off the active Job Pipeline board (dashboard.html) and out of any
// "active projects" view that filters on pipeline_stage - it's a historical
// record now, not something anyone needs to action. quotes.html doesn't
// filter on pipeline_stage (only job_number/status), so this doesn't affect
// its own Approved tab. Done last (F43): a quote not yet approved while its
// job exists tells the next click that an earlier attempt stopped part way.
async function markQuoteApproved(supabaseAdmin, quote, approvedBy, approvalNote) {
  if (quote.status === 'approved' && quote.approved_at) return;
  const { error } = await supabaseAdmin
    .from('projects')
    .update({
      status: 'approved', pipeline_stage: 'archived',
      approved_at: new Date().toISOString(), approved_by: approvedBy, approval_note: approvalNote,
    })
    .eq('id', quote.id);
  if (error) throw error;
}

// A quote with options (item 133: the recommended system and an alternative, each a quote of its
// own on one proposal). Two database functions keep it to one accepted option, each all or nothing:
// claim_quote_option holds the quote for this option before the job is made (a second option
// accepted in the same second is refused), and settle_quote_options, once this option is approved,
// declines the others and makes this one the quote itself. Between them quote_option_take_lead moves
// the quote's lead and referrer onto an accepted alternative once its job exists, so the lead reward
// and the link bonus (which read them from the job's quote) are earned whichever option was chosen.
// A quote with no options passes straight through all three. "Function not found" is let through so
// an approval never fails in the minutes between a deploy and its migration (20270103000000).
const optionsNotThereYet = (error) => !!error && error.code === 'PGRST202';
async function holdQuoteForOption(supabaseAdmin, quoteId) {
  const { data, error } = await supabaseAdmin.rpc('claim_quote_option', { p_quote_id: quoteId });
  if (optionsNotThereYet(error)) return;
  if (error) throw error;
  if (data === 'taken') throw new Error('Another option on this quote has already been accepted. Please contact us if you would like to change it.');
  if (data === 'declined') throw new Error('This quote was declined. Please contact us if you would like to go ahead.');
  if (data !== 'ok') throw new Error('Quote not found');
}
// One of the options' database steps by name (quote_option_take_lead, settle_quote_options).
async function optionStep(supabaseAdmin, fn, quoteId) {
  const { error } = await supabaseAdmin.rpc(fn, { p_quote_id: quoteId });
  if (error && !optionsNotThereYet(error)) throw error;
}

// The job's stages are the quote's in the same order (inserted above, or read back on a retry).
function quoteToJobStages(quoteStages, jobStages) {
  return Object.fromEntries(quoteStages.map((s, i) => [s.id, jobStages[i] && jobStages[i].id]));
}

// A job made moments ago is still being finished by the call that made it (a double tap, or the client and
// staff approving together). Netlify stops a function long before this, so a half-made job older than this
// is an earlier attempt that failed, and the next click finishes it.
const STILL_BEING_MADE_MS = 60 * 1000;

async function createJobFromQuote(supabaseAdmin, { quoteId, approvedBy = null, approvalNote = null }) {
  const { data: quote, error: quoteErr } = await supabaseAdmin
    .from('projects')
    .select('*, cost_centres(*, cost_centre_line_items(*), cost_centre_photo_groups(*))')
    .eq('id', quoteId)
    .single();
  if (quoteErr || !quote) throw new Error('Quote not found');
  await holdQuoteForOption(supabaseAdmin, quoteId);

  // Idempotent: if a job has already been created from this quote (a
  // re-click, or the page reloading before a redirect landed), hand back
  // the existing one rather than creating a second. Whole means its deposit
  // was raised, or none was due and it moved on from quote_approved; a job
  // that is neither, and older than a minute, is finished below (F43).
  const { data: existingJob } = await supabaseAdmin
    .from('projects')
    .select('*')
    .eq('source_quote_id', quoteId)
    .maybeSingle();
  let job = existingJob;
  if (existingJob) {
    const { data: existingInvoice } = await supabaseAdmin
      .from('invoices')
      .select('invoice_token')
      .eq('project_id', existingJob.id)
      .eq('description', 'Deposit')
      .maybeSingle();
    const whole = !!existingInvoice || existingJob.pipeline_stage !== 'quote_approved';
    const stillBeingMade = Date.now() - new Date(existingJob.created_at).getTime() < STILL_BEING_MADE_MS;
    if (whole || stillBeingMade) {
      if (whole) {
        await markQuoteApproved(supabaseAdmin, quote, approvedBy, approvalNote);
        await optionStep(supabaseAdmin, 'settle_quote_options', quoteId);
      }
      return { jobId: existingJob.id, jobNumber: existingJob.job_number, invoiceToken: existingInvoice?.invoice_token || null };
    }
  } else {
    const { data: insertedJob, error: jobErr } = await supabaseAdmin
      .from('projects')
      .insert({
        name: quote.name,
        client_id: quote.client_id,
        rate_card_id: quote.rate_card_id,  // the level the client approved at (item 46), not the client's default
        client_name: quote.client_name,
        client_email: quote.client_email,
        client_phone: quote.client_phone,
        client_address: quote.client_address,
        client_site_id: quote.client_site_id,
        sow_text: quote.sow_text,
        installer_summary: quote.installer_summary,
        installer_summary_generated_at: quote.installer_summary_generated_at,
        installer_summary_hash: quote.installer_summary_hash,
        proposal_subtitle: quote.proposal_subtitle,
        terms_text: quote.terms_text,
        deposit_percent: quote.deposit_percent,
        pylon_link: quote.pylon_link,
        pylon_project_id: quote.pylon_project_id,
        pylon_data: quote.pylon_data,
        reference_photos: quote.reference_photos,
        cover_photos: quote.cover_photos,
        proposal_template: quote.proposal_template,
        template_answers: quote.template_answers,
        // The NMI from step 1 (typed, or read off the bill) so the job and its handover check do not ask again.
        nmi: quote.nmi || String((quote.template_answers || {}).nmi || (quote.bill_reading || {}).nmi || '').trim().slice(0, 11) || null,
        // The proposal's savings and investment pages, the scope brief and documents, and the site visit
        // answer go with the job, so the job's quote PDF (rebuilt on every stage save) still shows what the
        // client approved (bug review F3).
        bill_reading: quote.bill_reading,
        roi_inputs: quote.roi_inputs,
        // the site's sun figures the estimate ran on (item 75), and where the site is (weather, item 4)
        site_sun: quote.site_sun, lat: quote.lat, lng: quote.lng,
        show_roi: quote.show_roi,
        show_investment_breakdown: quote.show_investment_breakdown,
        battery_kwh: quote.battery_kwh,
        sow_brief: quote.sow_brief,
        sow_documents: quote.sow_documents,
        needs_site_visit: quote.needs_site_visit,
        site_visit_decision: quote.site_visit_decision,
        site_visit_reason: quote.site_visit_reason,
        // STC and BSTC credits live on the quote (item 27); the stage each is claimed with is
        // re-pointed at the job's own stages below.
        stc_quantity: quote.stc_quantity, stc_system_kw: quote.stc_system_kw, stc_zone_rating: quote.stc_zone_rating,
        stc_install_year: quote.stc_install_year, stc_price_per_certificate: quote.stc_price_per_certificate, stc_total: quote.stc_total || 0,
        bstc_quantity: quote.bstc_quantity, bstc_price_per_certificate: quote.bstc_price_per_certificate, bstc_total: quote.bstc_total || 0,
        bstc_not_claimed: !!quote.bstc_not_claimed,
        laha_approved: quote.laha_approved,
        estimate_disclaimer_text: quote.estimate_disclaimer_text,
        project_manager_contact_id: quote.project_manager_contact_id,
        site_contact_id: quote.site_contact_id,
        job_contact_id: quote.job_contact_id,
        sales_contact_id: quote.sales_contact_id,
        accounts_contact_id: quote.accounts_contact_id,
        source_quote_id: quote.id,
        // the client's signature and how it was approved stay with the job's own quote PDF
        system_products: quote.system_products, // the exact parts picked on the quote (item 133)
        accepted_signed_by_name: quote.accepted_signed_by_name,
        accepted_signature_data_url: quote.accepted_signature_data_url,
        approved_at: new Date().toISOString(),
        approval_note: approvalNote,
        pipeline_stage: 'quote_approved',
        status: 'in_progress',
      })
      .select()
      .single();
    if (jobErr) {
      // Two approvals at the same moment (double tap, client and staff together): the unique index on
      // source_quote_id (migration 20261101000000) lets only one job in. Hand back that one.
      if (jobErr.code === '23505') return createJobFromQuote(supabaseAdmin, { quoteId, approvedBy, approvalNote });
      // no job was made, so this option lets go of the quote again (it holds nothing to finish)
      await supabaseAdmin.from('projects').update({ chosen_option_id: null, chosen_option_at: null }).eq('id', quote.alternative_of || quote.id).eq('chosen_option_id', quote.id);
      throw jobErr;
    }
    job = insertedJob;
  }

  // From here on each step is skipped when an earlier attempt already did it (F43).
  const retry = !!existingJob;
  const stages = (quote.cost_centres || []).slice().sort((a, b) => a.sort_order - b.sort_order);
  let newStages = [];
  if (retry) {
    const { data: haveStages, error: haveErr } = await supabaseAdmin.from('cost_centres').select('*').eq('project_id', job.id).order('sort_order');
    if (haveErr) throw haveErr;
    newStages = haveStages || [];
  }
  if (!newStages.length && stages.length) {
    const { data: insertedStages, error: stagesErr } = await supabaseAdmin
      .from('cost_centres')
      .insert(stages.map(s => ({
        project_id: job.id,
        name: s.name,
        description: s.description,
        sort_order: s.sort_order,
        markup_percent: s.markup_percent,
        estimated_labour_cost: s.estimated_labour_cost,
        estimated_material_cost: s.estimated_material_cost,
        quoted_amount: s.quoted_amount,
        stc_quantity: s.stc_quantity,
        stc_total: s.stc_total,
        stc_system_kw: s.stc_system_kw,
        stc_zone_rating: s.stc_zone_rating,
        stc_install_year: s.stc_install_year,
        stc_price_per_certificate: s.stc_price_per_certificate,
      })))
      .select();
    if (stagesErr) throw stagesErr;
    newStages = insertedStages || [];

    // The credits' claim stages point at the quote's stages; point them at the job's copies.
    const stageIdMap = quoteToJobStages(stages, newStages);
    const creditStages = {};
    if (quote.stc_cost_centre_id && stageIdMap[quote.stc_cost_centre_id]) creditStages.stc_cost_centre_id = stageIdMap[quote.stc_cost_centre_id];
    if (quote.bstc_cost_centre_id && stageIdMap[quote.bstc_cost_centre_id]) creditStages.bstc_cost_centre_id = stageIdMap[quote.bstc_cost_centre_id];
    if (Object.keys(creditStages).length) {
      const { error: csErr } = await supabaseAdmin.from('projects').update(creditStages).eq('id', job.id);
      if (csErr) throw csErr;
    }

    const allLineItems = [];
    const allPhotoGroups = [];
    stages.forEach((s, i) => {
      (s.cost_centre_line_items || []).forEach(li => {
        allLineItems.push({
          cost_centre_id: newStages[i].id,
          description: li.description,
          item_type: li.item_type,
          quantity: li.quantity,
          unit_cost: li.unit_cost,
          rate_tier_id: li.rate_tier_id,
          sort_order: li.sort_order,
          // prebuild grouping, so the job's quote shows the client line, not every component
          prebuild_group_id: li.prebuild_group_id,
          prebuild_client_description: li.prebuild_client_description,
          prebuild_base_quantity: li.prebuild_base_quantity,
        });
      });
      (s.cost_centre_photo_groups || []).forEach(pg => {
        allPhotoGroups.push({
          cost_centre_id: newStages[i].id,
          description: pg.description,
          photos: pg.photos,
          sort_order: pg.sort_order,
        });
      });
    });
    if (allLineItems.length) {
      const { error: liErr } = await supabaseAdmin.from('cost_centre_line_items').insert(allLineItems);
      if (liErr) throw liErr;
    }
    if (allPhotoGroups.length) {
      const { error: pgErr } = await supabaseAdmin.from('cost_centre_photo_groups').insert(allPhotoGroups);
      if (pgErr) throw pgErr;
    }
  }

  await carryQuoteCosts(supabaseAdmin, quote, job, quoteToJobStages(stages, newStages));

  // The quote's contacts (Contacts tab) go with the job, a typed Other role (role_label, item 167) included.
  const { data: haveContacts } = retry ? await supabaseAdmin.from('job_contacts').select('id').eq('project_id', job.id).limit(1) : { data: [] };
  if (!(haveContacts || []).length) {
    const { data: contacts } = await supabaseAdmin.from('job_contacts').select('side, role, role_label, name, company, phone, email, notes, profile_id, client_contact_id, sort_order, created_by, paperwork, gets_bookings, auto, ticks_by_hand').eq('project_id', quote.id);
    if (contacts && contacts.length) {
      const { error: jcErr } = await supabaseAdmin.from('job_contacts').insert(contacts.map((c) => ({ ...c, project_id: job.id })));
      if (jcErr) throw jcErr;
    }
  }
  // then the client card, the quote's writer and the bookings fill in the rest (backlog item 140)
  const { error: fillErr } = await supabaseAdmin.rpc('fill_job_contacts', { p_project_id: job.id });
  if (fillErr) console.error('fill_job_contacts failed:', fillErr.message);

  // The agreed payment milestones go with the job too.
  const { data: haveMilestones } = retry ? await supabaseAdmin.from('payment_milestones').select('id').eq('project_id', job.id).limit(1) : { data: [] };
  if (!(haveMilestones || []).length) {
    const { data: milestones } = await supabaseAdmin.from('payment_milestones').select('label, percent, sort_order').eq('project_id', quote.id);
    if (milestones && milestones.length) {
      const { error: msErr } = await supabaseAdmin.from('payment_milestones').insert(milestones.map(m => ({ ...m, project_id: job.id })));
      if (msErr) throw msErr;
    }
  }

  // Best-effort, doesn't block job creation if it fails - see
  // create-default-job-tasks.js.
  const { data: haveTasks } = retry ? await supabaseAdmin.from('job_tasks').select('id').eq('project_id', job.id).limit(1) : { data: [] };
  if (!(haveTasks || []).length) await createDefaultJobTasks(supabaseAdmin, job, newStages);

  const invoiceToken = await raiseDepositInvoice(supabaseAdmin, job, newStages, approvedBy);
  // No deposit invoice means nothing will ever fire the deposit-paid
  // webhook for this job - move it past that stage immediately instead
  // of leaving it stuck at 'quote_approved' forever.
  if (!invoiceToken) await advanceToActionOrReady(supabaseAdmin, job.id);

  // The job goes on the Plan in the first gap that fits and the quoter is asked to confirm the dates
  // with the client (item 92). Best effort: the plan never stops a job being made.
  try { await jobPlan().placeJobWindow(supabaseAdmin, { quote, job }); } catch (e) { console.error('create-job-from-quote: could not place the job on the plan', e.message); }
  // A referred quote earns its referrer's lead reward now, the amount fixed (item 74b, lead_reward_earn).
  // Best effort: it never stops a job being made, and calling it twice does nothing. First an accepted
  // alternative takes the quote's lead and referrer (item 133), or the two below would find neither.
  try { await optionStep(supabaseAdmin, 'quote_option_take_lead', quoteId); } catch (e) { console.error('create-job-from-quote: the lead did not follow the accepted option', e.message); }
  try { const { error: lrErr } = await supabaseAdmin.rpc('lead_reward_earn', { p_job: job.id }); if (lrErr) throw lrErr; } catch (e) { console.error('create-job-from-quote: lead reward not recorded', e.message); }
  // The same for a quote from a staff member's personal link: their link bonus (item 74b 7a, staff_bonus_earn).
  try { const { error: sbErr } = await supabaseAdmin.rpc('staff_bonus_earn', { p_job: job.id }); if (sbErr) throw sbErr; } catch (e) { console.error('create-job-from-quote: link bonus not recorded', e.message); }

  // Last, so a quote still not approved while its job exists marks an attempt that stopped part way.
  await markQuoteApproved(supabaseAdmin, quote, approvedBy, approvalNote);
  await optionStep(supabaseAdmin, 'settle_quote_options', quoteId);

  return { jobId: job.id, jobNumber: job.job_number, invoiceToken };
}

module.exports = { createJobFromQuote, holdQuoteForOption, optionsNotThereYet };
