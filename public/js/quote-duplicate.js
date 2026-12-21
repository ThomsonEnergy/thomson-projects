// Copies a quote (moved out of project.html, backlog item 133). Two uses:
//
//   1. "Duplicate as new quote": a new draft quote with its own Q number and "(copy)" on its name.
//   2. An alternative on the same proposal: the copy keeps the quote's number and name, is linked
//      to it (projects.alternative_of) and carries a label ("Fox ESS 27 kWh"). Staff swap the
//      battery in it; the client sees both on the one proposal and picks one when accepting. It
//      is never sent on its own, so it stays off the pipeline board (pipeline_stage 'archived').
//
// Either way the copy takes the client and site, the scope, terms and pictures, the pre-quote
// answers, the STC and BSTC credits, the savings inputs and the bill, the exact parts, the
// contacts, every stage with its line items and photo groups, and the payment stages. Status,
// token, valid-until and the approval fields start fresh.
//
// An alternative is the same job at the same site for the same people, so it also takes what the
// job is made from when it is the option accepted (ALTERNATIVE_ALSO_COPIES): the site's place and
// sun, the meter, the site visit answer, the scope brief and its files, the Pylon design and who
// the contacts are. It does not take the lead or the referrer: one quote per lead, and the
// database hands them to the alternative if it is the one accepted (quote_option_take_lead).
//
// Who calls it: project.html (the Duplicate button, through duplicateQuoteFromButton) and
// js/quote-options.js (Add an alternative). Writes: projects, job_contacts, cost_centres,
// cost_centre_line_items, cost_centre_photo_groups, payment_milestones, and the bill's pages
// through the page's own copyBillDocs. Needs supabaseClient, escapeHtml, friendlyError.

const ALTERNATIVE_ALSO_COPIES = ['lat', 'lng', 'site_sun', 'nmi', 'laha_approved', 'needs_site_visit', 'site_visit_decision', 'site_visit_reason',
  'sow_brief', 'sow_documents', 'pylon_data', 'show_investment_breakdown',
  'accounts_contact_id', 'job_contact_id', 'project_manager_contact_id', 'sales_contact_id', 'site_contact_id'];

