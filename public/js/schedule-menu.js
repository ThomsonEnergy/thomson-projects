// What you can do to one booking on the Schedule (owner, 4 Dec 2026: "Right click on it to have some
// options; delete, clock in, open the job in a new tab, book multiple people, adjust time").
// Loaded by schedule.html and used by the Week view (js/schedule-week.js) and the Day board alike, so
// both offer the same things in the same words:
//   ScheduleMenu.open(assignment, opts)   the menu at the mouse (opts.at = { x, y }) or, with no
//                                         opts.at (a tap on a phone), the same choices as a card
//   ScheduleMenu.change(assignment, patch, opts)  move or re-time a booking, with Undo
//   ScheduleMenu.clearOfAway(bookings)    true when none of these lands on someone's grey "Not
//                                         available" time (item 145), or the person said Book anyway
//   ScheduleMenu.toast(message, onUndo)   the Undo toast
//   ScheduleMenu.edgeScroller(boxes, onScrolled)  scrolls the boxes while a drag is held near an edge
// opts: { canEdit, locked (a past day or paid hours: no Adjust time or Book more people),
//         paid (confirmed clocked hours: Delete asks first), readOnly (no Delete either),
//         staffList, onChanged(), remove(assignment) }
// Writes schedule_assignments (RLS: admin, finance and sales only; everyone else gets Open and Clock in).
// Needs from supabase-client.js: supabaseClient, openModal, escapeHtml, friendlyError, projectRef,
// sydneyDateKey, SCHEDULE_AWAY, scheduleAwayLabel; from leave-hours.js: LeaveHours.

