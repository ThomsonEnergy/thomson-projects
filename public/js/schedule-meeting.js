// A group booked on the Schedule at once (backlog item 205; Cooper, 23 Dec 2026: "a standing Wednesday
// morning meeting and a Friday morning toolbox ... schedule people to them also"). Loaded when needed
// (loadJsOnce) by schedule.html: the + Group button and the menu on one of its bookings.
//   ScheduleMeeting.add(null, { staffList, date, onSaved })  the "Book a group" panel
//   ScheduleMeeting.edit(booking, opts)      the same panel filled in: that week and after, for everybody
//   ScheduleMeeting.takeOff(booking, opts)   off for everyone: just this week, or this and all after
//   ScheduleMeeting.takeOffOne(booking)      one person off: true when it is gone, false on Cancel
//   ScheduleMeeting.moved(booking, opts)     one person's was dragged: asks about a job of theirs under it
// booking: a schedule_assignments row with a meeting_id. staffList: active staff, [{ id, full_name }].
// The rules live in the database (migration 20270219000000): who is in a group (their job title), new
// starters, public holidays, leave and TAFE days left out, one notification each. Writes through
// schedule_meeting_save, schedule_meeting_remove, schedule_meeting_start_jobs and schedule_repeat_remove.
// Needs from supabase-client.js: supabaseClient, openModal, escapeHtml, friendlyError, showToast,
// sydneyDateKey, dayKeyLabel, timeCategoryLabel, noJobLabel, projectRef, SCHEDULE_AWAY, scheduleAwayOn,
// scheduleAwayLower, scheduleAwayOverlaps, loadJsOnce; LeaveHours; js/time-list.js.

