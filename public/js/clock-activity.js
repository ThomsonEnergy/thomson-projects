// Packing, Travelling or On site: what a shift on a job was spent on (time_entries.activity, backlog
// item 141). Only time on a job carries one; 'onsite' is the default and what every older shift
// reads as. This file holds:
//   SHIFT_ACTIVITIES, shiftActivityLabel, shiftActivityTagHtml   the three names and the small tag
//   renderClockActivityButtons, clockActivityPhrase   the three buttons under the job a person is
//     clocked into. One is always lit; tapping another ends the shift and starts the next one on
//     the same job and stages at the same moment (set_shift_activity does both in the database,
//     all or nothing). Time that is not on a job shows no buttons.
//   shiftRunRows, saveBreakOnEarlierPiece   for the clock-out steps (openClockOutModal in
//     supabase-client.js): a shift cut into pieces is one run for the 6 hour break question, and
//     the break goes on the piece it was taken in.
// Who calls it: home.html and my-day.html (the buttons), timesheets.html and js/job-time.js (the
// names and the tag), and openClockOutModal, which fetches this file itself on pages without it.
// Needs supabase-client.js (supabaseClient, escapeHtml, friendlyError). Reads nothing; writes
// time_entries (the set_shift_activity RPC, and the break fields of an earlier piece).

// var, not const: a page that fetches this file twice at the same moment (two loadJsOnce calls
// before the first lands) must not stop on "already declared".
var SHIFT_ACTIVITIES = [
  { value: 'packing', label: 'Packing' },
  { value: 'travel', label: 'Travelling' },
  { value: 'onsite', label: 'On site' },
];
function shiftActivityLabel(activity) {
  return (SHIFT_ACTIVITIES.find(a => a.value === activity) || SHIFT_ACTIVITIES[2]).label;
}
// A small tag for a shift that was not on site (On site is the usual case and gets no tag).
// `entry` needs project_id and activity.
function shiftActivityTagHtml(entry) {
  if (!entry || !entry.project_id || !entry.activity || entry.activity === 'onsite') return '';
  return `<span class="badge draft">${escapeHtml(shiftActivityLabel(entry.activity))}</span>`;
}

// `el` is the element to draw into, `entry` the open shift (needs project_id and activity, or null
// when clocked out), `onChanged` runs after a change has saved.
function renderClockActivityButtons(el, entry, onChanged) {
  if (!el) return;
  if (!entry || !entry.project_id) { el.innerHTML = ''; el.style.display = 'none'; return; }
  const current = entry.activity || 'onsite';
  el.style.display = '';
  el.innerHTML = `
    <div role="group" aria-label="What you are doing on this job" style="display:flex; gap:6px;">
      ${SHIFT_ACTIVITIES.map(a => `
        <button type="button" class="clock-activity-btn${a.value === current ? '' : ' secondary'}" data-activity="${a.value}" aria-pressed="${a.value === current}" style="flex:1; justify-content:center; padding:8px 6px; white-space:nowrap;">${escapeHtml(a.label)}</button>`).join('')}
    </div>
    <div class="clock-activity-msg"></div>`;
  const buttons = [...el.querySelectorAll('.clock-activity-btn')];
  buttons.forEach(btn => btn.addEventListener('click', async () => {
    if (btn.dataset.activity === current) return;
    // one save at a time: a second tap while the first is on its way would cut the shift twice
    buttons.forEach(b => { b.disabled = true; });
    const { error } = await supabaseClient.rpc('set_shift_activity', { p_activity: btn.dataset.activity });
    if (error) {
      buttons.forEach(b => { b.disabled = false; });
      el.querySelector('.clock-activity-msg').innerHTML = `<div class="error-box">Not changed. ${escapeHtml(friendlyError(error))}</div>`;
      return;
    }
    if (onChanged) await onChanged();
  }));
}

// "Packing for J7102 Smith", "Travelling to J7102 Smith", "On site at J7102 Smith": the words that
// go with the job a person is clocked into. `jobLabel` is already the job's own reference.
function clockActivityPhrase(entry, jobLabel) {
  if (!entry || !entry.project_id) return jobLabel;
  const joiner = { packing: 'Packing for', travel: 'Travelling to', onsite: 'On site at' }[entry.activity] || 'On site at';
  return `${joiner} ${jobLabel}`;
}

// Today's earlier shifts on the same job that lead straight into the open one (each ends the moment
// the next starts), oldest first. `entry` is the open shift, `todaysEntries` the person's rows for
// today (id, project_id, clock_in, clock_out). Empty for time that is not on a job.
function shiftRunRows(entry, todaysEntries) {
  const run = [];
  if (!entry.project_id) return run;
  let cursor = new Date(entry.clock_in).getTime();
  for (;;) {
    const prev = (todaysEntries || []).find(r => r.id !== entry.id && r.project_id === entry.project_id && r.clock_out && new Date(r.clock_out).getTime() === cursor && !run.includes(r));
    if (!prev) break;
    run.unshift(prev);
    cursor = new Date(prev.clock_in).getTime();
  }
  return run;
}

// Where a break taken during a run goes: the piece the break started in when that piece is long
// enough to hold it, else the longest piece, so it always comes off in full (the same rule as the
// stage split at clock-out). When that is an earlier piece, the break is saved on that row here and
// its fields are taken out of `onceFields` (what the closing row is about to be saved with).
// Nothing happens when the break belongs on the closing row, was not taken, or there is no run.
// Returns the save error, or null.
async function saveBreakOnEarlierPiece(entry, runRows, clockOutIso, onceFields) {
  if (onceFields.break_taken !== true || !runRows.length) return null;
  const ms = (iso) => new Date(iso).getTime();
  const pieces = [...runRows.map(r => ({ id: r.id, from: ms(r.clock_in), to: ms(r.clock_out) })), { id: entry.id, from: ms(entry.clock_in), to: ms(clockOutIso) }];
  const startMs = ms(onceFields.break_start), needMs = onceFields.break_minutes * 60000;
  const pick = pieces.find(x => startMs >= x.from && startMs < x.to && x.to - x.from >= needMs)
    || pieces.reduce((best, x) => (x.to - x.from > best.to - best.from ? x : best));
  if (pick.id === entry.id) return null;
  const fields = { break_taken: true, break_start: onceFields.break_start, break_minutes: onceFields.break_minutes };
  const { error } = await supabaseClient.from('time_entries').update(fields).eq('id', pick.id);
  if (error) return error;
  delete onceFields.break_taken; delete onceFields.break_start; delete onceFields.break_minutes;
  return null;
}
