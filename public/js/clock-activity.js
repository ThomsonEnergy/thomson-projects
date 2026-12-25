// Packing, Travelling or On site: what a shift on a job was spent on (time_entries.activity, backlog
// item 141). Only time on a job carries one; 'onsite' is the default and what every older shift
// reads as. This file holds:
//   SHIFT_ACTIVITIES, shiftActivityLabel, shiftActivityTagHtml   the three names and the small tag
//   renderClockActivityButtons, clockActivityPhrase   the three buttons under the job a person is
//     clocked into, and under them a Stage picker when the job has more than one stage. One button
//     is always lit; tapping another, or picking another stage, ends the shift and starts the next
//     one on the same job at the same moment (switch_open_shift does both in the database, all or
//     nothing). Under those, the other jobs at this site with Hold to swap (js/site-swap.js, item
//     219). Time that is not on a job shows none of it.
//   unbrokenRuns, longestRunMs, dayRunRows, runLengthText, BREAK_AFTER_MS   the break rule (item
//     220), one for clock-out, the Timesheets day form and "Break not recorded".
//   shiftRunRows, beforeClockOutSave   for the clock-out steps (openClockOutModal in
//     supabase-client.js): the break goes on the piece of the day it was taken in, a piece of the
//     same job with no stage takes the one picked at clock-out, and a shift already ended on
//     another page is not written over.
// Who calls it: home.html, my-day.html and js/job-quick-bar.js (the buttons), timesheets.html and js/job-time.js (the
// names and the tag), and openClockOutModal, which fetches this file itself on pages without it.
// Needs supabase-client.js (supabaseClient, escapeHtml, friendlyError, loadClockableCostCentres,
// longDayOk, roundToQuarterHour) and LongDay (js/long-day-check.js, which longDayOk fetches).
// Reads the job's stages; writes time_entries (the switch_open_shift RPC, and at clock-out the
// break fields and a missing stage of an earlier piece).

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

// `el` is the element to draw into, `entry` the open shift (needs id, staff_id, clock_in, project_id, activity,
// cost_centre_id, selected_cost_centre_ids and projects.job_number, or null when clocked out), `onChanged`
// runs after a change has saved, with { swappedTo: job id } after a swap to another job.
function renderClockActivityButtons(el, entry, onChanged) {
  if (!el) return;
  // a newer draw (or clocking out) cancels a stage list still on its way for an older one
  const drawing = el._clockActivityDraw = {};
  if (!entry || !entry.project_id) { el.innerHTML = ''; el.style.display = 'none'; return; }
  const current = entry.activity || 'onsite';
  el.style.display = '';
  el.innerHTML = `
    <div role="group" aria-label="What you are doing on this job" style="display:flex; gap:6px;">
      ${SHIFT_ACTIVITIES.map(a => `
        <button type="button" class="clock-activity-btn${a.value === current ? '' : ' secondary'}" data-activity="${a.value}" aria-pressed="${a.value === current}" style="flex:1; justify-content:center; padding:8px 6px; white-space:nowrap;">${escapeHtml(a.label)}</button>`).join('')}
    </div>
    <div class="clock-stage-row"></div>
    <div class="clock-activity-msg"></div>
    <div class="clock-site-jobs"></div>`;
  const controls = () => [...el.querySelectorAll('.clock-activity-btn, .clock-stage-select')];
  // one save at a time: a second tap while the first is on its way would cut the shift twice
  const change = async (args) => {
    controls().forEach(c => { c.disabled = true; });
    // This ends the shift so far, the same as a clock-out: over 12 hours for the day asks first
    // (item 200). switch_open_shift ends nothing in the quarter hour the shift began, or when a
    // shift with no stage only gains one.
    const at = roundToQuarterHour(new Date()).toISOString();
    const noStage = !entry.cost_centre_id && !(entry.selected_cost_centre_ids || []).length;
    const ends = new Date(at) > new Date(entry.clock_in) && !(noStage && (args.p_activity || current) === current);
    if (ends && !(await longDayOk({ staffId: entry.staff_id, added: [{ clock_in: entry.clock_in, clock_out: at }], replaced: [entry.id] }))) {
      controls().forEach(c => { c.disabled = false; });
      el.querySelector('.clock-activity-msg').innerHTML = LongDay.earlierHtml(entry) || '<div class="error-box">Not changed. If you finished earlier, tap Clock out and put in the time.</div>';
      return false;
    }
    const { error } = await supabaseClient.rpc('switch_open_shift', args);
    if (error) {
      controls().forEach(c => { c.disabled = false; });
      el.querySelector('.clock-activity-msg').innerHTML = `<div class="error-box">Not changed. ${escapeHtml(friendlyError(error))}</div>`;
      return false;
    }
    if (onChanged) await onChanged();
    return true;
  };
  el.querySelectorAll('.clock-activity-btn').forEach(btn => btn.addEventListener('click', () => {
    if (btn.dataset.activity !== current) change({ p_activity: btn.dataset.activity });
  }));
  drawClockStagePicker(el, entry, drawing, change);
  loadSiteSwap()
    .then(() => { if (el._clockActivityDraw === drawing) return siteSwap.mount(el.querySelector('.clock-site-jobs'), entry, onChanged); })
    .catch((err) => console.error('Other jobs at this site:', err)); // Switch job still works
}

