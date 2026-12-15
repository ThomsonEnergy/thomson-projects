// The job plan's maths (backlog item 92), one copy for the browser and the server:
// working days, on-site days from labour hours, the crew and its load per day, the first gap a job
// fits in, the wait range to tell a client, and whether a job has slipped past the dates the
// client was told. Loaded by schedule.html (js/plan-chart.js) and project.html
// (js/job-window.js), and required by netlify/functions/_shared/job-plan.js, so it stays plain
// script plus the module.exports guard at the bottom: no DOM access, no database.
// Dates are 'YYYY-MM-DD' strings throughout. Writes nothing.

const PlanCalc = (() => {
  const toDate = (ymd) => new Date(ymd + 'T00:00:00Z');
  const addDays = (ymd, n) => { const d = toDate(ymd); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
  const isWorkDay = (ymd, holidays) => { const dow = toDate(ymd).getUTCDay(); return dow !== 0 && dow !== 6 && !(holidays && holidays.has(ymd)); };
  // the first working day on or after this date
  const nextWorkDay = (ymd, holidays) => { let d = ymd; while (!isWorkDay(d, holidays)) d = addDays(d, 1); return d; };
  // the last day of a run of `days` working days that starts on `start` (a working day)
  const endAfterWorkDays = (start, days, holidays) => {
    let d = nextWorkDay(start, holidays);
    for (let left = Math.max(1, Math.ceil(days)) - 1; left > 0; left -= 1) d = nextWorkDay(addDays(d, 1), holidays);
    return d;
  };
  const workDaysIn = (start, end, holidays) => {
    const out = [];
    for (let d = start; d <= end; d = addDays(d, 1)) if (isWorkDay(d, holidays)) out.push(d);
    return out;
  };
  // how many working days `to` is after `from` (0 when the same day or earlier)
  const workDaysLate = (from, to, holidays) => (to > from ? workDaysIn(addDays(from, 1), to, holidays).length : 0);
  // the Monday of the week a date is in
  const mondayOf = (ymd) => { const dow = toDate(ymd).getUTCDay(); return addDays(ymd, dow === 0 ? -6 : 1 - dow); };
  // The finish for a window moved to a new start: the same number of working days it has now (so a
  // move never ends on a weekend or holiday), or its days on site when it has no dates yet.
  const keepLength = (w, start, holidays) => endAfterWorkDays(start, w.start_date && w.end_date ? Math.max(1, workDaysIn(w.start_date, w.end_date, holidays).length) : w.onsite_days, holidays);

  // On-site days for a quote: labour hours shared between the crew, whole days, at least one.
  const daysFromHours = (hours, crew, dayHours) => Math.max(1, Math.ceil((Number(hours) || 0) / (Math.max(1, Number(crew) || 1) * (Number(dayHours) || 8))));
  // The labour hours on a quote or job: every labour line on these stages (cost_centres with
  // cost_centre_line_items). The caller picks the stages (a quote leaves its variations out).
  const labourHours = (stages) => (stages || []).reduce((sum, s) => sum + (s.cost_centre_line_items || []).filter((li) => li.item_type === 'labour' && !(Number(li.unit_cost) < 0)).reduce((h, li) => h + (Number(li.quantity) || 0), 0), 0);

  // People planned per day. A window longer than its on-site days spreads them evenly.
  function buildLoad(windows, holidays) {
    const load = new Map();
    for (const w of windows || []) {
      if (!w.start_date || !w.end_date) continue;
      const days = workDaysIn(w.start_date, w.end_date, holidays);
      if (!days.length) continue;
      const perDay = (Number(w.crew_size) || 1) * Math.min(1, (Number(w.onsite_days) || days.length) / days.length);
      days.forEach((d) => load.set(d, (load.get(d) || 0) + perDay));
    }
    return load;
  }

  // The crew the load is measured against, from the database's plan_capacity (one copy of who is on
  // the tools: the Overheads calculator's Billable tick and Days a week). Each person counts for the
  // share of a five day week they work; `off` is the share of a day they are booked off the tools
  // (TAFE, training, admin, a meeting, a site visit), by its hours against a site day.
  function crewContext(cap, holidays, dayHours) {
    const hours = Number(dayHours) || 8;
    const off = new Map();
    for (const o of (cap && cap.off) || []) off.set(`${o.staff_id}|${o.day}`, Math.min(1, (Number(o.hours) || 0) / hours));
    const leave = new Map(); // staff id -> their approved leave
    for (const l of (cap && cap.leave) || []) leave.set(l.staff_id, [...(leave.get(l.staff_id) || []), l]);
    return {
      holidays,
      crew: ((cap && cap.crew) || []).map((c) => ({ id: c.id, name: c.name || '', share: Math.min(1, (Number(c.days_per_week) || 0) / 5), daysPerWeek: Number(c.days_per_week) || 0, trainingDays: Number(c.training_days) || 0, tafeAhead: Number(c.tafe_ahead) || 0 })),
      leave,
      off,
      perDay: new Map(), // capacityOn's answers: the crew does not change while one context is in use
    };
  }

  const onLeave = (personId, ymd, ctx) => ((ctx.leave && ctx.leave.get(personId)) || []).some((l) => l.start_date <= ymd && l.end_date >= ymd);

  // What one person adds to the crew on a day: nothing on approved leave, otherwise their share
  // less any time booked off the tools.
  function personOn(person, ymd, ctx) {
    if (onLeave(person.id, ymd, ctx)) return 0;
    return Math.max(0, person.share - ((ctx.off && ctx.off.get(`${person.id}|${ymd}`)) || 0) * person.share);
  }

  // People on the tools that day.
  function capacityOn(ymd, ctx) {
    if (ctx.perDay && ctx.perDay.has(ymd)) return ctx.perDay.get(ymd);
    const n = (ctx.crew || []).reduce((sum, p) => sum + personOn(p, ymd, ctx), 0);
    if (ctx.perDay) ctx.perDay.set(ymd, n);
    return n;
  }

  // The first run of working days, on or after `earliest`, where the crew fits on every day.
  // With nobody marked billable in the Overheads calculator there is nothing to measure against, so the earliest
  // date stands. A job that needs more people than the whole crew takes days with nothing on.
  function firstGap({ days, crew, earliest, load, ctx }) {
    const need = Math.max(1, Number(crew) || 1);
    const n = Math.max(1, Math.ceil(Number(days) || 1));
    const holidays = ctx.holidays;
    let start = nextWorkDay(earliest, holidays);
    if (!(ctx.crew || []).length) return { start, end: endAfterWorkDays(start, n, holidays), measured: false };
    const whole = ctx.crew.reduce((sum, p) => sum + p.share, 0);
    for (let tries = 0; tries < 400; tries += 1) {
      const end = endAfterWorkDays(start, n, holidays);
      const clash = workDaysIn(start, end, holidays).find((d) => {
        const cap = capacityOn(d, ctx);
        const used = load.get(d) || 0;
        return need > whole ? used > 0.01 || cap === 0 : used + need > cap + 0.01;
      });
      if (!clash) return { start, end, measured: true };
      start = nextWorkDay(addDays(clash, 1), holidays);
    }
    return { start, end: endAfterWorkDays(start, n, holidays), measured: true, full: true };
  }

  // The place a likely quote is holding, while it is still ahead (approval puts the job there; one
  // that has started or passed is not held any more and the job goes in the first gap).
  const heldPlace = (w, today) => (w && w.likely && w.start_date && w.start_date > today ? { start: w.start_date, end: w.end_date } : null);

  // What to tell the client: whole weeks from today to the start, as a range.
  function waitRange(today, start) {
    const lo = Math.max(1, Math.ceil(daysBetween(today, start) / 7));
    const hi = lo + (lo >= 3 ? 2 : 1);
    return { lo, hi, text: `${lo} to ${hi} weeks` };
  }

  // A job's whole span: the main window and every variation window that has dates.
  function jobSpan(windows) {
    const dated = (windows || []).filter((w) => w.start_date && w.end_date);
    if (!dated.length) return null;
    return { start: dated.map((w) => w.start_date).sort()[0], end: dated.map((w) => w.end_date).sort().pop() };
  }

  // Has the job moved outside what the client was told? main is the job's own window (it holds
  // the promised dates), windows is main plus the variations. Null when nothing to tell.
  function slipFor(main, windows, allowance, holidays) {
    if (!main || !main.promised_start || !main.promised_end) return null;
    const span = jobSpan(windows);
    if (!span) return null;
    if (span.start < main.promised_start) return { kind: 'earlier', span };
    if (workDaysLate(main.promised_start, span.start, holidays) > (Number(allowance) || 0)) return { kind: 'later', span };
    if (span.end > main.promised_end) return { kind: 'longer', span };
    return null;
  }

  const fmtDay = (ymd) => toDate(ymd).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
  const fmtRange = (start, end) => (start === end ? fmtDay(start) : `${fmtDay(start)} to ${fmtDay(end)}`);
  // why a job is on hold (job_windows.hold_reason)
  const HOLD_REASONS = { client: 'Waiting on client', gear: 'Waiting on gear', approval: 'Waiting on approval', other: 'Other' };
  const holdLabel = (w) => (w && w.hold_reason ? (w.hold_reason === 'other' && w.hold_note ? w.hold_note : HOLD_REASONS[w.hold_reason] || 'On hold') : '');
  // jobs that still have site work ahead of them
  const ACTIVE_STAGES = ['quote_approved', 'deposit_paid', 'awaiting_action', 'awaiting_client_action', 'ready_to_book', 'job_booked', 'job_not_complete'];
  // a quote's stages on the Pipeline, before it is a job
  const QUOTE_STAGES = ['lead', 'draft_quote', 'quote_sent'];

  return { addDays, daysBetween, isWorkDay, nextWorkDay, endAfterWorkDays, workDaysIn, workDaysLate, mondayOf, keepLength, daysFromHours, labourHours, buildLoad, crewContext, onLeave, personOn, capacityOn, firstGap, heldPlace, waitRange, jobSpan, slipFor, fmtDay, fmtRange, HOLD_REASONS, holdLabel, ACTIVE_STAGES, QUOTE_STAGES };
})();

// Server side (netlify/functions/_shared/job-plan.js) requires this file. Browsers never see this branch.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PlanCalc;
}
