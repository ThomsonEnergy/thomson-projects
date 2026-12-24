// The Details tab of one incident (the Form 10 boxes), which saves itself (item 17).
// Called by incident.html only: mountIncidentDetails({ panel, incident, project, save, remove }) draws
// the tab into panel and gives back { flush }. flush() saves anything typed now and answers true when
// nothing is left unsaved. The page owns the database: save(updates) writes those incident_reports
// columns and answers an error or nothing, remove() deletes the incident and does the same.
//
// How it saves: a second after typing stops, when a box is left, or as the finger lifts off the
// signature. Only the columns changed since the last good save go, so two people on one incident do
// not undo each other. One save at a time: anything typed during a save goes in the next one. A box
// that cannot be saved as it stands (no incident date, half a date, a job not picked) is held back and
// said so. The form is never drawn again while it is open, so nothing typed is lost to a save.
//
// Uses the page's own box helpers (inp, area, yn, ynVal, g, gn), and hr-shared.js, hr-templates.js,
// supabase-client.js and hold-confirm.js (the Delete button, docs/MOTION.md move 2).

// Column to box, for the plain ones. Ticks, yes/no boxes, the job and the signature are read in read().
const INCIDENT_DETAIL_BOXES = {
  nature: 'd-nature', incident_date: 'd-date', incident_time: 'd-time', title: 'd-title', site_location: 'd-location',
  description: 'd-description', activity: 'd-activity', immediate_actions: 'd-immediate', property_damage: 'd-damage',
  report_received_by: 'd-recv', report_received_phone: 'd-recv-phone',
  injured_profile_id: 'd-inj-staff', injured_name: 'd-inj-name', injured_occupation: 'd-inj-occ', injured_address: 'd-inj-addr',
  injured_dob: 'd-inj-dob', injured_phone: 'd-inj-phone', injured_employer: 'd-inj-emp',
  injury_nature: 'd-injury', body_location_notes: 'd-body-notes', treatment_on_site: 'd-treat', treating_person: 'd-treater',
  doctor_or_hospital: 'd-doctor', root_cause: 'd-root', investigation_findings: 'd-findings',
  completed_by_name: 'd-by', completed_by_position: 'd-by-pos', completed_date: 'd-by-date',
};
// The date and time boxes, with what to call them when one is half typed.
const INCIDENT_DETAIL_DATES = {
  incident_date: 'the date of the incident', incident_time: 'the time of the incident',
  injured_dob: 'the date of birth', completed_date: 'the completed date',
};

