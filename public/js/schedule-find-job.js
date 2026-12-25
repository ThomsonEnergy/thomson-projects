// Find a job on the Schedule (item 207; Cooper, 24 Dec 2026: "a box that we can search jobs then drag
// them onto the schedule ... defaulting to whatever space is free ... It will not inform the client
// unless you specify to inform client"). Loaded by schedule.html for those who can change the Schedule.
// The box sits above the Week view and the Day board. Tapped empty it lists the jobs Ready to Book, and
// beside the box the last four jobs this person booked that have left that list.
// Drag a job onto a person's day (mouse or pen), or tap it and pick the day and the person: it fills
// that person's free time, and a bar says so with Inform client and Undo.
//   ScheduleFindJob.init({ el, me, staffList(), date(), board(), onChanged() })   draws the box in el
//        me: the signed-in person's id; date(): the day the page is on; board(): { startHour, pxPerHour } of the Day board
//   ScheduleFindJob.view('week' | 'day' | other)   which view is showing; hidden on any other
//   ScheduleFindJob.pick(id)   schedule.html?book=<job id> (Book on Home, item 225): the box open with that job
//        in it, lit up to drag or tap; on a phone its day and person sheet opens too. Says so when it is booked already
//   ScheduleFindJob.inform(project, bookingIds)    the booking email, filled in, to check and send
//   ScheduleFindJob.freeTime(bookings, leaveHours), pickTime(gaps, { visit, at })   the gap sum, no page
// Reads projects, schedule_assignments, leave_requests; writes schedule_assignments (RLS: Admin, Finance
// and Sales). A job in a quote or lead stage (no job number) goes on as a one hour site visit.
// Needs from supabase-client.js: supabaseClient, escapeHtml, friendlyError, showToast, openModal,
// searchProjects, projectRef, pipelineStageLabel, requiredTasksBlockingSchedule, loadFormbayNote,
// sydneyDateKey, dayKeyLabel, SCHEDULE_AWAY, scheduleAwayReach, noJobLabel, loadJsOnce; LeaveHours;
// loadLandOn; ScheduleWeek; ScheduleMenu; js/time-list.js; dragTilt and edgeScroller from motion.js; css/schedule-find-job.css, which it loads.

