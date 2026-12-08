// New hire join link (backlog item 131): the one way to add a person to TEops.
// An admin types the bare details (name, start date, type, hourly rate), checks the contract that
// builds itself beside the form, and gets one private link to text the new hire. The link lasts
// 24 hours and dies when used. On it they set their own password (join.html), then go through
// onboarding. Loaded by settings.html (Users & Roles) and team.html. Needs supabase-client.js
// (escapeHtml, generateContractDraft and the contract field lists).
//   initNewHireCard(btn, listEl, onDone)   wires a New hire button and the "links out" list under it
//   openNewHire({ onDone })                the full-window form
//   renderStaffInvites(el)                 the "links out" list with New link and Cancel
// Calls: create-staff-invite. Reads: staff_invites, onboarding_documents, company_settings.

const NEW_HIRE_TYPES = { casual: 'Casual', full_time: 'Full-time', part_time: 'Part-time' };
const NEW_HIRE_ROLES = { staff: 'Staff', sales: 'Sales', finance: 'Finance', admin: 'Admin' };

function newHireEscAttr(s) { return escapeHtml(s == null ? '' : String(s)).replace(/"/g, '&quot;'); }
function newHireToday() { return new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }); }

function newHireStyles() {
  if (document.getElementById('new-hire-styles')) return;
  const s = document.createElement('style');
  s.id = 'new-hire-styles';
  s.textContent = `
    .nh-overlay { position: fixed; inset: 0; z-index: 100; background: var(--bg); display: flex; flex-direction: column; }
    .nh-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--border); flex-shrink: 0; }
    .nh-head h2 { margin: 0; font-size: 18px; }
    .nh-cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(320px, 440px) 1fr; gap: 12px; padding: 12px 14px; }
    .nh-col { min-height: 0; overflow-y: auto; }
    .nh-col .card { margin: 0; }
    .nh-col label { margin-top: 10px; }
    .nh-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .nh-contract { display: flex; flex-direction: column; height: 100%; }
    .nh-contract textarea { flex: 1; min-height: 260px; font-family: monospace; font-size: 12px; }
    .nh-link { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
    .nh-link button, .nh-link a { flex: 1 1 120px; text-align: center; }
    .nh-invite-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 8px 0; border-bottom: 0.5px solid var(--border); }
    @media (max-width: 800px) {
      .nh-cols { display: block; overflow-y: auto; }
      .nh-col { overflow: visible; margin-bottom: 12px; }
      .nh-contract textarea { min-height: 220px; }
    }`;
  document.head.appendChild(s);
}

async function newHireFetch(body) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const res = await fetch('/.netlify/functions/create-staff-invite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not save. Try again.');
  return data;
}

function newHireLink(token) { return `${location.origin}/join.html?t=${token}`; }
function newHireMessage(name, url) {
  return `Hi ${String(name || '').split(/\s+/)[0]}, welcome to Thomson Energy. Set up your TEops login here (the link works for 24 hours): ${url}`;
}

// What is still in [brackets] after the contract has built itself. The employee's own address is
// meant to stay: it is filled in from what they type in onboarding.
function newHireContractGaps(body) {
  const found = (body.match(/\[(?:insert|full-time)[^\]]*\]/gi) || []).filter(b => b.toLowerCase() !== '[insert employee address]');
  return [...new Set(found)];
}

// The link, with one tap ways to send it. Shown after Make link and after New link.
function newHireLinkHtml(invite, token) {
  const url = newHireLink(token);
  const msg = newHireMessage(invite.full_name, url);
  const until = new Date(invite.expires_at).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const sms = invite.mobile_number ? `<a class="btn secondary" href="sms:${newHireEscAttr(invite.mobile_number.replace(/\s+/g, ''))}?&body=${encodeURIComponent(msg)}">Text it</a>` : '';
  return `
    <div class="success-box" style="margin-top:0;">Link ready for ${escapeHtml(invite.full_name)}. It works once, until ${escapeHtml(until)}.</div>
    <input class="nh-url" readonly value="${newHireEscAttr(url)}" style="margin-top:10px;" />
    <div class="nh-link">
      <button type="button" class="nh-copy">Copy link</button>
      ${navigator.share ? '<button type="button" class="secondary nh-share">Share</button>' : ''}
      ${sms}
    </div>
    <p class="subtitle" style="margin:10px 0 0;">They set their own password, save the app, fill in their details and sign. Finance is told when they finish.</p>`;
}
function newHireWireLink(root, invite, token) {
  const url = newHireLink(token);
  root.querySelector('.nh-copy').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(url); } catch (err) { root.querySelector('.nh-url').select(); document.execCommand('copy'); }
    e.target.textContent = 'Copied';
  });
  const share = root.querySelector('.nh-share');
  if (share) share.addEventListener('click', () => navigator.share({ text: newHireMessage(invite.full_name, url) }).catch(() => {}));
}