function incidentDetailsHtml(r, project) {
  const staffOpts = HR.staff.map(s => `<option value="${s.id}" ${s.id === r.injured_profile_id ? 'selected' : ''}>${escapeHtml(s.full_name)}</option>`).join('');
  const sig = hrSafeSig(r.completed_signature_data_url);
  return `
    <div class="inc-details-head"><h2>Details</h2><span id="d-state" role="status" aria-live="polite"></span></div>
    <div class="inc-grid">
    <div class="card">
      <h2>What happened</h2>
      <div class="grid cols-3">
        <div><label style="margin-top:0">Type</label><select id="d-nature">${Object.entries(INCIDENT_NATURE_LABELS).map(([k, l]) => `<option value="${k}" ${k === r.nature ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div><label style="margin-top:0">Date</label>${inp('d-date', r.incident_date, 'date')}</div>
        <div><label style="margin-top:0">Time</label>${inp('d-time', r.incident_time ? String(r.incident_time).slice(0, 5) : '', 'time')}</div>
      </div>
      <label>Summary (one line)</label>${inp('d-title', r.title)}
      <label>Job</label>
      <input id="d-job" value="${escapeHtml(projectRef(project))}" placeholder="Search job number, client or address" autocomplete="off" />
      <div id="d-job-results"></div>
      <label>Exact location</label>${inp('d-location', r.site_location)}
      <label>Description of incident</label>${area('d-description', r.description, 'What happened, in order, in plain words. Who did what, when.')}
      <label>Activity being done at the time</label>${area('d-activity', r.activity)}
      <label>Immediate response actions (eg barricades, isolation of power) to stabilise the situation</label>${area('d-immediate', r.immediate_actions)}
      <label>Damage to equipment or property</label>${area('d-damage', r.property_damage, 'e.g. Side cutters destroyed, cable end burnt')}
      <div class="grid cols-2">
        <div><label>Who received the report</label>${inp('d-recv', r.report_received_by)}</div>
        <div><label>Their phone</label>${inp('d-recv-phone', r.report_received_phone, 'tel')}</div>
      </div>
    </div>

    <div class="card">
      <h2>Injury and treatment</h2>
      <p class="subtitle">Leave blank for a near miss or damage only.</p>
      <label>Injured staff member (fills in their details)</label>
      <select id="d-inj-staff"><option value="">-- Not staff / nobody injured --</option>${staffOpts}</select>
      <div class="grid cols-2">
        <div><label>Name</label>${inp('d-inj-name', r.injured_name)}</div>
        <div><label>Occupation</label>${inp('d-inj-occ', r.injured_occupation)}</div>
      </div>
      <label>Address</label>${inp('d-inj-addr', r.injured_address)}
      <div class="grid cols-3">
        <div><label>Date of birth</label>${inp('d-inj-dob', r.injured_dob, 'date')}</div>
        <div><label>Phone</label>${inp('d-inj-phone', r.injured_phone, 'tel')}</div>
        <div><label>Employer</label>${inp('d-inj-emp', r.injured_employer)}</div>
      </div>
      <label>Nature of injury (eg fracture, burn, sprain, foreign body in eye)</label>${inp('d-injury', r.injury_nature)}
      <label>Body location</label>
      <div id="d-body">${BODY_LOCATIONS.map(b => `<label class="chip-check"><input type="checkbox" value="${b}" ${(r.body_locations || []).includes(b) ? 'checked' : ''} /> ${b}</label>`).join('')}</div>
      ${inp('d-body-notes', r.body_location_notes, 'text', 'placeholder="More detail"')}
      <div class="grid cols-2">
        <div><label>Treatment given on site</label>${inp('d-treat', r.treatment_on_site)}</div>
        <div><label>Treating person</label>${inp('d-treater', r.treating_person)}</div>
      </div>
      <div class="grid cols-3">
        <div><label>Referred for further treatment?</label>${yn('d-referral', r.referral)}</div>
        <div><label>Doctor or hospital</label>${inp('d-doctor', r.doctor_or_hospital)}</div>
        <div><label>Medical certificate received?</label>${yn('d-cert', r.medical_cert_received)}</div>
      </div>
    </div>

    <div class="card">
      <h2>Investigation</h2>
      <label style="margin-top:0">Root cause</label>${area('d-root', r.root_cause, 'e.g. Circuit was energised without verifying the installation was complete and safe; cable was cut without testing for dead')}
      <label>Findings</label>${area('d-findings', r.investigation_findings)}
    </div>

    <div class="card">
      <h2>Completed by</h2>
      <div class="grid cols-3">
        <div><label style="margin-top:0">Name</label>${inp('d-by', r.completed_by_name)}</div>
        <div><label style="margin-top:0">Position</label>${inp('d-by-pos', r.completed_by_position)}</div>
        <div><label style="margin-top:0">Date</label>${inp('d-by-date', r.completed_date, 'date')}</div>
      </div>
      <label>Signature</label>
      ${sig ? `<div id="d-sig-existing"><img src="${sig}" alt="Signature" style="max-width:220px; background:#fff; border-radius:6px; display:block;" /><button type="button" class="secondary" id="d-sig-redo" style="font-size:12px; padding:5px 10px; margin-top:6px;">Sign again</button></div>` : ''}
      <div id="d-sig" style="${sig ? 'display:none;' : ''}"></div>
    </div>
    </div>
    <div class="inc-delete">
      <button type="button" class="danger" id="d-delete" title="Hold to delete">Hold to delete</button>
      <span class="subtitle">Deletes this incident with its people, evidence and actions. Letters issued from it are kept. WHS records should normally be kept for at least 5 years.</span>
    </div>`;
}

function mountIncidentDetails({ panel, incident, project, save, remove }) {
  panel.innerHTML = incidentDetailsHtml(incident, project);
  const q = (id) => document.getElementById(id);
  const job = q('d-job'), jobResults = q('d-job-results'), stateEl = q('d-state');

  // ----- what the boxes hold, against what is saved -----
  let picked = project || null;                                   // the job last picked from the list
  let signature = incident.completed_signature_data_url || null;
  const read = () => {
    const v = {};
    Object.entries(INCIDENT_DETAIL_BOXES).forEach(([col, id]) => { v[col] = gn(id); });
    v.project_id = job.value.trim() && picked ? picked.id : null;
    v.body_locations = [...panel.querySelectorAll('#d-body input:checked')].map(c => c.value);
    v.referral = ynVal(g('d-referral'));
    v.medical_cert_received = ynVal(g('d-cert'));
    v.completed_signature_data_url = signature;
    return v;
  };
  // Columns that cannot be saved as they stand, with the words for it.
  const heldBack = () => {
    const held = {};
    if (job.value.trim() && job.value.trim() !== projectRef(picked).trim()) held.project_id = 'pick the job from the list';
    Object.entries(INCIDENT_DETAIL_DATES).forEach(([col, name]) => {
      const el = q(INCIDENT_DETAIL_BOXES[col]);
      // a year still being typed reads as 0002, then 0020
      if (el.validity.badInput || (el.type === 'date' && el.value && !/^(19|20)\d\d-/.test(el.value))) held[col] = `finish ${name}`;
    });
    if (!held.incident_date && !g('d-date')) held.incident_date = `enter ${INCIDENT_DETAIL_DATES.incident_date}`;
    return held;
  };
  const saved = read();
  const changes = () => {
    const now = read(), held = heldBack();
    const cols = Object.keys(now).filter(c => !held[c] && JSON.stringify(now[c]) !== JSON.stringify(saved[c]));
    return { updates: Object.fromEntries(cols.map(c => [c, now[c]])), any: cols.length > 0, held: Object.values(held) };
  };

  // ----- saving -----
  let timer = null, sending = null, again = false, failed = null, savedAt = null, stopped = false;
  function show() {
    if (stopped) return;
    const { any, held } = changes();
    let html = '<span class="subtitle">Saves as you type</span>';
    if (sending || (any && timer && !failed)) html = 'Saving...';
    else if (failed) html = `<span style="color:var(--red);">Not saved: ${escapeHtml(failed.code === 'PGRST116' ? 'this incident is no longer there.' : friendlyError(failed))}</span> <button type="button" class="secondary" id="d-retry">Try again</button>`;
    else if (held.length) html = `<span style="color:var(--amber);">Not saved yet: ${escapeHtml(held.join(', '))}.</span>`;
    else if (savedAt) html = `<span style="color:var(--green);">Saved ${savedAt.toLocaleTimeString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })}</span>`;
    if (stateEl.dataset.now === html) return;   // the same words stay put, so Try again is not swapped under a tap
    stateEl.dataset.now = html;
    stateEl.innerHTML = html;
    if (q('d-retry')) q('d-retry').addEventListener('click', flush);
  }
  async function send() {
    do {
      again = false;
      const { updates, any } = changes();
      if (!any) { failed = null; return; }
      let error;
      try { error = await save(updates); } catch (err) { error = err; }
      if (stopped) return;
      failed = error || null;
      if (!failed) { Object.assign(saved, updates); savedAt = new Date(); }
    } while (again && !failed);
  }
  async function flush() {
    clearTimeout(timer); timer = null;
    if (stopped) return true;
    if (sending) again = true;
    else { sending = send().finally(() => { sending = null; show(); }); show(); }
    await sending;
    return !unsaved();
  }
  const unsaved = () => {
    if (stopped) return false;
    const { any, held } = changes();
    return !!sending || any || held.length > 0;
  };
  const saveIfChanged = () => { if (timer || changes().any) flush(); };

  panel.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(flush, 1000); show(); });
  panel.addEventListener('change', (e) => { if (e.target.matches('select, input[type=checkbox]')) flush(); });
  panel.addEventListener('focusout', saveIfChanged);
  window.addEventListener('online', () => { if (failed) flush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveIfChanged(); });   // a phone that switches app may not come back to this tab
  window.addEventListener('beforeunload', (e) => { if (unsaved()) { e.preventDefault(); e.returnValue = ''; } });

  // ----- signature: saved as the finger lifts. Sign again keeps the old one until there is a new one, or Clear -----
  const pad = createSignaturePad(q('d-sig'), 120);
  const canvas = q('d-sig').querySelector('canvas');
  let down = false, drew = false;
  canvas.addEventListener('pointerdown', () => { down = true; drew = false; });
  canvas.addEventListener('pointermove', () => { if (down) drew = true; });
  ['pointerup', 'pointercancel'].forEach(ev => canvas.addEventListener(ev, () => {
    down = false;
    if (drew) { signature = pad.toDataURL(); flush(); }   // a tap draws nothing, so it is not a signature
  }));
  q('d-sig').querySelector('button').addEventListener('click', () => { signature = null; flush(); });
  if (q('d-sig-redo')) q('d-sig-redo').addEventListener('click', () => { q('d-sig-existing').remove(); q('d-sig').style.display = ''; });

  // ----- job search -----
  let searchTimer = null;
  job.addEventListener('input', () => {
    clearTimeout(searchTimer);
    if (!job.value.trim()) { picked = null; jobResults.innerHTML = ''; return; }
    searchTimer = setTimeout(async () => {
      const results = await searchProjects(job.value, 8);
      jobResults.innerHTML = results.map((p, i) => `<div class="project-list-item d-pick" data-i="${i}" style="cursor:pointer; padding:6px 4px;"><div><div class="name" style="font-size:13px;">${escapeHtml(projectRef(p))}</div><div class="meta">${escapeHtml(p.client_address || p.client_name || '')}</div></div></div>`).join('');
      jobResults.querySelectorAll('.d-pick').forEach(d => d.addEventListener('click', () => {
        picked = results[Number(d.dataset.i)];
        job.value = projectRef(picked);
        if (!g('d-location')) q('d-location').value = picked.client_address || '';
        jobResults.innerHTML = '';
        flush();
      }));
    }, 250);
  });

  // ----- injured staff member: fills in what we hold on them -----
  let detailsOf = incident.injured_profile_id || null;   // whose details are in the boxes, when they came from a pick
  q('d-inj-staff').addEventListener('change', async (e) => {
    const s = HR.staff.find(x => x.id === e.target.value);
    if (!s) {   // not staff: the last staff member's private details go, and from here the name says whose they are
      if (detailsOf) { q('d-inj-dob').value = ''; q('d-inj-addr').value = ''; }
      detailsOf = null;
      return;
    }
    // All of it changes in one go, before this pick saves itself: another person's date of birth and
    // address must never be saved against this one. Typed by hand under this same name (all of it, or just
    // the first name), they stay.
    const words = (name) => String(name || '').toLowerCase().split(/[^a-z'-]+/).filter(w => w.length > 1);
    const typed = words(g('d-inj-name'));
    const same = detailsOf ? detailsOf === s.id : typed.length > 0 && typed.every(w => words(s.full_name).includes(w));
    detailsOf = s.id;
    q('d-inj-name').value = s.full_name || '';
    q('d-inj-occ').value = s.job_title || '';
    q('d-inj-phone').value = s.mobile_number || '';
    q('d-inj-emp').value = HR.company.company_name;
    if (!same) { q('d-inj-dob').value = ''; q('d-inj-addr').value = ''; }
    const { data: sens, error } = await supabaseClient.from('profiles_sensitive_secure').select('*').eq('id', s.id).maybeSingle();
    if (e.target.value !== s.id) return;   // someone else was picked while this was read
    if (error) { showToast('Could not load their date of birth and address. Type them in.', { error: true }); return; }
    // what is already there stays
    if (sens && !g('d-inj-dob')) q('d-inj-dob').value = sens.date_of_birth || '';
    if (sens && !g('d-inj-addr')) q('d-inj-addr').value = [sens.residential_address, sens.residential_suburb, sens.residential_state, sens.residential_postcode].filter(Boolean).join(', ');
    flush();
  });

  // ----- delete: hold, no popup. Nothing typed is saved, or asked about, once it starts -----
  const del = q('d-delete');
  loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function').then(() => holdToConfirm(del, async () => {
    stopped = true;
    clearTimeout(timer); timer = null;
    del.disabled = true;
    let error;
    try { error = await remove(); } catch (err) { error = err; }
    if (!error) return;
    stopped = false;
    del.disabled = false;
    showToast(`Not deleted: ${friendlyError(error)}`, { error: true });
    flush();
  })).catch(() => del.addEventListener('click', () => showToast('Could not load part of the app. Check the connection and try again.', { error: true })));

  show();
  return { flush };
}
