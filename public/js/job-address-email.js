// Change a job's site address, client phone and client email (owner, 16 Dec 2026). Once a quote is a job the
// header shows both with no way to change them; "Change" under the job name opens this panel.
// Address: the client's office and saved sites to pick from, or a new one typed in (Google's
// suggestions); a new address is saved as a site on the client card, the same as on the quote.
// Email: taken from the client card (its main email or a contact's), never typed here, so the job
// always writes to an address the client card knows. A job with no client card keeps a typed email.
// Phone: typed, with the client card's phone numbers offered as you type.
// Loaded by project.html when Change is tapped. Writes projects (and client_sites through
// resolveClientSite); reads clients, client_contacts.

async function openJobAddressEmail(project, onSaved) {
  const esc = (s) => escapeHtml(s);
  let client = null, contacts = [];
  if (project.client_id) {
    const [{ data: c }, { data: cc }] = await Promise.all([
      supabaseClient.from('clients').select('id, name, email, phone, address').eq('id', project.client_id).maybeSingle(),
      supabaseClient.from('client_contacts').select('name, email, phone').eq('client_id', project.client_id).order('sort_order'),
    ]);
    client = c || null; contacts = cc || [];
  }
  // The client card's emails, main one first, each once.
  const emails = [];
  const addEmail = (email, label) => {
    const e = String(email || '').trim();
    if (e && !emails.some((x) => x.email.toLowerCase() === e.toLowerCase())) emails.push({ email: e, label });
  };
  if (client) {
    addEmail(client.email, 'Client card');
    contacts.forEach((c) => addEmail(c.email, c.name || 'Contact'));
  }
  const current = String(project.client_email || '').trim();
  const currentPhone = String(project.client_phone || '').trim();
  const phones = [];
  if (client) [[client.phone, 'Client card'], ...contacts.map((c) => [c.phone, c.name || 'Contact'])].forEach(([ph, label]) => {
    const v = String(ph || '').trim();
    if (v && !phones.some((x) => x.phone.replace(/\D/g, '') === v.replace(/\D/g, ''))) phones.push({ phone: v, label });
  });
  const emailField = client
    ? (emails.length
      ? `<select id="jae-email">${emails.map((x) => `<option value="${esc(x.email)}"${x.email.toLowerCase() === current.toLowerCase() || (!current && x === emails[0]) ? ' selected' : ''}>${esc(x.email)} (${esc(x.label)})</option>`).join('')}</select>
         <p class="subtitle" style="margin:4px 0 0; font-size:11px;">From the client card. A new email goes on the <a class="link-quiet" href="/clients.html?id=${encodeURIComponent(client.id)}" target="_blank">client card</a> first.</p>`
      : `<p class="subtitle" style="margin:0;">The client card has no email yet. Add it on the <a class="link-quiet" href="/clients.html?id=${encodeURIComponent(client.id)}" target="_blank">client card</a>, then come back here.</p>`)
    : `<input id="jae-email" type="email" value="${esc(current)}" placeholder="Client email" />`;

  const overlay = openModal(`
    <h2 style="margin:0 0 10px;">Address, phone and email</h2>
    <label style="margin-top:0;">Site address</label>
    <select id="jae-site" style="display:none; margin-bottom:6px;"></select>
    <input id="jae-address" data-address value="${esc(project.client_address || '')}" placeholder="Where the work is done" />
    ${client ? '<p class="subtitle" style="margin:4px 0 0; font-size:11px;">A new address is saved as a site on the client card.</p>' : ''}
    <label>Client phone</label>
    <input id="jae-phone" type="tel" autocomplete="tel" list="jae-phones" value="${esc(currentPhone)}" placeholder="Client phone" />
    <datalist id="jae-phones">${phones.map((x) => `<option value="${esc(x.phone)}">${esc(x.label)}</option>`).join('')}</datalist>
    <label>Client email</label>
    ${emailField}
    <div id="jae-msg"></div>
    <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:14px;">
      <button type="button" class="secondary" id="jae-cancel">Cancel</button>
      <button type="button" id="jae-save">Save</button>
    </div>`, { maxWidth: 480 });

  const box = overlay.querySelector('#jae-address');
  const picker = attachSitePicker(overlay.querySelector('#jae-site'), box);
  if (client) await picker.setClient(client);
  overlay.querySelector('#jae-cancel').addEventListener('click', () => overlay.remove());
  overlay.querySelector('#jae-save').addEventListener('click', async (e) => {
    const msg = overlay.querySelector('#jae-msg');
    const address = box.value.trim();
    const emailEl = overlay.querySelector('#jae-email');
    const email = emailEl ? emailEl.value.trim() : current;
    if (!address) { msg.innerHTML = '<div class="error-box">Enter the site address.</div>'; return; }
    e.target.disabled = true; e.target.textContent = 'Saving...';
    try {
      const phone = overlay.querySelector('#jae-phone').value.trim();
      const fields = { client_email: email || null, client_phone: phone || null };
      if (address !== String(project.client_address || '').trim()) {
        const cols = await addressColumnsFor(box, project.client_address, !!project.address_parts);
        fields.client_address = address;
        Object.assign(fields, cols);
        if (client) fields.client_site_id = await resolveClientSite(client.id, address, client.address, { columns: cols });
      }
      const { error } = await supabaseClient.from('projects').update(fields).eq('id', project.id);
      if (error) throw error;
      const said = [];
      if (fields.client_address) said.push(`address changed to ${address}`);
      if (phone !== currentPhone) said.push(`phone changed to ${phone || 'none'}`);
      if ((fields.client_email || '') !== current) said.push(`email changed to ${fields.client_email || 'none'}`);
      if (said.length && typeof logActivity === 'function') await logActivity('project', project.id, 'job_details_changed', `Job ${said.join(', ')}`);
      overlay.remove();
      showToast(said.length ? 'Saved.' : 'Nothing changed.');
      if (said.length && onSaved) onSaved();
    } catch (err) {
      msg.innerHTML = `<div class="error-box">${esc(friendlyError(err))}</div>`;
      e.target.disabled = false; e.target.textContent = 'Save';
    }
  });
}
