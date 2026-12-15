// Shared by accept-variation.js (the client signs on the variation page) and
// variation-approval.js (staff record an approval by email, phone or in person).
// Both do the same thing: the fixed-price variation becomes a stage (cost centre)
// on the job at the agreed price, a signed record goes into the job's variations
// history, and the PDFs are remade in the background.

const { startFinalizeDocuments } = require('./start-finalize-documents');
const { stageFromFixedLines } = require('./fixed-variation-lines');
const { checkCreditFits, moneyText } = require('./credit-room');
// the job plan (item 92) is loaded only when used, inside its own try: it can never stop this path
const jobPlan = () => require('./job-plan');
const METHOD_TEXT = { email: 'by email', phone: 'by phone call', in_person: 'in person' };
// The approval time for a day the client said yes (YYYY-MM-DD, Sydney): today is now, an earlier day is
// its middle (2am UTC, about midday in Sydney) so it reads as that day wherever it is shown.
function approvedAtFor(ymd) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  return !ymd || ymd >= today ? new Date().toISOString() : `${ymd}T02:00:00Z`;
}

// how: { method: 'online' | 'email' | 'phone' | 'in_person', signedName, signature, note, approvedBy, emailThreadId, approvedOn }
// approvedOn: the day a person says the client agreed (staff approvals); the moment of signing otherwise
async function approveVariation(supabaseAdmin, entry, how) {
  // The stage carries what the variation was priced with (item 43): labour hours at their rate,
  // materials at cost with the markup, so Edit stages and job costing read like a quoted stage.
  // Lines from before 4 Nov 2026 are sell amounts at markup 0.
  const { rows, labour, materialCost, markup, total } = stageFromFixedLines(entry.fixed_lines);
  if (total === 0) { const e = new Error('This variation has no price on it.'); e.statusCode = 400; throw e; }
  // below $0 it is a credit (item 136): it comes off the next invoice, so the job must still have that much to invoice
  await checkCreditFits(supabaseAdmin, entry.project_id, total);

  // Claim it first: only one approval can move it to approved, so two at the same moment (client
  // signs while staff mark it approved, or a double tap) can't add two stages. Bug review M4.
  const fromStatuses = how.fromStatuses || ['sent'];
  const { data: claimed, error: claimErr } = await supabaseAdmin.from('job_variation_entries')
    .update({ approval_status: 'approved', approved_at: new Date().toISOString() })
    .eq('id', entry.id).in('approval_status', fromStatuses).select('id');
  if (claimErr) throw claimErr;
  if (!claimed || !claimed.length) { const e = new Error('This variation is already approved or is no longer open.'); e.statusCode = 409; throw e; }
  const putBack = () => supabaseAdmin.from('job_variation_entries').update({ approval_status: entry.approval_status, approved_at: null }).eq('id', entry.id).then(() => {}, () => {});

  const name2 = `Variation ${entry.variation_number || ''}: ${entry.description}`.replace(/\s+:/, ':').slice(0, 90);
  const { data: last } = await supabaseAdmin.from('cost_centres').select('sort_order').eq('project_id', entry.project_id).order('sort_order', { ascending: false }).limit(1);
  const nextSort = ((last || [])[0]?.sort_order ?? -1) + 1;

  const { data: centre, error: ccErr } = await supabaseAdmin.from('cost_centres').insert({
    project_id: entry.project_id, name: name2, description: entry.reason || entry.description, sort_order: nextSort,
    estimated_labour_cost: labour, estimated_material_cost: materialCost, markup_percent: markup, quoted_amount: total,
    variation_entry_id: entry.id,
  }).select('id').single();
  if (ccErr) { await putBack(); throw ccErr; }

  const { error: liErr } = await supabaseAdmin.from('cost_centre_line_items').insert(rows.map((r) => ({ cost_centre_id: centre.id, ...r })));
  if (liErr) { await supabaseAdmin.from('cost_centres').delete().eq('id', centre.id); await putBack(); throw liErr; }

  // its own bar on the Plan, sized from its labour hours, straight after the job (item 92); best effort
  try {
    const plan = jobPlan();
    const hours = plan.labourHours([{ cost_centre_line_items: rows }]);
    if (hours > 0) await plan.addVariationWindow(supabaseAdmin, { projectId: entry.project_id, centreId: centre.id, hours, actorId: how.approvedBy || null });
  } catch (e) { console.error('approve-variation: could not add the variation to the plan', e.message); }

  const online = how.method === 'online';
  const who = online ? how.signedName : (entry.client_name || 'the client');
  const howText = online ? `signed by ${how.signedName}${entry.on_site_by ? ' on site' : ''}` : `${METHOD_TEXT[how.method] || 'manually'}${how.note ? ' (' + how.note + ')' : ''}`;
  const now = new Date().toISOString();
  const { error: upErr } = await supabaseAdmin.from('job_variation_entries').update({
    approval_status: 'approved', approved_at: approvedAtFor(how.approvedOn), cost_centre_id: centre.id,
    approval_method: how.method, approval_note: how.note || null, approved_by: how.approvedBy || null,
    approval_email_thread_id: how.emailThreadId || null,
    signed_by_name: online ? how.signedName : null, signature_data_url: online ? how.signature : null,
    declined_at: null, declined_by: null, decline_reason: null, expired: false,
  }).eq('id', entry.id).eq('approval_status', 'approved');
  if (upErr) throw upErr;

  // The signed record, alongside the job's other variations.
  await supabaseAdmin.from('variations').insert({
    project_id: entry.project_id, description: `${name2} - ${entry.reason || 'fixed-price variation'}`,
    changes: [{ cost_centre_id: centre.id, cost_centre_name: name2, old_amount: 0, new_amount: total }],
    total_delta: total, variation_type: 'full', status: 'signed',
    signature_data_url: online ? how.signature : null, signed_by_name: online ? how.signedName : `Approved ${howText}`,
    signed_at: now, created_by: entry.created_by,
  });

  await supabaseAdmin.from('activity_log').insert({
    entity_type: 'project', entity_id: entry.project_id, action: 'variation_approved',
    description: `${name2} approved ${howText} (${moneyText(total)} ex GST)`, changed_by: how.approvedBy || null,
  });
  if (entry.created_by && entry.created_by !== how.approvedBy) {
    await supabaseAdmin.rpc('create_notification', {
      p_user: entry.created_by, p_kind: 'variation', p_title: `Variation approved: ${entry.description}`,
      p_body: `${who} approved it (${moneyText(total)} ex GST). ${total < 0 ? 'The credit comes off the next invoice.' : 'It is now a stage on the job.'}`,
      p_link: `/project.html?id=${entry.project_id}&tab=variations`, p_actor: how.approvedBy || null, p_dedupe: `variation-approved-${entry.id}`,
    });
  }

  // File the old quote PDF as a legacy document, make this variation's signed PDF and a fresh current
  // quote PDF. Runs in the background, so nobody is kept waiting.
  await startFinalizeDocuments({ kind: 'variation_signed', variationId: entry.id });
  return { total, centreId: centre.id };
}

