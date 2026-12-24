// Settings, My Profile (item 17): a person's own details with one Save. The mobile, qualifications line
// and signature photo tick, their home address and emergency contact, and their licences.
//   loadMyProfile(userId)   reads it all and fills the cards; settings.html calls it once on opening
// Save is one bar at the bottom of the panel (#my-save-bar), shown once something is changed. It writes
// only what changed, so a box nobody touched is never sent, and a card whose read failed is locked: a
// blank box can never save over a real one. After a save the cards are read again, but a box with
// something typed and not saved is left as it is. A photo still saves the moment it is picked.
// Changing the address or emergency contact tells Admin and Finance (trigger trg_notify_staff_details).
// Reads: profiles, profiles_sensitive_secure (address, emergency phone), profiles_pay_rates_secure,
// profile_licences, leave_balances. Writes: profiles, profile_licences. js/profile-tiles.js (phone tiles)
// reads the same boxes by id. Calls loadMySignedDocs, loadMyLetters and loadMyConsent in settings.html.

// column: the box it is typed in. The two lists are read separately, so each locks on its own.
const MY_BOXES = {
  profile: { mobile_number: 'my-profile-mobile', email_signature: 'my-profile-signature', email_signature_include_photo: 'my-profile-sig-photo' },
  contact: {
    emergency_contact_name: 'my-em-name', emergency_contact_phone: 'my-em-phone', emergency_contact_relationship: 'my-em-relationship',
    residential_address: 'my-address', residential_suburb: 'my-suburb', residential_state: 'my-state', residential_postcode: 'my-postcode',
  },
};
const MY_LICENCE_BOXES = { licence_name: '.my-licence-name', licence_number: '.my-licence-number', expiry_date: '.my-licence-expiry', notes: '.my-licence-notes' };
const myDetails = {
  userId: null,
  saved: {},            // column: what is on file. A column missing here is locked
  removed: new Set(),   // licence ids taken off the list, gone at the next Save
  saving: false,
};

(function addMyDetailsStyle() {
  const s = document.createElement('style');
  s.textContent = `
    #my-save-bar { position: sticky; bottom: 0; z-index: 6; display: flex; align-items: center; gap: 12px; padding: 10px 80px calc(10px + env(safe-area-inset-bottom, 0px)) 0; background: var(--bg); border-top: 1px solid var(--border); }
    #my-save-bar[hidden] { display: none; }
    #my-profile-save-btn { position: relative; overflow: hidden; min-width: 120px; min-height: 44px; margin: 0; flex: none; text-align: center; }
    #my-profile-save-btn.busy::after { content: ''; position: absolute; left: 0; bottom: 0; height: 4px; width: 100%; background: currentColor; transform-origin: left; animation: my-save-run 1.6s ease-out both; }
    @keyframes my-save-run { from { transform: scaleX(0); } to { transform: scaleX(.92); } }
    @media (prefers-reduced-motion: reduce) { #my-profile-save-btn.busy::after { animation: none; } }
    #my-profile-msg > div { margin: 0; }
    #my-licences { position: relative; }
    #my-add-licence-btn { font-size: 12px; padding: 6px 10px; margin: 0 0 10px; }
    .my-licence-row { margin-bottom: 12px; padding: 10px; background: var(--surface-2); border-radius: 8px; }
    .my-licence-boxes { display: flex; gap: 8px; align-items: center; margin-bottom: 6px; }
    .my-licence-boxes > input { flex: 1; min-width: 0; margin: 0; }
    .my-licence-boxes > .my-licence-name { flex: 2; }
    @media (min-width: 901px) { #my-save-bar { box-shadow: 0 72px 0 var(--bg); } #my-add-licence-btn { position: absolute; top: 12px; right: 14px; margin: 0; } }
    @media (max-width: 700px) {
      .my-licence-boxes { flex-direction: column; align-items: stretch; }
      .my-licence-boxes > input, .my-licence-boxes > .my-licence-name { flex: none; width: 100%; }
      .my-licence-boxes > .remove-my-licence-btn { align-self: flex-end; min-height: 44px; min-width: 44px; }
    }`;
  document.head.appendChild(s);
})();

// ---------- the boxes ----------
const myBox = (id) => document.getElementById(id);
const myBoxValue = (el) => (el.type === 'checkbox' ? el.checked : el.value.trim() || null);
function myBoxChanged(column, id) { return column in myDetails.saved && myBoxValue(myBox(id)) !== myDetails.saved[column]; }

