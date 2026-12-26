// The Week view on the Schedule page (owner, 4 Dec 2026: "schedule needs a week view"): one row per
// person, Monday to Friday across the top (Saturday and Sunday appear by themselves in a week that
// has a weekend booking), every booking a bar on its own line. Loaded by schedule.html.
// Each cell is a track from 6:00 to 4:00 (item 158): a bar starts at its start time and is as long as
// its hours, so gaps show. The track never changes: a booking running outside it stops at the edge of
// the cell, its real times still in its text. Text too long for its bar runs past the end in the muted
// colour. The hours booked sit at the right of the cell: green for a full day, red over 10.
//   Click a chip: the job opens. Right click, or rest the mouse on it: the menu (js/schedule-menu.js). Click and hold: drag it
//   to another day or person, the grid scrolling when held near an edge. Click the empty part of a
//   cell: that day opens in the Day view. A phone gets the same week as a day by day list, a tap
//   opening the same choices as a card.
// Days before today are read only here: the Day view owns the paid-hours check for a past day.
//   ScheduleWeek.show({ el, date, staffList, myId, canEdit, onLabel(text, mondayStr), openDay(dateStr),
//                       menuOpts() })  draws the week that holds `date`
//   ScheduleWeek.reload()             draws it again after a change
//   ScheduleWeek.mondayOf(date), ScheduleWeek.dayKey(date)   the week's Monday, a Date as 'YYYY-MM-DD'
//   ScheduleWeek.ghost(cell, start, end)   a dashed bar in a cell while a job is dragged on
//   ScheduleWeek.trackFor(bookings, timesOf)  the hours the Day board opens on, { start, end } in minutes
// Reads schedule_assignments, leave_requests, public_holidays; writes through ScheduleMenu.change.
// Needs from supabase-client.js: supabaseClient, escapeHtml, friendlyError, sydneyDateKey, SCHEDULE_AWAY;
// ScheduleMenu; LeaveHours; dragTilt and edgeScroller from motion.js. Grey "Not available" time (item 145) is a grey bar and not counted; dropping a booking on it asks
// first (ScheduleMenu.change).

