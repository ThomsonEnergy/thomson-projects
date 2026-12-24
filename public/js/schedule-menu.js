// What you can do to one booking on the Schedule (owner, 4 Dec 2026: "Right click on it to have some
// options; delete, clock in, open the job in a new tab, book multiple people, adjust time").
// Loaded by schedule.html and used by the Week view (js/schedule-week.js) and the Day board alike, so
// both offer the same things in the same words:
//   ScheduleMenu.open(assignment, opts)   the menu at the mouse (opts.at = { x, y }) or, with no
//                                         opts.at (a tap on a phone), the same choices as a card
//   ScheduleMenu.change(assignment, patch, opts)  move or re-time a booking, with Undo
//   ScheduleMenu.rest(el, () => [assignment, opts])   the same menu, beside the booking `el`, once the
//                                         mouse has rested on it (item 207). Never on a touch screen.
//   ScheduleMenu.toast(message, onUndo, { lead, action, onAction, ms })   the Undo toast; lead: bold words
//                                         first; action: a second button
//   ScheduleMenu.edgeScroller(boxes, onScrolled)  scrolls the boxes while a drag is held near an edge
// opts: { canEdit, locked (a past day or paid hours: no Adjust time or Book more people),
//         paid (confirmed clocked hours: Delete asks first), readOnly (no Delete either),
//         staffList, onChanged(), remove(assignment), regularHours(staffId) (js/regular-hours.js),
//         group(what, assignment) (js/schedule-meeting.js: one of a group booking, item 205),
//         inform(assignment) (js/schedule-find-job.js: the booking email to the client) }
// Writes schedule_assignments (RLS: admin, finance and sales only; everyone else gets Open and Clock in).
// Needs from supabase-client.js: supabaseClient, openModal, escapeHtml, friendlyError, projectRef,
// sydneyDateKey, dayKeyLabel, SCHEDULE_AWAY, noJobLabel, scheduleAwayLower, scheduleAwayOn,
// scheduleAwayOverlaps, scheduleAwayReach, clearOfAway (grey "Not available" time, item 145); LeaveHours; js/time-list.js; growFrom from motion.js.