// What is on file goes in, unless something typed there is waiting to be saved. data null: the read failed.
function fillMyBoxes(boxes, data) {
  Object.entries(boxes).forEach(([column, id]) => {
    const el = myBox(id);
    if (!data) {
      if (column in myDetails.saved) return; // read before and still good: a failed second read changes nothing
      el.disabled = true;
      if ('placeholder' in el) el.placeholder = 'Could not load. Reload the page.';
      return;
    }
    const typed = myBoxChanged(column, id);
    const value = el.type === 'checkbox' ? data[column] !== false : (data[column] || '').trim() || null;
    myDetails.saved[column] = value;
    el.disabled = false;
    if (typed) return;
    if (el.type === 'checkbox') el.checked = value;
    else {
      if (value && el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === value)) el.add(new Option(value, value));
      el.value = value || '';
    }
  });
}

function changedMyBoxes() {
  const out = {};
  Object.values(MY_BOXES).forEach((boxes) => Object.entries(boxes).forEach(([column, id]) => {
    if (myBoxChanged(column, id)) out[column] = myBoxValue(myBox(id));
  }));
  return out;
}

// ---------- licences ----------
function myLicenceNode(l) {
  const ask = l.required ? 'Required: add the number and a photo of your card, then Save.'
    : l.update_requested_at ? 'Please update this licence: upload the current one and its expiry date, then Save.' : '';
  const holder = document.createElement('div');
  holder.innerHTML = `
    <div class="my-licence-row" data-id="${escapeHtml(l.id || '')}" data-file-path="${escapeHtml(l.file_path || '')}" data-file-name="${escapeHtml(l.file_name || '')}" ${l.required ? 'data-required="1"' : ''}>
      ${ask ? `<div class="error-box" style="margin:0 0 8px; font-size:13px;">${ask}</div>` : ''}
      <div class="my-licence-boxes">
        <input class="my-licence-name" value="${escapeHtml(l.licence_name || '')}" placeholder="Licence name" />
        <input class="my-licence-number" value="${escapeHtml(l.licence_number || '')}" placeholder="Number" />
        <input class="my-licence-expiry" type="date" value="${escapeHtml(l.expiry_date || '')}" title="Expiry date" />
        <button type="button" class="secondary remove-my-licence-btn" style="padding:8px 10px;" title="Take this licence off">&times;</button>
      </div>
      <label style="margin:0 0 4px; font-size:12px;">Upload the certificate/licence document and it'll fill the fields above in automatically</label>
      <input type="file" class="my-licence-file" accept="image/*,.pdf" style="margin:0;" />
      <button type="button" class="secondary my-licence-view" style="font-size:12px; padding:4px 10px; margin-left:8px; ${l.file_path ? '' : 'display:none;'}">View uploaded file</button>
      <div class="my-licence-scan-msg" style="margin-top:4px;"></div>
      <textarea class="my-licence-notes" rows="1" placeholder="Notes, e.g. Paid for renewal, waiting on card" style="margin:6px 0 0;">${escapeHtml(l.notes || '')}</textarea>
    </div>`;
  const row = holder.firstElementChild;
  row._drawnFrom = JSON.stringify(l);
  row._saved = myLicenceValues(row);
  return row;
}
function myLicenceValues(row) {
  const out = {};
  Object.entries(MY_LICENCE_BOXES).forEach(([column, sel]) => { out[column] = row.querySelector(sel).value.trim() || null; });
  out.file_path = row.dataset.filePath || null;
  out.file_name = row.dataset.fileName || null;
  return out;
}
function myLicenceChanges(row) {
  const now = myLicenceValues(row);
  return Object.fromEntries(Object.entries(now).filter(([column, value]) => value !== row._saved[column]));
}
const myLicenceRows = () => [...document.querySelectorAll('.my-licence-row')];
const myLicenceTouched = (row) => !!row.dataset.reading || Object.keys(myLicenceChanges(row)).length > 0;

// Rows with something typed in them stay exactly as they are; the rest are drawn from what is on file.
function drawMyLicences(list) {
  const holder = myBox('my-licence-rows');
  const rows = myLicenceRows();
  const typing = holder.contains(document.activeElement) ? document.activeElement : null;
  const nodes = list.filter((l) => !myDetails.removed.has(l.id)).map((l) => {
    const old = rows.find((r) => (l.id ? r.dataset.id === l.id : r.dataset.required && r._saved.licence_name === l.licence_name));
    return old && (myLicenceTouched(old) || old._drawnFrom === JSON.stringify(l)) ? old : myLicenceNode(l);
  });
  const extra = rows.filter((r) => !r.dataset.id && !nodes.includes(r) && myLicenceTouched(r)); // added and not saved yet
  holder.replaceChildren(...extra, ...nodes);
  if (typing && holder.contains(typing)) typing.focus();
}

