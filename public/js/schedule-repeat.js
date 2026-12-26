// Weekly repeats and meetings on the Schedule (backlog item 125; owner, 2 Dec 2026: "schedule someone
// to admin without it being a job ... meetings as well as Tafe or training ... recurring each week").
// Loaded when needed (loadJsOnce) by schedule.html. The rules live in the database (migration 20261228000000): a repeat is one
// row in schedule_repeats, the app keeps it booked 8 weeks ahead every night (sweep-schedule-repeats),
// a public holiday or a full day of approved leave is left out, and the person is told once.
//   scheduleCategoryOptionsHtml(selected)  the no-job kinds for a booking: the clock's own list plus
//                                          Meeting (a meeting is booked here and clocked as Admin) and
//                                          Not available (grey time, never clocked: item 145)
//   scheduleRepeatFieldsHtml(prefix, firstDate)  "Repeats every week" tick and an optional last date
//   wireScheduleRepeatFields(root, prefix) shows the date once ticked
//   readScheduleRepeat(root, prefix)       { on, until }
//   makeBookingRepeat(assignmentId, repeat)  turns a saved no-job booking into the first of a repeat
//   scheduleRepeatRemove(assignment)       "Just this one" or "This and all after"; true when removed,
//                                          false when cancelled
// Needs from supabase-client.js: supabaseClient, openModal, escapeHtml, friendlyError,
// timeCategoryOptionsHtml, sydneyDateKey, SCHEDULE_AWAY.

function scheduleCategoryOptionsHtml(selected) {
  const own = (value, label) => `<option value="${value}" ${selected === value ? 'selected' : ''}>${label}</option>`;
  return `${timeCategoryOptionsHtml(['meeting', SCHEDULE_AWAY].includes(selected) ? '' : selected)}${own('meeting', 'Meeting')}${own(SCHEDULE_AWAY, 'Not available')}`;
}

// firstDate: the day being booked (YYYY-MM-DD); the last date cannot be before it.
function scheduleRepeatFieldsHtml(prefix, firstDate) {
  return `
    <label style="display:flex; align-items:center; gap:8px; font-weight:400; margin-top:10px;"><input type="checkbox" id="${prefix}-repeat" style="width:auto;" /> Repeats every week</label>
    <div id="${prefix}-repeat-more" style="display:none;">
      <label>Last date (leave empty to keep going)</label>
      <input type="date" id="${prefix}-repeat-until" min="${escapeHtml(firstDate || sydneyDateKey(new Date()))}" />
      <p class="subtitle" style="font-size:12px; margin:4px 0 0;">Booked the same day and time each week, 8 weeks ahead and topped up every night. Public holidays and approved leave are skipped.</p>
    </div>`;
}

function wireScheduleRepeatFields(root, prefix) {
  const tick = root.querySelector(`#${prefix}-repeat`);
  if (tick) tick.addEventListener('change', () => { root.querySelector(`#${prefix}-repeat-more`).style.display = tick.checked ? 'block' : 'none'; });
}

function readScheduleRepeat(root, prefix) {
  const tick = root.querySelector(`#${prefix}-repeat`);
  return { on: !!(tick && tick.checked), until: (root.querySelector(`#${prefix}-repeat-until`) || {}).value || null };
}

// repeat: what readScheduleRepeat gave. Nothing happens when the tick was off.
async function makeBookingRepeat(assignmentId, repeat) {
  if (!repeat || !repeat.on || !assignmentId) return;
  const { error } = await supabaseClient.rpc('schedule_repeat_add', { p_assignment_id: assignmentId, p_until: repeat.until || null });
  if (error) throw error;
}

function scheduleRepeatRemove(assignment) {
  return new Promise((resolve) => {
    const day = new Date(`${assignment.assignment_date}T12:00:00Z`).toLocaleDateString('en-AU', { weekday: 'long', timeZone: 'UTC' });
    const overlay = openModal(`
      <h2>This repeats every ${escapeHtml(day)}</h2>
      <p class="subtitle" style="margin-bottom:12px;">Take off just this one, or this one and every one after it?</p>
      <div style="display:flex; flex-direction:column; gap:8px;">
        <button type="button" data-scope="one">Just this one</button>
        <button type="button" data-scope="after">This and all after</button>
        <button type="button" class="secondary" data-scope="">Cancel</button>
      </div>
      <div id="srr-msg"></div>`, { maxWidth: 380, zIndex: 210 });
    overlay.querySelectorAll('button[data-scope]').forEach(btn => btn.addEventListener('click', async () => {
      const scope = btn.dataset.scope;
      if (!scope) { overlay.remove(); resolve(false); return; }
      overlay.querySelectorAll('button').forEach(b => { b.disabled = true; });
      const { error } = await supabaseClient.rpc('schedule_repeat_remove', { p_assignment_id: assignment.id, p_scope: scope });
      if (error) {
        overlay.querySelector('#srr-msg').innerHTML = `<div class="error-box" style="margin-top:8px;">${escapeHtml(friendlyError(error))}</div>`;
        overlay.querySelectorAll('button').forEach(b => { b.disabled = false; });
        return;
      }
      overlay.remove();
      resolve(true);
    }));
  });
}