// Item 147: a schedule of rates (do and charge) variation, signed by the client. It already has its
// stage and is billed on the hours and materials logged, so signing only records the client's yes:
// their name and signature, the day, and whether it was on a staff member's device (on_site_by).
// Claimed from 'sent' in one write, so a double tap signs once. The signed PDF is made in the
// background (finalize-quote-documents-background.js, 'variation_signed').
async function signScheduleOfRates(supabaseAdmin, entry, how) {
  const { data: claimed, error } = await supabaseAdmin.from('job_variation_entries').update({
    approval_status: 'approved', approved_at: new Date().toISOString(), approval_method: 'online',
    signed_by_name: how.signedName, signature_data_url: how.signature,
    declined_at: null, declined_by: null, decline_reason: null, expired: false,
  }).eq('id', entry.id).eq('variation_type', 'do_and_charge').eq('approval_status', 'sent').select('id');
  if (error) throw error;
  if (!claimed || !claimed.length) { const e = new Error('This variation is already signed or is no longer open.'); e.statusCode = 409; throw e; }

  const label = `Variation ${entry.variation_number || ''}: ${entry.description}`.replace(/\s+:/, ':').slice(0, 90);
  const estimate = (entry.fixed_lines || []).reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const where = entry.on_site_by ? ' on site' : '';
  await supabaseAdmin.from('activity_log').insert({
    entity_type: 'project', entity_id: entry.project_id, action: 'variation_approved',
    description: `${label} signed by ${how.signedName}${where}: charged at the schedule of rates${estimate ? `, estimate ${moneyText(estimate)} ex GST` : ''}`, changed_by: null,
  });
  if (entry.created_by && entry.created_by !== entry.on_site_by) {
    await supabaseAdmin.rpc('create_notification', {
      p_user: entry.created_by, p_kind: 'variation', p_title: `Variation signed: ${entry.description}`,
      p_body: `${how.signedName} signed it${where}. It is charged at the schedule of rates for what it takes.`,
      p_link: `/project.html?id=${entry.project_id}&tab=variations`, p_actor: null, p_dedupe: `variation-approved-${entry.id}`,
    });
  }
  await startFinalizeDocuments({ kind: 'variation_signed', variationId: entry.id });
}

module.exports = { approveVariation, approvedAtFor, signScheduleOfRates };