async function readMyLicenceFile(row, file) {
  const msg = row.querySelector('.my-licence-scan-msg');
  const small = (text, colour) => { msg.innerHTML = `<p class="subtitle" style="margin:0; font-size:12px;${colour ? ` color:${colour};` : ''}">${text}</p>`; };
  small('Uploading and reading document...');
  row.dataset.reading = '1';
  showMySaveBar();
  try {
    row.dataset.filePath = await uploadPrivateFile(file, 'licence-docs');
    row.dataset.fileName = file.name;
    row.querySelector('.my-licence-view').style.display = '';
    const found = await runCredentialExtraction(file);
    if (found.name) row.querySelector('.my-licence-name').value = found.name;
    if (found.reference_number) row.querySelector('.my-licence-number').value = found.reference_number;
    if (found.expiry_date) row.querySelector('.my-licence-expiry').value = found.expiry_date;
    small('Read successfully. Check the fields above, then Save.', 'var(--green)');
  } catch (err) {
    msg.innerHTML = `<div class="error-box" style="font-size:12px;">${escapeHtml(err.message)}</div>`;
  }
  delete row.dataset.reading;
  showMySaveBar();
}

// ---------- Save ----------
const myDetailsChanged = () => myDetails.removed.size > 0 || Object.keys(changedMyBoxes()).length > 0 || myLicenceRows().some(myLicenceTouched);

// The bar is there while something is not saved, or for a moment after a save to say so.
function showMySaveBar(msg = '') {
  const bar = myBox('my-save-bar'), btn = myBox('my-profile-save-btn');
  const changed = myDetailsChanged();
  const reading = myLicenceRows().some((r) => r.dataset.reading);
  btn.disabled = myDetails.saving || reading;
  btn.classList.toggle('busy', myDetails.saving);
  btn.textContent = myDetails.saving ? 'Saving...' : reading ? 'Reading the file...' : 'Save';
  btn.style.display = changed || myDetails.saving ? '' : 'none';
  myBox('my-profile-msg').innerHTML = msg || (changed && !myDetails.saving ? '<span class="subtitle">Not saved yet</span>' : '');
  bar.hidden = !changed && !myDetails.saving && !msg;
}
let mySavedTimer = null;
function sayMySaved(text) {
  showMySaveBar(`<div class="success-box">${text}</div>`);
  clearTimeout(mySavedTimer);
  mySavedTimer = setTimeout(() => { if (!myDetails.saving) showMySaveBar(); }, 4000);
}
const sayMyProblem = (text) => { clearTimeout(mySavedTimer); showMySaveBar(`<div class="error-box">${escapeHtml(text)}</div>`); };

// What stops a save, in plain words, with the box to go to
function myDetailsProblem(changes) {
  const empty = (columns) => columns.map((c) => MY_BOXES.contact[c]).find((id) => !myBoxValue(myBox(id)));
  if (Object.keys(changes).some((c) => c.startsWith('emergency_'))) {
    const id = empty(['emergency_contact_name', 'emergency_contact_phone']);
    if (id) return { text: 'Your emergency contact needs a name and a phone number.', el: myBox(id) };
  }
  if (Object.keys(changes).some((c) => c.startsWith('residential_'))) {
    const id = empty(['residential_address', 'residential_suburb', 'residential_state', 'residential_postcode']);
    if (id) return { text: 'Fill in the whole address: street, suburb, state and postcode.', el: myBox(id) };
  }
  // a note alone is not a licence: it would sit on their file empty and still be asked for
  const bare = myLicenceRows().find((r) => r.dataset.required && myLicenceTouched(r) && !['licence_number', 'expiry_date', 'file_path'].some((c) => myLicenceValues(r)[c]));
  if (bare) return { text: `${bare._saved.licence_name}: add the number or a photo of the card too, or clear what you typed there.`, el: bare.querySelector('.my-licence-number') };
  const noName = myLicenceRows().find((r) => myLicenceTouched(r) && !myLicenceValues(r).licence_name);
  if (noName) return { text: 'Give the licence a name, or take it off with the cross.', el: noName.querySelector('.my-licence-name') };
  return null;
}