async function openNewHire(opts = {}) {
  newHireStyles();
  const overlay = document.createElement('div');
  overlay.className = 'nh-overlay';
  overlay.innerHTML = `
    <div class="nh-head"><h2>New hire</h2><button type="button" class="secondary" id="nh-close">Close</button></div>
    <div class="nh-cols"><p class="subtitle">Loading...</p></div>`;
  document.body.appendChild(overlay);
  const close = () => { overlay.remove(); if (opts.onDone) opts.onDone(); };
  overlay.querySelector('#nh-close').addEventListener('click', close);

  const [{ data: template }, { data: company }] = await Promise.all([
    supabaseClient.from('onboarding_documents').select('body').eq('is_contract', true).maybeSingle(),
    supabaseClient.from('company_settings').select('address').limit(1).maybeSingle(),
  ]);

  overlay.querySelector('.nh-cols').innerHTML = `
    <div class="nh-col"><div class="card" id="nh-form">
      <label style="margin-top:0">Name</label>
      <input id="nh-name" autocomplete="off" placeholder="Jordan Smith" />
      <div class="nh-pair">
        <div><label>Mobile</label><input id="nh-mobile" type="tel" inputmode="tel" autocomplete="off" /></div>
        <div><label>Email (if you have it)</label><input id="nh-email" type="email" autocomplete="off" /></div>
      </div>
      <div class="nh-pair">
        <div><label>Start date</label><input id="nh-start" type="date" /></div>
        <div><label>Hourly rate ($)</label><input id="nh-rate" type="number" step="0.01" min="0" inputmode="decimal" /></div>
      </div>
      <div class="nh-pair">
        <div><label>Type</label><select id="nh-type">${Object.entries(NEW_HIRE_TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
        <div><label>Position</label><input id="nh-title" placeholder="Electrician" /></div>
      </div>
      <details style="margin-top:12px;">
        <summary style="cursor:pointer; font-weight:600;">Overtime rates, role and contract details</summary>
        <div class="nh-pair">
          <div><label>Overtime, first 2 hrs ($)</label><input id="nh-rate-15" type="number" step="0.01" min="0" inputmode="decimal" /></div>
          <div><label>Overtime, after that ($)</label><input id="nh-rate-2" type="number" step="0.01" min="0" inputmode="decimal" /></div>
        </div>
        <div class="nh-pair">
          <div><label>Public holiday ($)</label><input id="nh-rate-25" type="number" step="0.01" min="0" inputmode="decimal" /></div>
          <div><label>Role in TEops</label><select id="nh-role">${Object.entries(NEW_HIRE_ROLES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
        </div>
        <p class="subtitle" style="margin:6px 0 0; font-size:12px;">Overtime rates fill in from the hourly rate (1.5, 2 and 2.5 times). Change them if the agreed amounts differ.</p>
        <div id="nh-answers"></div>
      </details>
      <button type="button" id="nh-make" style="margin-top:16px; width:100%;">Make link</button>
      <div id="nh-msg"></div>
    </div></div>
    <div class="nh-col"><div class="card nh-contract">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <h2 style="margin:0;">Their contract</h2>
        <button type="button" class="secondary" id="nh-rebuild" style="display:none; font-size:12px; padding:5px 10px;">Rebuild from the details</button>
      </div>
      <div id="nh-contract-state" style="margin:6px 0;"></div>
      <textarea id="nh-contract" ${template ? '' : 'style="display:none;"'}></textarea>
    </div></div>`;

  const q = (sel) => overlay.querySelector(sel);
  const num = (sel) => { const v = parseFloat(q(sel).value); return Number.isFinite(v) ? v : null; };
  let handEdited = false;
  const answers = { letter_date: newHireToday(), location_of_work: (company && company.address) || '', hours_day_from: 'Monday', hours_day_to: 'Sunday' };

  // The overtime rates follow the hourly rate until someone types their own.
  const touched = new Set();
  ['#nh-rate-15', '#nh-rate-2', '#nh-rate-25'].forEach(sel => q(sel).addEventListener('input', () => touched.add(sel)));
  function fillOvertime() {
    const base = num('#nh-rate');
    [['#nh-rate-15', 1.5], ['#nh-rate-2', 2], ['#nh-rate-25', 2.5]].forEach(([sel, x]) => {
      if (!touched.has(sel)) q(sel).value = base ? (Math.round(base * x * 100) / 100).toFixed(2) : '';
    });
  }

  function draftProfile() {
    const type = q('#nh-type').value;
    return {
      full_name: q('#nh-name').value.trim(), employment_type: type, pay_type: 'hourly',
      employment_start_date: q('#nh-start').value || null,
      ordinary_rate: num('#nh-rate'), rate_1_5x: num('#nh-rate-15'), rate_2x: num('#nh-rate-2'), rate_2_5x: num('#nh-rate-25'),
      has_company_vehicle: false, has_probationary_period: type !== 'casual',
    };
  }

  // The contract questions the template still needs for this type (the same lists the staff editor uses).
  function renderAnswers() {
    const type = q('#nh-type').value;
    if (type !== 'casual' && answers.hours_day_to === 'Sunday') answers.hours_day_to = 'Friday';
    if (type === 'casual' && answers.hours_day_to === 'Friday') answers.hours_day_to = 'Sunday';
    if (type === 'full_time' && !answers.hours_days_count) answers.hours_days_count = '5';
    const fields = [...CONTRACT_ANSWER_FIELDS.filter(f => f.key !== 'position'), ...contractHoursFields(type), ...contractPayFields(draftProfile())];
    q('#nh-answers').innerHTML = `<div class="nh-pair">${fields.map(f => `
      <div><label>${escapeHtml(f.label)}</label>
        <input class="nh-answer" data-key="${f.key}" type="${f.type}" ${f.type === 'number' ? 'step="0.01"' : ''} placeholder="${newHireEscAttr(f.placeholder || '')}" value="${newHireEscAttr(answers[f.key] || '')}" /></div>`).join('')}</div>`;
    q('#nh-answers').querySelectorAll('.nh-answer').forEach(input => input.addEventListener('input', () => { answers[input.dataset.key] = input.value.trim(); rebuild(); }));
  }

  function showContractState() {
    const state = q('#nh-contract-state');
    if (!template) { state.innerHTML = '<p class="subtitle" style="margin:0;">No contract template yet (Settings, Onboarding Documents). The link still works: add the contract on their staff page later.</p>'; return; }
    const gaps = newHireContractGaps(q('#nh-contract').value);
    // The basics are in but the contract still has blanks: open the extra fields that fill them.
    if (gaps.length && q('#nh-name').value.trim() && q('#nh-start').value && num('#nh-rate')) q('#nh-form details').open = true;
    state.innerHTML = gaps.length
      ? `<span class="badge sent">Still to fill</span> <span class="subtitle" style="font-size:12px;">${escapeHtml(gaps.join(', '))}. Until these are filled the contract waits as a draft on their staff page.</span>`
      : '<span class="badge accepted">Ready to sign</span> <span class="subtitle" style="font-size:12px;">Read it through. They sign this in onboarding; their address is added from what they type.</span>';
  }
  function rebuild(force) {
    if (!template) { showContractState(); return; }
    if (handEdited && !force) return;
    handEdited = false;
    q('#nh-rebuild').style.display = 'none';
    q('#nh-contract').value = generateContractDraft(draftProfile(), template.body, { ...answers, position: q('#nh-title').value.trim() });
    showContractState();
  }

  q('#nh-contract').addEventListener('input', () => { handEdited = true; q('#nh-rebuild').style.display = ''; showContractState(); });
  q('#nh-rebuild').addEventListener('click', () => rebuild(true));
  q('#nh-rate').addEventListener('input', () => { fillOvertime(); rebuild(); });
  q('#nh-type').addEventListener('change', () => { renderAnswers(); rebuild(); });
  ['#nh-name', '#nh-start', '#nh-title', '#nh-rate-15', '#nh-rate-2', '#nh-rate-25'].forEach(sel => q(sel).addEventListener('input', () => rebuild()));
  renderAnswers();
  rebuild();
  q('#nh-name').focus();

  q('#nh-make').addEventListener('click', async () => {
    const msg = q('#nh-msg');
    const btn = q('#nh-make');
    const body = q('#nh-contract').value.trim();
    const invite = {
      ...draftProfile(),
      mobile_number: q('#nh-mobile').value.trim(), email: q('#nh-email').value.trim(),
      role: q('#nh-role').value, job_title: q('#nh-title').value.trim(),
      contract_body: template ? body : '', contract_answers: { ...answers, position: q('#nh-title').value.trim() },
      contract_ready: !!template && !!body && newHireContractGaps(body).length === 0,
    };
    if (!invite.full_name) { msg.innerHTML = '<div class="error-box">Type their name.</div>'; return; }
    if (!invite.employment_start_date) { msg.innerHTML = '<div class="error-box">Pick their start date.</div>'; return; }
    if (!invite.ordinary_rate) { msg.innerHTML = '<div class="error-box">Type their hourly rate.</div>'; return; }
    btn.disabled = true; btn.textContent = 'Making the link...';
    try {
      const made = await newHireFetch(invite);
      const form = q('#nh-form');
      form.innerHTML = newHireLinkHtml({ ...invite, expires_at: made.expires_at }, made.token)
        + '<button type="button" class="secondary" id="nh-done" style="margin-top:14px; width:100%;">Done</button>';
      newHireWireLink(form, invite, made.token);
      form.querySelector('#nh-done').addEventListener('click', close);
      q('#nh-contract').readOnly = true;
      q('#nh-rebuild').style.display = 'none';
    } catch (err) {
      msg.innerHTML = `<div class="error-box">${escapeHtml(err.message)}</div>`;
      btn.disabled = false; btn.textContent = 'Make link';
    }
  });
}