const ScheduleFindJob = (() => {
  const DAY = { start: 7 * 60, end: 15 * 60 }; // the usual day a job fills, 7:00 am to 3:00 pm (Cooper, 24 Dec 2026)
  const JOB_COLUMNS = 'id, name, job_number, quote_number, client_name, client_address, pipeline_stage';
  const HOUR = 60; // less than this is not free time, and the length of a site visit
  let cfg = null, view = 'week', jobs = [], recent = [], picked = null, seq = 0, styled = false;
  const made = new Map(); // project id -> the bookings made here, which one email covers

  // ---------- the gap sum: no page in it ----------
  // bookings: one person's schedule_assignments for one day; leaveHours: leave by the hour, which has no
  // set time, so it comes off the start of the day (as the Week bars draw it).
  function freeTime(bookings, leaveHours = 0) {
    const busy = bookings.map((a) => {
      const { from, to } = a.block_type === SCHEDULE_AWAY ? scheduleAwayReach(a) : { from: a.start_time, to: a.end_time };
      return { from: timeMins(from), to: timeMins(to) };
    });
    if (leaveHours) busy.push({ from: DAY.start, to: DAY.start + Math.ceil(leaveHours * 4) * 15 });
    const gaps = [];
    let at = DAY.start;
    busy.sort((a, b) => a.from - b.from).concat({ from: DAY.end, to: DAY.end }).forEach(({ from, to }) => {
      const end = Math.min(from, DAY.end);
      if (end - at >= HOUR) gaps.push({ start: at, end });
      at = Math.max(at, to);
    });
    return gaps;
  }
  // at: the minute it was dropped on (Day board): that gap, or the nearest. Without it the longest gap,
  // or the first one for a site visit. Null when there is no free time.
  function pickTime(gaps, { visit = false, at = null } = {}) {
    if (!gaps.length) return null;
    const off = (g) => Math.max(g.start - at, at - g.end, 0);
    const best = (by) => gaps.reduce((a, b) => (by(b) > by(a) ? b : a));
    const gap = at !== null ? best((g) => -off(g)) : visit ? gaps[0] : best((g) => g.end - g.start);
    return { start: gap.start, end: visit ? gap.start + HOUR : gap.end };
  }

  // ---------- what is on ----------
  const isVisit = (p) => !p.job_number;
  const onPhone = () => matchMedia('(max-width: 700px), (pointer: coarse)').matches; // taps, no dragging
  const today = () => sydneyDateKey(new Date());
  function week(ahead = 0) {
    const d = ScheduleWeek.mondayOf(cfg.date());
    return [...Array(7)].map((_, i) => ScheduleWeek.dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + ahead * 7)));
  }
  const days = () => (view === 'day' ? [ScheduleWeek.dayKey(cfg.date())] : week()); // on screen
  async function read(dates, staffId) {
    const from = dates[0], to = dates[dates.length - 1];
    let b = supabaseClient.from('schedule_assignments').select('id, staff_id, project_id, assignment_date, start_time, end_time, block_type, note, projects(id, name, job_number, quote_number)').gte('assignment_date', from).lte('assignment_date', to).order('start_time');
    let l = supabaseClient.from('leave_requests').select('staff_id, start_date, end_date, hours').eq('status', 'approved').lte('start_date', to).gte('end_date', from);
    if (staffId) { b = b.eq('staff_id', staffId); l = l.eq('staff_id', staffId); }
    const [bookings, leave] = await Promise.all([b, l]);
    if (bookings.error || leave.error) throw bookings.error || leave.error;
    return { bookings: bookings.data || [], leave: leave.data || [] };
  }
  // { state: 'past' | 'leave' | 'full' | 'free', time: { start, end }, there: [bookings] }
  function planFor(on, staffId, date, where) {
    if (date < today()) return { state: 'past' };
    const leave = on.leave.filter((l) => l.staff_id === staffId && date >= l.start_date && date <= l.end_date);
    if (leave.some((l) => !LeaveHours.isPartDay(l))) return { state: 'leave' };
    const there = on.bookings.filter((a) => a.staff_id === staffId && a.assignment_date === date);
    const time = pickTime(freeTime(there, leave.reduce((sum, l) => sum + Number(l.hours), 0)), where);
    return { state: time ? 'free' : 'full', time, there };
  }

  // ---------- words ----------
  const nameOf = (staffId) => (cfg.staffList().find((s) => s.id === staffId) || {}).full_name || 'This person';
  const span = (t) => timeSpan(minsTime(t.start), minsTime(t.end));
  const numberOf = (p) => (p.job_number ? `J${p.job_number}` : p.quote_number ? `Q${p.quote_number}` : p.name || 'The job');
  const onDay = (staffId, date) => `${nameOf(staffId)}, ${dayKeyLabel(date)}`;
  const stateWords = (plan) => ({ past: 'That day is over', leave: 'On leave', full: 'Full' }[plan.state] || span(plan.time));

  // ---------- the box and the row of jobs ----------
  function init(options) {
    cfg = options;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/css/schedule-find-job.css?v=2';
    css.onload = css.onerror = () => { styled = true; showView(view); }; // shown once it is dressed
    document.head.appendChild(css);
    cfg.el.innerHTML = `
      <div class="fj-top">
        <span class="fj-box"><input id="fj-q" type="text" placeholder="Find a job: number, name, address" aria-label="Find a job" autocomplete="off" />
          <button type="button" class="fj-x" title="Close" aria-label="Close" hidden>&times;</button></span>
        <span class="fj-recent"></span>
        <span class="subtitle fj-tip" hidden></span>
      </div>
      <div class="fj-row"></div><div class="fj-note"></div>`;
    const q = cfg.el.querySelector('#fj-q');
    let wait = null;
    q.addEventListener('focus', () => { if (!isOpen()) list(q.value); });
    q.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => list(q.value), 250); });
    q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { clearTimeout(wait); shut(); q.blur(); } });
    cfg.el.querySelector('.fj-x').addEventListener('click', () => { clearTimeout(wait); shut(); q.blur(); });
    const jobOf = (e) => { const c = e.target.closest('.fj-card, .fj-pill'); return c && { card: c, job: [...jobs, ...recent].find((p) => p.id === c.dataset.id) }; };
    let dragged = false; // the click that ends a drag is not a click
    cfg.el.addEventListener('pointerdown', (e) => {
      const at = jobOf(e);
      dragged = false;
      if (at && at.job && e.button === 0 && e.pointerType !== 'touch') beginDrag(e, at.card, at.job, () => { dragged = true; });
    });
    cfg.el.addEventListener('click', (e) => {
      if (dragged) { dragged = false; return; }
      const at = jobOf(e);
      if (at && at.job) openSheet(at.job);
    });
  }
  const isOpen = () => !cfg.el.querySelector('.fj-x').hidden;
  function showView(name) {
    view = name;
    cfg.el.hidden = !styled || !['week', 'day'].includes(name);
    cfg.el.querySelector('.fj-tip').innerHTML = `<span class="desk-tip">Drag a job onto a person's ${name === 'day' ? 'row' : 'day'}. It fills their free time.${name === 'day' ? ' Double-click an empty spot for time with no job. Drag a booking off the board to remove it.' : ''}</span><span class="touch-tip">Tap a job, then the day and the person.</span>`;
  }
  function frame(open) {
    cfg.el.querySelector('.fj-x').hidden = !open;
    cfg.el.querySelector('.fj-tip').hidden = !open;
  }
  function shut() {
    seq++;
    jobs = [];
    picked = null;
    say('');
    cfg.el.querySelector('#fj-q').value = '';
    cfg.el.querySelector('.fj-row').innerHTML = '';
    drawRecent([]);
    cfg.el.querySelectorAll('.formbay-note').forEach((n) => n.remove());
    frame(false);
  }
  async function list(typed) {
    const mine = ++seq, row = cfg.el.querySelector('.fj-row'), words = typed.trim();
    const number = words.match(/^([jq])\s*(\d+)$/i);
    const ready = words.length < 2 || /^[jq]\s*$/i.test(words);
    if (!isOpen()) row.innerHTML = '<div class="te-shimmer"></div>';
    frame(true);
    picked = null;
    say('');
    let found = [], error = null, booked = [];
    if (ready) {
      [{ data: found, error }, booked] = await Promise.all([supabaseClient.from('projects').select(JOB_COLUMNS)
        .eq('pipeline_stage', 'ready_to_book').is('alternative_of', null).order('pipeline_stage_changed_at', { nullsFirst: true }).limit(60), lastBooked()]);
    } else if (number) { // J5015 or Q5015: that one only
      ({ data: found, error } = await supabaseClient.from('projects').select(JOB_COLUMNS)
        .eq(number[1].toLowerCase() === 'j' ? 'job_number' : 'quote_number', number[2]).is('alternative_of', null).limit(5));
    } else found = await searchProjects(words);
    if (mine !== seq) return; // typed on, or closed
    if (error) { jobs = []; drawRecent([]); row.innerHTML = `<div class="error-box" style="margin:0;">${escapeHtml(friendlyError(error))}</div>`; return; }
    jobs = found || [];
    drawRecent(booked.filter((p) => !jobs.some((j) => j.id === p.id)).slice(0, 4));
    draw(ready ? 'No job is Ready to Book.' : 'No matches.');
  }
  // The jobs this person booked last, newest first, from any screen or device: an undone booking is gone from here too.
  async function lastBooked() {
    const { data } = await supabaseClient.from('schedule_assignments').select(`created_at, projects!inner(${JOB_COLUMNS})`)
      .eq('created_by', cfg.me).order('created_at', { ascending: false }).limit(60);
    return [...new Map((data || []).map((a) => [a.projects.id, a.projects])).values()]; // not read: no Recent, the rest of the box still works
  }
  function drawRecent(list) {
    recent = list;
    cfg.el.querySelector('.fj-recent').innerHTML = list.length ? `<span class="fj-meta">Recent</span>${list.map((p) => `<button type="button" class="fj-pill" data-id="${escapeHtml(p.id)}">${escapeHtml(projectRef(p))}</button>`).join('')}` : '';
  }
  function draw(none) {
    cfg.el.querySelector('.fj-row').innerHTML = jobs.map((p) => `<button type="button" class="fj-card" data-id="${escapeHtml(p.id)}"${p.id === picked ? ' style="border-color:var(--accent); background:var(--accent-dim);"' : ''}>${cardHtml(p)}</button>`).join('')
      || `<p class="subtitle" style="margin:0;">${none}</p>`;
  }
  const cardHtml = (p) => `<span class="fj-name">${escapeHtml(projectRef(p))}</span><span class="fj-meta">${escapeHtml([pipelineStageLabel(p.pipeline_stage), p.client_address || p.client_name].filter(Boolean).join(' · '))}</span>`;

  const say = (words) => { cfg.el.querySelector('.fj-note').innerHTML = words ? `<p class="subtitle" style="margin:6px 0 0;">${escapeHtml(words)}</p>` : ''; };
  async function pick(id) {
    const mine = ++seq, row = cfg.el.querySelector('.fj-row');
    row.innerHTML = '<div class="te-shimmer"></div>';
    frame(true);
    const known = /^[0-9a-f-]{36}$/i.test(id);
    const [{ data: job, error }, { data: ahead, error: bookedError }] = known ? await Promise.all([
      supabaseClient.from('projects').select(JOB_COLUMNS).eq('id', id).is('alternative_of', null).is('merged_into_project_id', null).maybeSingle(),
      supabaseClient.from('schedule_assignments').select('staff_id, assignment_date').eq('project_id', id).gte('assignment_date', today()).order('assignment_date').limit(20),
    ]) : [{}, {}];
    if (mine !== seq) return; // something was typed while it loaded
    if (error || bookedError) { shut(); showToast(friendlyError(error || bookedError), { error: true }); return; }
    if (!job) { shut(); showToast('That job is not here any more. Find another in the box.', { error: true }); return; }
    jobs = [job];
    picked = id;
    cfg.el.querySelector('#fj-q').value = numberOf(job);
    draw();
    // still to book: a visit earlier today is the one that did not finish it, so only a later day counts
    const toBook = ['ready_to_book', 'job_not_complete'].includes(job.pipeline_stage);
    const next = ahead.find((a) => !toBook || a.assignment_date > today());
    if (next) { say(`${numberOf(job)} is already booked: ${onDay(next.staff_id, next.assignment_date)}. Tap it to book another day as well.`); return; }
    if (onPhone()) { openSheet(job); return; }
    loadLandOn().then(() => landOn(row.querySelector('.fj-card'))).catch(() => {}); // the outline is there without it
  }

  // ---------- drag ----------
  function beginDrag(e, card, job, onDragged) {
    const startX = e.clientX, startY = e.clientY;
    let float = null, tilt = null, words = null, on = null, target = null, plan = null, shown = null, mark = null, overBoard = false, lastX = startX, lastY = startY;
    const boxes = [document.querySelector('.wk-scroll'), document.querySelector('.day-board-main'), document.getElementById('day-view'), document.scrollingElement];
    const edge = edgeScroller(boxes, () => aim());

    function start() {
      onDragged();
      float = document.createElement('div');
      float.className = 'fj-card fj-float';
      float.innerHTML = `<span class="fj-name">${escapeHtml(projectRef(job))}</span><span class="fj-meta"></span>`;
      words = float.lastElementChild;
      document.body.appendChild(float);
      tilt = dragTilt(float);
      card.classList.add('lifting');
      document.body.classList.add('schedule-dragging');
      read(days()).then((d) => { on = d; if (float) aim(true); }, () => {}); // no signal: the drop says so
    }
    const wellIn = (r) => lastX > r.left && lastX < r.right && lastY > r.top + 60 && lastY < r.bottom;
    const clearMark = () => {
      if (mark) mark.remove();
      if (target) target.classList.remove('drop', 'drag-over', 'fj-full');
      mark = null;
    };
    const minuteAt = (el) => {
      if (view !== 'day') return null;
      const b = cfg.board();
      return Math.round((b.startHour * 60 + (lastX - el.getBoundingClientRect().left) / b.pxPerHour * 60) / 15) * 15;
    };
    function aim(again) {
      const under = document.elementFromPoint(lastX, lastY);
      const row = under && under.closest && under.closest('.wk-cell, .staff-row');
      const cell = row && (row.querySelector('.staff-timeline') || row);
      const at = cell ? minuteAt(cell) : null;
      const date = cell && (cell.dataset.date || days()[0]);
      plan = cell && on ? planFor(on, cell.dataset.staffId, date, { visit: isVisit(job), at }) : null;
      const now = cell ? `${cell.dataset.staffId}|${date}|${plan ? stateWords(plan) : ''}` : '';
      if (now === shown && !again && (!target || target.isConnected)) return; // not connected: the view was drawn again under the drag
      clearMark();
      shown = now; target = cell || null;
      words.textContent = !cell ? 'Drop it on a person' : `${onDay(cell.dataset.staffId, date)}${plan ? `${plan.state === 'free' ? ', ' : ': '}${stateWords(plan)}` : ''}`;
      if (!cell || !plan) return;
      if (plan.state === 'free') {
        cell.classList.add(view === 'day' ? 'drag-over' : 'drop');
        mark = view === 'day' ? dayMark(cell, plan.time) : ScheduleWeek.ghost(cell, plan.time.start, plan.time.end);
      } else if (plan.state === 'full') {
        cell.classList.add('fj-full');
        cell.insertAdjacentHTML('beforeend', '<span class="fj-full-word">Full</span>');
        mark = cell.lastElementChild;
      }
    }
    function dayMark(timeline, t) {
      const b = cfg.board(), el = document.createElement('div');
      el.className = 'day-block drag-ghost';
      el.style.left = `${(t.start / 60 - b.startHour) * b.pxPerHour}px`;
      el.style.width = `${(t.end - t.start) / 60 * b.pxPerHour}px`;
      el.textContent = span(t);
      timeline.appendChild(el);
      return el;
    }
    function onMove(ev) {
      lastX = ev.clientX; lastY = ev.clientY;
      if (!float) {
        if (Math.hypot(lastX - startX, lastY - startY) < 5) return;
        start();
      }
      // hangs under the mouse, clear of the dashed bar it is over, and always whole on the screen
      const low = lastY + 40 + float.offsetHeight > window.innerHeight;
      float.style.left = `${Math.max(4, Math.min(lastX + 12, window.innerWidth - float.offsetWidth - 8))}px`;
      float.style.top = `${low ? lastY - 28 - float.offsetHeight : lastY + 36}px`;
      tilt(lastX);
      aim();
      // the row of jobs is above the board: scrolling waits until the job has been well over it, or bringing one down would scroll it to the top
      overBoard = overBoard || [boxes[0], boxes[2]].some((b) => b && wellIn(b.getBoundingClientRect()));
      if (overBoard) edge.at(lastX, lastY);
    }
    function done() {
      edge.stop();
      clearMark();
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', done);
      document.removeEventListener('keydown', onKey, true);
      document.body.classList.remove('schedule-dragging');
      card.classList.remove('lifting');
      if (float) float.remove();
      float = null;
    }
    function onKey(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); done(); } } // the box stays open
    function onUp() {
      const to = float && target, at = to ? minuteAt(to) : null;
      done();
      if (to) book(job, to.dataset.staffId, to.dataset.date || days()[0], at);
    }
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', done);
    document.addEventListener('keydown', onKey, true);
  }

  // ---------- tap: the day, then the person ----------
  async function openSheet(job) {
    const seen = ScheduleWeek.dayKey(cfg.date());
    const open = week().filter((d, i) => d >= today() && (i < 5 || d === seen)); // Monday to Friday, and a weekend day being looked at
    if (open.length && open.length < 3) open.push(...week(1).slice(0, 5)); // late in the week: next week's days too
    if (!open.length) { showToast('That week is over. Go to this week or a later one first.', { error: true }); return; }
    let date = open.includes(seen) && (view === 'day' || seen === today()) ? seen : open[0], on = null;
    const newTab = onPhone() ? '' : ' target="_blank" rel="noopener"'; // a new tab means nothing on a phone
    const overlay = openModal(`
      <div class="fj-head"><h2>${escapeHtml(projectRef(job))}</h2><a href="/project.html?id=${escapeHtml(job.id)}"${newTab}>Open ${job.job_number ? 'job' : 'quote'}</a></div>
      <div class="fj-days">${open.map((d) => `<button type="button" class="secondary" data-date="${d}">${escapeHtml(dayKeyLabel(d))}</button>`).join('')}</div>
      <div class="fj-people"><div class="te-shimmer"></div><div class="te-shimmer"></div><div class="te-shimmer"></div></div>
      <button type="button" class="secondary" data-close style="width:100%; margin-top:10px; justify-content:center;">Cancel</button>`, { maxWidth: 420, zIndex: 200, closeOnBackdrop: true });
    const people = overlay.querySelector('.fj-people');
    const drawPeople = () => {
      overlay.querySelectorAll('[data-date]').forEach((b) => b.classList.toggle('on', b.dataset.date === date));
      if (!on) return;
      people.innerHTML = cfg.staffList().map((s) => {
        const plan = planFor(on, s.id, date, { visit: isVisit(job) });
        return `<button type="button" class="fj-person" data-staff-id="${escapeHtml(s.id)}"${plan.state === 'leave' ? ' disabled' : ''}><span>${escapeHtml(s.full_name || 'Unnamed')}</span><span class="fj-when ${plan.state}">${escapeHtml(stateWords(plan))}</span></button>`;
      }).join('');
    };
    overlay.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.date) { date = b.dataset.date; drawPeople(); return; }
      overlay.remove();
      if (b.dataset.staffId) book(job, b.dataset.staffId, date, null);
    });
    drawPeople();
    try { on = await read(open); drawPeople(); } catch (err) { people.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; }
  }

  // ---------- booking it ----------
  // One at a time: two quick drops on one day must each see the other. The day is read again here,
  // because someone else may have booked it since the drag began.
  let last = Promise.resolve();
  function book(job, staffId, date, at) {
    last = last.then(() => bookNow(job, staffId, date, at)).catch((err) => showToast(`${numberOf(job)} was not booked. ${friendlyError(err)}`, { error: true }));
    return last;
  }
  async function bookNow(job, staffId, date, at) {
    const refused = { past: 'That day is over.', leave: `${nameOf(staffId)} is on leave on ${dayKeyLabel(date)}.` };
    if (date < today()) { showToast(refused.past, { error: true }); return; }
    const [on, blocking] = await Promise.all([read([date], staffId), requiredTasksBlockingSchedule(job.id)]);
    // who must be on site for the Formbay photos, as an FYI under the box (item 101d)
    loadFormbayNote().then(() => isOpen() && formbayInstallerNote(job.id, cfg.el.querySelector('.fj-note'))).catch(() => {});
    if (blocking.length) {
      alert(`This job can't be scheduled yet - required task${blocking.length > 1 ? 's' : ''} not done:\n${blocking.map((d) => '- ' + d).join('\n')}`);
      return;
    }
    const visit = isVisit(job), plan = planFor(on, staffId, date, { visit, at });
    if (refused[plan.state]) { showToast(refused[plan.state], { error: true }); return; }
    let { time } = plan;
    if (plan.state === 'full') {
      time = { start: DAY.start, end: DAY.end };
      if (visit) { const from = Math.max(0, Math.min(23 * 60, at === null ? DAY.start : at)); time = { start: from, end: from + HOUR }; }
      if (!(await askOnTop(job, staffId, date, time, plan.there))) return;
    }
    const { data, error } = await supabaseClient.from('schedule_assignments').insert({
      staff_id: staffId, project_id: job.id, block_type: visit ? 'site_visit' : 'job',
      assignment_date: date, start_time: minsTime(time.start), end_time: minsTime(time.end),
    }).select('id').single();
    if (error) throw error;
    made.set(job.id, [...(made.get(job.id) || []), data.id]);
    // The database moves Ready to Book to Job Booked on this booking, and back when it comes off (migration 20261023000000).
    const stage = job.pipeline_stage;
    if (stage === 'ready_to_book') restage(job, 'job_booked');
    if (picked === job.id) { picked = null; draw(); }
    ScheduleMenu.toast(`, ${onDay(staffId, date)}, ${span(time)}. Client not told.`, async () => {
      const { error: undoErr } = await supabaseClient.from('schedule_assignments').delete().eq('id', data.id);
      if (undoErr) { alert(`Could not undo: ${friendlyError(undoErr)}`); return; }
      const left = (made.get(job.id) || []).filter((id) => id !== data.id);
      made.set(job.id, left);
      if (!left.length) restage(job, stage);
      await cfg.onChanged();
    }, { lead: `${numberOf(job)} booked`, action: 'Inform client', onAction: () => inform(job, []), ms: 30000 });
    await cfg.onChanged();
  }
  function restage(job, stage) {
    job.pipeline_stage = stage;
    const card = cfg.el.querySelector(`.fj-card[data-id="${job.id}"]`);
    if (card) card.innerHTML = cardHtml(job);
  }
  function askOnTop(job, staffId, date, time, there) {
    const what = (a) => (a.projects ? projectRef(a.projects) : a.block_type === 'site_inspection' ? 'Inspection' : noJobLabel(a));
    return new Promise((resolve) => {
      const overlay = openModal(`
        <h2 style="margin-top:0;">${escapeHtml(nameOf(staffId))} is full on ${escapeHtml(dayKeyLabel(date))}</h2>
        ${there.map((a) => `<p style="margin:0 0 4px;">${escapeHtml(timeSpan(a.start_time, a.end_time))}, ${escapeHtml(what(a))}</p>`).join('')}
        <p class="subtitle" style="margin:8px 0 0;">On top would put ${escapeHtml(numberOf(job))} on ${escapeHtml(span(time))} as well.</p>
        <div style="display:flex; gap:8px; margin-top:14px;">
          <button type="button" class="secondary" data-top="1" style="flex:1;">Book on top</button>
          <button type="button" data-top="" style="flex:1;">Cancel</button>
        </div>`, { maxWidth: 420, zIndex: 230 });
      const done = (yes) => { document.removeEventListener('keydown', onKey, true); overlay.remove(); resolve(yes); };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
      document.addEventListener('keydown', onKey, true);
      overlay.querySelectorAll('[data-top]').forEach((b) => b.addEventListener('click', () => done(!!b.dataset.top)));
      overlay.querySelector('[data-top=""]').focus();
    });
  }

  // ---------- telling the client ----------
  // The email from the job page's Schedule tab, filled in. Nothing goes until Send.
  let informing = false; // it takes a moment to open: a second click must not open a second email
  async function inform(project, ids) {
    if (informing) return;
    informing = true;
    document.querySelectorAll('.undo-toast').forEach((t) => t.remove()); // no Undo on a booking the client is being told about
    showToast('Opening the email');
    try {
      await loadJsOnce('/js/job-schedule.js?v=12', () => typeof openEmailBookingOverlay === 'function');
      await openEmailBookingOverlay(project, [...new Set([...ids, ...(made.get(project.id) || [])])], async () => {
        made.delete(project.id);
        showToast('Sent to the client');
        await cfg.onChanged();
      });
    } catch (err) { showToast(friendlyError(err), { error: true }); } finally { informing = false; }
  }

  return { init, view: showView, pick, inform, freeTime, pickTime };
})();