async function saveMyDetails() {
  if (myDetails.saving || myLicenceRows().some((r) => r.dataset.reading)) return;
  const changes = changedMyBoxes();
  const problem = myDetailsProblem(changes);
  if (problem) {
    sayMyProblem(problem.text);
    if (problem.el.offsetParent) problem.el.focus();
    return;
  }
  myDetails.saving = true;
  showMySaveBar();
  try {
    // Each part counts as saved the moment it is in, so trying again after a failure never sends it twice
    if (Object.keys(changes).length) {
      const { error } = await supabaseClient.from('profiles').update(changes).eq('id', myDetails.userId);
      if (error) throw error;
      Object.assign(myDetails.saved, changes);
    }
    for (const row of myLicenceRows()) {
      const fields = myLicenceChanges(row);
      if (!Object.keys(fields).length) continue;
      const now = myLicenceValues(row);
      if (row.dataset.id) {
        const { error } = await supabaseClient.from('profile_licences').update(fields).eq('id', row.dataset.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabaseClient.from('profile_licences').insert({ profile_id: myDetails.userId, ...now }).select('id').single();
        if (error) throw error;
        row.dataset.id = data.id;
        delete row.dataset.required;
      }
      row._saved = now;
    }
    // takes off the removed ones, and the red "please update" bar once nothing is owed
    const gone = [...myDetails.removed];
    await saveLicenceRows(gone, []);
    gone.forEach((id) => myDetails.removed.delete(id));
    myDetails.saving = false;
    sayMySaved('Saved.');
  } catch (err) {
    myDetails.saving = false;
    sayMyProblem(`Not saved: ${err.message}. What you typed is still here, press Save to try again.`);
    return;
  }
  if (['mobile_number', 'email_signature', 'email_signature_include_photo'].some((c) => c in changes)) refreshSignaturePreview();
  await readMyProfile().catch(() => {}); // saved already: a failed re-read only leaves the page as it is
}

// ---------- signature and photo ----------
// Renders the signature exactly as the server will send it (same builder as send-gmail.js) into the preview frame.
async function refreshSignaturePreview() {
  const frame = myBox('my-signature-preview');
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch('/.netlify/functions/preview-email-signature', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error);
    frame.srcdoc = `<body style="margin:12px; font-family:Arial,sans-serif;">${data.html}</body>`;
  } catch (err) {
    frame.srcdoc = `<body style="font-family:Arial,sans-serif; color:#b00; padding:12px;">Couldn't load the preview: ${escapeHtml(err.message)}</body>`;
  }
}

async function saveMyPhoto(file) {
  const msg = myBox('my-photo-msg');
  try {
    const [url] = await uploadPhotos([file], 'staff-photos');
    const { error } = await supabaseClient.from('profiles').update({ photo_url: url }).eq('id', myDetails.userId);
    if (error) throw error;
    const preview = myBox('my-profile-photo-preview');
    preview.src = url;
    preview.style.display = 'block';
    msg.innerHTML = '<div class="success-box">Photo updated.</div>';
    refreshSignaturePreview();
  } catch (err) {
    msg.innerHTML = `<div class="error-box">${escapeHtml(err.message)}</div>`;
  }
}

// ---------- reading ----------
// Leave balances (public.leave_balances, filled from Xero Payroll by sync-leave-balances):
// annual, sick and long service hours "as at" the Sydney date of the last sync.
function leaveBlockHtml(leave) {
  if (!leave || !leave.as_at) return '<p class="subtitle" style="margin:0;">Not synced yet.</p>';
  const hrs = (n) => n == null ? '-' : `${Number(n).toFixed(1)} hrs`;
  const asAt = new Date(leave.as_at).toLocaleDateString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short', year: 'numeric' });
  return `
    <div class="grid cols-3">
      <div class="stat"><div class="label">Annual leave</div><div class="value">${hrs(leave.annual_leave_hours)}</div></div>
      <div class="stat"><div class="label">Sick leave</div><div class="value">${hrs(leave.sick_leave_hours)}</div></div>
      ${leave.long_service_hours != null ? `<div class="stat"><div class="label">Long service</div><div class="value">${hrs(leave.long_service_hours)}</div></div>` : ''}
    </div>
    <p class="subtitle" style="margin:8px 0 0; font-size:12px;">As at ${escapeHtml(asAt)}</p>`;
}

