// "Ready for Xero" banner on a staff profile (backlog item 131). Shown to Admin and Finance when a
// person has finished onboarding but is not linked to a Xero Payroll employee yet. Finance adds
// them in Xero (New employee, Invite to onboard: Xero collects tax file number, super and bank
// details), then presses Link to Xero here. Loaded by staff.html.
//   xeroReady(person)                       the one test, also used by Settings > Users & Roles
//   renderXeroReady(el, person, onLinked)
// Calls: link-employee-to-xero (which never creates anyone in Xero, it only finds and links).

// Finished onboarding in the last 90 days and not linked to Xero. The 90 days keeps it off people
// who were never going into payroll (the owner, a contractor login).
function xeroReady(person) {
  return !!person.active && !!person.onboarding_completed_at && !person.xero_employee_id
    && Date.now() - new Date(person.onboarding_completed_at).getTime() < 90 * 86400000;
}

function renderXeroReady(el, person, onLinked) {
  if (!el) return;
  if (!xeroReady(person)) { el.innerHTML = ''; return; }
  el.innerHTML = `
    <div class="card" style="border-left:3px solid var(--amber); margin-bottom:12px;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
        <div style="flex:1; min-width:220px;">
          <strong><span class="badge sent">Ready for Xero</span> ${escapeHtml(person.full_name || 'This person')} has finished onboarding</strong>
          <p class="subtitle" style="margin:4px 0 0;">1. In Xero Payroll: New employee, Invite to onboard (they enter their own tax, super and bank details). 2. Then press Link to Xero.</p>
        </div>
        <button type="button" id="xero-ready-link">Link to Xero</button>
      </div>
      <div id="xero-ready-msg"></div>
    </div>`;
  const msg = el.querySelector('#xero-ready-msg');
  const btn = el.querySelector('#xero-ready-link');

  async function link(xeroEmployeeId) {
    btn.disabled = true; btn.textContent = 'Looking in Xero...';
    msg.innerHTML = '';
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      const res = await fetch('/.netlify/functions/link-employee-to-xero', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ action: 'link', profileId: person.id, ...(xeroEmployeeId ? { xeroEmployeeId } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not reach Xero. Try again.');
      if (data.status === 'linked') { el.innerHTML = ''; if (onLinked) onLinked(); return; }
      if (data.status === 'choose') {
        msg.innerHTML = `<p class="subtitle" style="margin:10px 0 6px;">More than one match in Xero. Pick the right one:</p>` + data.candidates.map(c => `
          <button type="button" class="secondary xero-ready-pick" data-id="${escapeHtml(c.xeroEmployeeId)}" style="margin:0 6px 6px 0;">${escapeHtml(c.name)}${c.email ? ` (${escapeHtml(c.email)})` : ''}${c.status ? `, ${escapeHtml(c.status.toLowerCase())}` : ''}</button>`).join('');
        msg.querySelectorAll('.xero-ready-pick').forEach(b => b.addEventListener('click', () => link(b.dataset.id)));
      } else {
        msg.innerHTML = `<div class="error-box" style="margin-top:10px;">${escapeHtml(data.message || 'Not found in Xero Payroll yet.')}</div>`;
      }
    } catch (err) {
      msg.innerHTML = `<div class="error-box" style="margin-top:10px;">${escapeHtml(err.message)}</div>`;
    }
    btn.disabled = false; btn.textContent = 'Link to Xero';
  }
  btn.addEventListener('click', () => link());
}
