// The card on a price list job's Summary, under Job type: the booking answers, the crew's sheets, what the
// job comes to, and the emails to check and send. Disconnect and reconnect (item 109) and Subcontract
// solar install (item 165); what differs between them is in js/service-lists.js. On a list the office
// confirms (the install) the office fills in the job details here, sees the expected price straight away
// and sends it as the booking confirmation. Loaded on demand by js/job-type.js. Reads and writes through
// service-job.js; prices only come back for pricing roles, so the crew see the sheet links and the
// booking answers only.
// Needs supabase-client.js (supabaseClient, escapeHtml, money, friendlyError, showToast, openModal,
// flagRequiredField, loadJsOnce) and service-lists.js; downloads booking-fields.js for the form.

async function renderJobService(project, el, pricing) {
  if (!el) return;
  const api = async (action, body) => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch('/.netlify/functions/service-job', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ action, projectId: project.id, ...body }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) throw new Error(out.error || 'That did not work. Try again.');
    return out;
  };
  let d;
  try { d = await api('sheet', {}); } catch (err) { el.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; return; }
  const list = serviceListOf(d.list);
  const firstSheet = `${d.sheets[0].name.toLowerCase()} sheet`;
  const when = (iso) => new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'Australia/Sydney' });
  const sheetLine = (s) => {
    const done = (d.state[s.key] || {}).finished_at;
    return `<a href="/job-sheet.html?project=${escapeHtml(project.id)}&kind=${escapeHtml(s.key)}">${escapeHtml(s.name)} sheet</a> <span class="subtitle">${done ? `finished ${escapeHtml(when(done))}` : 'not done yet'}</span>`;
  };
  const button = (id, label, main) => `<button type="button" id="${id}" ${main ? '' : 'class="secondary"'} style="${main ? 'font-size:13px;' : 'font-size:12px; padding:3px 8px;'}">${label}</button>`;
  const num = `class="num" ${list.confirms ? 'style="white-space:nowrap;"' : ''}`;
  const priceTable = (priced, label) => `<table style="font-size:13px; margin:2px 0;">
        <tbody>${priced.lines.map((l) => `<tr><td>${escapeHtml(l.description)}</td><td ${num}>${l.quantity} x ${money(l.unitPrice)}</td><td ${num}>${money(l.amount)}</td></tr>`).join('')}
        <tr><td><strong>${label}, ex GST</strong></td><td></td><td ${num}><strong>${money(priced.total)}</strong></td></tr></tbody>
      </table>`;
  // an email the office checks first: a "sent" note once it has gone, and its button
  const emailLine = (id, sentAt, sentText, first, again) => `<div>${sentAt ? `<span class="subtitle">${sentText} ${escapeHtml(when(sentAt))}.</span> ` : ''}<button type="button" id="${id}" ${sentAt ? 'class="secondary"' : ''} style="font-size:13px;">${sentAt ? again : first}</button></div>`;
  const officeFills = pricing && list.confirms && !d.closed;
  el.innerHTML = `
    <div style="font-size:13px; display:grid; gap:6px;">
      <div>${d.sheets.map(sheetLine).join(' &middot; ')}</div>
      ${d.closed && d.missing.length ? `<div class="error-box" style="margin:0;">Photos not taken: ${d.missing.map(escapeHtml).join(', ')}</div>` : ''}
      <div>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;"><span class="subtitle">${list.confirms ? 'Job details' : 'Booking questions'}${d.booking.length ? '' : `: not ${list.confirms ? 'filled in' : 'answered'} yet`}</span>
        ${officeFills ? button('js-details', d.booked ? 'Change the job details' : 'Fill in the job details', !d.booked) : ''}
        ${pricing && !(list.confirms && d.closed) ? `${button('js-questions', d.booked && !list.confirms ? 'Email the questions again' : 'Email the questions')}
        ${d.bookingUrl ? button('js-copy', 'Copy the link') : ''}` : ''}</div>
        ${d.booking.length ? `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(${list.confirms ? 150 : 220}px, 1fr)); gap:6px 14px; margin-top:4px;">
          ${d.booking.map((b) => `<div><div class="subtitle" style="font-size:12px;${list.confirms ? ' margin:0;' : ''}">${escapeHtml(b.label)}</div><div style="font-weight:600; white-space:pre-line; overflow-wrap:anywhere;">${escapeHtml(b.value)}</div></div>`).join('')}
        </div>` : ''}
      </div>
      ${pricing ? `
      ${d.expected ? `${priceTable(d.expected, 'Expected price')}
      ${d.booked ? emailLine('js-confirm', d.state.confirmed_at, 'Confirmation emailed to the client', 'Check and send confirmation', 'Send the confirmation again') : ''}`
    : d.lines.length ? priceTable(d, `From the ${escapeHtml(list.listName)}`)
      : `<div class="subtitle">${list.confirms ? 'The expected price shows here once the job details are filled in.' : `Nothing counted yet. The price shows here once the crew fill in the ${firstSheet}.`}</div>`}
      ${d.closed ? emailLine('js-price', d.state.price_sent_at, 'Price emailed to the client', 'Check and send price', 'Send the price again') : ''}
      ${d.state.upgrade_quote_id ? `<div><a href="/project.html?id=${escapeHtml(d.state.upgrade_quote_id)}&tab=quote">The quote for a new system</a> <span class="subtitle">was started from the ${firstSheet}.</span></div>` : ''}` : ''}
    </div>`;

  const redraw = () => renderJobService(project, el, pricing);
  const on = (id, fn) => { const b = el.querySelector(id); if (b) b.addEventListener('click', fn); };
  on('#js-copy', async () => { await navigator.clipboard.writeText(d.bookingUrl); showToast('Link copied'); });
  on('#js-questions', async (e) => {
    e.target.disabled = true;
    try { await api('send-questions', {}); showToast(`Booking questions emailed to ${d.clientEmail}`); }
    catch (err) { showToast(friendlyError(err), { error: true }); }
    e.target.disabled = false;
  });
  on('#js-details', () => openJobDetails());
  on('#js-confirm', () => openPriceEmail('confirm', 'Check and send confirmation', 'Confirmation sent'));
  on('#js-price', () => openPriceEmail('final', 'Check and send price', 'Price sent'));

  // a job just made as this type opens its form by itself (openQuickJobPanel and job-type.js leave the note)
  if (officeFills && sessionStorage.getItem('te-job-details') === project.id) {
    sessionStorage.removeItem('te-job-details');
    openJobDetails();
  }

  async function openPriceEmail(kind, title, sent) {
    let draft;
    try { draft = await api('price-email', { kind }); } catch (err) { showToast(friendlyError(err), { error: true }); return; }
    const overlay = openModal(`
      <h2>${title}</h2>
      <p class="subtitle">Goes to the client from sales@ with your signature, and is kept on the job's Emails.</p>
      <label>To</label><input id="jp-to" type="email" value="${escapeHtml(draft.to || '')}" />
      <label>Subject</label><input id="jp-subject" value="${escapeHtml(draft.subject)}" />
      <label>Email</label><textarea id="jp-body" rows="12">${escapeHtml(draft.bodyText)}</textarea>
      <div id="jp-msg"></div>
      <div style="margin-top:12px;"><button type="button" id="jp-send">Send</button> <button type="button" class="secondary" id="jp-cancel">Cancel</button></div>`, { maxWidth: 620 });
    overlay.querySelector('#jp-cancel').addEventListener('click', () => overlay.remove());
    overlay.querySelector('#jp-send').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try {
        await api('send-price', { kind, to: overlay.querySelector('#jp-to').value, subject: overlay.querySelector('#jp-subject').value, bodyText: overlay.querySelector('#jp-body').value });
        overlay.remove();
        showToast(sent);
        redraw();
      } catch (err) {
        overlay.querySelector('#jp-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
        e.target.disabled = false;
      }
    });
  }

  // The booking questions in columns, so the whole job pack fits one laptop screen.
  async function openJobDetails() {
    await loadJsOnce('/js/booking-fields.js?v=1', () => typeof bookingFieldsHtml === 'function');
    const overlay = openModal(`
      <style>
        .jd-set { display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:6px 14px; align-items:end; }
        .jd-set .bf-q { margin:2px 0; font-size:12.5px; }
        .jd-set .bf-long { grid-column:1 / -1; }
        .jd-set textarea { min-height:44px; }
      </style>
      <div style="display:flex; justify-content:space-between; align-items:baseline; gap:12px; flex-wrap:wrap; margin-bottom:6px;"><h2 style="margin:0;">Job details: ${escapeHtml(d.project.ref)}</h2><span class="subtitle" style="margin:0;">From the client's job pack. These start the crew's sheet and the expected price.</span></div>
      <div class="jd-set">${bookingFieldsHtml(d.questions, d.answers, { rows: 2 })}</div>
      <div id="jd-msg"></div>
      <div style="margin-top:12px;"><button type="button" id="jd-save">Save and see the price</button> <button type="button" class="secondary" id="jd-cancel">Cancel</button></div>`, { maxWidth: 1080 });
    const set = overlay.querySelector('.jd-set');
    wireBookingFields(set, d.questions);
    const firstField = set.querySelector('[data-q]');
    if (firstField) firstField.focus();
    overlay.querySelector('#jd-cancel').addEventListener('click', () => overlay.remove());
    overlay.querySelector('#jd-save').addEventListener('click', async (e) => {
      const empty = emptyBookingField(set);
      if (empty) { flagRequiredField(empty, 'Needed for the price.'); return; }
      e.target.disabled = true;
      e.target.textContent = 'Saving...';
      try {
        await api('save-booking', { answers: readBookingFields(set) });
        overlay.remove();
        showToast('Job details saved');
        redraw();
      } catch (err) {
        overlay.querySelector('#jd-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
        e.target.disabled = false;
        e.target.textContent = 'Save and see the price';
      }
    });
  }
}