// opts: { alternativeOf: the main quote's id, label: the option's name } for an alternative;
// leave both out for a new quote. copyBillDocs(fromId, toId) is the page's bill copier.
// Returns the new quote's id.
async function duplicateQuote(projectId, { alternativeOf = null, label = null, copyBillDocs = null } = {}) {
  const { data: src, error: loadErr } = await supabaseClient
    .from('projects')
    .select('*, cost_centres(*, cost_centre_line_items(*), cost_centre_photo_groups(*)), payment_milestones(*)')
    .eq('id', projectId)
    .single();
  if (loadErr) throw loadErr;

  // A new quote draws its own number, the same draw new-project.html uses. An alternative is the
  // same quote to the client, so it keeps the number. Neither has a job number: that is assigned
  // when a quote is accepted.
  let quoteNumber = src.quote_number;
  if (!alternativeOf) {
    const { data: drawn, error: qErr } = await supabaseClient.rpc('get_next_number', { counter_name: 'quote' });
    if (qErr) throw qErr;
    quoteNumber = drawn;
  }

  const { data: copy, error: insErr } = await supabaseClient
    .from('projects')
    .insert({
      name: alternativeOf ? src.name : `${src.name} (copy)`,
      quote_number: quoteNumber,
      // A fresh draft: status, quote_token, valid_until and the approval and decline fields are left to their defaults.
      pipeline_stage: alternativeOf ? 'archived' : 'draft_quote',
      ...(alternativeOf ? {
        alternative_of: alternativeOf, option_label: label || null, rate_card_id: src.rate_card_id,
        // On a quote not yet sent the alternative is on the proposal from the start. On one the client
        // already has it waits for "Put it on the proposal", so a half-changed copy never shows.
        option_ready_at: src.status === 'draft' ? new Date().toISOString() : null,
        ...Object.fromEntries(ALTERNATIVE_ALSO_COPIES.filter((k) => src[k] !== undefined).map((k) => [k, src[k]])),
      } : {}),
      // Keep the client link, so the next save updates the same client record instead of creating another.
      client_id: src.client_id,
      client_site_id: src.client_site_id, // the site too, so the job made from the copy has one
      client_name: src.client_name,
      client_email: src.client_email,
      client_phone: src.client_phone,
      client_address: src.client_address,
      sow_text: src.sow_text,
      proposal_subtitle: src.proposal_subtitle,
      terms_text: src.terms_text,
      estimate_disclaimer_text: src.estimate_disclaimer_text,
      deposit_percent: src.deposit_percent,
      pylon_link: src.pylon_link,
      pylon_project_id: src.pylon_project_id,
      reference_photos: src.reference_photos,
      cover_photos: src.cover_photos,
      proposal_template: src.proposal_template,
      template_answers: src.template_answers,
      // The quote-level STC and BSTC credits (item 27) and the savings estimate's inputs (item 29)
      // go with the copy, so a "with battery" and "without" pair start from the same facts. The
      // credit stages are pointed at the copied stages below.
      stc_quantity: src.stc_quantity,
      stc_system_kw: src.stc_system_kw,
      stc_zone_rating: src.stc_zone_rating,
      stc_install_year: src.stc_install_year,
      stc_price_per_certificate: src.stc_price_per_certificate,
      stc_total: src.stc_total,
      bstc_quantity: src.bstc_quantity,
      bstc_price_per_certificate: src.bstc_price_per_certificate,
      bstc_total: src.bstc_total,
      bstc_not_claimed: src.bstc_not_claimed,
      battery_kwh: src.battery_kwh,
      show_roi: src.show_roi,
      roi_inputs: src.roi_inputs,
      // the exact parts (item 133); left out on a database that does not have the column yet
      ...(src.system_products !== undefined ? { system_products: src.system_products } : {}),
      bill_reading: src.bill_reading ? { ...src.bill_reading, copied_from: src.quote_number ? `Q${src.quote_number}` : 'the original quote', copied_at: new Date().toISOString() } : null,
    })
    .select()
    .single();
  if (insErr) throw insErr;

  // The quote's contacts (Contacts tab) go with the copy.
  const { data: contacts } = await supabaseClient.from('job_contacts')
    .select('side, role, role_label, name, company, phone, email, notes, profile_id, client_contact_id, sort_order').eq('project_id', projectId);
  if (contacts && contacts.length) {
    const { error } = await supabaseClient.from('job_contacts').insert(contacts.map(c => ({ ...c, project_id: copy.id })));
    if (error) throw error;
  }

  const stages = (src.cost_centres || []).sort((a, b) => a.sort_order - b.sort_order);
  let newStages = [];
  if (stages.length) {
    const { data, error } = await supabaseClient
      .from('cost_centres')
      .insert(stages.map(s => ({
        project_id: copy.id,
        name: s.name,
        description: s.description,
        sort_order: s.sort_order,
        markup_percent: s.markup_percent,
        estimated_labour_cost: s.estimated_labour_cost,
        estimated_material_cost: s.estimated_material_cost,
        quoted_amount: s.quoted_amount,
        stc_total: s.stc_total,
        stc_system_kw: s.stc_system_kw,
        stc_zone_rating: s.stc_zone_rating,
        stc_install_year: s.stc_install_year,
        stc_price_per_certificate: s.stc_price_per_certificate,
      })))
      .select();
    if (error) throw error;
    newStages = data || [];
  }
  const stageMap = Object.fromEntries(stages.map((st, i) => [st.id, newStages[i] && newStages[i].id]));
  if (src.stc_cost_centre_id || src.bstc_cost_centre_id) {
    const { error } = await supabaseClient.from('projects').update({
      stc_cost_centre_id: stageMap[src.stc_cost_centre_id] || null,
      bstc_cost_centre_id: stageMap[src.bstc_cost_centre_id] || null,
    }).eq('id', copy.id);
    if (error) throw error;
  }
  if (src.bill_reading && copyBillDocs) await copyBillDocs(projectId, copy.id);

  const lineItems = [];
  const photoGroups = [];
  stages.forEach((s, i) => {
    // A copied prebuild group keeps its grouping (still one line to the client) but gets a fresh
    // group id per source group: the original's would collide across two now-separate quotes.
    const groupIds = {};
    (s.cost_centre_line_items || []).forEach(li => {
      let groupId = null;
      if (li.prebuild_group_id) {
        if (!groupIds[li.prebuild_group_id]) groupIds[li.prebuild_group_id] = crypto.randomUUID();
        groupId = groupIds[li.prebuild_group_id];
      }
      lineItems.push({
        cost_centre_id: newStages[i].id,
        description: li.description,
        item_type: li.item_type,
        quantity: li.quantity,
        unit_cost: li.unit_cost,
        sort_order: li.sort_order,
        rate_tier_id: li.rate_tier_id,
        prebuild_group_id: groupId,
        prebuild_client_description: li.prebuild_client_description,
        prebuild_base_quantity: li.prebuild_base_quantity,
      });
    });
    (s.cost_centre_photo_groups || []).forEach(pg => {
      photoGroups.push({ cost_centre_id: newStages[i].id, description: pg.description, photos: pg.photos, sort_order: pg.sort_order });
    });
  });
  if (lineItems.length) {
    const { error } = await supabaseClient.from('cost_centre_line_items').insert(lineItems);
    if (error) throw error;
  }
  if (photoGroups.length) {
    const { error } = await supabaseClient.from('cost_centre_photo_groups').insert(photoGroups);
    if (error) throw error;
  }
  const milestones = (src.payment_milestones || []).map(m => ({ project_id: copy.id, label: m.label, percent: m.percent, sort_order: m.sort_order }));
  if (milestones.length) {
    const { error } = await supabaseClient.from('payment_milestones').insert(milestones);
    if (error) throw error;
  }
  return copy.id;
}

// The Duplicate as new quote button: copies, then opens the copy on its Quote tab.
async function duplicateQuoteFromButton(btn, { project, copyBillDocs, msg }) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Duplicating...';
  try {
    const id = await duplicateQuote(project.id, { copyBillDocs });
    window.location.href = `/project.html?id=${id}&tab=quote`;
  } catch (err) {
    if (msg) msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
    btn.disabled = false;
    btn.textContent = label;
  }
}
