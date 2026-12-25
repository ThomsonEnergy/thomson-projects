// The Clock in box on My Day (item 197). Booked today: the bookings as a list, the first one with no time
// on it today already picked (all have time: the last one worked), its stages under it, "Clock in to J5014".
// Something else, or a day with nothing booked: search, recent jobs, + New job, and Quoting, Admin,
// Maintenance, TAFE and Training, none picked for anyone. Picking never clocks in by itself. Tapping what
// is picked lets it go again.
//   myDayClock({ el, msg, userId, saved, booked })   draws in el and gives back:
//     show()             reads today's bookings and time, and draws: when nobody is clocked in, and when
//                        the person comes back to the page. What they picked themselves stays picked
//     want(id, no, label)   before show(): a job to have picked (the ?clockin_project= link from the Schedule and a job)
//   saved(): a clock-in was saved, or one was already open. booked(rows): what is booked, for the job
//   briefs. msg: where errors and "TAFE day logged" go.
// Who calls it: my-day.html. Reads schedule_assignments, time_entries, projects and the job's stages.
// Writes time_entries: the clock-in here, a TAFE day through createTafeDay (js/tafe-day.js).
// Needs supabase-client.js. The look is in my-day.html.
function myDayClock({ el, msg, userId, saved, booked }) {
  const RECENT = 4; // recent jobs on screen before "More recent jobs"
  let rows = [], worked = [], day = ''; // day: the Sydney day the rows are for, '' until they are read
  let row = null, other = null; // row: a booking's key or 'else'. other: what is picked under Something else
  let kept = null; // the job last picked there: it stays on screen when it is let go, a new or searched one is not in recent
  let touched = false, busy = false, wanted = null;
  let recent = null, allRecent = false, found = null; // found: search results, null while nothing is typed
  let stages = [], chosen = [], stagesOf = null, stagesReady = Promise.resolve();

  el.innerHTML = `
    <div data-booked></div>
    <div data-else hidden>
      <label for="clock-job-search">Which job?</label>
      <input id="clock-job-search" placeholder="Job number, name, client, address..." autocomplete="off" />
      <div data-jobs></div>
      <button type="button" class="secondary" id="new-quick-job-btn">+ New job (no quote)</button>
      <label>Or, not on a job</label>
      <div class="mc-chips" data-cats role="radiogroup" aria-label="What this time is for"></div>
    </div>
    <div data-tafe hidden>
      <p class="subtitle">TAFE is a fixed 8 hour day (7:00am to 3:30pm, 30 minute unpaid break) - no clocking in and out.</p>
      <label for="clock-tafe-date">Which day?</label>
      <input type="date" id="clock-tafe-date" />
    </div>
    <div data-stages hidden>
      <label>Which stage(s) are you working on?</label>
      <div class="mc-chips" data-chips></div>
      <p class="subtitle" data-hint></p>
    </div>
    <button type="button" id="clock-in-btn"><span></span></button>`;
  const $ = (sel) => el.querySelector(sel);
  const search = $('#clock-job-search'), tafeDate = $('#clock-tafe-date'), btn = $('#clock-in-btn');
  tafeDate.value = sydneyDateKey(new Date());
  const say = (html) => { msg.innerHTML = html; };
  const error = (text) => say(`<div class="error-box">${escapeHtml(text)}</div>`);

  // ---------- what is booked ----------
  const timeText = (t) => new Date(`2000-01-01T${t}`).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
  // A booking with no job picks its own kind. A meeting, and the kinds that are not a kind of time, are Admin.
  const kindOf = (b) => (NONJOB_TIME_CATEGORIES.some((c) => c.value === b.block_type) ? b.block_type : 'admin');
  const KIND_WORDS = { job: 'General / Office', site_visit: 'Site visit', site_inspection: 'Inspection' };
  function rowsOf(bookings) {
    const out = [];
    bookings.forEach((b) => {
      const times = `${timeText(b.start_time)} to ${timeText(b.end_time)}`;
      const same = b.project_id && out.find((r) => r.projectId === b.project_id);
      if (same) { same.times += `, ${times}`; return; } // booked twice in the day: one line
      const note = String(b.note || '').trim();
      out.push(b.project_id
        ? { key: b.id, projectId: b.project_id, no: b.projects ? projectNumberOnly(b.projects) : '', label: projectRef(b.projects) || 'Job', times }
        : { key: b.id, category: kindOf(b), label: (KIND_WORDS[b.block_type] || timeCategoryLabel(b.block_type)) + (note ? `: ${note}` : ''), times });
    });
    return out;
  }
  const isOn = (r, e) => (r.projectId ? e.project_id === r.projectId : !e.project_id && e.time_category === r.category);
  // The first job with no time on it; a booking with no job is only picked by itself on a day without jobs
  function pickFirst() {
    const jobs = rows.filter((r) => r.projectId);
    const fresh = (jobs.length ? jobs : rows).find((r) => !worked.some((e) => isOn(r, e)));
    const last = worked.map((e) => rows.find((r) => isOn(r, e))).filter(Boolean).pop();
    row = rows.length ? (fresh || last).key : 'else';
    other = null;
  }

  async function show() {
    const today = sydneyDateKey(new Date());
    const [{ data, error: failed }, { data: time }] = await Promise.all([
      supabaseClient.from('schedule_assignments').select('id, project_id, start_time, end_time, block_type, note, projects(name, job_number, quote_number)')
        .eq('staff_id', userId).eq('assignment_date', today).neq('block_type', SCHEDULE_AWAY).order('start_time'), // grey "Not available" time is never clocked into (item 145)
      supabaseClient.from('time_entries').select('project_id, time_category, clock_in').eq('staff_id', userId)
        .gte('clock_in', sydneyMidnightUtc(today).toISOString()).order('clock_in'),
    ]);
    if (busy) return;
    if (failed && today === day) return; // what is on screen stays
    rows = rowsOf(data || []);
    worked = time || [];
    if (today !== day) tafeDate.value = today;
    const gone = row !== 'else' && !rows.some((r) => r.key === row);
    if (!touched || (day && today !== day) || gone) { touched = false; pickFirst(); }
    day = failed ? '' : today;
    if (wanted) useWanted();
    booked(rows);
    draw();
  }
  function useWanted() {
    const r = rows.find((x) => x.projectId === wanted.id);
    touched = true;
    if (r) row = r.key; else { row = 'else'; other = kept = { projectId: wanted.id, no: wanted.no, label: wanted.label }; }
    wanted = null;
  }

  // ---------- what is picked ----------
  const choice = () => (row === 'else' ? other : rows.find((r) => r.key === row)) || null;
  function pick(change) {
    if (busy) return;
    change();
    touched = true;
    say('');
    draw();
  }
  function pickOther(o) {
    pick(() => { row = 'else'; other = o; if (o.projectId) kept = o; search.value = ''; found = null; });
  }

  // The stages of the picked job, and any variation with work still to do (loadClockableCostCentres)
  function readStages(projectId) {
    if (projectId === stagesOf) return;
    stagesOf = projectId;
    stages = []; chosen = [];
    stagesReady = projectId ? loadClockableCostCentres(projectId).then((list) => {
      if (stagesOf !== projectId) return; // another job has been picked since
      stages = list;
      chosen = list.length === 1 ? [list[0].id] : [];
      drawStages();
    }) : Promise.resolve();
    stagesReady.catch(() => { if (stagesOf === projectId) stagesOf = null; });
  }

  // ---------- drawing ----------
  const line = (attrs, on, title, small) => `<button type="button" role="radio" aria-checked="${on}" class="mc-row${on ? ' on' : ''}" ${attrs}><i></i><span><b>${escapeHtml(title)}</b>${small ? `<small>${escapeHtml(small)}</small>` : ''}</span></button>`;
  function draw() {
    const c = choice(), isElse = row === 'else';
    $('[data-booked]').innerHTML = rows.length ? `<p class="subtitle">You're booked today</p>
      <div role="radiogroup" aria-label="What you are booked on today">${rows.map((r) => line(`data-row="${r.key}"`, row === r.key, r.label, r.times)).join('')}
      ${line('data-row="else"', isElse, 'Something else', 'Another job, quoting, admin, TAFE or training')}</div>` : (day ? '' : '<p class="subtitle">Could not check what you are booked on today.</p>');
    $('[data-else]').hidden = !isElse;
    if (isElse) {
      $('[data-cats]').innerHTML = NONJOB_TIME_CATEGORIES.map((k) => `<button type="button" role="radio" class="cc-chip${other && other.category === k.value ? ' selected' : ''}" aria-checked="${!!other && other.category === k.value}" data-cat="${k.value}">${escapeHtml(k.label)}</button>`).join('');
      drawJobs();
      if (!recent) fetchRecent();
    }
    $('[data-tafe]').hidden = !(c && c.category === 'tafe');
    readStages((c && c.projectId) || null);
    drawStages();
    btn.disabled = busy || !c;
    btn.firstElementChild.textContent = !c ? 'Pick a job, or what this time is for'
      : c.category === 'tafe' ? 'Log TAFE day (8 hours)'
        : c.category ? `Clock in: ${timeCategoryLabel(c.category)}`
          : `Clock in${c.no && c.no !== '-' ? ` to ${c.no}` : ''}`;
  }
  function drawJobs() {
    const on = other && other.projectId;
    const jobLine = (p) => line(`data-job="${p.id}"`, p.id === on, p.label, p.client);
    let html;
    if (found) html = found.length ? found.map(jobLine).join('') : '<p class="subtitle">No matches.</p>';
    else {
      const all = (recent || []).filter((p) => !rows.some((r) => r.projectId === p.id));
      const some = all.slice(0, allRecent ? all.length : RECENT);
      html = `${kept && !some.some((p) => p.id === kept.projectId) ? jobLine({ id: kept.projectId, label: kept.label }) : ''}
        ${some.length ? `<p class="subtitle">Recent jobs</p>${some.map(jobLine).join('')}` : ''}
        ${all.length > some.length ? '<button type="button" class="mc-more" data-more>More recent jobs</button>' : ''}`;
    }
    $('[data-jobs]').innerHTML = html;
  }
  function drawStages() {
    $('[data-stages]').hidden = !stages.length;
    $('[data-chips]').innerHTML = stages.map((s) => `<button type="button" class="cc-chip${chosen.includes(s.id) ? ' selected' : ''}" aria-pressed="${chosen.includes(s.id)}" data-stage="${s.id}"><span class="cc-chip-num">${s.number}</span> ${escapeHtml(s.name)}</button>`).join('');
    $('[data-hint]').textContent = chosen.length > 1 ? `Time will be split across these ${chosen.length} stages when you clock out.` : '';
  }

  // ---------- finding a job ----------
  const asJob = (p) => ({ id: p.id, no: projectNumberOnly(p), label: projectRef(p), client: p.client_name || '' });
  // The jobs this person clocked into last, newest first: it is almost always one of these
  async function fetchRecent() {
    recent = [];
    const { data, error: failed } = await supabaseClient.from('time_entries')
      .select('project_id, clock_in, projects(id, name, job_number, quote_number, client_name)')
      .eq('staff_id', userId).not('project_id', 'is', null).order('clock_in', { ascending: false }).limit(50);
    const seen = new Map();
    (data || []).forEach((e) => { if (e.projects && !seen.has(e.project_id)) seen.set(e.project_id, asJob(e.projects)); });
    recent = failed ? null : [...seen.values()].slice(0, 8);
    drawJobs();
  }
  let typing = null, asked = 0;
  search.addEventListener('input', () => {
    clearTimeout(typing);
    const q = search.value.trim(), mine = ++asked;
    if (other) pick(() => { other = null; });
    if (q.length < 2) { found = null; drawJobs(); return; }
    typing = setTimeout(async () => {
      const list = await searchProjects(q);
      if (mine === asked) { found = list.map(asJob); drawJobs(); }
    }, 250);
  });

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { row: key, job, cat, stage } = b.dataset;
    if (key) pick(() => { row = row === key ? null : key; });
    else if (job) {
      const p = [...(found || []), ...(recent || [])].find((x) => x.id === job);
      asked += 1;
      if (other && other.projectId === job) pick(() => { other = null; });
      else if (p) pickOther({ projectId: p.id, no: p.no, label: p.label });
      else if (kept && kept.projectId === job) pickOther(kept);
    } else if (cat && other && other.category === cat) pick(() => { other = null; });
    else if (cat) pickOther({ category: cat });
    else if (stage && !busy) { chosen = chosen.includes(stage) ? chosen.filter((x) => x !== stage) : [...chosen, stage]; drawStages(); }
    else if ('more' in b.dataset) { allRecent = true; drawJobs(); }
    else if (b.id === 'new-quick-job-btn') openQuickJobPanel((p) => pickOther({ projectId: p.id, no: projectNumberOnly(p), label: projectRef(p) }));
    else if (b === btn) clockIn();
    // drawn again: the keyboard stays on what was picked
    const [name, value] = Object.entries(b.dataset)[0] || [];
    const now = value && !b.isConnected && el.querySelector(`[data-${name}="${value}"]`);
    if (now) now.focus({ preventScroll: true });
  });

  // ---------- clocking in ----------
  async function clockIn() {
    const c = choice();
    if (!c || busy) return; // double tap guard
    const at = roundToQuarterHour(new Date()).toISOString();
    say('');
    busy = true;
    btn.disabled = true;
    btn.classList.add('mc-busy');
    let done = false;
    try {
      done = await (c.category === 'tafe' ? logTafe() : save(c, at));
    } catch (err) { error(friendlyError(err)); }
    busy = false;
    btn.disabled = false;
    btn.classList.remove('mc-busy');
    if (!done) return;
    if (done === 'in') { touched = false; kept = null; recent = null; stagesOf = null; stages = []; chosen = []; } // next time the box picks again, stage too
    await saved();
  }
  async function logTafe() {
    if (!tafeDate.value) { error('Pick a day.'); return false; }
    if (await createTafeDay(userId, tafeDate.value)) say(`<div class="success-box">TAFE day logged for ${new Date(tafeDate.value + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' })} (8 hours).</div>`);
    return false; // not a clock-in: the box stays as it is
  }
  async function save(c, at) {
    await stagesReady;
    if (c.projectId && !stages.length) { stagesOf = null; readStages(c.projectId); await stagesReady; } // none were read: no signal then?
    if (stages.length && !chosen.length) { error("Pick at least one stage you're working on."); return false; }
    const entry = { staff_id: userId, project_id: c.projectId || null, time_category: c.projectId ? 'job' : c.category, clock_in: at };
    // office / training time never carries a job stage
    if (chosen.length === 1) entry.cost_centre_id = chosen[0];
    else if (chosen.length > 1) entry.selected_cost_centre_ids = chosen;
    // Never two open clock-ins (another tab, Home, a job page): the page then shows the one that is open.
    const { data: already, error: openErr } = await supabaseClient.from('time_entries').select('id').eq('staff_id', userId).is('clock_out', null).limit(1);
    if (openErr || already.length) { error(openErr ? friendlyError(openErr) : 'You are already clocked in. Clock out (or switch job) first.'); return 'open'; }
    const { error: failed } = await supabaseClient.from('time_entries').insert(entry);
    if (!failed) return 'in';
    error(failed.code === '23505' ? 'You are already clocked in.' : friendlyError(failed));
    return 'open';
  }

  btn.addEventListener('pointerenter', () => loadJsOnce('/js/motion.js?v=5', () => typeof magnet === 'function').then(() => magnet(btn)).catch(() => {}), { once: true });
  return {
    show,
    want(id, no, label) { wanted = { id, no, label }; },
  };
}