// Resolves to the names of the reads that failed, as js/profile-tiles.js knows them
async function readMyProfile() {
  const id = myDetails.userId;
  const [profile, sensitive, licences] = await Promise.all([
    supabaseClient.from('profiles').select('mobile_number, photo_url, email_signature, email_signature_include_photo, emergency_contact_name, emergency_contact_relationship').eq('id', id).single(),
    supabaseClient.from('profiles_sensitive_secure').select('emergency_contact_phone, residential_address, residential_suburb, residential_state, residential_postcode').eq('id', id).single(),
    supabaseClient.from('profile_licences').select('*').eq('profile_id', id).order('expiry_date'),
  ]);
  fillMyBoxes(MY_BOXES.profile, profile.error ? null : profile.data);
  const contactRead = !profile.error && !sensitive.error;
  fillMyBoxes(MY_BOXES.contact, contactRead ? { ...profile.data, ...sensitive.data } : null);
  if (!profile.error && profile.data.photo_url) {
    const preview = myBox('my-profile-photo-preview');
    preview.src = profile.data.photo_url;
    preview.style.display = 'block';
  }
  if (!licences.error) {
    // Item 146: a required licence they have not added yet is already in the list, ready to fill.
    const required = missingLicences(await getMyProfile(), licences.data).map((r) => ({ licence_name: r.name, required: true }));
    drawMyLicences([...required, ...licences.data]);
  } else if (!myLicenceRows().length) {
    myBox('my-licence-rows').innerHTML = '<div class="error-box">Could not load your licences. Reload the page.</div>';
  }
  if (!myDetails.saving && myDetailsChanged()) showMySaveBar();
  return [profile.error && 'profile', !contactRead && 'contact', licences.error && 'licences'].filter(Boolean);
}

async function loadMyProfile(userId) {
  myDetails.userId = userId;
  const [unread, rates, leave] = await Promise.all([
    readMyProfile(),
    supabaseClient.from('profiles_pay_rates_secure').select('*').eq('id', userId).maybeSingle(),
    supabaseClient.from('leave_balances').select('*').eq('profile_id', userId).maybeSingle(),
  ]);
  myBox('my-leave-block').innerHTML = leaveBlockHtml(leave.data);
  const r = rates.data || {};
  [['my-rate-ordinary', r.ordinary_rate], ['my-rate-1-5x', r.rate_1_5x], ['my-rate-2x', r.rate_2x], ['my-rate-2-5x', r.rate_2_5x]]
    .forEach(([id, rate]) => { myBox(id).textContent = rate != null ? money(rate) : 'Not set'; });
  myBox('my-licence-rows').dataset.unread = [...unread, rates.error && 'rates', leave.error && 'leave'].filter(Boolean).join(' '); // js/profile-tiles.js
  refreshSignaturePreview();
  // ?licence=<id>, from an "update your licence" notification, is js/land-on.js
  if (location.hash === '#my-licences') (document.querySelector('.my-licence-row[data-required]') || myBox('my-licences')).scrollIntoView({ block: 'center' });
  await Promise.all([loadMySignedDocs(userId), loadMyLetters(userId), loadMyConsent(userId)]);
}

// ---------- wiring ----------
(function wireMyDetails() {
  const panel = myBox('panel-my-profile');
  const ids = new Set(Object.values(MY_BOXES).flatMap((boxes) => Object.values(boxes)));
  const onTyped = (e) => { if (ids.has(e.target.id) || (e.target.closest('.my-licence-row') && e.target.type !== 'file')) showMySaveBar(); };
  panel.addEventListener('input', onTyped);
  panel.addEventListener('change', onTyped);
  myBox('my-profile-save-btn').addEventListener('click', saveMyDetails);
  myBox('my-signature-refresh-btn').addEventListener('click', refreshSignaturePreview);
  myBox('my-profile-photo-input').addEventListener('change', (e) => { if (e.target.files[0]) saveMyPhoto(e.target.files[0]); });
  myBox('my-add-licence-btn').addEventListener('click', () => {
    const row = myLicenceNode({});
    myBox('my-licence-rows').prepend(row);
    row.querySelector('.my-licence-name').focus();
  });
  const list = myBox('my-licence-rows');
  list.addEventListener('change', (e) => {
    if (e.target.matches('.my-licence-file') && e.target.files[0]) readMyLicenceFile(e.target.closest('.my-licence-row'), e.target.files[0]);
  });
  list.addEventListener('click', async (e) => {
    const row = e.target.closest('.my-licence-row');
    if (!row) return;
    if (e.target.closest('.remove-my-licence-btn')) {
      if (row.dataset.id) myDetails.removed.add(row.dataset.id);
      row.remove();
      showMySaveBar();
    } else if (e.target.closest('.my-licence-view')) {
      try { await viewStoredFile(row.dataset.filePath, row.querySelector('.my-licence-name').value || 'Licence'); } catch (err) { alert(err.message); }
    }
  });
})();