// The links that are out and not used yet. A used link's person is in the team list instead.
async function renderStaffInvites(el) {
  newHireStyles();
  const { data, error } = await supabaseClient.from('staff_invites')
    .select('id, full_name, mobile_number, employment_start_date, expires_at')
    .is('used_at', null).is('cancelled_at', null).order('created_at', { ascending: false }).limit(30);
  if (error || !data || !data.length) { el.innerHTML = ''; return; }
  const fmt = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  const stateOf = (i) => new Date(i.expires_at) <= new Date() ? '<span class="badge red">Link ran out</span>' : '<span class="badge sent">Link out</span>';
  el.innerHTML = `<p class="subtitle" style="margin:14px 0 2px;">Waiting on them to join</p>` + data.map(i => `
    <div class="nh-invite-row" data-id="${i.id}">
      <span><strong>${escapeHtml(i.full_name)}</strong> <span class="subtitle">starts ${escapeHtml(i.employment_start_date ? fmt(i.employment_start_date) : '-')}</span> ${stateOf(i)}</span>
      <span style="display:flex; gap:6px;">
        <button type="button" class="secondary nh-renew" style="font-size:12px; padding:5px 10px;">New link</button>
        <button type="button" class="secondary nh-cancel" style="font-size:12px; padding:5px 10px;">Cancel</button>
      </span>
      <div class="nh-renewed" style="flex-basis:100%;"></div>
    </div>`).join('');
  el.querySelectorAll('.nh-invite-row').forEach(row => {
    const invite = data.find(i => i.id === row.dataset.id);
    row.querySelector('.nh-renew').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try {
        const made = await newHireFetch({ action: 'renew', id: invite.id });
        const box = row.querySelector('.nh-renewed');
        box.innerHTML = newHireLinkHtml({ ...invite, expires_at: made.expires_at }, made.token);
        newHireWireLink(box, invite, made.token);
      } catch (err) { alert(err.message); e.target.disabled = false; }
    });
    row.querySelector('.nh-cancel').addEventListener('click', async () => {
      if (!confirm(`Cancel the link for ${invite.full_name}? It stops working straight away.`)) return;
      try { await newHireFetch({ action: 'cancel', id: invite.id }); renderStaffInvites(el); } catch (err) { alert(err.message); }
    });
  });
}

// One call for a page: the button opens the form, the list shows the links that are out, and both
// refresh (with the page's own onDone, e.g. reload the team) when the form closes.
function initNewHireCard(btn, listEl, onDone) {
  const refresh = () => { renderStaffInvites(listEl); if (onDone) onDone(); };
  btn.addEventListener('click', () => openNewHire({ onDone: refresh }));
  renderStaffInvites(listEl);
}