const ScheduleMeeting = (() => {
  const KINDS = { meeting: 'e.g. Toolbox', maintenance: 'e.g. Clean vehicles', training: 'e.g. First aid', admin: 'e.g. Stocktake' };
  const GROUPS = { everyone: 'Everyone', tradesmen: 'Tradesmen', apprentices: 'Apprentices' };
  const hm = (t) => String(t || '').slice(0, 5);
  const at = (day) => new Date(`${day}T12:00:00Z`);
  const addDays = (day, n) => { const d = at(day); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const weekday = (day) => at(day).toLocaleDateString('en-AU', { weekday: 'long', timeZone: 'UTC' });
  const times = () => loadJsOnce('/js/time-list.js?v=2', () => typeof timeSpan === 'function');
  const read = async (query) => { const { data, error } = await query; if (error) throw error; return data; };
  const call = (fn, args) => read(supabaseClient.rpc(fn, args));
  const errorBox = (el, err) => { el.innerHTML = `<div class="error-box" style="margin-top:10px;">${escapeHtml(typeof err === 'string' ? err : friendlyError(err))}</div>`; };

  const css = `<style>
    .sg-pick { display:flex; flex-wrap:wrap; gap:6px; }
    .sg-panel label { margin:10px 0 4px; }
    .sg-line { display:grid; gap:0 10px; } .sg-line input, .sg-line select { width:100%; }
    .sg-line.name { grid-template-columns:3fr 2fr; } .sg-line.when { grid-template-columns:1.3fr 1fr 1fr; }
    .sg-until { display:flex; align-items:center; gap:8px; margin-top:8px; } .sg-until input { flex:1; margin:0; } .sg-until button { flex:1; text-align:left; font-weight:400; }
    .sg-people { display:grid; grid-template-columns:1fr 1fr; gap:0 12px; margin-top:6px; max-height:32vh; overflow-y:auto; }
    .sg-people label { display:flex; align-items:center; gap:8px; margin:0; padding:5px 0; font-weight:400; }
    .sg-people input { width:auto; margin:0; } .sg-people small { color:var(--muted); }
    @media (max-width: 560px) { .sg-people label { min-height:40px; } .sg-line.when { grid-template-columns:1fr 1fr; } .sg-line.when > :first-child { grid-column:1 / -1; } }
  </style>`;

  // The group's own day in the week of a booking: one person's may have been dragged to another day
  function groupDay(m, day) {
    if (!m.repeats) return m.starts_on;
    const back = (d) => (at(d).getUTCDay() + 6) % 7; // days since Monday
    return addDays(day, back(m.starts_on) - back(day));
  }

  // A few big buttons and one answer. choices: [[value, label]], the first is the main one.
  function choose(html, choices, run) {
    return new Promise((resolve) => {
      const overlay = openModal(`${html}
        <div style="display:flex; flex-direction:column; gap:8px; margin-top:12px;">
          ${choices.map(([value, label], i) => `<button type="button"${i ? ' class="secondary"' : ''} data-value="${value}" style="text-align:center;">${escapeHtml(label)}</button>`).join('')}
        </div><div data-msg></div>`, { maxWidth: 440, zIndex: 220 });
      const buttons = [...overlay.querySelectorAll('[data-value]')];
      buttons.forEach((btn) => btn.addEventListener('click', async () => {
        if (!btn.dataset.value) { overlay.remove(); resolve(false); return; }
        buttons.forEach((b) => { b.disabled = true; });
        try { const done = await run(btn.dataset.value); overlay.remove(); resolve(done === undefined ? true : done); } catch (err) {
          errorBox(overlay.querySelector('[data-msg]'), err);
          buttons.forEach((b) => { b.disabled = false; });
        }
      }));
    });
  }

  // Jobs already booked over the group booking: named, with one button that starts them after it
  async function askJobs(meetingId, jobs) {
    if (!jobs.length) return;
    await times();
    const can = jobs.filter((j) => j.after), starts = [...new Set(can.map((j) => j.after))];
    const move = starts.length === 1 ? `Start them at ${timeText(starts[0])}` : 'Start them after it';
    await choose(`<h2 style="margin-top:0;">Already on a job then</h2>
      <ul style="margin:4px 0 0; padding-left:18px; max-height:40vh; overflow-y:auto;">${jobs.map((j) => `<li style="margin:3px 0;"><strong>${escapeHtml(j.name)}</strong>, ${escapeHtml(dayKeyLabel(j.date))}: ${escapeHtml(j.label)}, ${escapeHtml(timeSpan(j.start, j.end))}${
        j.after ? '' : ' <span class="subtitle">(already started, stays)</span>'}${j.after && j.informed ? ', <span style="color:var(--amber);">the client was told this time</span>' : ''}</li>`).join('')}</ul>
      ${can.some((j) => j.informed) ? '<p class="subtitle" style="margin:8px 0 0;">A job that moves goes back to "client not told", so tell them the new time.</p>' : ''}`,
    can.length ? [['move', move], ['', 'Leave them']] : [['', 'OK']],
    async () => { const n = await call('schedule_meeting_start_jobs', { p_meeting: meetingId, p_jobs: can.map((j) => j.id) }); showToast(`${n} job booking${n === 1 ? '' : 's'} moved.`); });
  }

  async function panel(a, { staffList = [], date, onSaved = () => {} }) {
    const today = sydneyDateKey(new Date());
    await times();
    const [m, groupRows] = await Promise.all([
      a ? read(supabaseClient.from('schedule_meetings').select('*').eq('id', a.meeting_id).single()) : null,
      call('staff_groups'),
    ]);
    const groupOf = new Map((groupRows || []).map((g) => [g.staff_id, g.staff_group]));
    const inGroup = (id, who) => who === 'everyone' || (!!who && groupOf.get(id) === who);

    let from = m && groupDay(m, a.assignment_date); // the week being changed
    if (from && from < today) from = addDays(from, 7);
    let day = from || (date && date > today ? date : today);
    if (!m) while ([0, 6].includes(at(day).getUTCDay())) day = addDays(day, 1);
    const s = m
      ? { kind: m.kind, repeats: m.repeats, until: m.repeats ? m.until : null, who: m.who }
      : { kind: 'meeting', repeats: false, until: null, who: 'everyone' };
    const hand = new Map(); // ticked or unticked by hand
    if (m) { m.added.forEach((id) => hand.set(id, true)); m.left_out.forEach((id) => hand.set(id, false)); }

    const pick = (name, options, value) => `<div class="sg-pick" data-pick="${name}">${Object.entries(options).map(([v, label]) => `<button type="button" class="btn-sm${v === value ? '' : ' secondary'}" aria-pressed="${v === value}" data-v="${v}">${label}</button>`).join('')}</div>`;
    const overlay = openModal(`${css}<div class="sg-panel">
      <h2 style="margin:0 0 10px;">${m ? `Edit ${escapeHtml(m.title)}` : 'Book a group'}</h2>
      ${pick('kind', Object.fromEntries(Object.keys(KINDS).map((k) => [k, timeCategoryLabel(k)])), s.kind)}
      <div class="sg-line name"><div><label>Name</label><input data-f="title" maxlength="120" value="${escapeHtml(m ? m.title : '')}" /></div>
        <div><label>Where (optional)</label><input data-f="place" maxlength="120" value="${escapeHtml((m && m.place) || '')}" /></div></div>
      <div class="sg-line when"><div><label>Day</label><input type="date" data-f="date" min="${today}" value="${day}" /></div>
        <div><label>Start</label><select data-f="start">${timeOptionsHtml(m ? m.start_time : '07:00', '05:00', '20:00')}</select></div>
        <div><label>Finish</label><select data-f="end">${timeOptionsHtml(m ? m.end_time : '07:30', '05:00', '20:00')}</select></div></div>
      <label>How often</label>
      ${pick('repeats', { once: 'Just once', weekly: '&#8635; Recurring' }, s.repeats ? 'weekly' : 'once')}
      <div class="sg-until"><strong data-every></strong><span class="subtitle" style="margin:0;">until</span>
        <button type="button" class="secondary" data-until-open title="Pick a last date">I stop it</button><input type="date" data-f="until" aria-label="Last date" /></div>
      <label>Who</label>
      ${pick('who', GROUPS, s.who)}
      <div class="sg-people" data-people></div>
      ${m && m.repeats ? '<p class="subtitle" data-from style="margin:10px 0 0;"></p>' : ''}
      <div data-msg></div>
      <div style="display:flex; gap:8px; margin-top:14px;"><button type="button" data-save></button><button type="button" class="secondary" data-cancel>Cancel</button></div></div>`, { maxWidth: 520, zIndex: 210 });
    const $ = (sel) => overlay.querySelector(sel), f = (name) => $(`[data-f="${name}"]`);
    const msg = $('[data-msg]'), save = $('[data-save]'), until = f('until');
    until.value = s.until || '';

    // Why someone cannot be there that day: grey time starts them unticked, the rest are left out by the database
    let reasons = { grey: [], leave: new Set(), tafe: new Set() }, reasonsFor = '';
    async function readDay() {
      const d = f('date').value, ids = staffList.map((p) => p.id);
      if (!d || d === reasonsFor) return;
      reasonsFor = d;
      const [grey, leave, tafe] = await Promise.all([
        scheduleAwayOn(ids, [d]),
        read(supabaseClient.from('leave_requests').select('staff_id, hours').eq('status', 'approved').lte('start_date', d).gte('end_date', d)),
        read(supabaseClient.from('schedule_assignments').select('staff_id').eq('assignment_date', d).eq('block_type', 'tafe')),
      ]).catch(() => [[], [], []]); // no signal: Save will say so
      if (reasonsFor !== d) return; // the day was changed again while this was read
      reasons = { grey, leave: new Set(leave.filter((l) => !LeaveHours.isPartDay(l)).map((l) => l.staff_id)), tafe: new Set(tafe.map((t) => t.staff_id)) };
      drawPeople();
    }
    const greyOf = (id) => reasons.grey.find((g) => scheduleAwayOverlaps(g, { staff_id: id, assignment_date: f('date').value, start_time: f('start').value, end_time: f('end').value }));
    const isIn = (id) => (hand.has(id) ? hand.get(id) : inGroup(id, s.who) && (!!m || !greyOf(id)));

    function drawPeople() {
      $('[data-people]').innerHTML = staffList.map((p) => {
        const g = greyOf(p.id);
        const why = reasons.leave.has(p.id) ? 'on leave that day' : reasons.tafe.has(p.id) ? 'at TAFE that day' : g ? scheduleAwayLower(g).replace(' - ', ', ') : !inGroup(p.id, s.who) && groupOf.get(p.id) === 'apprentices' ? 'apprentice' : '';
        return `<label><input type="checkbox" value="${escapeHtml(p.id)}"${isIn(p.id) ? ' checked' : ''} /><span>${escapeHtml(p.full_name || 'Unnamed')}${why ? ` <small>${escapeHtml(why)}</small>` : ''}</span></label>`;
      }).join('');
    }
    function drawWords() {
      const d = f('date').value || today, open = s.repeats && (until.value || until.dataset.open);
      $('.sg-until').style.display = s.repeats ? '' : 'none';
      $('[data-every]').textContent = `Every ${weekday(d)}`;
      $('[data-until-open]').style.display = open ? 'none' : '';
      until.style.display = open ? '' : 'none';
      until.min = d;
      f('title').placeholder = KINDS[s.kind];
      save.textContent = m ? 'Save' : s.repeats ? `Book every ${weekday(d)}` : `Book ${dayKeyLabel(d)}`;
      if ($('[data-from]')) $('[data-from]').textContent = s.repeats ? `Changes ${dayKeyLabel(from)} and every one after it, for everybody.` : `Keeps ${dayKeyLabel(d)} only. Every one after it comes off, for everybody.`;
      overlay.querySelectorAll('[data-pick]').forEach((box) => {
        const value = box.dataset.pick === 'repeats' ? (s.repeats ? 'weekly' : 'once') : s[box.dataset.pick];
        box.querySelectorAll('button').forEach((b) => { const on = b.dataset.v === value; b.classList.toggle('secondary', !on); b.setAttribute('aria-pressed', on); });
      });
    }

    overlay.querySelectorAll('[data-pick]').forEach((box) => box.addEventListener('click', (e) => {
      const v = e.target.closest('button') && e.target.closest('button').dataset.v;
      if (!v) return;
      if (box.dataset.pick === 'repeats') s.repeats = v === 'weekly'; else s[box.dataset.pick] = v;
      if (box.dataset.pick === 'who') { hand.clear(); drawPeople(); }
      drawWords();
    }));
    $('[data-until-open]').addEventListener('click', () => { until.dataset.open = '1'; drawWords(); until.focus(); try { until.showPicker(); } catch (err) { /* the box is there to type in */ } });
    until.addEventListener('blur', () => { if (!until.value) { delete until.dataset.open; drawWords(); } }); // left empty: until I stop it
    $('[data-people]').addEventListener('change', (e) => {
      const id = e.target.value;
      hand.set(id, e.target.checked);
    });
    const mins = (t) => { const [h, x] = t.split(':').map(Number); return h * 60 + x; };
    let length = mins(f('end').value) - mins(f('start').value);
    f('start').addEventListener('change', () => { // the finish follows, as long as it was
      const to = Math.min(mins(f('start').value) + length, 20 * 60);
      f('end').value = `${String(Math.floor(to / 60)).padStart(2, '0')}:${String(to % 60).padStart(2, '0')}`;
      drawPeople();
    });
    f('end').addEventListener('change', () => { length = Math.max(15, mins(f('end').value) - mins(f('start').value)); drawPeople(); });
    f('date').addEventListener('change', () => { drawWords(); readDay(); });
    $('[data-cancel]').addEventListener('click', () => overlay.remove());
    ['input', 'change', 'click'].forEach((ev) => $('.sg-panel').addEventListener(ev, (e) => { if (e.target !== save) msg.innerHTML = ''; }));

    save.addEventListener('click', async () => {
      const v = Object.fromEntries(['title', 'place', 'date', 'start', 'end'].map((k) => [k, f(k).value.trim()]));
      const stop = (text, field) => { errorBox(msg, text); if (field) f(field).focus(); };
      if (!v.title) return stop('Give it a name.', 'title');
      if (!v.date || v.date < today) return stop('Pick today or a later day.', 'date');
      if (v.end <= v.start) return stop('The finish has to be after the start.', 'end');
      if (s.repeats && until.value && until.value < v.date) return stop('The last date is before the first one.', 'until');
      const ticked = new Set([...overlay.querySelectorAll('[data-people] input:checked')].map((i) => i.value));
      if (!ticked.size) return stop('Tick at least one person.');
      msg.innerHTML = '';
      const text = save.textContent;
      save.disabled = true; save.textContent = m ? 'Saving...' : 'Booking...';
      let done;
      try {
        done = await call('schedule_meeting_save', { p: {
          ...v, id: m ? m.id : null, from, kind: s.kind, who: s.who, repeats: s.repeats, until: s.repeats ? until.value || null : null,
          added: [...ticked].filter((id) => !inGroup(id, s.who)),
          left_out: staffList.map((p) => p.id).filter((id) => inGroup(id, s.who) && !ticked.has(id)),
        } });
      } catch (err) { stop(err); save.disabled = false; save.textContent = text; return; }
      overlay.remove();
      const out = done.away.length ? ` Left out ${dayKeyLabel(v.date)}: ${[...new Set(done.away.map((x) => x.why))].map((why) => (why === 'public holiday' ? 'everyone, public holiday' : `${done.away.filter((x) => x.why === why).map((x) => x.name).join(', ')} (${why})`)).join('; ')}.` : '';
      showToast(`${v.title} ${m ? 'saved' : `booked ${s.repeats ? `every ${weekday(v.date)}` : dayKeyLabel(v.date)}`}.${out}`, { ms: out ? 7000 : undefined });
      try { await onSaved(); await askJobs(done.id, done.jobs); if (done.jobs.length) await onSaved(); } catch (err) { showToast(friendlyError(err), { error: true }); }
    });

    drawWords(); drawPeople();
    if (!m) f('title').focus();
    await readDay();
  }

  const repeatsOf = async (a) => read(supabaseClient.from('schedule_meetings').select('title, repeats, starts_on').eq('id', a.meeting_id).single());

  async function takeOff(a, { onSaved = () => {} }) {
    const m = await repeatsOf(a), day = groupDay(m, a.assignment_date);
    const done = await choose(`<h2 style="margin-top:0;">Take ${escapeHtml(m.title)} off for everyone?</h2>
      <p class="subtitle" style="margin:0;">${escapeHtml(dayKeyLabel(day))}${m.repeats ? `, and it repeats every ${escapeHtml(weekday(day))}` : ''}.</p>`,
    m.repeats ? [['week', 'Just this week'], ['after', 'This and all after'], ['', 'Cancel']] : [['after', 'Take it off'], ['', 'Cancel']],
    async (scope) => { await call('schedule_meeting_remove', { p_meeting: a.meeting_id, p_date: day, p_scope: scope }); });
    if (done) { showToast(`${m.title} taken off.`); await onSaved(); }
  }

  // Once only: off is off, so changing the day later does not put them back in
  async function takeOffOne(a) {
    const m = await repeatsOf(a), name = (a.profiles && a.profiles.full_name) || 'this person';
    return choose(`<h2 style="margin-top:0;">Take ${escapeHtml(name)} off ${escapeHtml(m.title)}?</h2>
      <p class="subtitle" style="margin:0;">${escapeHtml(dayKeyLabel(a.assignment_date))}. Everyone else stays on it.</p>`,
    m.repeats ? [['one', 'Just this week'], ['after', 'This and all after'], ['', 'Cancel']] : [['after', 'Take off'], ['', 'Cancel']],
    async (scope) => { await call('schedule_repeat_remove', { p_assignment_id: a.id, p_scope: scope }); });
  }

  async function moved(a) {
    const rows = await read(supabaseClient.from('schedule_assignments').select('id, start_time, end_time, client_informed_at, projects(name, job_number, quote_number)')
      .eq('staff_id', a.staff_id).eq('assignment_date', a.assignment_date).not('project_id', 'is', null).lt('start_time', a.end_time).gt('end_time', a.start_time));
    await askJobs(a.meeting_id, rows.map((r) => ({
      id: r.id, name: (a.profiles && a.profiles.full_name) || 'This person', date: a.assignment_date, start: hm(r.start_time), end: hm(r.end_time),
      label: r.projects ? projectRef(r.projects) : 'a job', informed: !!r.client_informed_at,
      after: hm(a.start_time) <= hm(r.start_time) && hm(a.end_time) < hm(r.end_time) ? hm(a.end_time) : null,
    })));
  }

  return { add: panel, edit: panel, takeOff, takeOffOne, moved };
})();
