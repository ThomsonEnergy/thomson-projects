// Job type switch on the job page Summary (5 Nov 2026): a job that did not come from a TEops quote
// (brought across from ServiceM8, or made with "+ New job (no quote)") can be switched between
// Quoted (invoiced as claims against its quoted stages, "Invoice project") and Do and charge
// (invoiced from actual costs, "Invoice actual costs"). Pricing roles only; a job made from a quote
// stays Quoted. Loaded on demand by project.html. Writes projects.proposal_template (new_build or
// direct_job) and an activity log line, then reloads the page so the invoice card follows.
//
// Two more types are do and charge jobs billed from a price list (js/service-lists.js): Disconnect and
// reconnect (item 109) and Subcontract solar install (item 165). Picking one runs service-job.js "setup"
// (the job is marked, its one cost centre becomes the list's first and the sheets are added); refused there
// once the job has an invoice. A price list job stays one, and shows its card under the type
// (js/job-service.js) to everyone on the job.
//
// Change to quote (item 170): beside the type on a job made from a lead by mistake, while nothing is on
// it. Held for a second (js/hold-confirm.js) it deletes the job and its empty stage (deleteProject), puts
// the lead back to New and opens the quote form filled from the lead.

async function renderJobType(project, containerId) {
  const el = document.getElementById(containerId);
  if (!el || !project.job_number || project.source_quote_id) return;
  if (!['new_build', 'direct_job'].includes(project.proposal_template)) return;
  const role = await getMyRole();
  await loadJsOnce('/js/service-lists.js?v=1', () => typeof serviceListOf === 'function');
  if (project.service_price_job) {
    const list = serviceListOf(project.service_list);
    el.innerHTML = `<span class="subtitle">Job type:</span> <strong>${escapeHtml(list.name)}</strong> <span class="subtitle">(billed from the ${escapeHtml(list.listName)})</span><div id="job-service-area" style="margin-top:8px;"></div>`;
    await loadJsOnce('/js/job-service.js?v=3', () => typeof renderJobService === 'function');
    renderJobService(project, document.getElementById('job-service-area'), isPricingRole(role));
    return;
  }
  if (!isPricingRole(role)) return;
  const isDoAndCharge = project.proposal_template === 'direct_job';
  el.innerHTML = `<span class="subtitle">Job type:</span>
    <select id="job-type-select" style="width:auto; display:inline-block; margin-left:6px; padding:4px 8px;">
      <option value="new_build" ${isDoAndCharge ? '' : 'selected'}>Quoted (invoice claims against the quote)</option>
      <option value="direct_job" ${isDoAndCharge ? 'selected' : ''}>Do and charge (invoice actual costs)</option>
      ${Object.values(SERVICE_LISTS).map(l => `<option value="${l.key}">${escapeHtml(l.name)} (invoice from the ${escapeHtml(l.listName)})</option>`).join('')}
    </select>
    <span id="job-to-quote"></span>`;
  renderChangeToQuote(project, el.querySelector('#job-to-quote')).catch(err => console.error('change to quote:', err.message));
  const sel = el.querySelector('#job-type-select');
  sel.addEventListener('change', async () => {
    const to = sel.value;
    const list = SERVICE_LISTS[to];
    if (list) {
      if (!confirm(`Switch ${projectRef(project)} to ${list.name}? It will be billed from the ${list.listName}, not from time. Hours and materials already on the job stay under ${list.centres[0]}. This cannot be switched back.`)) { sel.value = project.proposal_template; return; }
      sel.disabled = true;
      try {
        const { data: { session } } = await supabaseClient.auth.getSession();
        const res = await fetch('/.netlify/functions/service-job', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ action: 'setup', projectId: project.id, list: list.key }) });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.ok) throw new Error(out.error || 'Could not switch the job');
        if (list.confirms) sessionStorage.setItem('te-job-details', project.id); // the details form opens by itself
        location.reload();
      } catch (err) { alert(friendlyError(err)); sel.disabled = false; sel.value = project.proposal_template; }
      return;
    }
    const toText = to === 'direct_job' ? 'Do and charge' : 'Quoted';
    if (!confirm(`Switch ${projectRef(project)} to ${toText}? Invoices already raised are not changed.`)) { sel.value = project.proposal_template; return; }
    sel.disabled = true;
    const { error } = await supabaseClient.from('projects').update({ proposal_template: to }).eq('id', project.id);
    if (error) { alert(friendlyError(error)); sel.disabled = false; sel.value = project.proposal_template; return; }
    await logActivity('project', project.id, 'job_type', `Job type set to ${toText} (was ${isDoAndCharge ? 'Do and charge' : 'Quoted'})`);
    location.reload();
  });
}

const BEFORE_BOOKING = ['ready_to_book', 'job_booked'];

