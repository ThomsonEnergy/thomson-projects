// The job's CCEW card, and what the CCEW is up to (item 218). The certificate is done online on the Building
// and Energy Commission's own site: here it is ticked, a copy is kept, or a reason says none is needed.
//   ccewState(project)          'uploaded', 'not_needed', 'ticked' (a tradesman said it is done online, no copy
//                               yet), 'missing' (the job is complete and it is not done), 'later' (it is only due
//                               once the job is complete), or '' for a quote
//   initCcewSection(project)    draws the card in #ccew-section, and again after each change
// Who calls it: project.html and js/job-tiles.js (the closed line and Needs attention). The tick itself comes
// from the sign-off at clock-out (js/job-wrapup.js). Needs supabase-client.js. Writes projects.ccew_file_path
// (files in project-documents under ccew/<job id>) and ccew_not_required_reason.
const CCEW_DUE_STAGES = ['client_handover', 'ready_to_invoice', 'awaiting_payment', 'complete']; // as job_signoff_facts has it

function ccewState(project) {
  if (!project.job_number) return '';
  if (project.ccew_file_path) return 'uploaded';
  if (project.ccew_not_required_reason) return 'not_needed';
  if (project.ccew_done_at) return 'ticked';
  return CCEW_DUE_STAGES.includes(project.pipeline_stage) ? 'missing' : 'later';
}

async function initCcewSection(project) {
  const el = document.getElementById('ccew-section');
  if (!el) return;
  const state = ccewState(project);
  if (state === 'uploaded') {
    el.innerHTML = `
      <div class="success-box" style="margin-bottom:10px;">CCEW uploaded.</div>
      <button type="button" class="secondary" id="ccew-view-btn">View certificate</button>
      <button type="button" class="secondary" id="ccew-replace-btn" style="margin-left:8px;">Replace</button>
      <div id="ccew-view-msg"></div>`;
    el.querySelector('#ccew-replace-btn').addEventListener('click', () => ccewForm(el, project));
    el.querySelector('#ccew-view-btn').addEventListener('click', async () => {
      const msg = el.querySelector('#ccew-view-msg');
      msg.innerHTML = '';
      try {
        // Tab is opened on the tap itself (no await before it) so iPhone Safari does not block it.
        await openSignedDocInNewTab(project.ccew_file_path);
      } catch (err) {
        msg.innerHTML = `<div class="error-box" style="margin-top:10px;">Could not open: ${escapeHtml(friendlyError(err))}</div>`;
      }
    });
  } else if (state === 'not_needed') {
    el.innerHTML = `
      <div class="badge draft" style="margin-bottom:10px; display:inline-block;">Not required</div>
      <p class="subtitle" style="margin-bottom:10px;">${escapeHtml(project.ccew_not_required_reason)}</p>
      <button type="button" class="secondary" id="ccew-change-btn">Upload one instead / change reason</button>`;
    el.querySelector('#ccew-change-btn').addEventListener('click', () => ccewForm(el, project));
  } else if (state === 'ticked') {
    const said = (name) => `<div class="success-box" style="margin-bottom:10px;">Completed online, ticked${name ? ` by ${escapeHtml(name)}` : ''}, ${escapeHtml(dayKeyLabel(sydneyDateKey(new Date(project.ccew_done_at))))}. No copy on the job yet.</div>`;
    ccewForm(el, project, said(''));
    const { data } = project.ccew_done_by ? await supabaseClient.from('profiles').select('full_name').eq('id', project.ccew_done_by).maybeSingle() : {};
    const box = el.querySelector('.success-box');
    if (box && data && ccewState(project) === 'ticked') box.outerHTML = said(data.full_name);
  } else {
    ccewForm(el, project, state === 'later' ? '<p class="subtitle" style="margin:0 0 10px;">CCEW due when the job is complete.</p>' : '');
  }
}

// Upload a copy, or (while it is not ticked as done) say why none is needed
function ccewForm(el, project, top = '') {
  const UPLOAD = 'Upload the CCEW (photo or PDF)';
  el.innerHTML = `${top}
    <label class="btn" id="ccew-upload-btn" style="margin:0; cursor:pointer;">${UPLOAD}<input type="file" id="ccew-file-input" accept="image/*,.pdf,application/pdf" style="display:none;" /></label>
    ${ccewState(project) === 'ticked' ? '' : `<p class="subtitle" style="margin:10px 0 4px;">Or, if this job isn't electrical work and no CCEW applies:</p>
    <input id="ccew-reason-input" placeholder="e.g. Not electrical work" />
    <button type="button" class="secondary" id="ccew-save-reason-btn" style="margin-top:8px;">Save reason</button>`}
    <div id="ccew-msg"></div>`;
  const msg = el.querySelector('#ccew-msg'), upload = el.querySelector('#ccew-upload-btn'), input = el.querySelector('#ccew-file-input'), reasonBtn = el.querySelector('#ccew-save-reason-btn');

  const busy = (on) => {
    input.disabled = on;
    upload.style.opacity = on ? '0.5' : '';
    upload.style.pointerEvents = on ? 'none' : '';
    if (reasonBtn) reasonBtn.disabled = on;
  };
  async function save(btn, words, was, fields) {
    busy(true);
    btn.firstChild.textContent = words;
    msg.innerHTML = '';
    try {
      const change = await fields();
      const { error } = await supabaseClient.from('projects').update(change).eq('id', project.id);
      if (error) throw error;
      Object.assign(project, change);
      await initCcewSection(project);
    } catch (err) {
      msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
      btn.firstChild.textContent = was;
      input.value = '';
      busy(false);
    }
  }
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (file) save(upload, 'Uploading...', UPLOAD, async () => ({ ccew_file_path: await uploadPrivateFile(file, `ccew/${project.id}`), ccew_not_required_reason: null }));
  });
  if (reasonBtn) reasonBtn.addEventListener('click', () => {
    const reason = el.querySelector('#ccew-reason-input').value.trim();
    if (!reason) { msg.innerHTML = '<div class="error-box">Enter a reason.</div>'; return; }
    save(reasonBtn, 'Saving...', 'Save reason', async () => ({ ccew_not_required_reason: reason, ccew_file_path: null }));
  });
}
