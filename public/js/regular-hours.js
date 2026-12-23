// Regular hours (backlog item 204; Cooper, 23 Dec 2026): a person's late starts and early finishes, set
// once with the reason and grey on the Schedule every week. Loaded when needed (loadJsOnce) by
// staff.html (the card on Overview) and schedule.html (the Regular hours button, and the menu on a grey
// block). What is read is the live weekly "Not available" repeats themselves (schedule_repeats, item 125),
// so grey time set on the Schedule shows here and the other way round.
//   RegularHours.card(el, person, { canEdit })     draws the card into el
//   RegularHours.edit(person, { onSaved, openDay }) the edit box, five days and one Save
//   RegularHours.crew(staff, { onSaved, openDay })  everyone, odd days first; a tap opens their edit box
// person and staff: { id, full_name }. openDay(date): shows that day (without it, a link to the Schedule).
// Writes through staff_regular_hours_save (Admin, Finance, Sales), only the days that were changed; it
// moves no booking and hands back what was already booked in the new grey time.
// Needs from supabase-client.js: supabaseClient, openModal, escapeHtml, friendlyError, showToast,
// sydneyDateKey, SCHEDULE_AWAY, scheduleAwayLabel, scheduleAwayReach, dayKeyLabel, poShortDay, loadJsOnce; js/time-list.js.