// The Stage picker under the three buttons: the job's stages in one list, the one the shift is on
// showing. Only drawn when the job has more than one stage to pick from (the same stages as the
// clock-in screen). A shift on several stages at once shows them all until one is picked.
async function drawClockStagePicker(el, entry, drawing, change) {
  let stages;
  try { stages = await loadClockableCostCentres(entry.project_id); } catch (err) { return; }
  if (el._clockActivityDraw !== drawing || stages.length < 2) return;
  const on = entry.selected_cost_centre_ids && entry.selected_cost_centre_ids.length ? entry.selected_cost_centre_ids : (entry.cost_centre_id ? [entry.cost_centre_id] : []);
  const label = (c) => `${c.number} ${c.name}`;
  // one stage: that option shows. None or several: a first line that says so, not pickable.
  const single = on.length === 1 && stages.some(c => c.id === on[0]) ? on[0] : null;
  const firstLine = single ? '' : `<option value="" selected disabled>${escapeHtml(on.length ? stages.filter(c => on.includes(c.id)).map(label).join(', ') || 'Pick a stage' : 'Pick a stage')}</option>`;
  el.querySelector('.clock-stage-row').innerHTML = `
    <label style="display:flex; align-items:center; gap:8px; margin-top:6px; font-size:13px;">
      <span style="flex:none;">Stage</span>
      <select class="clock-stage-select" aria-label="The stage you are working on" style="flex:1; min-width:0; margin:0;">
        ${firstLine}${stages.map(c => `<option value="${c.id}"${c.id === single ? ' selected' : ''}>${escapeHtml(label(c))}</option>`).join('')}
      </select>
    </label>`;
  const select = el.querySelector('.clock-stage-select');
  select.addEventListener('change', async () => {
    if (!select.value || select.value === single) return;
    // not saved: back to what the shift is on
    if (!(await change({ p_stage_id: select.value }))) select.value = single || '';
  });
}

// "Packing for J7102 Smith", "Travelling to J7102 Smith", "On site at J7102 Smith": the words that
// go with the job a person is clocked into. `jobLabel` is already the job's own reference.
function clockActivityPhrase(entry, jobLabel) {
  if (!entry || !entry.project_id) return jobLabel;
  const joiner = { packing: 'Packing for', travel: 'Travelling to', onsite: 'On site at' }[entry.activity] || 'On site at';
  return `${joiner} ${jobLabel}`;
}

// Earlier shifts on the same job that lead straight into the open one (each ends the moment the
// next starts), oldest first. `entry` is the open shift, `recentEntries` the person's rows since
// yesterday (id, project_id, clock_in, clock_out), so a run over midnight is still one run. Empty
// for time that is not on a job.
function shiftRunRows(entry, recentEntries) {
  const run = [];
  if (!entry.project_id) return run;
  let cursor = new Date(entry.clock_in).getTime();
  for (;;) {
    const prev = (recentEntries || []).find(r => r.id !== entry.id && r.project_id === entry.project_id && r.clock_out && new Date(r.clock_out).getTime() === cursor && !run.includes(r));
    if (!prev) break;
    run.unshift(prev);
    cursor = new Date(prev.clock_in).getTime();
  }
  return run;
}

