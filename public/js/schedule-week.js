// The Week view on the Schedule page (owner, 4 Dec 2026: "schedule needs a week view"): one row per
// person, Monday to Friday across the top (Saturday and Sunday appear by themselves in a week that
// has a weekend booking), every booking a one-line chip. Loaded by schedule.html.
//   Click a chip: the job opens. Right click: the menu (js/schedule-menu.js). Click and hold: drag it
//   to another day or person, the grid scrolling when held near an edge. Click the empty part of a
//   cell: that day opens in the Day view. A phone gets the same week as a day by day list, a tap
//   opening the same choices as a card.
// Days before today are read only here: the Day view owns the paid-hours check for a past day.
//   ScheduleWeek.show({ el, date, staffList, myId, canEdit, onLabel(text, mondayStr), openDay(dateStr),
//                       menuOpts() })  draws the week that holds `date`
//   ScheduleWeek.reload()             draws it again after a change
// Reads schedule_assignments, leave_requests, public_holidays; writes through ScheduleMenu.change.
// Needs from supabase-client.js: supabaseClient, escapeHtml, friendlyError, sydneyDateKey, SCHEDULE_AWAY;
// ScheduleMenu; LeaveHours. Grey "Not available" time (item 145) is a grey chip; dropping a booking on it asks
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
    const chip = (a) => `<div class="wk-chip${chipClass(a, today)}" data-id="${escapeHtml(a.id)}" title="${escapeHtml(`${hhmm(a.start_time)} - ${hhmm(a.end_time)}  ${label(a)}`)}"><span class="wk-time">${short(a.start_time)}-${short(a.end_time)}</span> ${escapeHtml(label(a))}</div>`;
    const leaveChip = (l) => `<div class="wk-chip leave">${LeaveHours.isPartDay(l) ? LeaveHours.label(l) + ' leave' : 'Leave'}${l.leave_type ? ` (${escapeHtml(l.leave_type)})` : ''}</div>`;

    const head = `<div class="wk-corner"></div>` + shown.map(d => {
      const ds = key(d);
      return `<div class="wk-head${ds === today ? ' today' : ''}${holidays.has(ds) ? ' holiday' : ''}" data-date="${ds}">${d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })}${holidayBadge(ds)}</div>`;
    }).join('');
    const rows = cfg.staffList.map(s => `<div class="wk-name">${escapeHtml(s.full_name || 'Unnamed')}${s.id === cfg.myId ? '<span class="you-tag">(you)</span>' : ''}</div>` + shown.map(d => {
      const ds = key(d), l = leaveOn(s.id, ds);
      const fullLeave = l && !LeaveHours.isPartDay(l);
      return `<div class="wk-cell${ds === today ? ' today' : ''}${holidays.has(ds) ? ' holiday' : ''}${ds < today ? ' past' : ''}${fullLeave ? ' on-leave' : ''}" data-date="${ds}" data-staff-id="${escapeHtml(s.id)}">${l ? leaveChip(l) : ''}${(byCell[s.id + '|' + ds] || []).map(chip).join('')}</div>`;
    }).join('')).join('');

    // phone: the same week as a list, a day at a time
    const list = shown.map(d => {
      const ds = key(d);
      const people = cfg.staffList.map(s => {
        const l = leaveOn(s.id, ds), mineHere = byCell[s.id + '|' + ds] || [];
        if (!l && !mineHere.length) return '';
        return `<div class="wk-m-person"><div class="msb-name">${escapeHtml(s.full_name || 'Unnamed')}</div>
          ${l ? `<div class="mobile-entry leave"><span>${LeaveHours.isPartDay(l) ? LeaveHours.label(l) + ' leave' : 'Leave'}</span></div>` : ''}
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

  // Click and hold a chip, then drop it on another day or person. It keeps its times.
  function beginDrag(e, chipEl, a, setDragged) {
    const startX = e.clientX, startY = e.clientY;
    const rect = chipEl.getBoundingClientRect();
    const scroller = chipEl.closest('.wk-scroll');
    let float = null, target = null, lastX = startX, lastY = startY;
    const edge = ScheduleMenu.edgeScroller([scroller, document.scrollingElement], () => aim());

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
        chipEl.classList.add('lifting');
        document.body.classList.add('schedule-dragging');
      }
      float.style.left = (lastX - (startX - rect.left)) + 'px';
      float.style.top = (lastY - (startY - rect.top)) + 'px';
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

  return { show, reload, mondayOf };
})();
