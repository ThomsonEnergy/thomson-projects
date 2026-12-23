// "Is that right?" before more than 12 hours is saved for a day (backlog item 200, spec A01), so a
// forgotten clock-out or a wrong time is caught by the person who knows. It only asks: what is saved,
// and how hours, breaks and pay are worked out, does not change, and the answer is not kept.
//   LongDay.HOURS     12, also the "Long shift" badge on the job's Time tab (js/job-time.js)
//   LongDay.find(before, added, replaced, split)   no page, no database (also used by
//     netlify/functions/_shared/ai-actions.js for Sparky's confirm card, hence the module.exports).
//     Shifts are { id, clock_in, clock_out }. Adds up each Sydney day `added` touches, start to finish of
//     every shift before the break comes off, and each unbroken run over midnight. Gives back the longest
//     one over 12 hours, or null: also null when that day was already that long before this save, so a
//     day somebody has said yes to is not asked about again. `split` cuts a shift at Sydney midnight.
//   LongDay.words(found, timeZone)   { title, times } to show: "13 hours on Tue 22 Dec", "5:00 am to 6:00 pm"
//   askLongDay(opts)  the pop-up. Resolves true to save, false to go back and change the times. opts:
//     staffId, added [{ clock_in, clock_out }], replaced (ids this save writes over or removes), name
//     (when it is someone else's day), sm8 (a ServiceM8 shift: counted with that person's other ones,
//     never with their own timesheet), timeZone (when the screen shows Sydney times, not the device's)
//   LongDay.earlierHtml(shift)   after "Change the times" on a shift that began on an earlier day: a link to
//     that day on Timesheets, because the clock-out window only takes a time today. Empty when it began today.
// Who calls it: longDayOk in js/supabase-client.js, which every place that saves a finish time goes
// through: clock-out and Switch job, a TAFE day, the Timesheets day editor, the Packing, Travelling, On
// site and stage buttons (js/clock-activity.js) and the job's Time tab. Reads time_entries, writes nothing.
var LongDay = {
  HOURS: 12,

  find(before, added, replaced, split) {
    const HOUR = 3600000;
    const cut = split || ((from, to) => [{ clock_in: from, clock_out: to }]);
    const ms = (iso) => new Date(iso).getTime();
    const dayOf = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const closed = (list) => (list || []).filter((s) => s.clock_in && s.clock_out && ms(s.clock_out) > ms(s.clock_in));
    const pieces = (list) => closed(list)
      .flatMap((s) => cut(s.clock_in, s.clock_out))
      .map((s) => ({ from: ms(s.clock_in), to: ms(s.clock_out) }))
      .sort((a, b) => a.from - b.from);
    // shifts that follow straight on from each other (a day cut into stages, or at midnight) are one run
    const runsOf = (list) => list.reduce((runs, p) => {
      const last = runs[runs.length - 1];
      if (last && Math.abs(p.from - last.to) < 60000) last.to = p.to; else runs.push({ from: p.from, to: p.to });
      return runs;
    }, []);
    const over = (now, was) => Math.round(now / 60000) > LongDay.HOURS * 60 && Math.round(now / 60000) > Math.round(was / 60000);
    const length = (list) => list.reduce((sum, p) => sum + p.to - p.from, 0);

    const was = pieces(before), mine = pieces(added);
    const now = pieces([...(before || []).filter((s) => !(replaced || []).includes(s.id)), ...(added || [])]);
    const found = [];
    for (const day of new Set(mine.map((p) => dayOf(p.from)))) {
      const inDay = now.filter((p) => dayOf(p.from) === day);
      const total = length(inDay);
      if (over(total, length(was.filter((p) => dayOf(p.from) === day)))) found.push({ ms: total, runs: runsOf(inDay) });
    }
    const wasRuns = runsOf(was);
    for (const run of runsOf(now)) {
      if (dayOf(run.from) === dayOf(run.to - 1) || !mine.some((p) => p.from >= run.from && p.to <= run.to)) continue;
      const wasLong = Math.max(0, ...wasRuns.filter((r) => r.from < run.to && r.to > run.from).map((r) => r.to - r.from));
      if (over(run.to - run.from, wasLong)) found.push({ ms: run.to - run.from, runs: [run], overnight: true });
    }
    return found.sort((a, b) => b.ms - a.ms)[0] || null;
  },

  // the read `before` comes from: that person's finished shifts, 2 days either side (a run can begin the day before)
  nearby(client, staffId, added, sm8) {
    const times = added.flatMap((s) => [new Date(s.clock_in).getTime(), new Date(s.clock_out).getTime()]);
    const wide = 2 * 86400000;
    return client.from('time_entries').select('id, clock_in, clock_out')
      .eq('staff_id', staffId)[sm8 ? 'not' : 'is']('sm8_activity_uuid', ...(sm8 ? ['is', null] : [null]))
      .not('clock_out', 'is', null)
      .gte('clock_in', new Date(Math.min(...times) - wide).toISOString())
      .lte('clock_in', new Date(Math.max(...times) + wide).toISOString());
  },

  _day(t, timeZone) {
    return new Date(t).toLocaleDateString('en-AU', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  },

  words(found, timeZone) {
    const day = (t) => LongDay._day(t, timeZone);
    const time = (t) => new Date(t).toLocaleTimeString('en-AU', { timeZone, hour: 'numeric', minute: '2-digit' });
    const mins = Math.round(found.ms / 60000), h = Math.floor(mins / 60);
    const hours = mins % 60 ? `${h} h ${mins % 60} min` : `${h} hours`;
    const run = found.runs[0];
    if (found.overnight) return { title: `${hours} in one go`, times: `${day(run.from)}, ${time(run.from)} to ${day(run.to)}, ${time(run.to)}` };
    return { title: `${hours} on ${day(run.from)}`, times: found.runs.map((r) => `${time(r.from)} to ${time(r.to)}`).join(' and ') };
  },

  earlierHtml(shift) {
    const began = sydneyDateKey(new Date(shift.clock_in));
    if (began === sydneyDateKey(new Date())) return '';
    const day = LongDay._day(`${began}T12:00:00`);
    return `<div class="error-box">Finished on ${day}? <a href="/timesheets.html?fix=${began}">Put the finish time in on Timesheets</a>.</div>`;
  },
};

async function askLongDay({ staffId, added, replaced = [], name = '', sm8 = false, timeZone }) {
  if (!added.length) return true;
  let before = [];
  if (staffId) {
    // not read in 5 seconds (one bar of signal): these shifts are still checked on their own
    const answer = await Promise.race([LongDay.nearby(supabaseClient, staffId, added, sm8), new Promise((ok) => setTimeout(ok, 5000, {}))]);
    before = answer.data || [];
  }
  const found = LongDay.find(before, added, replaced, splitAtSydneyMidnight);
  if (!found) return true;

  const { title, times: when } = LongDay.words(found, timeZone);
  return new Promise((answer) => {
    const overlay = openModal(`
      <h2>${escapeHtml(title)}${name ? ` for ${escapeHtml(name)}` : ''}</h2>
      <p style="margin:0 0 14px;">${escapeHtml(when)}. Is that right?</p>
      <button type="button" id="long-day-yes" style="width:100%; justify-content:center;">Yes, that's right</button>
      <button type="button" class="secondary" id="long-day-change" style="width:100%; justify-content:center; margin-top:8px;">Change the times</button>`, { maxWidth: 380, zIndex: 300 });
    const done = (yes) => { overlay.remove(); answer(yes); };
    overlay.querySelector('#long-day-yes').addEventListener('click', () => done(true));
    overlay.querySelector('#long-day-change').addEventListener('click', () => done(false));
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = LongDay;