// The break rule (item 220). A run is one person's finished shifts, on any job or none, each
// starting less than 30 minutes after the one before ended (30 minutes off the clock is the break
// itself). A run past 6 hours on the clock with no break answer that day is asked about the break.
var BREAK_GAP_MS = 30 * 60000, BREAK_AFTER_MS = 6 * 3600000; // var: see SHIFT_ACTIVITIES
// `rows`: shifts in any order (clock_in, clock_out as Dates or ISO text); open ones and ServiceM8
// imports are left out. Returns [{ rows, workedMs }] oldest first, gaps not counted as worked.
function unbrokenRuns(rows) {
  const ms = (t) => new Date(t).getTime();
  const runs = [];
  let end = 0;
  (rows || []).filter(r => r.clock_in && r.clock_out && !r.sm8_activity_uuid)
    .sort((a, b) => ms(a.clock_in) - ms(b.clock_in))
    .forEach((r) => {
      if (!runs.length || ms(r.clock_in) - end >= BREAK_GAP_MS) { runs.push({ rows: [], workedMs: 0 }); end = 0; }
      const run = runs[runs.length - 1];
      run.rows.push(r);
      run.workedMs += Math.max(0, ms(r.clock_out) - ms(r.clock_in));
      end = Math.max(end, ms(r.clock_out));
    });
  return runs;
}
function longestRunMs(rows) {
  return unbrokenRuns(rows).reduce((most, run) => Math.max(most, run.workedMs), 0);
}
// "8h" or "7h 45m"
function runLengthText(workedMs) {
  const min = Math.round(workedMs / 60000), h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
// The run that leads into the open shift, oldest first: the day so far, whatever it was on.
// `recentEntries` as for shiftRunRows.
function dayRunRows(entry, recentEntries) {
  const start = new Date(entry.clock_in).getTime();
  const before = (recentEntries || []).filter(r => r.id !== entry.id && new Date(r.clock_in).getTime() < start);
  const last = unbrokenRuns(before).pop();
  if (!last) return [];
  const end = Math.max(...last.rows.map(r => new Date(r.clock_out).getTime()));
  return start - end < BREAK_GAP_MS ? last.rows : [];
}

// Runs first when the clock-out steps save, before the closing shift is written. Returns an error
// to stop the save, or null. `state` is the clock-out window's own state (outIso, and two notes
// kept here between taps of its save button: closeTried and breakPiece).
//   1. The shift must still be open: a page left open from before a Packing, Travelling, On site
//      or Stage change still holds the piece that change ended. Checked on the window's first save
//      only: after a save that failed part way the shift may already be closed, and tapping again
//      is how the rest gets written.
//   2. Earlier pieces of the same job (`runRows`) with no stage (clocked in by Switch job, which
//      asks at clock-out) take the stage picked now (`chosenStageIds`).
//   3. A break taken during the day's run (`dayRows`, any job) goes on the piece it started in
//      when that piece is long enough to hold it, else the longest piece, so it always comes off
//      in full (the same rule as the stage split at clock-out); never a piece pushed to Xero.
//      When that is an earlier piece it is saved on that row here and its fields are taken out
//      of `onceFields` (what the closing row is about to be saved with). An answer changed after
//      a failed save in the same window takes the first one back off.
async function beforeClockOutSave(entry, runRows, dayRows, state, onceFields, chosenStageIds) {
  const table = () => supabaseClient.from('time_entries');
  if (!state.closeTried) {
    const { data: stillOpen, error: openErr } = await table().select('id').eq('id', entry.id).is('clock_out', null).maybeSingle();
    if (openErr) return openErr;
    if (!stillOpen) return new Error('This shift was already ended from another page. Reload this page to see what you are clocked into now.');
  }
  const error = runRows.length || dayRows.length ? await saveClockOutRunFixes(entry, runRows, dayRows, state, onceFields, chosenStageIds) : null;
  if (!error) state.closeTried = true; // the caller writes the closing shift next
  return error;
}
async function saveClockOutRunFixes(entry, runRows, dayRows, state, onceFields, chosenStageIds) {
  const table = () => supabaseClient.from('time_entries');
  if (runRows.length && chosenStageIds && chosenStageIds.length) {
    const stage = chosenStageIds.length === 1 ? { cost_centre_id: chosenStageIds[0] } : { selected_cost_centre_ids: chosenStageIds };
    const { error } = await table().update(stage).in('id', runRows.map(r => r.id)).is('cost_centre_id', null).is('selected_cost_centre_ids', null);
    if (error) return error;
  }

  if (state.breakPiece) {
    const { error } = await table().update({ break_taken: null, break_start: null, break_minutes: null }).eq('id', state.breakPiece);
    if (error) return error;
    state.breakPiece = null;
  }
  if (onceFields.break_taken !== true) return null;
  const ms = (iso) => new Date(iso).getTime();
  const pieces = [...dayRows.filter(r => !r.xero_pushed_at).map(r => ({ id: r.id, from: ms(r.clock_in), to: ms(r.clock_out) })), { id: entry.id, from: ms(entry.clock_in), to: ms(state.outIso) }];
  const startMs = ms(onceFields.break_start), needMs = onceFields.break_minutes * 60000;
  const pick = pieces.find(x => startMs >= x.from && startMs < x.to && x.to - x.from >= needMs)
    || pieces.reduce((best, x) => (x.to - x.from > best.to - best.from ? x : best));
  if (pick.id === entry.id) return null;
  const fields = { break_taken: true, break_start: onceFields.break_start, break_minutes: onceFields.break_minutes };
  const { error } = await table().update(fields).eq('id', pick.id);
  if (error) return error;
  state.breakPiece = pick.id;
  delete onceFields.break_taken; delete onceFields.break_start; delete onceFields.break_minutes;
  return null;
}