const ScheduleWeek = (() => {
  let cfg = null;
  let seq = 0;

  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hhmm = (t) => String(t || '').slice(0, 5);
  // 07:00 reads as 7, 15:30 as 3:30: short enough for a chip
  function short(t) {
    const [h, m] = hhmm(t).split(':').map(Number);
    return `${h % 12 === 0 ? 12 : h % 12}${m ? ':' + String(m).padStart(2, '0') : ''}`;
  }
  function mondayOf(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }
  const TRACK = { start: 6 * 60, end: 16 * 60 }; // what a Week cell always covers, in minutes
  const LONG_DAY = 10; // hours booked: red past this
  const mins = (t) => { const [h, m] = hhmm(t).split(':').map(Number); return h * 60 + m; };
  // The hours the Day board opens on: 6:00 to 4:00, wider in whole hours when a booking falls outside.
  // Grey time over all of it (all day) does not widen it. timesOf gives a booking's times (clocked ones
  // on a past day).
  function trackFor(bookings, timesOf) {
    const track = { ...TRACK };
    bookings.forEach(a => {
      const t = timesOf(a), start = mins(t.start), end = mins(t.end);
      if (a.block_type === SCHEDULE_AWAY && start <= TRACK.start && end >= TRACK.end) return;
      track.start = Math.min(track.start, Math.floor(start / 60) * 60);
      track.end = Math.max(track.end, Math.ceil(end / 60) * 60);
    });
    return track;
  }
  const hourName = (m) => `${(m / 60) % 12 || 12}${m % 1440 < 720 ? 'am' : 'pm'}`;
  // The hours a person is booked for that day; grey "Not available" time is not work.
  function bookedHtml(list) {
    const h = LeaveHours.round2(list.filter(a => a.block_type !== SCHEDULE_AWAY).reduce((sum, a) => sum + Math.max(0, mins(a.end_time) - mins(a.start_time)), 0) / 60);
    return h ? `<span class="wk-hours${h > LONG_DAY ? ' long' : h >= LeaveHours.FULL_DAY ? ' full' : ''}" title="${h} hours booked">${h}h</span>` : '';
  }
  // One bar on its own line. The text is there twice in the same box, each copy cut off where the bar
  // ends: bar colours on the bar, muted past it. A short bar late in the day has its text run back to
  // the left, where the room is.
  function barHtml({ from, to, cls, attrs, html }) {
    const span = TRACK.end - TRACK.start;
    from = Math.max(from, TRACK.start); to = Math.min(to, TRACK.end); // wholly outside: a sliver at that edge
    const width = Math.max(0.03, (to - from) / span);
    const left = Math.max(0, Math.min(1 - width, (from - TRACK.start) / span));
    const back = width < 0.5 && 1 - left < left + width;
    const room = back ? left + width : 1 - left;
    const pc = (n) => `${Math.round(n * 10000) / 100}%`;
    const on = pc(1 - width / room), off = pc(width / room);
    const text = (kind, clip, extra) => `<span class="wk-text ${kind}" style="width:${pc(room / width)}; clip-path:inset(0 ${clip});"${extra}><span>${html}</span></span>`;
    return `<div class="wk-line"><div class="wk-chip${cls}${back ? ' back' : ''}" style="left:${pc(left)}; width:${pc(width)};" ${attrs}>${
      text('on', back ? `0 0 ${on}` : `${on} 0 0`, '')}${text('off', back ? `${off} 0 0` : `0 0 ${off}`, ' aria-hidden="true"')}</div></div>`;
  }

  const label = (a) => (a.block_type === 'site_visit' && a.projects ? 'Site visit: ' : '') + ScheduleMenu.title(a);
  function chipClass(a, today) {
    const visit = a.block_type === 'site_visit' || a.block_type === 'site_inspection';
    const tentative = a.project_id && !a.client_informed_at && a.block_type !== 'site_inspection' && a.assignment_date >= today;
    const away = a.block_type === SCHEDULE_AWAY; // grey "Not available" time (item 145)
    return `${visit ? ' site-visit' : ''}${away ? ' away' : !a.project_id && !visit ? ' no-job' : ''}${tentative ? ' tentative' : ''}${a.assignment_date < today ? ' past' : ''}`;
  }

  async function show(options) {
    cfg = options;
    return reload();
  }

  async function reload() {
    const mine = ++seq;
    const { el } = cfg;
    const monday = mondayOf(cfg.date);
    const days = [...Array(7)].map((_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d; });
    const from = key(days[0]), to = key(days[6]);
    const [aRes, lRes, hRes] = await Promise.all([
      supabaseClient.from('schedule_assignments').select('*, profiles(id, full_name), projects(id, name, job_number, quote_number)').gte('assignment_date', from).lte('assignment_date', to).order('start_time'),
      supabaseClient.from('leave_requests').select('staff_id, start_date, end_date, hours, leave_type').eq('status', 'approved').lte('start_date', to).gte('end_date', from),
      supabaseClient.from('public_holidays').select('holiday_date, name').gte('holiday_date', from).lte('holiday_date', to),
    ]);
    const err = [aRes, lRes].find(r => r.error);
    if (err) throw err.error;
    if (mine !== seq) return; // a newer week took over
    const bookings = aRes.data || [], leave = lRes.data || [];
    const holidays = new Map((hRes.data || []).map(h => [h.holiday_date, h.name || 'Public holiday']));
    const holidayBadge = (ds) => (holidays.has(ds) ? ` <span class="holiday-badge" title="Public holiday">${escapeHtml(holidays.get(ds))}</span>` : '');
    const today = sydneyDateKey(new Date());
    // Monday to Friday, and the weekend only in a week that has something booked on it
    const weekend = bookings.some(a => a.assignment_date === key(days[5]) || a.assignment_date === key(days[6]));
    const shown = weekend ? days : days.slice(0, 5);
    const last = shown[shown.length - 1];
    cfg.onLabel(`${days[0].toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} - ${last.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`, from);

    const byCell = {};
    bookings.forEach(a => { (byCell[a.staff_id + '|' + a.assignment_date] ||= []).push(a); });
    const leaveOn = (staffId, dateStr) => leave.find(l => l.staff_id === staffId && dateStr >= l.start_date && dateStr <= l.end_date);
    const chip = (a) => barHtml({
      from: mins(a.start_time), to: mins(a.end_time), cls: chipClass(a, today),
      attrs: `data-id="${escapeHtml(a.id)}"`,
      html: `<span class="wk-time">${short(a.start_time)}-${short(a.end_time)}</span> ${escapeHtml(label(a))}`,
    });
    const leaveText = (l) => (LeaveHours.isPartDay(l) ? LeaveHours.label(l) + ' leave' : 'Leave');
    // a full day of leave fills the cell; leave by the hour has no set time, so its bar sits at the start
    const leaveChip = (l) => barHtml({
      from: TRACK.start, to: LeaveHours.isPartDay(l) ? TRACK.start + l.hours * 60 : TRACK.end, cls: ' leave', attrs: '',
      html: `${leaveText(l)}${l.leave_type ? ` (${escapeHtml(l.leave_type)})` : ''}`,
    });

    const head = `<div class="wk-corner" title="What each day's box covers">${hourName(TRACK.start)} to ${hourName(TRACK.end)}</div>` + shown.map(d => {
      const ds = key(d);
      return `<div class="wk-head${ds === today ? ' today' : ''}${holidays.has(ds) ? ' holiday' : ''}" data-date="${ds}">${d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })}${holidayBadge(ds)}</div>`;
    }).join('');
    const rows = cfg.staffList.map(s => `<div class="wk-name">${escapeHtml(s.full_name || 'Unnamed')}${s.id === cfg.myId ? '<span class="you-tag">(you)</span>' : ''}</div>` + shown.map(d => {
      const ds = key(d), l = leaveOn(s.id, ds), here = byCell[s.id + '|' + ds] || [];
      const fullLeave = l && !LeaveHours.isPartDay(l);
      return `<div class="wk-cell${ds === today ? ' today' : ''}${holidays.has(ds) ? ' holiday' : ''}${ds < today ? ' past' : ''}${fullLeave ? ' on-leave' : ''}" data-date="${ds}" data-staff-id="${escapeHtml(s.id)}">${l ? leaveChip(l) : ''}${here.map(chip).join('')}${bookedHtml(here)}</div>`;
    }).join('')).join('');

    // phone: the same week as a list, a day at a time
    const list = shown.map(d => {
      const ds = key(d);
      const people = cfg.staffList.map(s => {
        const l = leaveOn(s.id, ds), mineHere = byCell[s.id + '|' + ds] || [];
        if (!l && !mineHere.length) return '';
        return `<div class="wk-m-person"><div class="msb-name">${escapeHtml(s.full_name || 'Unnamed')} ${bookedHtml(mineHere)}</div>
          ${l ? `<div class="mobile-entry leave"><span>${leaveText(l)}</span></div>` : ''}
          ${mineHere.map(a => `<div class="mobile-entry${chipClass(a, today)}" data-id="${escapeHtml(a.id)}"><span>${escapeHtml(label(a))}</span><span class="me-time">${short(a.start_time)}-${short(a.end_time)}</span></div>`).join('')}</div>`;
      }).join('');
      return `<div class="mobile-staff-block${ds === today ? ' today' : ''}">
        <div class="msb-name wk-m-day" data-date="${ds}">${d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' })}${holidayBadge(ds)} &rsaquo;</div>
        ${people || '<p class="subtitle" style="margin:0;">Nothing scheduled.</p>'}</div>`;
    }).join('');

    el.innerHTML = `<div class="wk-scroll"><div class="wk-grid" style="--wk-days:${shown.length};">${head}${rows}</div></div><div class="wk-mobile">${list}</div>`;

    const find = (id) => bookings.find(a => a.id === id);
    const opts = (a, extra) => ({ ...cfg.menuOpts(), locked: a.assignment_date < today, readOnly: a.assignment_date < today, ...extra });
    const openIt = (a, at) => {
      if (a.project_id) window.location.href = `/project.html?id=${a.project_id}`;
      else if (a.site_inspection_id) window.location.href = `/site-inspection.html?id=${a.site_inspection_id}`;
      else ScheduleMenu.open(a, opts(a, { at })); // time with no job has nothing to open
    };

    const grid = el.querySelector('.wk-grid');
    let dragged = false; // the click that ends a drag is not a click
    grid.addEventListener('click', (e) => {
      if (dragged) { dragged = false; return; }
      const c = e.target.closest('.wk-chip[data-id]');
      if (c) { const a = find(c.dataset.id); if (a) openIt(a, { x: e.clientX, y: e.clientY }); return; }
      const cell = e.target.closest('.wk-cell, .wk-head');
      if (cell) cfg.openDay(cell.dataset.date);
    });
    grid.addEventListener('contextmenu', (e) => {
      const c = e.target.closest('.wk-chip[data-id]');
      if (!c) return;
      e.preventDefault();
      const a = find(c.dataset.id);
      if (a) ScheduleMenu.open(a, opts(a, { at: { x: e.clientX, y: e.clientY } }));
    });
    grid.querySelectorAll('.wk-chip[data-id]').forEach(c => ScheduleMenu.rest(c, () => { const a = find(c.dataset.id); return a && [a, opts(a)]; }));
    if (cfg.canEdit) grid.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.wk-chip[data-id]:not(.past)');
      if (!c || e.button !== 0) return;
      const a = find(c.dataset.id);
      if (a) beginDrag(e, c, a, (did) => { dragged = did; });
    });

    const mobile = el.querySelector('.wk-mobile');
    mobile.addEventListener('click', (e) => {
      const entry = e.target.closest('.mobile-entry[data-id]');
      if (entry) { const a = find(entry.dataset.id); if (a) ScheduleMenu.open(a, opts(a)); return; }
      const day = e.target.closest('.wk-m-day');
      if (day) cfg.openDay(day.dataset.date);
    });
  }

  // The dashed bar of a job being dragged on (js/schedule-find-job.js), under the bars already in the
  // cell and over whatever is below it, so no row moves while the mouse is on its way. Times in minutes.
  function ghost(cell, start, end) {
    const lines = cell.querySelectorAll('.wk-line'), last = lines[lines.length - 1];
    const words = [start, end].map(m => short(`${Math.floor(m / 60)}:${m % 60}`)).join('-');
    cell.insertAdjacentHTML('beforeend', barHtml({ from: start, to: end, cls: ' ghost', attrs: '', html: words }));
    const line = cell.lastElementChild;
    line.classList.add('wk-ghost');
    line.style.top = `${last ? last.offsetTop + last.offsetHeight + 2 : 3}px`;
    return line;
  }

  // Click and hold a chip, then drop it on another day or person. It keeps its times.
  function beginDrag(e, chipEl, a, setDragged) {
    const startX = e.clientX, startY = e.clientY;
    const rect = chipEl.getBoundingClientRect();
    const scroller = chipEl.closest('.wk-scroll');
    let float = null, tilt = null, target = null, lastX = startX, lastY = startY;
    const edge = edgeScroller([scroller, document.scrollingElement], () => aim());

    function aim() {
      const under = document.elementFromPoint(lastX, lastY);
      const cell = under && under.closest ? under.closest('.wk-cell') : null;
      const ok = cell && !cell.classList.contains('past') ? cell : null;
      if (ok !== target) {
        if (target) target.classList.remove('drop');
        target = ok;
        if (target) target.classList.add('drop');
      }
    }
    function onMove(ev) {
      lastX = ev.clientX; lastY = ev.clientY;
      if (!float) {
        if (Math.hypot(lastX - startX, lastY - startY) < 5) return;
        float = chipEl.cloneNode(true);
        float.classList.add('wk-float');
        float.style.width = rect.width + 'px';
        document.body.appendChild(float);
        tilt = dragTilt(float);
        chipEl.classList.add('lifting');
        document.body.classList.add('schedule-dragging');
      }
      float.style.left = (lastX - (startX - rect.left)) + 'px';
      float.style.top = (lastY - (startY - rect.top)) + 'px';
      tilt(lastX);
      aim();
      edge.at(lastX, lastY);
    }
    function done() {
      edge.stop();
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', cancel);
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('schedule-dragging');
      if (float) float.remove();
      if (target) target.classList.remove('drop');
      chipEl.classList.remove('lifting');
    }
    function cancel() { done(); }
    function onKey(ev) {
      if (ev.key !== 'Escape') return;
      const was = !!float;
      cancel();
      if (!was) return;
      // the button is still down: its release is not a click on whatever is under it
      setDragged(true);
      document.addEventListener('pointerup', () => setTimeout(() => setDragged(false), 0), { once: true });
    }
    async function onUp() {
      const was = !!float, to = target;
      done();
      if (!was) return;
      setDragged(true);
      setTimeout(() => setDragged(false), 0);
      if (!to) return;
      const patch = { staff_id: to.dataset.staffId, assignment_date: to.dataset.date };
      if (patch.staff_id === a.staff_id && patch.assignment_date === a.assignment_date) return;
      if (to.classList.contains('on-leave')) {
        const who = (cfg.staffList.find(s => s.id === patch.staff_id) || {}).full_name || 'This person';
        if (!confirm(`${who} is on leave this day. Move the booking to them anyway?`)) return;
      }
      await ScheduleMenu.change(a, patch, cfg.menuOpts());
      await reload().catch(err => alert(friendlyError(err)));
    }
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', cancel);
    document.addEventListener('keydown', onKey);
  }

  return { show, reload, mondayOf, dayKey: key, trackFor, ghost };
})();
