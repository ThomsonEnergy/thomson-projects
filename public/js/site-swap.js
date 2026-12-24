// Several jobs for one client at one address (backlog item 219, spec A57). "Same site" is worked out in the
// database (jobs_at_this_site). This file holds:
//   siteSwap.mount(box, entry, onChanged)   Other jobs at this site, under Packing, Travelling, On site, each
//     with Hold to swap: a one second hold ends this job and starts that one at the same quarter hour
//     (swap_open_shift, both or neither). Only a stage is asked, and only when there is more than one.
//     onChanged({ swappedTo }) runs after a swap has saved. Draws nothing when there are no other jobs.
//   siteSwap.links(box, projectId)   the same list as plain links, for a job nobody here is clocked in to
//   siteSwap.jobsAt(projectId)       the list: [{ id, job_number, name, on_now, my_minutes, mine_open }]
//   siteSwap.holdToSwap(btn, label, opts)   makes any button (the job page's Switch) that same hold
//   siteSwap.clockOut(opts)          the clock-out part, or null when there is no other job at the site:
//     which jobs were swapped away from and still have their questions to come, and "Did you also work on
//     these here today?" with the sliders for a swap nobody made (share_shift_at_site)
// Who calls it: renderClockActivityButtons (js/clock-activity.js: Home, My Day, the job page),
// js/job-quick-bar.js and openClockOutModal (js/supabase-client.js). Needs supabase-client.js, and
// js/hold-confirm.js and js/split-sliders.js, which it fetches. Writes time_entries (the two functions, and
// the overnight answer of a job swapped away from).
(function () {
  if (window.siteSwap) return;
  const SAID = 'teops-site-swap-said';   // what the card says after a swap, kept for the page it moves to
  const ASKED = 'teops-clock-out-asked'; // { day, jobs: { job id: end of the last time asked about } }
  const ms = (iso) => new Date(iso).getTime();
  const hm = (minutes) => `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  const ref = (job) => (job && job.job_number ? `J${job.job_number}` : 'the same job');
  const errorBox = (text) => `<div class="error-box">${escapeHtml(text)}</div>`;

  document.head.insertAdjacentHTML('beforeend', `<style>
    .ss-said { margin: 8px 0; text-align: left; }
    .ss-head { margin: 12px 0 0; padding-top: 10px; border-top: 1px solid var(--border); font-size: 14px; text-align: left; }
    .ss-links .ss-head { margin: 0; padding: 0; border: 0; }
    .ss-list { max-height: 252px; overflow-y: auto; text-align: left; }
    .ss-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 62px; box-sizing: border-box; padding: 7px 0; border-bottom: 1px solid var(--border); }
    .ss-row:last-child { border-bottom: 0; }
    .ss-row > div { min-width: 0; }
    .ss-row a { font-weight: 700; font-size: 15px; }
    .ss-row small { display: block; font-size: 12px; line-height: 1.4; color: var(--muted); overflow-wrap: anywhere; }
    .ss-row button { flex: none; width: auto; margin: 0; min-height: 44px; padding: 6px 12px; font-size: 13px; }
    .ss-hold.hold-confirm::before { background: var(--green); opacity: 0.45; }
    .ss-hold.holding { border-color: var(--green); }
    .ss-label { position: relative; display: grid; }
    .ss-label > * { grid-area: 1 / 1; }
    .ss-label > :last-child, .holding .ss-label > :first-child { visibility: hidden; }
    .holding .ss-label > :last-child { visibility: visible; }
    #jqb-clock .ss-label { white-space: normal; text-align: center; line-height: 1.15; }
    @media (min-width: 901px) { /* Home on a laptop: across the top bar, not down it */
      #home-clock .ss-list { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0 20px; max-height: 150px; }
      #home-clock .ss-row { min-height: 50px; padding: 3px 0; border: 0; }
      #home-clock .ss-row small { max-width: 200px; }
      #home-clock .ss-head { margin-top: 8px; padding-top: 6px; text-align: right; }
    }
    .ss-stages button { display: block; width: 100%; min-height: 48px; margin: 0 0 8px; text-align: left; }
  </style>`);

  async function jobsAt(projectId) {
    const { data, error } = await supabaseClient.rpc('jobs_at_this_site', { p_project_id: projectId });
    if (error) throw error;
    return data || [];
  }

  // "Meter hook up. Sam is on it. 3h 0m today"
  function details(job) {
    const names = job.on_now.map((n) => n.split(' ')[0]);
    const last = names.pop();
    return [job.name, job.mine_open ? 'You are on it' : '', last ? (names.length ? `${names.join(', ')} and ${last} are on it` : `${last} is on it`) : '',
      job.my_minutes ? `${hm(job.my_minutes)} today` : ''].filter(Boolean).map(escapeHtml).join('. ');
  }
  const listHtml = (jobs, button = () => '') => `
    <h3 class="ss-head">Other jobs at this site</h3>
    <div class="ss-list">${jobs.map((j) => `<div class="ss-row"><div><a class="link-quiet" href="/project.html?id=${j.id}">J${j.job_number}</a><small>${details(j)}</small></div>${button(j)}</div>`).join('')}</div>`;

  async function links(box, projectId) {
    const jobs = await jobsAt(projectId);
    if (jobs.length) box.innerHTML = `<div class="card ss-links">${listHtml(jobs)}</div>`;
  }

  async function mount(box, entry, onChanged) {
    let said = null;
    try { said = JSON.parse(sessionStorage.getItem(SAID)); } catch (err) { /* private mode */ }
    const top = said && said.jobId === entry.project_id && Date.now() - said.at < 600000 ? `<div class="success-box ss-said" role="status">${escapeHtml(said.text)}</div>` : '';
    box.innerHTML = top;
    const jobs = await jobsAt(entry.project_id);
    if (!jobs.length || !box.isConnected) return;
    await loadHold();
    box.innerHTML = `${top}${listHtml(jobs, (j) => `<button type="button" class="secondary" data-job="${j.id}"></button>`)}<div class="ss-msg"></div>`;
    const say = (html) => { box.querySelector('.ss-msg').innerHTML = html; };
    box.querySelectorAll('[data-job]').forEach((btn) => holdToSwap(btn, btn, { entry, job: jobs.find((j) => j.id === btn.dataset.job), onChanged, say }));
  }

  // As loadClockableCostCentres, which gives an empty list when the read fails: that must not pass for a job with no stages
  async function stagesOf(projectId) {
    const stages = await loadClockableCostCentres(projectId);
    if (stages.length) return stages;
    const { data, error } = await supabaseClient.from('cost_centres').select('id').eq('project_id', projectId).is('variation_entry_id', null).limit(1);
    if (error) throw error;
    if (data.length) throw new Error('The stages did not load. Try again.');
    return [];
  }

  const loadHold = () => loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function');

  // `label` is the element in the button that holds its words. say(html) shows what went wrong.
  function holdToSwap(btn, label, { entry, job, onChanged, say }) {
    const words = (html) => { label.innerHTML = html; };
    const ready = '<span class="ss-label"><span>Hold to swap</span><span>Keep holding</span></span>';
    words(ready);
    btn.classList.add('ss-hold');
    btn.title = `Hold for one second to swap to ${ref(job)}`;
    let heldAt = 0;
    holdToConfirm(btn, async () => {
      if (!btn.isConnected) return; // redrawn under the finger, so letting go was never heard
      heldAt = Date.now();
      btn.disabled = true;
      words('Swapping...');
      say('');
      let problem;
      try { problem = await swap(entry, job); } catch (err) { problem = errorBox(`Not swapped, you are still on ${ref(entry.projects)}. ${friendlyError(err)}`); }
      if (problem === undefined) { await onChanged({ swappedTo: job.id }); return; }
      btn.disabled = false;
      words(ready);
      say(problem);
    }, 1000);
    btn.addEventListener('click', () => { if (Date.now() - heldAt > 1500) showToast('Hold for one second'); });
  }

  // Nothing back: swapped. Else the words to show ('' when it was cancelled), and the clock is as it was.
  async function swap(entry, job) {
    const at = roundToQuarterHour(new Date()).toISOString();
    const dayAgo = new Date(Date.now() - 86400000).toISOString();
    const [stages, leftStages, { data: mine, error }] = await Promise.all([
      stagesOf(job.id),
      stagesOf(entry.project_id),
      supabaseClient.from('time_entries').select('id, created_at, cost_centre_id, selected_cost_centre_ids').eq('staff_id', entry.staff_id).eq('project_id', entry.project_id)
        .is('sm8_activity_uuid', null).is('xero_pushed_at', null).or(`id.eq.${entry.id},clock_in.gte."${dayAgo}"`),
    ]);
    if (error) throw error;
    // false: the shift only changes job (the same test as swap_open_shift)
    const now = mine.find((r) => r.id === entry.id), ran = ms(at) - ms(entry.clock_in);
    const ends = ran > 0 && !(ran <= 900000 && now && Date.now() - ms(now.created_at) < 450000);
    // Over 12 hours for the day asks first, as every save of a finish time does (item 200)
    if (ends && !(await longDayOk({ staffId: entry.staff_id, added: [{ clock_in: entry.clock_in, clock_out: at }], replaced: [entry.id] }))) {
      return LongDay.earlierHtml(entry) || errorBox('Not swapped. If you finished earlier, tap Clock out and put in the time.');
    }
    // The real clock-out will not ask the stage of the job being left, so time on it with none is asked now
    const bare = mine.some((r) => !r.cost_centre_id && !(r.selected_cost_centre_ids || []).length && (r.id !== entry.id || ends));
    const leftStage = bare ? await pickStage(leftStages, `Which stage were you on, on ${ref(entry.projects)}?`) : null;
    if (leftStage === undefined) return '';
    const stage = await pickStage(stages, `Which stage on ${ref(job)}?`);
    if (stage === undefined) return '';

    // The answer can get lost after it saved, so ask again: a swap already made is not made twice
    const send = () => supabaseClient.rpc('swap_open_shift', { p_project_id: job.id, p_stage_id: stage, p_left_stage_id: leftStage });
    let { data, error: swapError } = await send();
    if (isNetworkError(swapError)) {
      ({ data, error: swapError } = await send());
      if (isNetworkError(swapError)) return errorBox(`The signal dropped part way, so the swap to ${ref(job)} may or may not have saved. When you have signal, open this page again to see which job you are on.`);
    }
    if (swapError) throw swapError;
    const text = `Now on ${ref(job)} from ${clockSinceText(data.clock_in)}.${data.left_minutes ? ` ${ref(entry.projects)} has ${hm(data.left_minutes)}.` : ''}`;
    try { sessionStorage.setItem(SAID, JSON.stringify({ jobId: job.id, text, at: Date.now() })); } catch (err) { /* private mode */ }
  }

  // One stage picks itself, none is null, more than one is a list with one tap. undefined: cancelled.
  function pickStage(stages, title) {
    if (stages.length < 2) return stages.length ? stages[0].id : null;
    return new Promise((answer) => {
      const overlay = openModal(`<h2>${escapeHtml(title)}</h2>
        <div class="ss-stages">${stages.map((s) => `<button type="button" class="secondary" data-stage="${s.id}"><strong>${escapeHtml(s.number)}</strong> ${escapeHtml(s.name)}</button>`).join('')}</div>
        <button type="button" class="link-quiet" data-cancel style="width:100%; justify-content:center; background:none; border:0;">Cancel</button>`, { maxWidth: 380, zIndex: 300 });
      const done = (id) => { overlay.remove(); answer(id); };
      overlay.querySelectorAll('[data-stage]').forEach((b) => b.addEventListener('click', () => done(b.dataset.stage)));
      overlay.querySelector('[data-cancel]').addEventListener('click', () => done(undefined));
    });
  }

  // ---------- clock-out ----------
  // project: the job being clocked out of. jobs: jobsAt() for it. columns: what the clock-out steps read of a
  // job. recentEntries: the person's time since yesterday. runRows: this job's own earlier pieces
  // (shiftRunRows). switchToId: the job a Switch job is going to.
  async function clockOut({ entry, project, jobs, columns, recentEntries, runRows, switchToId }) {
    if (!jobs.length) return null;
    const { data: rows, error } = await supabaseClient.from('projects').select(columns).in('id', jobs.map((j) => j.id));
    if (error) throw error;
    const rowOf = (id) => rows.find((r) => r.id === id);
    const here = new Set([entry.project_id, ...rows.map((r) => r.id)]);
    const runStart = (runRows[0] || entry).clock_in;

    // Back through the day while one piece leads straight into the next at this site: those jobs were
    // swapped away from, so nothing has been asked about them, unless a clock-out has since.
    const today = sydneyDateKey(new Date());
    const kept = lsGet(ASKED, null);
    const asked = kept && kept.day === today ? kept.jobs : {};
    const swapped = new Map(); // job id: its last piece
    for (let cursor = ms(runStart); ;) {
      const before = recentEntries.find((r) => r.clock_out && here.has(r.project_id) && ms(r.clock_out) === cursor && ms(r.clock_in) < cursor);
      if (!before) break;
      if (before.project_id !== entry.project_id && !swapped.has(before.project_id)) swapped.set(before.project_id, before);
      cursor = ms(before.clock_in);
    }
    for (const [id, piece] of swapped) if (asked[id] && ms(asked[id]) >= ms(piece.clock_out)) swapped.delete(id);

    // Did you also work on these? Only jobs with none of your time on them today, and only a shift from today
    const offer = Date.now() - ms(runStart) < 86400000
      ? jobs.filter((j) => rowOf(j.id) && !j.my_minutes && !j.mine_open && j.id !== switchToId && !swapped.has(j.id)) : [];
    const ticked = new Map(); // job id: { stages, stage }, stages null while they load
    let notLoaded = '';       // the job whose stages did not load
    let shares = [];          // percent: this job first, then the ticked ones in the order they are listed
    const also = () => offer.filter((j) => ticked.has(j.id));

    // Only On site time is shared: the packing and the drive stay on the job they were tapped on
    const minutesOf = (piece, outIso) => ((piece.activity || 'onsite') === 'onsite' ? Math.max(0, Math.round((ms(piece.clock_out || outIso) - ms(piece.clock_in)) / 60000)) : 0);
    const onSite = (outIso) => [...runRows, { ...entry, clock_out: outIso }].reduce((sum, p) => sum + minutesOf(p, outIso), 0);
    function parts(outIso) {
      const total = onSite(outIso);
      let left = total;
      return also().map((j, i, all) => {
        const all100 = shares[0] === 0 && i === all.length - 1; // nothing stays on this job: no odd minute either
        const minutes = all100 ? left : Math.min(left, Math.round((total * (shares[i + 1] || 0)) / 100));
        left -= minutes;
        return { project_id: j.id, stage_id: ticked.get(j.id).stage, minutes };
      });
    }

    let draws = 0;
    function draw(section, outIso, onMove) {
      const total = onSite(outIso);
      // nothing to share: also for a moment while a time is typed in, so the ticks are kept
      if (!offer.length || total <= 0) { section.innerHTML = ''; return; }
      const picks = also().filter((j) => (ticked.get(j.id).stages || []).length > 1);
      section.innerHTML = `
        <label>Did you also work on these here today?</label>
        <div>${offer.map((j) => `<button type="button" class="cc-chip${ticked.has(j.id) ? ' selected' : ''}" aria-pressed="${ticked.has(j.id)}" data-also="${j.id}"><span class="cc-chip-num">J${j.job_number}</span> ${escapeHtml(j.name)}</button>`).join('')}</div>
        ${notLoaded ? errorBox(`The stages on ${notLoaded} did not load. Tap it to try again.`) : ''}
        ${picks.map((j) => `<label>Stage on J${j.job_number}<select data-stage-for="${j.id}"><option value="">Pick a stage</option>${ticked.get(j.id).stages.map((s) => `<option value="${s.id}"${s.id === ticked.get(j.id).stage ? ' selected' : ''}>${escapeHtml(`${s.number} ${s.name}`)}</option>`).join('')}</select></label>`).join('')}
        <div class="ss-split" style="margin-top:10px;"></div>`;
      const again = () => { if (section.isConnected) { draw(section, outIso, onMove); onMove(); } };
      section.querySelectorAll('[data-stage-for]').forEach((s) => s.addEventListener('change', () => { ticked.get(s.dataset.stageFor).stage = s.value || null; }));
      section.querySelectorAll('[data-also]').forEach((chip) => chip.addEventListener('click', () => {
        const id = chip.dataset.also;
        shares = [];
        notLoaded = '';
        if (ticked.delete(id)) { again(); return; }
        const pick = { stages: null, stage: null };
        ticked.set(id, pick);
        stagesOf(id).then((stages) => { pick.stages = stages; pick.stage = stages.length === 1 ? stages[0].id : null; if (stages.length > 1) again(); })
          .catch(() => { if (ticked.get(id) !== pick) return; ticked.delete(id); shares = []; notLoaded = ref(offer.find((j) => j.id === id)); again(); });
        again();
      }));

      const list = also(), mine = ++draws;
      if (!list.length) return;
      loadSplitSliders().then(() => {
        const box = section.querySelector('.ss-split');
        if (mine !== draws || !box) return; // a newer tick or time draws instead
        if (shares.length !== list.length + 1) shares = splitEvenly(list.length + 1);
        mountSplitSliders(box, {
          rows: [project, ...list].map((j) => ({ number: ref(j), name: j.name })), percentages: shares, totalMin: total,
          intro: `Split ${hm(total)} on site across these jobs.`, onChange: onMove,
        });
        onMove();
      }).catch((err) => {
        console.error('The split between jobs did not draw:', err);
        const box = section.querySelector('.ss-split');
        if (box) box.innerHTML = errorBox('The split between jobs did not load. Untick them, or close this and try again.');
      });
    }

    // Words to stop Next with, or ''
    function problem(outIso) {
      const list = also();
      if (!list.length) return '';
      if (shares.length !== list.length + 1 || list.some((j) => !ticked.get(j.id).stages)) return "The split between jobs is not showing yet, so it can't be saved. Wait a moment, or untick them.";
      const bare = list.find((j) => ticked.get(j.id).stages.length > 1 && !ticked.get(j.id).stage);
      if (bare) return `Pick the stage on ${ref(bare)}.`;
      const empty = list.find((j, i) => parts(outIso)[i].minutes < 1);
      return empty ? `${ref(empty)} has no time on it. Slide some onto it, or untick it.` : '';
    }

    // The other jobs worked here that still have their questions to come
    const others = () => [...swapped.keys(), ...also().map((j) => j.id)].map(rowOf);

    async function write(outIso, nights, done) {
      if (also().length && !done.shared) {
        const { error: shareError } = await supabaseClient.rpc('share_shift_at_site', { p_project_id: entry.project_id, p_since: runStart, p_parts: parts(outIso) });
        if (shareError) return shareError;
        done.shared = true;
        // time on a job can move it to Job Booked, and How's the job? goes by that
        const { data: moved } = await supabaseClient.from('projects').select('id, pipeline_stage').in('id', also().map((j) => j.id));
        (moved || []).forEach((m) => { rowOf(m.id).pipeline_stage = m.pipeline_stage; });
      }
      for (const job of others()) {
        if (nights[job.id] === undefined) continue;
        const { data: last, error: readError } = await supabaseClient.from('time_entries').select('id').eq('staff_id', entry.staff_id).eq('project_id', job.id).order('clock_in', { ascending: false }).limit(1).single();
        const { error: nightError } = readError ? { error: readError } : await supabaseClient.from('time_entries').update({ stayed_overnight: nights[job.id] }).eq('id', last.id);
        if (nightError) return nightError;
      }
      return null;
    }
    // Runs once the clock-out itself has saved, with every hour on this job. If the rest will not save, the
    // person tries again or leaves the hours where they are: the total is right either way. False when the
    // hours for the ticked jobs were left on this one.
    async function save(overlay, outIso, nights) {
      const done = { shared: false };
      let left = false;
      for (let failed; (failed = await write(outIso, nights, done));) {
        const hours = also().length && !done.shared;
        const what = hours ? `the time for ${also().map(ref).join(' and ')}` : 'your overnight answer';
        const again = await new Promise((answer) => {
          overlay.innerHTML = `
            <div class="card" style="max-width:460px; width:100%;">
              <h2>One thing did not save</h2>
              ${errorBox(`You are clocked out, but ${what} did not save. ${friendlyError(failed)}`)}
              <div style="margin-top:14px;"><button type="button" data-again>Try again</button> <button type="button" class="secondary" data-leave>${hours ? `Leave it all on ${ref(project)}` : 'Skip it'}</button></div>
            </div>`;
          overlay.querySelector('[data-again]').addEventListener('click', (e) => { e.target.disabled = true; e.target.textContent = 'Saving...'; answer(true); });
          overlay.querySelector('[data-leave]').addEventListener('click', () => answer(false));
        });
        if (again) continue;
        if (hours) { ticked.clear(); left = true; }
        break;
      }
      lsSet(ASKED, { day: today, jobs: { ...asked, ...Object.fromEntries([project, ...others()].map((j) => [j.id, outIso])) } });
      return !left;
    }

    return {
      draw, problem, others, save,
      isHere: (id) => here.has(id),
      began: (id) => (swapped.get(id) || entry).clock_in,
      allMoved: () => also().length > 0 && shares[0] === 0, // none of the On site time stays on this job
      // minutes the ticked jobs take off the end of the shift being closed now (not its earlier pieces)
      takenFromLast: (outIso) => Math.min(parts(outIso).reduce((sum, p) => sum + p.minutes, 0), minutesOf({ ...entry, clock_out: outIso }, outIso)),
    };
  }

  window.siteSwap = { mount, links, jobsAt, holdToSwap, loadHold, clockOut };
})();
