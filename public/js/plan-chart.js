// The job plan (backlog items 92 and 122): a Gantt chart of every job with site work ahead, the
// quotes marked likely to go ahead, and every sent quote. Shown as the Plan view on the Schedule page
// (schedule.html) and under the Pipeline (dashboard.html, js/pipeline-plan.js). The maths is
// js/plan-calc.js; the popups (one job, on hold, the crew load, plan settings, the client email) are
// js/plan-panels.js, loaded from here.
// Staff see it read only. Admin, Finance and Sales drag a bar to move it, drag its right edge to
// stretch it, drag a job from No dates yet, On hold or a Pipeline tile onto a week, and Undo the last
// change. Held near the left or right edge, any of these scrolls the weeks (edgeScroller of js/motion.js).
// Every job is on the chart, in No dates yet, or On hold with a reason.
// The crew load is measured against the Overheads calculator's people (the database's plan_capacity).
// Reads job_windows, projects, schedule_assignments, purchase_orders, portal_booking_requests,
// profiles, public_holidays, company_settings, cost_centres, plan_capacity(). Writes job_windows.

const PlanChart = (() => {
  const P = PlanCalc;
  const esc = (s) => escapeHtml(s);
  const LABEL_W = 250;
  const SIDE_W = 250;
  const WEEKS = 12;
  const S = { el: null, canEdit: false, role: 'staff', myId: null, start: null, focus: null, q: '', data: null, fixed: null, byId: new Map(), dayW: 0, onLabel: null, onChange: null, undo: null };
  const today = () => sydneyDateKey(new Date());
  const mondayOf = P.mondayOf;
  const ref = (p) => (p.job_number ? `J${p.job_number}` : `Q${p.quote_number || ''}`);
  const isPhone = () => window.innerWidth < 900;
  const daysText = (n) => `${Number(n)} day${Number(n) === 1 ? '' : 's'}`;
  const viewEnd = () => P.addDays(S.start, WEEKS * 7 - 1);
  // what comes off a job when it goes back on the chart
  const OFF_HOLD = { hold_reason: null, hold_note: null, hold_check_on: null, held_at: null, held_by: null };
  const PROJECT_COLS = 'id, name, job_number, quote_number, client_name, pipeline_stage, status, sent_at, expired, created_by';

  // ---------- data ----------
  const virtualMain = (p, crew) => ({ id: null, virtual: true, project_id: p.id, cost_centre_id: null, onsite_days: 1, crew_size: crew, lead_weeks: 0, start_date: null, end_date: null, hold_reason: null, likely: false });

  const q = (p) => p.then(({ data, error }) => { if (error) throw error; return data || []; });

  // What a move cannot change: the plan settings, public holidays, names and the crew. Read once when
  // the plan opens, and again after the plan settings are saved.
  async function loadFixed(t) {
    const from = P.addDays(t, -60);
    const [settings, holidays, people, cap] = await Promise.all([
      q(supabaseClient.from('company_settings').select('plan_day_hours, plan_crew_size, plan_lead_weeks, plan_slip_days').eq('id', 1)),
      q(supabaseClient.from('public_holidays').select('holiday_date').gte('holiday_date', from)),
      q(supabaseClient.from('profiles').select('id, full_name')),
      q(supabaseClient.rpc('plan_capacity', { p_from: from, p_to: P.addDays(t, 420) })),
    ]);
    const s = settings[0] || {};
    const settingsOut = { dayHours: Number(s.plan_day_hours) || 8, crew: Number(s.plan_crew_size) || 2, leadWeeks: s.plan_lead_weeks == null ? 2 : Number(s.plan_lead_weeks), slipDays: s.plan_slip_days == null ? 2 : Number(s.plan_slip_days) };
    return { today: t, settings: settingsOut, cap, holidays: new Set(holidays.map((h) => h.holiday_date)), names: new Map(people.map((p) => [p.id, p.full_name || ''])) };
  }

  async function load() {
    const t = today();
    if (!S.fixed || S.fixed.today !== t) S.fixed = await loadFixed(t);
    const { settings: settingsOut, names } = S.fixed;
    const W = 'job_windows';
    const WCOLS = `*, projects!inner(${PROJECT_COLS}), cost_centres(name)`;
    const [jobWins, quoteWins, likelyWins, focusWins, activeJobs] = await Promise.all([
      // only the rows the plan draws (a request returns at most 1,000 rows, and every quote opened
      // keeps one): jobs with site work ahead, sent quotes, likely quotes still open, and the one it was opened on
      q(supabaseClient.from(W).select(WCOLS).not('projects.job_number', 'is', null).in('projects.pipeline_stage', P.ACTIVE_STAGES)),
      q(supabaseClient.from(W).select(WCOLS).is('projects.job_number', null).eq('projects.status', 'sent').eq('projects.expired', false)),
      q(supabaseClient.from(W).select(WCOLS).is('projects.job_number', null).eq('likely', true).eq('projects.expired', false).not('projects.status', 'in', '(approved,declined)')),
      S.focus ? q(supabaseClient.from(W).select(WCOLS).eq('project_id', S.focus)) : Promise.resolve([]),
      // every job with site work ahead is on the plan, even one made without a quote (a direct job, a job
      // from a lead, a portal book-in): with no plan row yet it sits in No dates yet until it is placed
      q(supabaseClient.from('projects').select(PROJECT_COLS).not('job_number', 'is', null).in('pipeline_stage', P.ACTIVE_STAGES)),
    ]);
    const seen = new Set();
    const windows = [...jobWins, ...quoteWins, ...likelyWins, ...focusWins].filter((w) => !seen.has(w.id) && seen.add(w.id));
    const openQuote = (p) => !p.expired && !['approved', 'declined'].includes(p.status);
    const live = windows.filter((w) => {
      const p = w.projects;
      if (p.job_number) return P.ACTIVE_STAGES.includes(p.pipeline_stage);
      return (p.status === 'sent' && !p.expired) || (w.likely && openQuote(p)) || p.id === S.focus;
    });
    const jobIds = [...new Set(live.filter((w) => w.projects.job_number).map((w) => w.project_id))];
    const [bookings, pos, asks] = jobIds.length ? await Promise.all([
      q(supabaseClient.from('schedule_assignments').select('project_id, assignment_date, client_informed_at').in('project_id', jobIds).eq('block_type', 'job')),
      q(supabaseClient.from('purchase_orders').select('project_id, received').in('project_id', jobIds)),
      // a client's open ask for a date from the portal (item 74 point 9a)
      q(supabaseClient.from('portal_booking_requests').select('project_id, ask_date, ask_time').in('project_id', jobIds).is('answered_at', null).is('withdrawn_at', null)),
    ]) : [[], [], []];
    const ctx = P.crewContext(S.fixed.cap, S.fixed.holidays, settingsOut.dayHours);

    // one entry per job or quote: its own window, its variations, bookings and orders
    const byProject = new Map();
    for (const w of live) {
      const g = byProject.get(w.project_id) || { project: w.projects, isJob: !!w.projects.job_number, main: null, variations: [] };
      if (w.cost_centre_id) g.variations.push(w); else g.main = w;
      byProject.set(w.project_id, g);
    }
    for (const p of activeJobs) {
      const g = byProject.get(p.id);
      if (g && g.main) continue;
      byProject.set(p.id, { project: p, isJob: true, variations: (g && g.variations) || [], main: virtualMain(p, settingsOut.crew) });
    }
    const items = [...byProject.values()].filter((g) => g.main);
    const allJobs = items.filter((g) => g.isJob);
    // a job on hold has no dates, so it is out of the load by itself
    const load = P.buildLoad(allJobs.flatMap((g) => [g.main, ...g.variations]), ctx.holidays);
    const likelyLoad = P.buildLoad(items.filter((g) => !g.isJob && g.main.likely).map((g) => g.main), ctx.holidays);
    for (const g of items) {
      g.rows = [g.main, ...g.variations];
      if (g.isJob) {
        g.held = !!g.main.hold_reason;
        g.span = P.jobSpan(g.rows);
        g.slip = P.slipFor(g.main, g.rows, settingsOut.slipDays, ctx.holidays);
        g.bookedDays = g.main.virtual ? [] : [...new Set(bookings.filter((b) => b.project_id === g.project.id).map((b) => b.assignment_date))].sort();
        const orders = pos.filter((o) => o.project_id === g.project.id);
        g.ask = asks.find((a) => a.project_id === g.project.id) || null;
        g.po = !orders.length ? 'none' : orders.every((o) => o.received) ? 'received' : 'ordered';
        g.orderBy = g.span && Number(g.main.lead_weeks) > 0 ? P.addDays(g.span.start, -Number(g.main.lead_weeks) * 7) : null;
        g.notBooked = !!g.span && g.span.start >= t && P.daysBetween(t, g.span.start) <= 14 && !g.bookedDays.some((d) => d >= g.span.start && d <= g.span.end);
      } else if (g.main.likely && g.main.start_date) {
        // a likely quote holds a place of its own
        g.likely = true;
        g.span = { start: g.main.start_date, end: g.main.end_date };
        g.wait = P.waitRange(t, g.span.start);
      } else {
        // any other quote sits where it would land if the client said yes today
        const gap = P.firstGap({ days: g.main.onsite_days, crew: g.main.crew_size, earliest: P.addDays(t, Number(g.main.lead_weeks) * 7), load, ctx });
        g.span = { start: gap.start, end: gap.end };
        g.wait = P.waitRange(t, gap.start);
      }
    }
    const byStart = (a, b) => ((a.span && a.span.start) || '9').localeCompare((b.span && b.span.start) || '9') || ref(a.project).localeCompare(ref(b.project), undefined, { numeric: true });
    S.data = {
      settings: settingsOut, ctx, load, likelyLoad, today: t, names,
      jobs: allJobs.filter((g) => !g.held).sort(byStart),
      held: allJobs.filter((g) => g.held).sort(byStart),
      quotes: items.filter((g) => !g.isJob).sort(byStart),
    };
    S.byId = new Map(items.map((g) => [g.project.id, g]));
  }

  const everything = () => (S.data ? [...S.data.jobs, ...S.data.held, ...S.data.quotes] : []);
  const find = (projectId) => S.byId.get(projectId);
  // The plan's entry for a job or quote. projectRow is a Pipeline tile's own row, for one the plan
  // has not drawn (a quote not sent yet): it gets a plan row the moment it is placed.
  function groupFor(projectId, projectRow) {
    const g = find(projectId);
    if (g || !projectRow || !S.data) return g || null;
    const made = { project: projectRow, isJob: !!projectRow.job_number, main: virtualMain(projectRow, S.data.settings.crew), variations: [] };
    made.rows = [made.main];
    return made;
  }

  // What the Pipeline shows on a tile: where this job or quote stands on the plan.
  function stateOf(projectId) {
    const g = find(projectId);
    if (!g) return null;
    if (g.held) return { kind: 'held', tone: 'warn', text: `On hold: ${P.holdLabel(g.main)}` };
    if (g.isJob) return g.span ? { kind: 'dated', tone: g.slip ? 'bad' : g.bookedDays.length ? 'ok' : '', text: P.fmtRange(g.span.start, g.span.end).replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) /g, '') } : { kind: 'undated', tone: 'bad', text: 'No dates yet' };
    return g.likely ? { kind: 'likely', tone: 'likely', text: `Likely: ${P.fmtDay(g.span.start).replace(/^\S+ /, '')}` } : null;
  }

  // ---------- writes ----------
  async function saveWindow(id, patch) {
    const { error } = await supabaseClient.from('job_windows').update({ ...patch, updated_by: S.myId, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  }

  // A job or quote with no plan row gets one, its days on site from the labour hours on its stages (as
  // a quote's When card works them out) and the usual crew. A job has no gear lead time left (it is
  // already a job); a quote takes the usual one.
  async function ensureWindow(g) {
    if (!g.main.virtual) return g.main;
    const { settings } = S.data;
    const { data: centres } = await supabaseClient.from('cost_centres').select('id, variation_entry_id, cost_centre_line_items(item_type, quantity, unit_cost)').eq('project_id', g.project.id);
    // a variation with its own bar is not counted in the main bar as well
    const ownBar = new Set(g.variations.map((v) => v.cost_centre_id));
    const hours = P.labourHours((centres || []).filter((c) => (g.isJob ? !ownBar.has(c.id) : !c.variation_entry_id)));
    const row = { project_id: g.project.id, onsite_days: P.daysFromHours(hours, settings.crew, settings.dayHours), crew_size: settings.crew, lead_weeks: g.isJob ? 0 : settings.leadWeeks, updated_by: S.myId };
    if (!g.isJob) row.quoter_id = g.project.created_by || S.myId;
    let { data, error } = await supabaseClient.from('job_windows').insert(row).select('*').single();
    // someone else made the row a moment ago (the quote's When card, another tab): use theirs
    if (error && error.code === '23505') ({ data, error } = await supabaseClient.from('job_windows').select('*').eq('project_id', g.project.id).is('cost_centre_id', null).single());
    if (error) throw error;
    g.main = data;
    g.rows = [data, ...g.variations];
    return data;
  }

  // The first gap this job or quote fits, measured without its own days so it can move into its own space.
  function firstGapFor(g) {
    const { ctx, today: t, jobs } = S.data;
    const others = P.buildLoad(jobs.filter((o) => o.project.id !== g.project.id).flatMap((o) => o.rows), ctx.holidays);
    return P.firstGap({ days: g.main.onsite_days, crew: g.main.crew_size, earliest: P.addDays(t, Number(g.main.lead_weeks) * 7), load: others, ctx });
  }

  // A quote's own row also keeps the wait its proposal shows ("Estimated start"), so moving the place
  // it holds, or letting it go, changes what the client reads.
  const waitFor = (start) => P.waitRange(S.data.today, start).text;

  // Give the main bar these dates. A job comes off hold; a quote becomes likely. Variations that had
  // dates keep their distance from the job; ones with none follow straight after it. A variation
  // with dates on a job that had none (do and charge work, on the day it was done) stays where it is.
  async function placeWindows(g, start, end) {
    const { holidays } = S.data.ctx;
    const was = g.main.start_date;
    const saves = [saveWindow(g.main.id, { start_date: start, end_date: end, ...(g.isJob ? OFF_HOLD : { likely: true, wait_text: waitFor(start) }) })];
    let after = end;
    for (const v of g.variations) {
      if (v.start_date && !was) continue;
      const vs = P.nextWorkDay(v.start_date ? P.addDays(v.start_date, P.daysBetween(was, start)) : P.addDays(after, 1), holidays);
      const ve = P.keepLength(v, vs, holidays);
      saves.push(saveWindow(v.id, { start_date: vs, end_date: ve }));
      if (ve > after) after = ve;
    }
    await Promise.all(saves);
  }

  // ---------- Undo ----------
  const SNAP = ['start_date', 'end_date', 'onsite_days', 'onsite_days_typed', 'crew_size', 'lead_weeks', 'hold_reason', 'hold_note', 'hold_check_on', 'held_at', 'held_by', 'likely', 'wait_text'];
  const snap = (w) => Object.fromEntries(SNAP.map((k) => [k, w[k] == null ? (['likely', 'onsite_days_typed'].includes(k) ? false : null) : w[k]]));

  // Bring a job's place into the weeks on screen (not one on hold, which is off the chart).
  function jumpTo(g) {
    if (g && g.span && !g.held && (g.span.start < S.start || g.span.start > viewEnd())) S.start = mondayOf(g.span.start);
  }

  // One change to the plan: remembers how the job's rows stood, runs the change (fn returns the words
  // for the message), redraws, and offers Undo. show: jump the chart to where the job went.
  async function act(g, fn, { show = false } = {}) {
    const projectId = g.project.id;
    let label, before;
    try {
      await ensureWindow(g);
      before = g.rows.filter((w) => w.id).map((w) => ({ id: w.id, was: snap(w) }));
      label = await fn();
    } catch (err) {
      // a change that stopped part way can still be put back as it was
      if (before) S.undo = { projectId, label: `${ref(g.project)}: the change that did not finish`, before };
      showToast(friendlyError(err), { error: true });
      await refresh();
      return false;
    }
    S.undo = { projectId, label, before };
    await refresh(() => { if (show) { S.focus = projectId; jumpTo(find(projectId)); } });
    toastUndo(label);
    return true;
  }

  function toastUndo(text) {
    const t = showToast(text, { ms: 9000 });
    if (!S.undo || !t) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'plan-undo-btn';
    b.textContent = 'Undo';
    b.addEventListener('click', () => { t.remove(); undo(); });
    t.style.pointerEvents = 'auto';
    t.appendChild(b);
  }

  async function undo() {
    const u = S.undo;
    if (!u) return;
    S.undo = null;
    try {
      await Promise.all(u.before.map((r) => saveWindow(r.id, r.was)));
      S.focus = u.projectId;
      await refresh(() => jumpTo(find(u.projectId)));
      showToast(`Undone: ${u.label}`);
    } catch (err) { showToast(friendlyError(err), { error: true }); await refresh(); }
  }

  // ---------- placing ----------
  const moveLabel = (g, wasStart, start, end) => `${ref(g.project)} ${wasStart ? `moved from ${P.fmtDay(wasStart)} to ${P.fmtDay(start)}` : `${g.isJob ? 'planned for' : 'is holding'} ${P.fmtRange(start, end)}`}`;

  // Put a job (or a quote, which becomes likely) in the first gap that fits.
  function placeInFirstGap(g) {
    return act(g, async () => {
      const wasStart = g.main.start_date;
      const gap = firstGapFor(g);
      await placeWindows(g, gap.start, gap.end);
      return moveLabel(g, wasStart, gap.start, gap.end);
    }, { show: true });
  }

  // The Pipeline's Add to plan button: the first gap, for a job or quote that is not on the chart.
  const addToPlan = (projectId, projectRow) => { const g = groupFor(projectId, projectRow); return g && S.canEdit ? placeInFirstGap(g) : false; };

  // Jump the chart to a job or quote and mark its row (the Pipeline tile's plan chip).
  function showJob(projectId) {
    const g = find(projectId);
    if (!g) return;
    S.q = '';
    S.focus = projectId;
    jumpTo(g);
    render();
  }

  // Put a job or quote on a day: from No dates yet, On hold, or a Pipeline tile dropped on the chart.
  async function placeAt(projectId, ymd, projectRow) {
    const g = groupFor(projectId, projectRow);
    if (!g || !S.canEdit) return false;
    return act(g, async () => {
      const { holidays } = S.data.ctx;
      const wasStart = g.main.start_date;
      const start = P.nextWorkDay(ymd, holidays);
      const end = P.keepLength(g.main, start, holidays);
      await placeWindows(g, start, end);
      return moveLabel(g, wasStart, start, end);
    }, { show: true });
  }

  // ---------- drawing ----------
  function statusChip(g) {
    if (g.likely) return `<span class="plan-chip likely">Likely</span>${!P.heldPlace(g.main, S.data.today) ? '<span class="plan-chip bad">Its dates have passed: move it</span>' : `<span class="plan-chip">Holding ${esc(P.fmtDay(g.span.start))}</span>`}`;
    if (!g.isJob) return `<span class="plan-chip">Tell the client: ${esc(g.wait.text)}</span>`;
    if (g.held) return `<span class="plan-chip warn">${esc(P.holdLabel(g.main))}</span>`;
    if (!g.span) return '<span class="plan-chip warn">No dates yet</span>';
    if (g.slip) return '<span class="plan-chip bad">Client not told of the change</span>';
    if (g.main.promised_start) return '<span class="plan-chip ok">Client confirmed</span>';
    return '<span class="plan-chip warn">Confirm dates with client</span>';
  }
  const poChip = (g) => (g.po === 'received' ? '<span class="plan-chip ok">Gear received</span>' : g.po === 'ordered' ? '<span class="plan-chip">Gear ordered</span>' : Number(g.main.lead_weeks) > 0 ? `<span class="plan-chip ${g.orderBy && g.orderBy <= P.addDays(S.data.today, 7) ? 'bad' : ''}">Nothing ordered${g.orderBy ? `, order by ${esc(P.fmtDay(g.orderBy))}` : ''}</span>` : '');
  const askChip = (g) => (g.ask ? `<span class="plan-chip warn">Client asked for ${esc(P.fmtDay(g.ask.ask_date))}${g.ask.ask_time ? `, ${esc(String(g.ask.ask_time).slice(0, 5))}` : ''}</span>` : '');
  const flagsHtml = (g) => `${statusChip(g)}${g.isJob ? askChip(g) : ''}${g.isJob && g.span ? `${poChip(g)}${g.notBooked ? '<span class="plan-chip bad">Nobody booked</span>' : ''}` : ''}`;

  // One week of the crew load, spelled out: what each person adds, what is planned against it, and
  // what the likely quotes would add. The crew load row and its popup both read this.
  function weekSum(mon) {
    const { load, likelyLoad, ctx } = S.data;
    const days = P.workDaysIn(mon, P.addDays(mon, 6), ctx.holidays);
    const sum = (m) => days.reduce((n, d) => n + (m.get(d) || 0), 0);
    const round = (n) => Math.round(n * 10) / 10;
    const people = ctx.crew.map((p) => {
      const leave = days.filter((d) => P.onLeave(p.id, d, ctx)).length;
      const off = days.reduce((n, d) => n + ((ctx.off.get(`${p.id}|${d}`)) || 0), 0);
      return { ...p, leave, off: round(off), days: round(days.reduce((n, d) => n + P.personOn(p, d, ctx), 0)) };
    });
    const free = round(people.reduce((n, p) => n + p.days, 0));
    const planned = round(sum(load));
    const likely = round(sum(likelyLoad));
    const pct = free ? planned / free : planned ? 2 : 0;
    return { mon, workDays: days.length, people, free, planned, likely, pct, tone: pct > 1 ? 'bad' : pct >= 0.7 ? 'warn' : 'ok' };
  }
  const weekLoads = (from, count) => Array.from({ length: count }, (_, i) => weekSum(P.addDays(from, i * 7)));

  const LOAD_KEY = `<strong>Crew load:</strong>
    <span><i class="plan-sw load-ok"></i>room</span>
    <span><i class="plan-sw load-warn"></i>filling (70% or more)</span>
    <span><i class="plan-sw load-bad"></i>over full</span>
    <span><i class="plan-sw load-likely"></i>extra if the likely quotes go ahead</span>`;
  const LEGEND = `<div class="plan-key"><strong>Colours:</strong>
    <span><i class="plan-sw job"></i>Job, days planned</span>
    <span><i class="plan-sw booked"></i>People booked</span>
    <span><i class="plan-sw slip"></i>Moved, client not told</span>
    <span><i class="plan-sw var"></i>Variation</span>
    <span><i class="plan-sw likely"></i>Likely quote, holding a place</span>
    <span><i class="plan-sw quote"></i>Sent quote, if approved today</span>
    <span><i class="plan-sw order"></i>Order gear by</span>
    <span><i class="plan-sw today"></i>Today</span>
    <span><i class="plan-sw off"></i>Weekend or public holiday</span>
    <span class="plan-key-break"></span>${LOAD_KEY}
  </div>`;
  // a phone shows the plan as a list with no bars, so only the week load needs explaining
  const PHONE_LEGEND = `<div class="plan-key">${LOAD_KEY}</div>`;

  // the find box: job or quote number, job name or client
  const hit = (g) => matchesAllWords(`${ref(g.project)} ${g.project.name || ''} ${g.project.client_name || ''}`, S.q || '');
  // Typed words that match one job or quote outside the weeks on screen: the chart jumps to it. Only
  // when the words change, so Prev, Next and Today still move the chart while they are in the box.
  function jumpToMatch() {
    if (!String(S.q || '').trim()) return;
    const found = everything().filter(hit);
    if (found.length === 1) jumpTo(found[0]);
  }

  function render() {
    const d = S.data;
    if (S.onLabel) S.onLabel(`${P.fmtDay(S.start).replace(/^\S+ /, '')} to ${P.fmtDay(viewEnd()).replace(/^\S+ /, '')} ${viewEnd().slice(0, 4)}`, S.start);
    const searching = !!String(S.q || '').trim();
    const undated = d.jobs.filter((g) => !g.span && hit(g));
    const dated = d.jobs.filter((g) => g.span && hit(g));
    const held = d.held.filter(hit);
    const quotesShown = d.quotes.filter(hit);
    const found = dated.length + undated.length + held.length + quotesShown.length;
    const total = d.jobs.length + d.held.length;
    const nLikely = d.quotes.filter((g) => g.likely).length;
    const noTafe = S.canEdit ? d.ctx.crew.filter((p) => p.trainingDays > 0 && !p.tafeAhead) : [];
    const pill = (key, n, text, tone) => `<button type="button" class="plan-pill ${n && tone ? tone : ''}" data-pill="${key}">${n} ${text}</button>`;
    const head = `
      <div class="plan-top">
        <span class="plan-count"><strong>${total} job${total === 1 ? '' : 's'} to do</strong>${pill('dated', d.jobs.filter((g) => g.span).length, 'dated', '')}${pill('undated', d.jobs.filter((g) => !g.span).length, 'no dates', 'bad')}${pill('held', d.held.length, 'on hold', 'warn')}${pill('likely', nLikely, `likely quote${nLikely === 1 ? '' : 's'}`, 'likely')}</span>
        <input type="search" id="plan-search" placeholder="Find a job: number, name or client" value="${esc(S.q || '')}" />
        ${searching ? `<span class="plan-muted">${found} found${!found ? '. Only jobs with site work ahead (Quote approved to Job not complete) are on the plan: move a job back on the Job Pipeline to bring it here.' : ''}</span>` : ''}
        <span style="flex:1"></span>
        ${S.undo ? `<button type="button" class="secondary btn-sm" id="plan-undo" title="${esc(S.undo.label)}">Undo last change</button>` : ''}
        ${noTafe.map((p) => `<span class="plan-chip warn" title="The Overheads calculator has training days for this person, and no TAFE or training day is booked on the Schedule. Upload their TAFE sheet on their Team page.">${esc(p.name)}: ${p.trainingDays} training days, no TAFE day booked</span>`).join('')}
        ${d.ctx.crew.length ? '' : '<span class="plan-chip warn">Nobody is marked Billable on the Overheads page, so the load is not measured</span>'}
        ${S.role === 'admin' ? '<button type="button" class="secondary btn-sm" id="plan-settings">Plan settings</button>' : ''}
      </div>
      ${isPhone() ? PHONE_LEGEND : LEGEND}`;
    const item = (g, sub) => `
      <div class="plan-item" data-item="${esc(g.project.id)}">
        <div class="plan-item-text"><div class="plan-name"><strong>${esc(ref(g.project))}</strong> ${esc(g.project.name)}</div>
        <div class="plan-muted">${sub}</div></div>
        ${S.canEdit ? `<button type="button" class="secondary btn-sm" data-gap="${esc(g.project.id)}">First gap</button>` : ''}
      </div>`;
    const heldSub = (g) => `<span class="plan-chip warn">${esc(P.holdLabel(g.main))}</span> ${g.main.hold_check_on ? `Check back ${esc(P.fmtDay(g.main.hold_check_on))}` : 'Reminder every 2 weeks'}`;
    const side = undated.length || held.length ? `
      <div class="plan-side">
        ${undated.length ? `<div class="plan-sidecard" data-list="undated"><h4>No dates yet (${undated.length})</h4><p class="plan-muted">${S.canEdit ? (isPhone() ? 'Tap First gap to plan one.' : 'Drag one onto the chart, or tap First gap.') : ''}</p>${undated.map((g) => item(g, esc(`${daysText(g.main.onsite_days)} on site`))).join('')}</div>` : ''}
        ${held.length ? `<div class="plan-sidecard" data-list="held"><h4>On hold (${held.length})</h4><p class="plan-muted">Off the chart and out of the crew load until put back.</p>${held.map((g) => item(g, heldSub(g))).join('')}</div>` : ''}
      </div>` : '';
    const was = S.drawnFrom === S.start && S.el.querySelector('.plan-scroll');
    const scrolled = was && [was.scrollLeft, was.scrollTop]; // the same weeks drawn again stay where they were scrolled to
    S.drawnFrom = S.start;
    const nothing = !dated.length && !d.quotes.length && !undated.length && !held.length;
    S.el.innerHTML = `${head}<div class="plan-main">${isPhone() ? side + listHtml(dated, quotesShown) : chartHtml(dated, quotesShown, !!side) + side}</div>${nothing ? '<p class="subtitle" style="padding:16px;">Nothing on the plan yet. A job appears here when its quote is approved, and a quote when it is sent or marked likely.</p>' : ''}`;
    wire();
    const now = scrolled && S.el.querySelector('.plan-scroll');
    if (now) [now.scrollLeft, now.scrollTop] = scrolled;
    if (S.focus) {
      const row = S.el.querySelector(`[data-row="${S.focus}"], [data-item="${S.focus}"]`);
      if (row) { row.classList.add('focus'); row.scrollIntoView({ block: 'nearest' }); }
    }
  }

  // side: the No dates yet and On hold lists sit beside the chart
  function chartHtml(jobs, quotes, side) {
    const d = S.data;
    const width = Math.max(600, S.el.clientWidth - LABEL_W - (side ? SIDE_W + 10 : 0) - 4);
    const dayW = width / (WEEKS * 7);
    S.dayW = dayW;
    const x = (ymd) => P.daysBetween(S.start, ymd) * dayW;
    const inView = (a, b) => b >= S.start && a <= viewEnd();
    const weeks = weekLoads(S.start, WEEKS);
    const weekCells = weeks.map((w, i) => `<div class="plan-week" style="left:${i * 7 * dayW}px; width:${7 * dayW}px;"><span>${esc(P.fmtDay(w.mon).replace(/^\S+ /, ''))}</span></div>`).join('');
    const loadCells = weeks.map((w, i) => {
      // the striped part: how much of the week the likely quotes would take on top
      const stripe = w.likely && w.free ? Math.min(100, Math.round((w.likely / w.free) * 100)) : w.likely ? 100 : 0;
      return `<div class="plan-load ${w.tone}" data-week="${esc(w.mon)}" style="left:${i * 7 * dayW}px; width:${7 * dayW}px;" title="${w.planned} person days planned of ${w.free} the crew has${w.likely ? `, plus ${w.likely} if the likely quotes go ahead` : ''}. Tap to see how it is worked out.">${stripe ? `<i class="plan-load-likely" style="width:${stripe}%;"></i>` : ''}<span>${w.planned}/${w.free}${w.likely ? ` +${w.likely}` : ''}</span></div>`;
    }).join('');
    // weekends and public holidays shaded, today as a line
    let shade = '';
    for (let i = 0; i < WEEKS * 7; i += 1) {
      const day = P.addDays(S.start, i);
      if (!P.isWorkDay(day, d.ctx.holidays)) shade += `<div class="plan-off" style="left:${i * dayW}px; width:${dayW}px;"></div>`;
    }
    const todayLine = d.today >= S.start && d.today <= viewEnd() ? `<div class="plan-today" style="left:${x(d.today) + dayW / 2}px;"></div>` : '';
    const bar = (w, cls, label, g, grip) => {
      if (!w.start_date || !inView(w.start_date, w.end_date)) return '';
      const left = Math.max(0, x(w.start_date));
      const right = Math.min(width, x(w.end_date) + dayW);
      const ticks = (g.bookedDays || []).filter((day) => day >= w.start_date && day <= w.end_date && day >= S.start).map((day) => `<i class="plan-booked" style="left:${x(day) - left}px; width:${dayW}px;"></i>`).join('');
      const narrow = right - left < 90 ? ' narrow' : '';
      return `<div class="plan-bar ${cls}${narrow}" data-window="${esc(w.id)}" data-project="${esc(g.project.id)}" style="left:${left}px; width:${Math.max(dayW, right - left)}px;" title="${esc(label)}: ${esc(P.fmtRange(w.start_date, w.end_date))}, ${esc(daysText(w.onsite_days))} on site, crew of ${Number(w.crew_size)}">${ticks}<span>${esc(label)}</span>${grip ? '<b class="plan-grip"></b>' : ''}</div>`;
    };
    const rowHtml = (g) => {
      const p = g.project;
      const main = g.isJob || g.likely ? g.main : { ...g.main, start_date: g.span.start, end_date: g.span.end };
      const orderMark = g.isJob && g.orderBy && g.po === 'none' && g.orderBy >= S.start && g.orderBy <= viewEnd() ? `<div class="plan-order" style="left:${x(g.orderBy)}px;" title="Order gear by ${esc(P.fmtDay(g.orderBy))}"></div>` : '';
      const variations = g.variations.map((v) => bar(v, 'var', (v.cost_centres && v.cost_centres.name) || 'Variation', g, S.canEdit)).join('');
      const cls = g.isJob ? `job ${g.slip ? 'slip' : ''}` : g.likely ? 'likely' : 'quote';
      return `
        <div class="plan-row ${g.variations.length ? 'two' : ''}" data-row="${esc(p.id)}">
          <div class="plan-label" data-open="${esc(p.id)}">
            <div class="plan-name"><strong>${esc(ref(p))}</strong> ${esc(p.name)}</div>
            <div class="plan-flags">${flagsHtml(g)}</div>
          </div>
          <div class="plan-lane" style="width:${width}px;">
            ${orderMark}
            ${bar(main, cls, `${ref(p)} ${daysText(g.main.onsite_days)}`, g, S.canEdit && (g.isJob || g.likely))}
            ${variations ? `<div class="plan-sub">${variations}</div>` : ''}
          </div>
        </div>`;
    };
    const likely = quotes.filter((g) => g.likely);
    const sent = quotes.filter((g) => !g.likely);
    return `
      <div class="plan-scroll">
        <div class="plan-head">
          <div class="plan-label plan-muted">Week starting<br>Crew load (person days)</div>
          <div class="plan-lane" style="width:${width}px; height:44px;">${weekCells}${loadCells}</div>
        </div>
        <div class="plan-body" style="--plan-w:${width}px;">
          <div class="plan-backdrop" style="left:${LABEL_W}px; width:${width}px;">${shade}${todayLine}<div class="plan-drop" style="display:none;"></div></div>
          ${jobs.map(rowHtml).join('')}
          ${likely.length ? `<div class="plan-divider" data-div="likely">Likely quotes, each holding a place (striped on the crew load, not counted as booked work)</div>${likely.map(rowHtml).join('')}` : ''}
          ${sent.length ? `<div class="plan-divider">Quotes sent, shown where each would land if approved today (not counted in the load)</div>${sent.map(rowHtml).join('')}` : ''}
        </div>
      </div>`;
  }

  // A phone: the same plan as a list by week.
  function listHtml(jobs, quotes) {
    const weeks = weekLoads(mondayOf(S.start), WEEKS);
    const line = (g) => `
      <div class="plan-card" data-row="${esc(g.project.id)}" data-open="${esc(g.project.id)}">
        <div><strong>${esc(ref(g.project))}</strong> ${esc(g.project.name)}</div>
        <div class="plan-muted">${esc(P.fmtRange(g.span.start, g.span.end))}, ${esc(daysText(g.rows.reduce((sum, w) => sum + Number(w.onsite_days), 0)))} on site${g.variations.length ? `, ${g.variations.length} variation${g.variations.length === 1 ? '' : 's'}` : ''}</div>
        <div class="plan-flags">${flagsHtml(g)}</div>
      </div>`;
    // only the weeks with work in them (a job shows in the week it starts), so the list stays short
    const body = weeks.map((w) => {
      const end = P.addDays(w.mon, 6);
      const here = jobs.filter((g) => g.span.start <= end && g.span.start >= w.mon || (w === weeks[0] && g.span.start < w.mon && g.span.end >= w.mon));
      return here.length ? `<div class="plan-weekhead"><span>Week of ${esc(P.fmtDay(w.mon))}</span><span class="plan-chip ${w.tone}" data-week="${esc(w.mon)}">${w.planned}/${w.free} person days${w.likely ? ` +${w.likely} likely` : ''}</span></div>${here.map(line).join('')}` : '';
    }).join('') || '<p class="plan-muted">Nothing planned in these 12 weeks.</p>';
    const likely = quotes.filter((g) => g.likely);
    const sent = quotes.filter((g) => !g.likely);
    return `<div class="plan-list">${body}${likely.length ? `<div class="plan-weekhead" data-div="likely"><span>Likely quotes, holding a place</span></div>${likely.map(line).join('')}` : ''}${sent.length ? `<div class="plan-weekhead"><span>Quotes sent, if approved today</span></div>${sent.map(line).join('')}` : ''}</div>`;
  }

  // Any drag over the chart scrolls the weeks while it is held near their left or right edge. The labels
  // cover the left of the scroller, so the weeks start after them.
  function weekScroller(onScrolled) {
    // not here yet, or no signal: the drag works, it only does not scroll
    if (typeof edgeScroller !== 'function') return { at() {}, stop() {}, left: () => 0 };
    const scroll = S.el.querySelector('.plan-scroll');
    const view = () => ({ left: scroll.getBoundingClientRect().left + scroll.clientLeft + LABEL_W });
    const edge = edgeScroller([scroll], onScrolled, { across: true, view, within: S.el.querySelector('.plan-backdrop') });
    return { ...edge, left: () => scroll.scrollLeft };
  }

  // ---------- drag a bar to move it, drag its right edge to stretch it ----------
  function wireDrag(barEl) {
    const g = find(barEl.dataset.project);
    const w = g && g.rows.find((r) => r.id === barEl.dataset.window);
    if (!w) return;
    let startX = 0, lastX = 0, mode = null, moved = 0, edge = null;
    const leftPx = parseFloat(barEl.style.left), widthPx = parseFloat(barEl.style.width);
    // a bar cannot be dragged or stretched off the 12 weeks, so it cannot be lost
    const days = WEEKS * 7, first = Math.round(leftPx / S.dayW), long = Math.round(widthPx / S.dayW);
    // the days it has moved: how far the pointer went, and how far the weeks scrolled under it
    const draw = () => {
      moved = Math.round((lastX + edge.left() - startX) / S.dayW);
      if (mode === 'move') { moved = Math.max(-first, Math.min(days - 1 - first, moved)); barEl.style.left = `${leftPx + moved * S.dayW}px`; }
      else { moved = Math.min(days - first - long, moved); barEl.style.width = `${Math.max(S.dayW, widthPx + moved * S.dayW)}px`; }
    };
    const onMove = (e) => { lastX = e.clientX; draw(); edge.at(e.clientX, e.clientY); };
    const onUp = async () => {
      edge.stop();
      barEl.removeEventListener('pointermove', onMove);
      barEl.removeEventListener('pointerup', onUp);
      barEl.removeEventListener('pointercancel', onUp);
      if (!moved) { PlanPanels.openDetail(g.project.id); return; }
      const { holidays } = S.data.ctx;
      const ok = await act(g, async () => {
        if (mode === 'move') {
          const start = P.nextWorkDay(P.addDays(w.start_date, moved), holidays);
          const end = P.keepLength(w, start, holidays);
          if (w.cost_centre_id) {
            await saveWindow(w.id, { start_date: start, end_date: end });
            return `${ref(g.project)} variation moved to ${P.fmtDay(start)}`;
          }
          await placeWindows(g, start, end);
          return moveLabel(g, w.start_date, start, end);
        }
        const end = P.addDays(w.end_date, moved) < w.start_date ? w.start_date : P.addDays(w.end_date, moved);
        const patch = { end_date: end };
        // a window squeezed below its on-site days: the days come down to what fits
        const fits = P.workDaysIn(w.start_date, end, holidays).length;
        if (fits && fits < Number(w.onsite_days)) { patch.onsite_days = fits; patch.onsite_days_typed = true; }
        await saveWindow(w.id, patch);
        return `${ref(g.project)} now finishes ${P.fmtDay(end)}`;
      });
      const now = ok && find(g.project.id);
      if (now && now.slip) PlanPanels.openDetail(g.project.id); // the client was told other dates: tell them now
    };
    barEl.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary) return;
      e.preventDefault();
      edge = weekScroller(draw);
      lastX = e.clientX; startX = lastX + edge.left(); moved = 0;
      edge.at(e.clientX, e.clientY);
      mode = e.target.classList.contains('plan-grip') ? 'stretch' : 'move';
      barEl.setPointerCapture(e.pointerId);
      barEl.addEventListener('pointermove', onMove);
      barEl.addEventListener('pointerup', onUp);
      barEl.addEventListener('pointercancel', onUp);
    });
  }

  // ---------- drag something from outside the chart onto a week ----------
  // The day under the pointer, or null when it is not over the chart's weeks.
  function dayAt(clientX, clientY) {
    const back = S.el && S.el.querySelector('.plan-backdrop');
    const scroll = S.el && S.el.querySelector('.plan-scroll');
    if (!back || !scroll || !S.dayW) return null;
    const r = back.getBoundingClientRect(), v = scroll.getBoundingClientRect();
    if (clientX < Math.max(r.left, v.left + LABEL_W) || clientX > Math.min(r.right, v.right) || clientY < v.top || clientY > v.bottom) return null;
    return P.addDays(S.start, Math.max(0, Math.min(WEEKS * 7 - 1, Math.floor((clientX - r.left) / S.dayW))));
  }
  function showDrop(ymd, days) {
    const drop = S.el.querySelector('.plan-drop');
    if (!drop) return;
    if (!ymd) { drop.style.display = 'none'; return; }
    const { holidays } = S.data.ctx;
    const start = P.nextWorkDay(ymd, holidays);
    const end = P.endAfterWorkDays(start, days || 1, holidays);
    drop.style.cssText = `left:${P.daysBetween(S.start, start) * S.dayW}px; width:${(P.daysBetween(start, end) + 1) * S.dayW}px;`;
    drop.textContent = P.fmtDay(start);
  }

  // Makes el (or the tiles inside it) something a mouse can drag onto the chart. info(pointerdown event)
  // gives { projectId, label, days, project } or null for something that cannot go on the plan
  // (project: the row itself, for a job or quote the plan has not drawn). A drag that ends off the
  // chart does nothing; a plain click is left alone.
  function dragFrom(el, info) {
    el.addEventListener('dragstart', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (e.button || e.pointerType !== 'mouse' || !S.canEdit || !S.data || e.target.closest('select, button, input')) return;
      const sx = e.clientX, sy = e.clientY;
      let ghost = null, it = null, edge = null, x = sx, y = sy;
      const aim = () => showDrop(dayAt(x, y), it.days);
      const move = (ev) => {
        x = ev.clientX; y = ev.clientY;
        if (!ghost) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          it = info(e);
          if (!it) { end(); return; }
          ghost = document.createElement('div');
          ghost.className = 'plan-ghost';
          ghost.textContent = it.label;
          document.body.appendChild(ghost);
          document.body.classList.add('plan-dragging');
          edge = weekScroller(aim);
        }
        ghost.style.left = `${ev.clientX + 10}px`;
        ghost.style.top = `${ev.clientY + 10}px`;
        aim();
        // only while it is over the weeks: the lists it comes from are beside and above them
        if (dayAt(x, y)) edge.at(x, y); else edge.stop();
      };
      const end = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
      };
      const up = (ev) => {
        end();
        if (!ghost) return;
        edge.stop();
        ghost.remove();
        document.body.classList.remove('plan-dragging');
        showDrop(null);
        // the click that follows a drag must not open the link or the job under the pointer
        const stop = (c) => { c.preventDefault(); c.stopPropagation(); };
        window.addEventListener('click', stop, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 80);
        const day = ev.type === 'pointerup' ? dayAt(ev.clientX, ev.clientY) : null;
        if (day) placeAt(it.projectId, day, it.project);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    });
  }

  function wire() {
    S.el.querySelectorAll('[data-open]').forEach((n) => n.addEventListener('click', () => PlanPanels.openDetail(n.dataset.open)));
    S.el.querySelectorAll('.plan-bar').forEach((n) => {
      const g = find(n.dataset.project);
      if (S.canEdit && g && (g.isJob || g.likely)) wireDrag(n); else n.addEventListener('click', () => PlanPanels.openDetail(n.dataset.project));
    });
    S.el.querySelectorAll('[data-item]').forEach((n) => {
      const g = find(n.dataset.item);
      n.addEventListener('click', (e) => { if (!e.target.closest('button')) PlanPanels.openDetail(g.project.id); });
      dragFrom(n, () => ({ projectId: g.project.id, label: `${ref(g.project)} ${g.project.name || ''}`, days: g.main.onsite_days }));
    });
    S.el.querySelectorAll('[data-gap]').forEach((n) => n.addEventListener('click', async () => {
      n.disabled = true;
      await placeInFirstGap(find(n.dataset.gap));
    }));
    S.el.querySelectorAll('[data-week]').forEach((n) => n.addEventListener('click', () => PlanPanels.openCrew(n.dataset.week)));
    S.el.querySelectorAll('[data-pill]').forEach((n) => n.addEventListener('click', () => {
      const key = n.dataset.pill;
      if (key === 'dated') { S.q = ''; render(); return; }
      const target = S.el.querySelector(key === 'likely' ? '[data-div="likely"]' : `[data-list="${key}"]`);
      if (!target) return;
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      target.classList.add('flash');
      setTimeout(() => target.classList.remove('flash'), 1200);
    }));
    const search = S.el.querySelector('#plan-search');
    if (search) {
      if (S.searchFocus) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); }
      let t = null;
      search.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { S.q = search.value; S.searchFocus = true; jumpToMatch(); render(); }, 200); });
      search.addEventListener('blur', () => { S.searchFocus = false; });
      // Enter on a single match opens it
      search.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const one = S.el.querySelectorAll('[data-row], [data-item]');
        if (one.length === 1) PlanPanels.openDetail(one[0].dataset.row || one[0].dataset.item);
      });
    }
    const settingsBtn = S.el.querySelector('#plan-settings');
    if (settingsBtn) settingsBtn.addEventListener('click', () => PlanPanels.openSettings());
    const undoBtn = S.el.querySelector('#plan-undo');
    if (undoBtn) undoBtn.addEventListener('click', undo);
  }

  // ---------- the page's handle ----------
  // Reads the plan again and draws it once. before(): set where the chart looks (S.start, S.focus)
  // from the fresh data, before the draw. full: also read the settings, holidays and crew again.
  async function refresh(before, { full = false } = {}) {
    try {
      if (full) S.fixed = null;
      await load();
      if (before) before();
      render();
      if (S.onChange) S.onChange();
    } catch (err) { S.el.innerHTML = `<div class="error-box">${esc(friendlyError(err))}</div>`; }
  }

  // opts: el, canEdit, role, myId, focus (a job or quote id to open on), onLabel(text, startYmd),
  // onChange() after every load (the Pipeline redraws its tiles' plan chips)
  async function show(opts) {
    Object.assign(S, opts, { fixed: null });
    if (!S.start) S.start = mondayOf(today());
    S.el.innerHTML = '<p class="subtitle" style="padding:16px;">Loading the plan...</p>';
    // the popups are only needed when one opens, and the scrolling for a drag, so they load beside the data
    await Promise.all([loadJsOnce('/js/motion.js?v=5', () => typeof edgeScroller === 'function'), loadJsOnce('/js/plan-panels.js?v=2', () => typeof PlanPanels !== 'undefined'), refresh(() => jumpTo(S.focus && find(S.focus)))]);
    const g = S.focus && find(S.focus);
    if (g && g.isJob) PlanPanels.openDetail(S.focus);
  }
  const shift = (weeks) => { S.start = P.addDays(S.start, weeks * 7); S.focus = null; if (S.data) render(); };
  const goTo = (ymd) => { S.start = mondayOf(ymd); S.focus = null; if (S.data) render(); };
  // draw again at the size the plan has now (the Pipeline's plan was folded away)
  const redraw = () => { if (S.data) render(); };

  let resizeTimer = null;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (S.el && S.data && S.el.offsetParent) render(); }, 200); });

  // what js/plan-panels.js builds its popups from
  const core = { S, ref, daysText, find, saveWindow, ensureWindow, firstGapFor, waitFor, placeInFirstGap, act, refresh, weekSum, poChip, moveLabel };
  return { show, shift, goTo, redraw, refresh, addToPlan, showJob, dragFrom, stateOf, core };
})();