const ScheduleMenu = (() => {
  const hhmm = (t) => String(t || '').slice(0, 5);
  function time12(t) {
    const [h, m] = hhmm(t).split(':').map(Number);
    return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')}${h >= 12 ? 'pm' : 'am'}`;
  }
  const dayLabel = (dateStr) => new Date(dateStr + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });

  function title(a) {
    if (a.site_inspection_id || a.block_type === 'site_inspection') return `Inspection${a.projects && a.projects.name ? ': ' + a.projects.name : ''}`;
    if (a.projects) return projectRef(a.projects);
    if (a.block_type === SCHEDULE_AWAY) return scheduleAwayLabel(a);
    const kinds = { quoting: 'Quoting', admin: 'Admin', maintenance: 'Maintenance', tafe: 'TAFE', training: 'Training', meeting: 'Meeting', office: 'Admin', other: 'Other' };
    return (kinds[a.block_type] || 'Booking') + (a.note ? ' - ' + a.note : '');
  }

  function toast(message, onUndo) {
    document.querySelectorAll('.undo-toast').forEach(t => t.remove());
    const el = document.createElement('div');
    el.className = 'undo-toast';
    el.innerHTML = `<span>${escapeHtml(message)}</span><button type="button">Undo</button>`;
    document.body.appendChild(el);
    const timer = setTimeout(() => el.remove(), 9000);
    el.querySelector('button').addEventListener('click', async () => {
      clearTimeout(timer);
      el.remove();
      await onUndo();
    });
  }

  // Staff ids on a full day of approved leave that day (leave by the hour leaves the day open).
  async function onLeave(dateStr) {
    const { data, error } = await supabaseClient.from('leave_requests').select('staff_id, hours').eq('status', 'approved').lte('start_date', dateStr).gte('end_date', dateStr);
    if (error) throw error;
    return new Set((data || []).filter(l => !LeaveHours.isPartDay(l)).map(l => l.staff_id));
  }

  // The grey "Not available" time (item 145) on these people's days: one read for the lot.
  async function awayOn(staffIds, dates) {
    const { data, error } = await supabaseClient.from('schedule_assignments').select('id, staff_id, assignment_date, start_time, end_time, note, profiles(full_name)')
      .eq('block_type', SCHEDULE_AWAY).in('staff_id', [...new Set(staffIds)]).in('assignment_date', [...new Set(dates)]);
    if (error) throw error;
    return data || [];
  }
  const overlaps = (g, b) => g.id !== b.id && g.staff_id === b.staff_id && g.assignment_date === b.assignment_date
    && hhmm(g.start_time) < hhmm(b.end_time) && hhmm(b.start_time) < hhmm(g.end_time);
  const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);
  const awayLine = (g) => `${(g.profiles && g.profiles.full_name) || 'This person'}: ${lower(scheduleAwayLabel(g))} on ${dayLabel(g.assignment_date)}`;

  // bookings: [{ id?, staff_id, assignment_date, start_time, end_time, block_type }]. Grey time itself
  // is never checked. Asks once for all of them. A failed read does not stop the booking.
  async function clearOfAway(bookings) {
    const want = (bookings || []).filter(b => b.block_type !== SCHEDULE_AWAY);
    if (!want.length) return true;
    let grey;
    try { grey = await awayOn(want.map(b => b.staff_id), want.map(b => b.assignment_date)); } catch (e) { return true; }
    const hits = grey.filter(g => want.some(b => overlaps(g, b)));
    if (!hits.length) return true;
    const lines = [...new Set(hits.map(awayLine))];
    return confirm(`${lines.slice(0, 8).join('\n')}${lines.length > 8 ? '\n...' : ''}\n\nBook anyway?`);
  }

  // Move or re-time one booking. patch: any of staff_id, assignment_date, start_time, end_time.
  // The client was told the old day and times, so a new day or time is tentative again until they
  // hear it (job page Schedule tab). Returns true when saved.
  async function change(a, patch, opts) {
    const before = { staff_id: a.staff_id, assignment_date: a.assignment_date, start_time: a.start_time, end_time: a.end_time, client_informed_at: a.client_informed_at, client_informed_email_id: a.client_informed_email_id };
    const next = { ...patch };
    const retimed = (next.assignment_date && next.assignment_date !== a.assignment_date)
      || (next.start_time && hhmm(next.start_time) !== hhmm(a.start_time))
      || (next.end_time && hhmm(next.end_time) !== hhmm(a.end_time));
    const moved = retimed || (next.staff_id && next.staff_id !== a.staff_id);
    if (!moved) return false;
    if (retimed && a.client_informed_at) { next.client_informed_at = null; next.client_informed_email_id = null; }
    if (!(await clearOfAway([{ ...a, ...next }]))) return false;
    const { error } = await supabaseClient.from('schedule_assignments').update(next).eq('id', a.id);
    if (error) { alert(friendlyError(error)); return false; }
    const after = { ...a, ...next };
    toast(`${title(a)} moved to ${dayLabel(after.assignment_date)}, ${hhmm(after.start_time)} - ${hhmm(after.end_time)}`, async () => {
      const { error: undoErr } = await supabaseClient.from('schedule_assignments').update(before).eq('id', a.id);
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
      const [{ data: there, error }, away, grey] = await Promise.all([same, onLeave(a.assignment_date), a.block_type === SCHEDULE_AWAY || !ids.length ? [] : awayOn(ids, [a.assignment_date])]);
      if (error) throw error;
      const booked = new Set((there || []).map(r => r.staff_id));
      const greyFor = (id) => grey.find(g => overlaps(g, { ...a, id: null, staff_id: id })); // their grey time over these hours (item 145)
      list.innerHTML = (opts.staffList || []).map(s => {
        const g = greyFor(s.id);
        const state = booked.has(s.id) ? 'already booked' : (away.has(s.id) ? 'on leave' : g ? lower(scheduleAwayLabel({ ...g, note: null })) : '');
        return `<label style="display:flex; align-items:center; gap:8px; font-weight:400; margin:0; padding:5px 0; ${state ? 'opacity:0.5;' : ''}">
          <input type="checkbox" value="${escapeHtml(s.id)}" style="width:auto;" ${state ? 'disabled' : ''} />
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
      const { error } = await supabaseClient.from('schedule_assignments').insert(ids.map(staff_id => ({
        staff_id, project_id: a.project_id, block_type: a.block_type, note: a.note, notes: a.notes, site_inspection_id: a.site_inspection_id,
        assignment_date: a.assignment_date, start_time: a.start_time, end_time: a.end_time,
      })));
      if (error) { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; book.disabled = false; return; }
      overlay.remove();
      await opts.onChanged();
    });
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
    if (opts.canEdit && !opts.locked) {
      out.push({ label: 'Adjust time', run: () => adjustTime(a, opts) });
      out.push({ label: 'Book more people', run: () => bookMorePeople(a, opts) });
    }
    if (opts.canEdit && !opts.readOnly) {
      out.push({ label: opts.paid ? 'Delete these paid hours' : 'Delete', danger: true, run: async () => {
        if (opts.paid && !confirm('This reflects real clocked hours the employee was paid for. Remove it anyway?')) return;
        if (await opts.remove(a)) await opts.onChanged();
      } });
    }
    return out;
  }

  let openEl = null;
  function close() {
    if (openEl) { openEl.remove(); openEl = null; }
    document.removeEventListener('pointerdown', onAway, true);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('blur', close);
  }
  function onAway(e) { if (openEl && !openEl.querySelector('.sm-box').contains(e.target)) close(); }
  function onKey(e) { if (e.key === 'Escape') close(); }

  function open(a, opts) {
    close();
    const asCard = !opts.at;
    const items = choices(a, opts, asCard);
    if (!items.length) return;
    const el = document.createElement('div');
    const buttons = items.map((it, i) => `<button type="button" class="sm-item${it.danger ? ' danger' : ''}" data-i="${i}">${escapeHtml(it.label)}</button>`).join('');
    if (asCard) {
      el.className = 'sm-card-back';
      el.innerHTML = `<div class="card sm-box sm-card">
        <h2 style="margin-top:0;">${escapeHtml(title(a))}</h2>
        <p class="subtitle">${escapeHtml(dayLabel(a.assignment_date))}, ${time12(opts.shownStart || a.start_time)} - ${time12(opts.shownEnd || a.end_time)}</p>
        ${opts.paid ? '<p class="subtitle">Confirmed clocked hours the employee was paid for.</p>' : ''}
        ${buttons}<button type="button" class="sm-item" data-close>Close</button></div>`;
    } else {
      el.innerHTML = `<div class="sm-box sm-menu">${buttons}</div>`;
    }
    document.body.appendChild(el);
    openEl = el;
    if (!asCard) {
      const box = el.firstElementChild, r = box.getBoundingClientRect();
      box.style.left = Math.max(4, Math.min(opts.at.x, window.innerWidth - r.width - 4)) + 'px';
      box.style.top = Math.max(4, Math.min(opts.at.y, window.innerHeight - r.height - 4)) + 'px';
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
    let x = 0, y = 0, raf = null;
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
        if (x < r.left + ZONE) el.scrollLeft = left - pull(r.left + ZONE - x);
        else if (x > r.right - ZONE) el.scrollLeft = left + pull(x - (r.right - ZONE));
        if (el.scrollTop !== top || el.scrollLeft !== left) moved = true;
      });
      if (moved && onScrolled) onScrolled();
      raf = requestAnimationFrame(step);
    }
    return {
      at(px, py) { x = px; y = py; if (!raf) raf = requestAnimationFrame(step); },
      stop() { if (raf) cancelAnimationFrame(raf); raf = null; },
    };
  }

  return { open, close, change, clearOfAway, toast, edgeScroller, title, onLeave };
})();