// Everything that makes a job a real one: any row here hides Change to quote. "table!column" is the link
// back to the job, so one request counts the lot. A new table that points at a job goes here too. Page
// views and link taps are left out on purpose; the ones that need more than a count are asked for below.
const JOB_HAS_WORK = ['time_entries', 'schedule_assignments', 'schedule_emails', 'job_windows', 'portal_booking_requests',
  'supplier_bills', 'purchase_orders', 'supplier_quotes', 'supplier_quote_requests', 'invoices', 'payment_milestones', 'lead_rewards', 'job_material_usage',
  'job_service_lines', 'job_sheet_answers', 'job_stcs', 'formbay_forms', 'dnsp_records', 'customer_assets', 'variations', 'job_variation_entries',
  'job_variation_hours', 'job_variation_materials', 'project_photos', 'project_documents', 'project_field_notes', 'site_inspections', 'site_reports',
  'incident_reports', 'staff_bonuses', 'meetings', 'feed_posts', 'chat_messages', 'job_client_messages', 'email_job_links', 'review_requests',
  'quote_compliance_answers', 'quote_save_points'].map(t => `${t}!project_id`)
  .concat(['purchase_order_line_items!destination_job_id', 'purchase_order_line_items!for_job_id', 'project_merges!into_project_id', 'project_merges!from_project_id']);

// True only when the job came from a lead and is as the lead made it: one empty stage, nothing linked,
// and nobody has typed on it. Any failed check throws, so the button is never offered on a guess.
async function isUntouchedLeadJob(project) {
  const id = project.id;
  const read = async (q) => { const { data, error } = await q; if (error) throw error; return data; };
  const any = (table) => supabaseClient.from(table).select('id').limit(1);
  await loadJsOnce('/js/lead-client.js?v=1', () => typeof leadJobFields === 'function');
  const [job, lead, stages, ...linked] = await Promise.all([
    read(supabaseClient.from('projects').select(`*, ${JOB_HAS_WORK.map((t, i) => `n${i}:${t}(count)`).join(', ')}`).eq('id', id).maybeSingle()),
    read(supabaseClient.from('leads').select('*').eq('id', project.lead_id).maybeSingle()),
    read(supabaseClient.from('cost_centres').select('description, quoted_amount, estimated_labour_cost, estimated_material_cost, invoiced_amount, lines:cost_centre_line_items(count), photos:cost_centre_photo_groups(count)').eq('project_id', id)),
    // another job or quote hanging off this one, or already made from the same lead
    read(any('projects').neq('id', id).or(`lead_id.eq.${project.lead_id},source_quote_id.eq.${id},warranty_of_project_id.eq.${id},merged_into_project_id.eq.${id},alternative_of.eq.${id}`)),
    read(any('site_inspections').eq('landed_project_id', id)),
    read(any('meetings').contains('project_ids', [id])),
    read(any('schedule_time_offers').eq('project_id', id)),   // staff may read only some of its columns, so it cannot be counted above
    read(any('job_tasks').eq('project_id', id).or('source_task_id.is.null,completed.is.true')),   // not a next visit task the app copied from an older job there
    read(any('job_contacts').eq('project_id', id).or('auto.is.false,ticks_by_hand.is.true')),   // not the people the app adds by itself when a job is opened
  ]);
  if (!job || !lead || job.source_quote_id || job.merged_into_project_id || !BEFORE_BOOKING.includes(job.pipeline_stage)) return false;
  if (linked.some(rows => rows.length) || JOB_HAS_WORK.some((t, i) => job[`n${i}`][0].count > 0)) return false;
  if (stages.length > 1 || stages.some(s => s.description || s.lines[0].count || s.photos[0].count
    || [s.quoted_amount, s.estimated_labour_cost, s.estimated_material_cost, s.invoiced_amount].some(Number))) return false;
  if (['nmi', 'panel_serial_numbers', 'inverter_serial_numbers', 'ccew_file_path', 'ccew_not_required_reason', 'laha_approved'].some(k => job[k])) return false;
  // what the lead filled in, still as it was; its AI summary can arrive after the job was made
  const asMade = (from) => Object.entries(leadJobFields(from)).every(([k, v]) => String(job[k] || '').trim() === String(v || '').trim());
  return asMade(lead) || asMade({ ...lead, ai_summary: null });
}

async function renderChangeToQuote(project, el) {
  if (!project.lead_id || !BEFORE_BOOKING.includes(project.pipeline_stage) || !await isUntouchedLeadJob(project)) return;
  await loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function');
  el.innerHTML = '<button type="button" class="secondary" title="Made from the lead by mistake? Hold to remove this job and start a quote from the lead" style="font-size:12px; padding:6px 10px; margin-left:6px;">Hold to change to quote</button>';
  const btn = el.querySelector('button');
  const label = btn.textContent;
  const setLead = async (status) => { const { error } = await supabaseClient.from('leads').update({ status }).eq('id', project.lead_id); if (error) throw error; };
  holdToConfirm(btn, async () => {
    btn.disabled = true;
    btn.textContent = 'Changing...';
    let leadIsNew = false;
    try {
      // looked at again now: deleteProject takes POs and invoices with it, and someone may have added one
      if (!await isUntouchedLeadJob(project)) {
        alert(`${projectRef(project)} has something on it now, so it stays a job.`);
        location.reload();
        return;
      }
      // the lead first: once the job is gone, a lead left at Converted would drop off everyone's list
      await setLead('new');
      leadIsNew = true;
      await deleteProject(project.id);
    } catch (err) {
      if (leadIsNew) await setLead('converted').catch(e => console.error('lead not put back to Converted:', e.message));
      alert(friendlyError(err));
      btn.disabled = false;
      btn.textContent = label;
      return;
    }
    location.replace(`/new-project.html?lead_id=${encodeURIComponent(project.lead_id)}&template=new_build`);
  }, 1000);
}