const RegularHours = (() => {
  const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri']];
  const ALL_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hm = (t) => String(t || '').slice(0, 5);
  let normal = null; // the ordinary day { start, end }, from the database: kept in one place there

  const css = `<style>
    .rh-line { display:flex; gap:4px 14px; align-items:baseline; padding:5px 0; border-top:1px solid var(--border); font-size:14px; }
    .rh-line b { flex:0 0 34px; } .rh-line.normal span { white-space:nowrap; } .rh-line i { font-style:normal; min-width:0; overflow-wrap:anywhere; }
    .rh-line.normal, .rh-line.normal b { color:var(--muted); font-weight:400; }
    .rh-line:not(.normal) span { font-weight:600; margin-right:6px; }
    .rh-grid { display:grid; grid-template-columns:40px 116px 116px 1fr; gap:6px 10px; align-items:center; }
    .rh-grid label, .rh-grid select, .rh-grid input { margin:0; }
    .rh-head { font-size:12px; color:var(--muted); }
    .rh-row { display:contents; } .rh-dates { grid-column:2 / -1; margin:0; }
    .rh-person { display:flex; width:100%; gap:4px 12px; align-items:center; text-align:left; padding:8px 2px; min-height:42px; border:none; border-top:1px solid var(--border); border-radius:0; background:none; color:var(--text); font:inherit; }
    .rh-person .subtitle { margin:0; }
    .rh-person:hover { background:var(--surface-2); }
    .rh-person b { flex:0 0 130px; } .rh-person > span { flex:1; display:flex; flex-wrap:wrap; gap:4px; min-width:0; font-size:13px; }
    .rh-chip { padding:2px 8px; border:1px solid var(--border); border-radius:6px; background:var(--surface-2); }
    @media (max-width: 560px) {
      .rh-grid { grid-template-columns:36px 1fr 1fr; }
      .rh-grid .rh-head.why { display:none; }
      .rh-grid input { grid-column:2 / -1; margin-bottom:6px; }
      .rh-row.normal input { display:none; }
      .rh-person b { flex-basis:88px; }
    }
  </style>`;

  // Every live weekly Not available repeat, for one person or everyone
  async function read(staffId) {
    const today = sydneyDateKey(new Date());
    let q = supabaseClient.from('schedule_repeats').select('staff_id, weekday, start_time, end_time, note, starts_on, until')
      .eq('block_type', SCHEDULE_AWAY).or(`until.is.null,until.gte.${today}`).order('weekday').order('start_time');
    if (staffId) q = q.eq('staff_id', staffId);
    const [rows, day] = await Promise.all([q, normal ? {} : supabaseClient.rpc('regular_hours_day'),
      loadJsOnce('/js/time-list.js?v=1', () => typeof timeOptionsHtml === 'function')]);
    if (rows.error || day.error) throw rows.error || day.error;
    normal = normal || day.data;
    // one with no day left before its last date ("This and all after" was deleted) is over, as in the save
    return (rows.data || []).filter((r) => {
      const next = new Date(`${r.starts_on > today ? r.starts_on : today}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + ((r.weekday - next.getUTCDay() + 7) % 7));
      return !r.until || r.until >= next.toISOString().slice(0, 10);
    });
  }

  // One person's week: five days, and any other grey time (the middle of a day, a weekend) as it is
  function weekOf(rows) {
    const today = sydneyDateKey(new Date());
    const other = rows.filter((r) => !scheduleAwayReach(r).isHours || r.weekday < 1 || r.weekday > 5);
    const days = DAYS.map(([weekday, name]) => {
      const mine = rows.filter((r) => r.weekday === weekday && !other.includes(r));
      const late = mine.filter((r) => scheduleAwayReach(r).fromStart), early = mine.filter((r) => scheduleAwayReach(r).toEnd);
      const from = mine.map((r) => r.starts_on).sort()[0], until = mine.every((r) => r.until) && mine.map((r) => r.until).sort().pop();
      return {
        weekday, name, odd: mine.length > 0,
        start: late.map((r) => hm(r.end_time)).sort().pop() || normal.start,
        end: early.map((r) => hm(r.start_time)).sort()[0] || normal.end,
        reason: [...new Set(mine.map((r) => r.note).filter(Boolean))].join(', '),
        dates: [from > today && `from ${poShortDay(from)}`, until && `until ${poShortDay(until)}`].filter(Boolean).join(' '),
      };
    });
    return { days, other };
  }
  const reasonOf = (d) => [d.reason, d.dates && `(${d.dates})`].filter(Boolean).join(' ');
  const spanOf = (d) => `${timeText(d.start)} to ${timeText(d.end)}`;
  // an odd day in words: only the end that is different, or both
  const whenOf = (d) => [d.start !== normal.start && `Doesn't start until ${timeText(d.start)}`, d.end !== normal.end && `Must be finished by ${timeText(d.end)}`]
    .filter(Boolean).join(', ').replace(', M', ', m').replace(/ (am|pm)/g, '&nbsp;$1');
  const otherHtml = (other) => other.map((r) => `<div class="rh-line"><b>${ALL_DAYS[r.weekday]}</b><i>${escapeHtml(scheduleAwayLabel(r))} <small class="subtitle">(change it on the Schedule)</small></i></div>`).join('');

  async function card(el, person, { canEdit = false } = {}) {
    const draw = async () => {
      const { days, other } = weekOf(await read(person.id));
      el.innerHTML = `${css}
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
          <h2 style="margin:0;">Regular hours</h2>
          ${canEdit ? '<button type="button" class="secondary" data-edit style="font-size:12px; padding:4px 10px;">Edit</button>' : ''}
        </div>
        ${days.map((d) => `<div class="rh-line${d.odd ? '' : ' normal'}"><b>${d.name}</b>${d.odd ? `<i><span>${whenOf(d)}</span> ${escapeHtml(reasonOf(d))}</i>` : `<span>${spanOf(d)}</span>`}</div>`).join('')}
        ${otherHtml(other)}`;
      if (canEdit) el.querySelector('[data-edit]').addEventListener('click', () => edit(person, { onSaved: draw }));
    };
    el.innerHTML = '<h2 style="margin:0 0 8px;">Regular hours</h2><p class="subtitle" style="margin:0;">Loading...</p>';
    try { await draw(); } catch (err) { el.innerHTML = `<h2 style="margin:0 0 8px;">Regular hours</h2><div class="error-box">${escapeHtml(friendlyError(err))}</div>`; }
  }

  async function edit(person, { onSaved = () => {}, openDay = null } = {}) {
    let week;
    try { week = weekOf(await read(person.id)); } catch (err) { showToast(friendlyError(err), { error: true }); return; }
    const { days, other } = week;
    const overlay = openModal(`${css}
      <h2 style="margin-top:0;">Regular hours: ${escapeHtml(person.full_name || '')}</h2>
      <p class="subtitle" style="margin:0 0 10px;">Set once, grey on the Schedule every week. The crew can see the reason.</p>
      <div class="rh-grid">
        <span></span><span class="rh-head">Doesn't start until</span><span class="rh-head">Must be finished by</span><span class="rh-head why">Reason</span>
        ${days.map((d) => `<div class="rh-row" data-day="${d.weekday}"><b>${d.name}</b>
          <select data-f="start" aria-label="${d.name} doesn't start until">${timeOptionsHtml(d.start, normal.start, '15:15')}</select>
          <select data-f="end" aria-label="${d.name} must be finished by">${timeOptionsHtml(d.end, '07:15', normal.end)}</select>
          <input data-f="reason" maxlength="120" aria-label="${d.name} reason" value="${escapeHtml(d.reason)}" />${d.dates ? `<small class="subtitle rh-dates">${d.name} ${escapeHtml(d.dates)}</small>` : ''}</div>`).join('')}
      </div>
      ${other.length ? `<div style="margin-top:10px;">${otherHtml(other)}</div>` : ''}
      <div data-msg></div>
      <div data-buttons style="display:flex; gap:8px; margin-top:14px;"><button type="button" data-save>Save</button><button type="button" class="secondary" data-cancel>Cancel</button></div>`, { maxWidth: 600, zIndex: 210 });
    const msg = overlay.querySelector('[data-msg]'), save = overlay.querySelector('[data-save]');
    const rowOf = (d) => overlay.querySelector(`[data-day="${d.weekday}"]`);
    const typed = (d) => { const at = (k) => rowOf(d).querySelector(`[data-f="${k}"]`).value.trim(); return { weekday: d.weekday, start: at('start'), end: at('end'), reason: at('reason') }; };
    const isNormal = (t) => t.start === normal.start && t.end === normal.end;
    const fail = (text, d, field) => { msg.innerHTML = `<div class="error-box" style="margin-top:10px;">${escapeHtml(text)}</div>`; if (d) rowOf(d).querySelector(`[data-f="${field}"]`).focus(); };

    days.forEach((d) => {
      const row = rowOf(d), reason = row.querySelector('[data-f="reason"]');
      const show = () => { const n = isNormal(typed(d)); row.classList.toggle('normal', n); reason.placeholder = n ? 'Normal day' : 'Why, e.g. School drop off'; return n; };
      show();
      row.querySelectorAll('select').forEach((s) => s.addEventListener('change', () => { if (show()) reason.value = ''; }));
    });
    overlay.querySelector('[data-cancel]').addEventListener('click', () => overlay.remove());

    save.addEventListener('click', async () => {
      const changed = days.filter((d) => { const t = typed(d); return t.start !== d.start || t.end !== d.end || t.reason !== d.reason; });
      for (const d of changed) {
        const t = typed(d);
        if (t.end <= t.start) { fail(`${d.name}: the finish has to be after the start.`, d, 'end'); return; }
        if (isNormal(t) && t.reason) { fail(`${d.name}: pick the start or finish that is different, or clear the reason.`, d, 'start'); return; }
        if (!isNormal(t) && !t.reason) { fail(`${d.name}: give the reason, it is what the Schedule says when someone books over it.`, d, 'reason'); return; }
      }
      if (!changed.length) { overlay.remove(); return; }
      msg.innerHTML = '';
      save.disabled = true; save.textContent = 'Saving...';
      const { data, error } = await supabaseClient.rpc('staff_regular_hours_save', { p_staff: person.id, p_days: changed.map(typed) });
      if (error) { fail(friendlyError(error)); save.disabled = false; save.textContent = 'Save'; return; }
      Promise.resolve(onSaved()).catch((err) => showToast(friendlyError(err), { error: true }));
      const clashes = (data && data.clashes) || [];
      if (!clashes.length) { overlay.remove(); showToast('Regular hours saved.'); return; }
      showClashes(overlay, clashes, openDay);
    });
  }

  // Saved, and these were already booked in the new grey time: each one opens its day
  function showClashes(overlay, clashes, openDay) {
    overlay.querySelectorAll('.rh-grid select, .rh-grid input').forEach((x) => { x.disabled = true; });
    overlay.querySelector('[data-msg]').innerHTML = `<div class="rh-clash" style="margin-top:12px; padding:10px 12px; border:1px solid var(--amber); border-radius:8px; font-size:14px;">
        <strong>Saved. Already booked in this time, nothing was moved:</strong>
        <ul style="margin:4px 0 0; padding-left:18px; max-height:26vh; overflow-y:auto;">${clashes.map((c) => `<li style="margin:3px 0;"><a href="/schedule.html?day=${escapeHtml(c.date)}" data-date="${escapeHtml(c.date)}">${escapeHtml(dayKeyLabel(c.date))}</a>, ${escapeHtml(c.label)}, ${timeText(c.start)} to ${timeText(c.end)}</li>`).join('')}</ul>
      </div>`;
    overlay.querySelector('[data-buttons]').innerHTML = '<button type="button" data-done>Done</button>';
    overlay.querySelector('[data-done]').addEventListener('click', () => overlay.remove());
    overlay.querySelector('[data-done]').focus();
    if (openDay) overlay.querySelectorAll('[data-date]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); overlay.remove(); openDay(a.dataset.date); }));
  }

  async function crew(staff, { onSaved = () => {}, openDay = null } = {}) {
    const overlay = openModal(`${css}
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;"><h2 style="margin:0;">Regular hours</h2><button type="button" class="secondary btn-sm" data-close>Close</button></div>
      <p class="subtitle" style="margin:2px 0 8px;">Tap a person to change theirs.</p>
      <div data-list><p class="subtitle">Loading...</p></div>`, { maxWidth: 560, zIndex: 200, closeOnBackdrop: true });
    const list = overlay.querySelector('[data-list]');
    overlay.querySelector('[data-close]').addEventListener('click', () => overlay.remove());
    const chip = (d) => `<span class="rh-chip"><strong>${d.name}</strong> ${whenOf(d)} <span class="subtitle">${escapeHtml(reasonOf(d))}</span></span>`;
    const draw = async () => {
      const rows = await read();
      const people = staff.map((p) => { const w = weekOf(rows.filter((r) => r.staff_id === p.id)); return { p, odd: w.days.filter((d) => d.odd), other: w.other }; })
        .sort((a, b) => (b.odd.length + b.other.length > 0) - (a.odd.length + a.other.length > 0) || String(a.p.full_name || '').localeCompare(b.p.full_name || ''));
      list.innerHTML = people.map(({ p, odd, other }) => `<button type="button" class="rh-person" data-id="${escapeHtml(p.id)}"><b>${escapeHtml(p.full_name || 'Unnamed')}</b><span>${
        odd.map(chip).join('') + other.map((r) => `<span class="rh-chip"><strong>${ALL_DAYS[r.weekday]}</strong> ${escapeHtml(scheduleAwayLabel(r))}</span>`).join('')
        || `<span class="subtitle">Normal days, ${spanOf(normal)}</span>`}</span><span aria-hidden="true" style="flex:none;">&rsaquo;</span></button>`).join('') || '<p class="subtitle">No staff found.</p>';
    };
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('.rh-person');
      const person = btn && staff.find((p) => p.id === btn.dataset.id);
      if (person) edit(person, { onSaved: () => Promise.all([draw(), onSaved()]), openDay: openDay && ((d) => { overlay.remove(); openDay(d); }) });
    });
    try { await draw(); } catch (err) { list.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; }
  }

  return { card, edit, crew };
})();