const ScheduleMenu = (() => {
  const hhmm = (t) => String(t || '').slice(0, 5);
  const dayLabel = (dateStr) => new Date(dateStr + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });

  function title(a) {
    if (a.site_inspection_id || a.block_type === 'site_inspection') return `Inspection${a.projects && a.projects.name ? ': ' + a.projects.name : ''}`;
    if (a.projects) return projectRef(a.projects);
    return noJobLabel(a);
  }

  function toast(message, onUndo, { lead = '', action = '', onAction, ms = 9000 } = {}) {
    document.querySelectorAll('.undo-toast').forEach(t => t.remove());
    const el = document.createElement('div');
    el.className = 'undo-toast';
    el.innerHTML = `<span>${lead ? `<strong>${escapeHtml(lead)}</strong>` : ''}${escapeHtml(message)}</span>${action ? `<button type="button" data-do="action">${escapeHtml(action)}</button>` : ''}<button type="button" data-do="undo">Undo</button>`;
    document.body.appendChild(el);
    const timer = setTimeout(() => el.remove(), ms);
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      clearTimeout(timer);
      el.remove();
      await (b.dataset.do === 'undo' ? onUndo : onAction)();
    });
  }

  // Staff ids on a full day of approved leave that day (leave by the hour leaves the day open).
  async function onLeave(dateStr) {
    const { data, error } = await supabaseClient.from('leave_requests').select('staff_id, hours').eq('status', 'approved').lte('start_date', dateStr).gte('end_date', dateStr);
    if (error) throw error;
    return new Set((data || []).filter(l => !LeaveHours.isPartDay(l)).map(l => l.staff_id));
  }

  // Move or re-time one booking. patch: any of staff_id, assignment_date, start_time, end_time.
  // The client was told the old day and times, so a new day or time is tentative again until they
  // hear it (job page Schedule tab). Returns true when saved, or when the fix left it where it was.
  async function change(a, patch, opts) {
    const before = { staff_id: a.staff_id, assignment_date: a.assignment_date, start_time: a.start_time, end_time: a.end_time, client_informed_at: a.client_informed_at, client_informed_email_id: a.client_informed_email_id };
    const retimed = (n) => n.assignment_date !== a.assignment_date || hhmm(n.start_time) !== hhmm(a.start_time) || hhmm(n.end_time) !== hhmm(a.end_time);
    const differs = (n) => n.staff_id !== a.staff_id || retimed(n);
    if (!differs({ ...a, ...patch })) return false;
    const clear = await clearOfAway([{ ...a, ...patch }]); // on their grey time: asked first, and the times may come back moved
    if (!clear) return false;
    if (!differs(clear[0])) return true;
    const next = { ...patch, start_time: clear[0].start_time, end_time: clear[0].end_time };
    if (retimed(clear[0]) && a.client_informed_at) { next.client_informed_at = null; next.client_informed_email_id = null; }
    const { error } = await supabaseClient.from('schedule_assignments').update(next).eq('id', a.id);
    if (error) { alert(friendlyError(error)); return false; }
    const after = { ...a, ...next };
    const jobs = a.meeting_id && opts && opts.group ? await opts.group('moved', after) || [] : []; // onto a job of theirs: asked if it starts after
    toast(`${title(a)} moved to ${dayLabel(after.assignment_date)}, ${hhmm(after.start_time)} - ${hhmm(after.end_time)}`, async () => {
      const undone = await Promise.all([before, ...jobs].map(({ id = a.id, ...was }) => supabaseClient.from('schedule_assignments').update(was).eq('id', id)));
      const undoErr = undone.map((x) => x.error).find(Boolean);
      if (undoErr) alert(`Could not undo: ${friendlyError(undoErr)}`);
      if (opts && opts.onChanged) await opts.onChanged();
    });
    return true;
  }

  function adjustTime(a, opts) {
    const today = sydneyDateKey(new Date());
    const overlay = openModal(`
      <h2 style="margin-top:0;">${escapeHtml(title(a))}</h2>
      <label style="margin-top:0">Day</label>
      <input type="date" id="sm-date" value="${escapeHtml(a.assignment_date)}" min="${today}" />
      <div class="grid cols-2" style="margin-top:10px;">
        <div><label style="margin-top:0">Start time</label><input type="time" id="sm-start" value="${hhmm(a.start_time)}" /></div>
        <div><label style="margin-top:0">Finish time</label><input type="time" id="sm-end" value="${hhmm(a.end_time)}" /></div>
      </div>
      <div style="margin-top:14px;">
        <button id="sm-save">Save</button>
        <button type="button" class="secondary" id="sm-cancel">Cancel</button>
      </div>
      <div id="sm-msg"></div>`, { maxWidth: 380, zIndex: 200 });
    const msg = overlay.querySelector('#sm-msg');
    overlay.querySelector('#sm-cancel').addEventListener('click', () => overlay.remove());
    const save = overlay.querySelector('#sm-save');
    save.addEventListener('click', async () => {
      const date = overlay.querySelector('#sm-date').value, start = overlay.querySelector('#sm-start').value, end = overlay.querySelector('#sm-end').value;
      if (!date || !start || !end) { msg.innerHTML = '<div class="error-box">Pick the day and both times.</div>'; return; }
      if (end <= start) { msg.innerHTML = '<div class="error-box">The finish time has to be after the start time.</div>'; return; }
      if (date < today) { msg.innerHTML = '<div class="error-box">Pick today or a later day.</div>'; return; }
      save.disabled = true;
      try {
        if (date !== a.assignment_date && (await onLeave(date)).has(a.staff_id)
          && !confirm(`${(a.profiles && a.profiles.full_name) || 'This person'} is on leave on ${dayLabel(date)}. Move the booking anyway?`)) return;
        const same = date === a.assignment_date && start === hhmm(a.start_time) && end === hhmm(a.end_time);
        if (!same && !(await change(a, { assignment_date: date, start_time: start, end_time: end }, opts))) return; // the error was shown: keep what was typed
        overlay.remove();
        await opts.onChanged();
      } catch (e) {
        msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(e))}</div>`;
      } finally { save.disabled = false; }
    });
  }

  // The same booking (job or kind, day, times) for each ticked person.
  async function bookMorePeople(a, opts) {
    const overlay = openModal(`
      <h2 style="margin-top:0;">Book more people</h2>
      <p class="subtitle" style="margin-top:0;">${escapeHtml(title(a))}, ${escapeHtml(dayLabel(a.assignment_date))}, ${hhmm(a.start_time)} - ${hhmm(a.end_time)}</p>
      <div id="sm-people"><p class="subtitle">Loading...</p></div>
      <div style="margin-top:14px;">
        <button id="sm-book" disabled>Book</button>
        <button type="button" class="secondary" id="sm-cancel">Cancel</button>
      </div>
      <div id="sm-msg"></div>`, { maxWidth: 380, zIndex: 200 });
    const msg = overlay.querySelector('#sm-msg'), list = overlay.querySelector('#sm-people'), book = overlay.querySelector('#sm-book');
    overlay.querySelector('#sm-cancel').addEventListener('click', () => overlay.remove());
    try {
      let same = supabaseClient.from('schedule_assignments').select('staff_id').eq('assignment_date', a.assignment_date);
      same = a.project_id ? same.eq('project_id', a.project_id) : same.is('project_id', null).eq('block_type', a.block_type).eq('start_time', a.start_time).eq('end_time', a.end_time);
      const ids = (opts.staffList || []).map(s => s.id);
      const [{ data: there, error }, away, grey] = await Promise.all([same, onLeave(a.assignment_date), a.block_type === SCHEDULE_AWAY || !ids.length ? [] : scheduleAwayOn(ids, [a.assignment_date])]);
      if (error) throw error;
      const booked = new Set((there || []).map(r => r.staff_id));
      const greyFor = (id) => grey.find(g => scheduleAwayOverlaps(g, { ...a, id: null, staff_id: id })); // their grey time over these hours (item 145)
      list.innerHTML = (opts.staffList || []).map(s => {
        const g = greyFor(s.id);
        const off = booked.has(s.id) || away.has(s.id); // grey time can still be ticked: Book asks (item 204)
        const state = booked.has(s.id) ? 'already booked' : (away.has(s.id) ? 'on leave' : g ? scheduleAwayLower({ ...g, note: null }) : '');
        return `<label style="display:flex; align-items:center; gap:8px; font-weight:400; margin:0; padding:5px 0; ${off ? 'opacity:0.5;' : ''}">
          <input type="checkbox" value="${escapeHtml(s.id)}" style="width:auto;" ${off ? 'disabled' : ''} />
          <span>${escapeHtml(s.full_name || 'Unnamed')}${state ? ` (${state})` : ''}</span></label>`;
      }).join('') || '<p class="subtitle">No staff found.</p>';
      list.addEventListener('change', () => { book.disabled = !list.querySelector('input:checked'); });
    } catch (e) {
      list.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(e))}</div>`;
      return;
    }
    book.addEventListener('click', async () => {
      const ids = [...list.querySelectorAll('input:checked')].map(i => i.value);
      if (!ids.length || book.disabled) return;
      book.disabled = true;
      const clear = await clearOfAway(ids.map(staff_id => ({
        staff_id, project_id: a.project_id, block_type: a.block_type, note: a.note, notes: a.notes, site_inspection_id: a.site_inspection_id,
        assignment_date: a.assignment_date, start_time: a.start_time, end_time: a.end_time,
      })));
      if (!clear) { book.disabled = false; return; }
      const { error } = await supabaseClient.from('schedule_assignments').insert(clear);
      if (error) { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; book.disabled = false; return; }
      overlay.remove();
      await opts.onChanged();
    });
  }

  // Whether the client has been told, for a job or a visit; nothing to say about any other time
  const NOT_TOLD = 'Client not told';
  function clientLine(a) {
    if (!a.project_id || a.block_type === 'site_inspection') return '';
    if (a.client_informed_at) return `Client told ${new Date(a.client_informed_at).toLocaleDateString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short' })}`;
    return a.assignment_date >= sydneyDateKey(new Date()) ? NOT_TOLD : '';
  }
  function headHtml(a, opts) {
    const who = a.profiles && a.profiles.full_name;
    return `<strong>${escapeHtml((a.block_type === 'site_visit' ? 'Site visit: ' : '') + title(a))}</strong>
      ${[`${who ? `${who}, ` : ''}${dayKeyLabel(a.assignment_date)}, ${timeSpan(opts.shownStart || a.start_time, opts.shownEnd || a.end_time)}`, opts.paid ? 'Confirmed clocked hours the employee was paid for.' : clientLine(a)].filter(Boolean).map(l => `<span class="subtitle">${escapeHtml(l)}</span>`).join('')}`;
  }

  function choices(a, opts, asCard) {
    const today = sydneyDateKey(new Date());
    const out = [];
    const jobUrl = a.project_id ? `/project.html?id=${a.project_id}` : null;
    const inspUrl = a.site_inspection_id ? `/site-inspection.html?id=${a.site_inspection_id}` : null;
    // a card is a phone: a new tab means nothing there (and not inside the native app)
    const go = (url) => () => { if (asCard) window.location.href = url; else window.open(url, '_blank', 'noopener'); };
    if (jobUrl) out.push({ label: asCard ? 'Open job' : 'Open job in a new tab', run: go(jobUrl) });
    if (inspUrl) out.push({ label: asCard ? 'Open inspection' : 'Open inspection in a new tab', run: go(inspUrl) });
    if (a.project_id && !opts.paid && a.assignment_date === today) out.push({ label: 'Clock in', run: () => { window.location.href = `/my-day.html?clockin_project=${a.project_id}`; } });
    // one of a group booking (item 205): changed or taken off once, for everybody in it
    const group = a.meeting_id && opts.group;
    const who = (((a.profiles && a.profiles.full_name) || 'this person').split(' ')[0]);
    if (opts.canEdit && !opts.locked && group) out.push({ label: a.block_type === 'meeting' ? 'Edit meeting' : 'Edit group booking', run: () => opts.group('edit', a) });
    else if (opts.canEdit && !opts.locked) {
      out.push({ label: 'Adjust time', run: () => adjustTime(a, opts) });
      out.push({ label: 'Book more people', run: () => bookMorePeople(a, opts) });
    }
    if (opts.canEdit && opts.inform && clientLine(a) === NOT_TOLD) out.push({ label: 'Inform client', run: () => opts.inform(a) });
    // grey that is someone's late start or early finish: change it for every week (item 204)
    if (opts.canEdit && opts.regularHours && a.block_type === SCHEDULE_AWAY && a.repeat_id && scheduleAwayReach(a).isHours) {
      out.push({ label: 'Regular hours', run: () => opts.regularHours(a.staff_id) });
    }
    if (opts.canEdit && !opts.readOnly) {
      if (group && !opts.locked) out.push({ label: 'Take off for everyone', danger: true, run: () => opts.group('takeOff', a) });
      out.push({ label: opts.paid ? 'Delete these paid hours' : group ? `Delete for ${who} only` : 'Delete', danger: true, run: async () => {
        if (opts.paid && !confirm('This reflects real clocked hours the employee was paid for. Remove it anyway?')) return;
        if (await opts.remove(a)) await opts.onChanged();
      } });
    }
    return out;
  }

  let openEl = null;
  let restedOn = null; // the booking whose menu the mouse opened; null for one opened by a click
  let resting = null, leaving = null;
  function close() {
    clearTimeout(leaving);
    leaving = null; restedOn = null;
    document.removeEventListener('pointermove', onNear);
    document.removeEventListener('pointerout', onNear);
    document.removeEventListener('scroll', onScroll, true);
    if (openEl) { openEl.remove(); openEl = null; }
    document.removeEventListener('pointerdown', onAway, true);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('blur', close);
  }
  function onAway(e) { if (openEl && !openEl.querySelector('.sm-box').contains(e.target)) close(); }
  function onKey(e) { if (e.key === 'Escape') close(); }

  const REST = 500, GRACE = 300; // ms still before it opens; ms to cross from the booking to its menu
  // The mouse still on a booking for a moment: its menu, beside it. Moving on in time opens nothing.
  function rest(el, get) {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !(e.movementX || e.movementY)) return; // the page moving under a still mouse is not a mouse
      clearTimeout(resting);
      if (e.buttons || restedOn === el || (openEl && !restedOn)) return; // one menu at a time: a clicked one stays
      const x = e.clientX;
      resting = setTimeout(() => {
        if (!el.isConnected || !el.matches(':hover') || (openEl && !restedOn) || document.body.classList.contains('schedule-dragging')) return;
        const got = get();
        if (got) open(got[0], { ...got[1], beside: { el, x } });
      }, REST);
    });
    ['pointerleave', 'pointerdown'].forEach(t => el.addEventListener(t, () => clearTimeout(resting)));
  }
  function onNear(e) {
    const inside = e.type === 'pointermove' && (restedOn.contains(e.target) || openEl.contains(e.target));
    if (inside) { clearTimeout(leaving); leaving = null; }
    else if ((e.type === 'pointermove' || !e.relatedTarget) && !leaving) leaving = setTimeout(close, GRACE); // no relatedTarget: out of the window
  }
  function onScroll(e) { if (!openEl.contains(e.target)) close(); }

  function open(a, opts) {
    close();
    clearTimeout(resting);
    const asCard = !opts.at && !opts.beside;
    const items = choices(a, opts, asCard);
    if (asCard && !items.length) return; // beside the mouse the heading alone still says what it is
    const el = document.createElement('div');
    const buttons = items.map((it, i) => `<button type="button" class="sm-item${it.danger ? ' danger' : ''}" data-i="${i}">${escapeHtml(it.label)}</button>`).join('');
    if (asCard) {
      el.className = 'sm-card-back';
      el.innerHTML = `<div class="card sm-box sm-card">
        <div class="sm-head">${headHtml(a, opts)}</div>
        ${buttons}<button type="button" class="sm-item" data-close>Close</button></div>`;
    } else {
      el.innerHTML = `<div class="sm-box sm-menu te-grow"><div class="sm-head">${headHtml(a, opts)}</div>${buttons}</div>`;
    }
    document.body.appendChild(el);
    openEl = el;
    if (!asCard) {
      const box = el.firstElementChild, r = box.getBoundingClientRect();
      let { x, y } = opts.at || {};
      if (opts.beside) { // under the booking, over it when there is no room, else at its side: never on it
        const b = opts.beside.el.getBoundingClientRect(), GAP = 4;
        x = opts.beside.x - 24; y = b.bottom + GAP;
        if (y + r.height > window.innerHeight - 4) y = b.top - GAP - r.height;
        if (y < 4) { x = b.right + GAP + r.width < window.innerWidth - 4 ? b.right + GAP : b.left - GAP - r.width; y = b.top; }
        restedOn = opts.beside.el;
        document.addEventListener('pointermove', onNear);
        document.addEventListener('pointerout', onNear);
        document.addEventListener('scroll', onScroll, true);
      }
      const left = Math.max(4, Math.min(x, window.innerWidth - r.width - 4)), top = Math.max(4, Math.min(y, window.innerHeight - r.height - 4));
      box.style.left = left + 'px';
      box.style.top = top + 'px';
      const from = opts.beside || opts.at;
      growFrom(box, from.x, opts.at ? opts.at.y : top < opts.beside.el.getBoundingClientRect().top ? top + r.height : top);
    }
    el.addEventListener('click', (e) => {
      if (asCard && e.target === el) { close(); return; } // a tap on the dark area
      const btn = e.target.closest('.sm-item');
      if (!btn) return;
      close();
      if (btn.dataset.i !== undefined) items[Number(btn.dataset.i)].run();
    });
    // capture, so a press anywhere else closes the menu before that press does its own thing
    if (!asCard) setTimeout(() => { if (openEl === el) document.addEventListener('pointerdown', onAway, true); }, 0);
    document.addEventListener('keydown', onKey);
    window.addEventListener('blur', close);
  }

  // While a booking is dragged, holding it near an edge of a box scrolls that box, so a person or a
  // time that was off screen can be reached. boxes: elements that scroll (the page itself is
  // document.scrollingElement). onScrolled runs after each step so the drag can redraw under a
  // mouse that has not moved.
  function edgeScroller(boxes, onScrolled) {
    const ZONE = 56, MAX = 22;
    const MEANT = 40; // sideways only once the drag has gone this far that way: straight down to another person must not change the time or day
    let x = 0, y = 0, raf = null, fromX = null;
    const pull = (depth) => Math.ceil(Math.min(1, depth / ZONE) * MAX);
    function step() {
      let moved = false;
      boxes.forEach(el => {
        if (!el) return;
        const page = el === document.scrollingElement;
        const r = page ? { top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth } : el.getBoundingClientRect();
        const top = el.scrollTop, left = el.scrollLeft;
        if (y < r.top + ZONE) el.scrollTop = top - pull(r.top + ZONE - y);
        else if (y > r.bottom - ZONE) el.scrollTop = top + pull(y - (r.bottom - ZONE));
        if (x < r.left + ZONE && fromX - x > MEANT) el.scrollLeft = left - pull(r.left + ZONE - x);
        else if (x > r.right - ZONE && x - fromX > MEANT) el.scrollLeft = left + pull(x - (r.right - ZONE));
        if (el.scrollTop !== top || el.scrollLeft !== left) moved = true;
      });
      if (moved && onScrolled) onScrolled();
      raf = requestAnimationFrame(step);
    }
    return {
      at(px, py) { if (fromX === null) fromX = px; x = px; y = py; if (!raf) raf = requestAnimationFrame(step); },
      stop() { if (raf) cancelAnimationFrame(raf); raf = null; },
    };
  }

  return { open, rest, change, toast, edgeScroller, title, onLeave };
})();
