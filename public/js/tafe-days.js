// TAFE days from TAFE's own spreadsheet (backlog item 122). The "TAFE days" button on a team member's
// page (staff.html) calls openTafeDays(person): pick the timetable TAFE sent for that apprentice, check
// the days the app read from it (anything it could not read is in red, never guessed), then Save puts
// them on the Schedule as TAFE bookings with the unit as the note, and they come off the crew load on
// the Plan. A newer sheet from TAFE replaces the days from today on; days already past stay as they are.
// Admin, Finance and Sales. Reads through the read-tafe-sheet function; writes through tafe_days_save
// (schedule_assignments, schedule_repeats, profiles.tafe_student_number).

function openTafeDays(person, { isAdmin = false } = {}) {
  const esc = (s) => escapeHtml(s);
  const today = sydneyDateKey(new Date());
  const fmt = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(',', '');
  const short = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const overlay = openModal(`
    <div style="display:flex; justify-content:space-between; gap:10px; align-items:flex-start;">
      <div><h2 style="margin:0;">TAFE days: ${esc(person.full_name || '')}</h2>
      <p class="subtitle" style="margin:2px 0 10px;">Upload the timetable TAFE sent for this apprentice (the spreadsheet, one per apprentice). A sheet for a different student is refused.</p></div>
      <button type="button" class="secondary btn-sm" data-close>Close</button>
    </div>
    <input type="file" id="tafe-file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" />
    <div id="tafe-out" style="margin-top:10px;"></div>`, { maxWidth: 640, closeOnBackdrop: true });
  const out = overlay.querySelector('#tafe-out');
  overlay.querySelector('[data-close]').addEventListener('click', () => overlay.remove());
  const fail = (err) => { out.innerHTML = `<div class="error-box">${esc(friendlyError(err))}</div>`; };

  const toBase64 = (file) => new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => bad(new Error('That file could not be read.'));
    r.readAsDataURL(file);
  });

  overlay.querySelector('#tafe-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    out.innerHTML = '<p class="subtitle">Reading the sheet...</p>';
    try {
      if (file.size > 3 * 1024 * 1024) throw new Error('That file is too big to be a TAFE timetable.');
      const { data: { session } } = await supabaseClient.auth.getSession();
      const res = await fetch('/.netlify/functions/read-tafe-sheet', {
        method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: await toBase64(file) }),
      });
      const sheet = await res.json().catch(() => ({}));
      if (!res.ok || !sheet.ok) throw new Error(sheet.error || `Could not read the sheet (${res.status})`);
      show(sheet);
    } catch (err) { fail(err); }
  });

  function show(sheet) {
    const coming = sheet.days.filter((d) => d.date >= today);
    const past = sheet.days.length - coming.length;
    // the days left out, grouped by why: "Term break (35 days)", "Australia Day (26 Jan)"
    const groups = new Map();
    for (const l of sheet.left) groups.set(l.text, [...(groups.get(l.text) || []), l.date]);
    const leftText = [...groups.entries()].map(([text, dates]) => `${esc(text)} (${dates.length > 3 ? `${dates.length} days` : dates.map(short).map(esc).join(', ')})`).join(', ');
    const time = (d) => `${esc(d.start)} to ${esc(d.end)}`;
    out.innerHTML = `
      ${sheet.unread.length ? `<div class="error-box"><strong>Check these: the app could not read them, so they are not booked.</strong><ul style="margin:4px 0 0; padding-left:18px;">${sheet.unread.map((u) => `<li>${u.date ? `${esc(fmt(u.date))}: ` : ''}${esc(u.text)}</li>`).join('')}</ul>Book any that are TAFE days on the Schedule by hand.</div>` : ''}
      <p style="margin:0 0 6px;"><strong>${coming.length} TAFE day${coming.length === 1 ? '' : 's'}</strong> from today on${sheet.student ? `, student ${esc(sheet.student)}` : ''}.${past ? ` ${past} already past ${past === 1 ? 'is' : 'are'} left as ${past === 1 ? 'it is' : 'they are'}.` : ''}</p>
      ${coming.length ? `<div style="max-height:38vh; overflow-y:auto; border:1px solid var(--border); border-radius:8px;">
        <table><thead><tr><th>Day</th><th>Unit</th><th>Time</th></tr></thead>
        <tbody>${coming.map((d) => `<tr><td>${esc(fmt(d.date))}</td><td>${esc(d.unit)}</td><td>${time(d)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${leftText ? `<p class="subtitle" style="margin:6px 0 0;">Not TAFE days: ${leftText}.</p>` : ''}
      <p class="subtitle" style="margin:6px 0 0;">Save puts these on the Schedule as TAFE with the unit beside each, takes them off the crew load on the Plan, and replaces any TAFE days already booked from today on (an earlier sheet, or a weekly TAFE repeat).</p>
      <div style="display:flex; gap:8px; margin-top:10px;"><button type="button" id="tafe-save" ${coming.length ? '' : 'disabled'}>Save ${coming.length} TAFE day${coming.length === 1 ? '' : 's'}</button><button type="button" class="secondary" id="tafe-cancel">Cancel</button></div>
      <div id="tafe-msg"></div>`;
    out.querySelector('#tafe-cancel').addEventListener('click', () => overlay.remove());
    const saveBtn = out.querySelector('#tafe-save');
    const save = async (replaceStudent) => {
      saveBtn.disabled = true;
      const { data, error } = await supabaseClient.rpc('tafe_days_save', { p_staff: person.id, p_student: sheet.student || null, p_days: coming, p_replace_student: replaceStudent });
      if (error) {
        // TAFE1: the person has a different student number saved. An Admin who has checked the sheet can say it is theirs.
        const canReplace = error.code === 'TAFE1' && isAdmin;
        out.querySelector('#tafe-msg').innerHTML = `<div class="error-box" style="margin-top:8px;">${esc(friendlyError(error))}${canReplace ? '<div style="margin-top:6px;"><button type="button" class="secondary btn-sm" id="tafe-replace">It is their sheet: save the new student number</button></div>' : error.code === 'TAFE1' ? ' An Admin can replace the saved number.' : ''}</div>`;
        const replace = out.querySelector('#tafe-replace');
        if (replace) replace.addEventListener('click', () => save(true));
        saveBtn.disabled = false;
        return;
      }
      const clashes = (data && data.clashes) || [];
      out.innerHTML = `
        <div class="success-box"><strong>${Number(data.added)} TAFE day${Number(data.added) === 1 ? '' : 's'}</strong> on the Schedule${Number(data.removed) ? `, replacing ${Number(data.removed)} booked before` : ''}${Number(data.repeats_stopped) ? '. The weekly TAFE repeat has stopped: the sheet has the days now' : ''}. ${esc(person.full_name || 'They')} has been told once.</div>
        ${clashes.length ? `<div class="error-box"><strong>Also booked on a TAFE day (nothing was moved):</strong><ul style="margin:4px 0 0; padding-left:18px;">${clashes.map((c) => `<li>${esc(fmt(c.date))}: ${esc(c.label)}</li>`).join('')}</ul>Move these on the Schedule.</div>` : ''}
        <div style="display:flex; gap:8px; margin-top:10px;"><a class="btn secondary" href="/schedule.html">Open the Schedule</a><button type="button" class="secondary" id="tafe-done">Done</button></div>`;
      out.querySelector('#tafe-done').addEventListener('click', () => overlay.remove());
      overlay.querySelector('#tafe-file').style.display = 'none';
    };
    saveBtn.addEventListener('click', () => save(false));
  }
}
