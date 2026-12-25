// The sign-off (item 218, "Complete is the checkpoint"): the one person asked "How's the job?" answers it
// before their clock-out saves, then fills in what is missing or says why not. Hard lock: the only ways on
// are every line done or with a reason, or Back to work, which leaves them clocked in.
//   jobSignOff.run(opts)       both screens, for one job after another
//     overlay     the element to draw in (the clock-out window)
//     jobs        [{ id, job_number, name }]
//     day         the Sydney day being signed off
//     outIso      the clock-out time being kept, or null when the shift is already over (the red bar)
//     answers     what was answered so far, kept with the shift (clock_out_holds); resumed: came back to it
//     keep(answers)      saves them. Called after every answer
//     finish(results)    runs once the sign-off has saved: the clock-out itself. Runs again on a second tap if it failed
//     left()             the ids of the jobs still to sign off, asked when a save is refused: the job may have moved on, or
//                        the save went through and only its answer was lost
//     back()             Back to work, or Close on the bar
//     next        what comes after, for a Switch job ("J7150")
//   jobSignOff.bars(el, rows, redraw)   the red bars on Home and My Day: rows from job_wrapups_owing()
//     ("You missed some questions for J7145 on Wednesday" for a day whose hours were typed in later, "J7145 needs its CCEW" for a tradesman)
// Who calls it: openClockOutModal and jobSignOffBars (js/supabase-client.js), which fetch it on demand.
// Needs supabase-client.js, js/photo-outbox.js (photos count as soon as the phone has them) and
// js/site-report.js, both fetched here. What is missing comes from job_wrapup_state; job_wrapups_save checks
// it all again on the server and writes the record, task dates, stage and booking in one go.
// Writes job_tasks (Done), projects.ccew_file_path (Upload) and, through functions, everything else.
(function () {
  if (window.jobSignOff) return;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .jw-line { margin: 0 0 10px; padding: 10px 14px; border: 1px solid var(--border); border-left: 4px solid var(--muted); border-radius: 8px; background: var(--surface-2); transition: border-color .25s; }
    .jw-line.red { border-left-color: var(--red); } .jw-line.amber { border-left-color: var(--amber); } .jw-line.green { border-left-color: var(--green); }
    .jw-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; font-weight: 700; }
    .jw-head > :last-child { text-align: right; } .red > .jw-head > :last-child { color: var(--red); } .amber > .jw-head > :last-child { color: var(--amber); } .green > .jw-head > :last-child { color: var(--green); }
    .jw-line small, .jw-task small { display: block; color: var(--muted); font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; }
    .jw-task { padding-top: 8px; margin-top: 8px; border-top: 1px solid var(--border); overflow-wrap: anywhere; }
    .jw-task b { font-size: 15px; } .jw-task small.late { color: var(--red); } .jw-said { color: var(--amber); font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
    .jw-btns { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .jw-btns > * { flex: 1 1 130px; width: auto; min-height: 44px; margin: 0; justify-content: center; }
    .jw-line label:not(.btn), .jw-task label:not(.btn) { margin: 8px 0 4px; }
    .jw-link { display: inline-block; width: auto; min-height: 0; margin: 0; padding: 8px 4px; background: none; border: 0; color: var(--link); text-decoration: underline; font: inherit; font-size: 13px; cursor: pointer; }
    .jw-go { position: relative; overflow: hidden; width: 100%; min-height: 48px; margin: 4px 0 0; justify-content: center; text-align: center; transition: background .25s, color .25s; }
    .jw-go:disabled:not(.busy) { background: var(--surface-2); color: var(--muted); border: 1px solid var(--border); opacity: 1; }
    .jw-go.busy::after { content: ''; position: absolute; left: 0; bottom: 0; height: 4px; width: 100%; background: currentColor; opacity: .6; transform-origin: left; animation: jw-bar 1.6s ease-out forwards; }
    @keyframes jw-bar { from { transform: scaleX(0); } to { transform: scaleX(.92); } }
    .jw-foot { margin: 8px 0 0; text-align: center; font-size: 13px; }
    .jw-bar { margin: 0 0 8px; } .jw-bar > button.jw-ask { display: block; width: 100%; min-height: 44px; margin: 0; padding: 12px 14px; border: 0; border-radius: 8px; background: #c0272d; color: #fff; text-align: left; font-weight: 600; line-height: 1.4; }
    .jw-bar textarea { min-width: 0; }
    @media (min-width: 701px) { /* one line on a laptop */
      .jw-bar.jw-line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; padding: 6px 14px; }
      .jw-bar.jw-line > small { flex: 1 1 200px; } .jw-bar.jw-line > textarea { flex: 2 1 260px; width: auto; height: 40px; } .jw-bar.jw-line > label:not(.btn) { margin: 0; }
      .jw-bar.jw-line > .jw-btns { margin: 0; flex: none; } .jw-bar .jw-btns > * { flex: none; min-height: 36px; padding: 6px 14px; }
      .jw-bar-msg:not(:empty) { flex-basis: 100%; }
    }
    @media (prefers-reduced-motion: reduce) { .jw-line, .jw-go { transition: none; } .jw-go.busy::after { animation: none; transform: scaleX(.92); } }
  </style>`);

  const MIN = 4; // the shortest reason the server takes
  const TOO_SHORT = 'A few words on why not, so the office does not have to ask.';
  const esc = (text) => escapeHtml(String(text == null ? '' : text));
  const errorBox = (text) => `<div class="error-box" role="alert">${esc(text)}</div>`;
  const ref = (job) => `J${job.job_number} ${job.name || ''}`.trim();
  const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const card = (html) => `<div class="card" style="max-width:460px; width:100%; max-height:88vh; overflow-y:auto; overscroll-behavior:contain;">${html}</div>`;
  const loadReport = () => loadSiteReport();

  // ---------- the CCEW, from the sign-off or the bar ----------
  // The same store as the job's CCEW card: ccew/<job id> in project-documents, projects.ccew_file_path
  async function uploadCcew(jobId, file) {
    const path = await uploadPrivateFile(file, `ccew/${jobId}`);
    // never over one uploaded from the job page meanwhile
    const { data, error } = await supabaseClient.from('projects').update({ ccew_file_path: path, ccew_not_required_reason: null }).eq('id', jobId).is('ccew_file_path', null).select('id');
    if (error) throw error;
    if (data && data.length) await logActivity('project', jobId, 'ccew_uploaded', 'CCEW uploaded at clock-out');
  }
  const uploadBtn = (words) => `<label class="btn secondary" style="cursor:pointer;">${words}<input type="file" data-ccew-file accept="image/*,.pdf,application/pdf" style="display:none;"></label>`;

  // ---------- run ----------
  async function run({ overlay, jobs, day, outIso, answers = {}, resumed = false, keep = async () => {}, left = async () => null, finish = async () => {}, back, next = '' }) {
    const kept = answers;
    kept.jobs = kept.jobs || {};
    const of = (job) => (kept.jobs[job.id] = kept.jobs[job.id] || { answer: '', back: '', reasons: {}, tasks: {}, ticked: [] });
    let at = jobs.findIndex((j) => !ready(j));
    let saved = null; // the results, once the server has them
    if (at < 0) at = jobs.length - 1;
    function ready(job) { return of(job).ready === true; }

    const when = outIso ? `Clock-out time ${timeOf(outIso)} is kept.` : `${dayKeyLabel(day)}.`;
    const leave = outIso ? 'Back to work' : 'Close';
    const wireBack = () => overlay.querySelector('[data-back]').addEventListener('click', () => { stop(); back(); });

    // What the photo outbox sends, or a crew mate adds, shows by itself
    const news = { fresh: () => {} };
    const onNews = () => news.fresh();
    const onShow = () => { if (!document.hidden) news.fresh(true); };
    window.addEventListener('te-photo-outbox', onNews);
    document.addEventListener('visibilitychange', onShow);
    function stop() {
      news.fresh = () => {};
      window.removeEventListener('te-photo-outbox', onNews);
      document.removeEventListener('visibilitychange', onShow);
    }

    const count = () => (jobs.length > 1 ? ` (${at + 1} of ${jobs.length})` : '');
    show();
    function show() { if (of(jobs[at]).answer) checkpoint(jobs[at]); else howIsIt(jobs[at]); }

    // ---------- How's the job? ----------
    async function howIsIt(job) {
      news.fresh = () => {};
      const a = of(job);
      const today = sydneyDateKey(new Date());
      const days = [];
      for (let i = 1; i <= 7; i++) { const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + i); days.push(sydneyDateKey(d)); }
      let backKey = days.includes(a.back) ? a.back : nextWorkingDayKey(today);
      if (!days.includes(backKey)) backKey = days[0];
      overlay.innerHTML = card(`
        <h2>How's the job?${count()}</h2>
        <p class="subtitle" style="margin-bottom:12px;">${esc(ref(job))}. ${esc(when)}</p>
        <div style="display:flex; flex-direction:column; gap:10px;">
          <button type="button" data-answer="complete">Complete</button>
          <label for="jw-back" class="subtitle" style="margin:4px 0 0; font-size:12px; font-weight:400;">Not complete? Pick the day to come back</label>
          <select id="jw-back" style="margin:0;">${days.map((k) => `<option value="${k}" ${k === backKey ? 'selected' : ''}>${esc(dayKeyLabel(k))}</option>`).join('')}</select>
          <button type="button" class="secondary" data-answer="not_complete"></button>
          <div data-clash></div>
        </div>
        <div class="jw-foot"><button type="button" class="jw-link" data-answer="no_book">Not finished, do not book me</button></div>
        <div class="jw-foot"><button type="button" class="jw-link" data-back>${leave}</button></div>`);
      wireBack();
      const pick = overlay.querySelector('#jw-back'), notYet = overlay.querySelector('[data-answer="not_complete"]'), clash = overlay.querySelector('[data-clash]');
      let booked = [];
      const clashes = () => booked.filter((b) => b.assignment_date === pick.value && b.project_id !== job.id && !jobs.some((j) => j.id === b.project_id)
        && (b.block_type !== SCHEDULE_AWAY || (String(b.start_time).slice(0, 5) < '15:00' && String(b.end_time).slice(0, 5) > '07:00')));
      const words = () => {
        notYet.textContent = `Not complete, back ${dayKeyLabel(pick.value)}`;
        const list = [...new Set(clashes().map((b) => (b.block_type === SCHEDULE_AWAY ? `"${scheduleAwayLabel(b)}"` : b.projects ? projectRef(b.projects) : 'another job')))];
        clash.innerHTML = list.length ? `<p class="subtitle" style="margin:0; color:var(--amber);">You already have ${esc(list.join(' and '))} that day. You can still pick it, let your PM know.</p>` : '';
      };
      words();
      pick.addEventListener('change', words);
      overlay.querySelectorAll('[data-answer]').forEach((btn) => btn.addEventListener('click', async () => {
        const said = btn.dataset.answer;
        a.answer = said === 'complete' ? 'complete' : 'not_complete';
        a.back = said === 'not_complete' ? pick.value : '';
        a.clash = said === 'not_complete' ? clashes().filter((b) => b.block_type !== SCHEDULE_AWAY).map((b) => (b.projects ? b.projects.name : 'another job')) : [];
        a.ready = false;
        await checkpoint(job);
        keep(kept);
      }));
      const { data } = await supabaseClient.from('schedule_assignments').select('project_id, assignment_date, block_type, start_time, end_time, note, projects(name, job_number, quote_number)')
        .eq('staff_id', (await supabaseClient.auth.getSession()).data.session.user.id).in('assignment_date', days);
      booked = data || [];
      if (pick.isConnected) words();
    }

    // ---------- Before you clock out ----------
    async function checkpoint(job, note = '') {
      const a = of(job), all = a.answer === 'complete';
      let s = null, open = '', busy = false, asked = 0;
      const drafts = {}; // line key: what is being typed
      overlay.innerHTML = card(`<h2>Before you ${outIso ? 'clock out' : 'finish'}</h2><p class="subtitle">${esc(ref(job))}. Checking what is on the job...</p>`);

      async function read() {
        const mine = ++asked;
        const [{ data, error }] = await Promise.all([
          supabaseClient.rpc('job_wrapup_state', { p_project_id: job.id, p_day: day }),
          loadPhotoOutbox().then(() => photoOutbox.ready).catch(() => {}), // photos still upload from the job page without it
        ]);
        if (mine !== asked) return;
        if (error) {
          if (s) return; // what is on screen stays, and the server checks again at the end
          overlay.innerHTML = card(`<h2>Before you ${outIso ? 'clock out' : 'finish'}</h2>${errorBox(`Could not check the job. ${friendlyError(error)}`)}
            <button type="button" data-again style="margin-top:10px;">Try again</button><div class="jw-foot"><button type="button" class="jw-link" data-back>${leave}</button></div>`);
          wireBack();
          overlay.querySelector('[data-again]').addEventListener('click', () => checkpoint(job));
          return;
        }
        s = data;
        draw();
        if (note) say(errorBox(note));
        note = '';
      }
      news.fresh = (server) => {
        if (!s || busy || overlay.style.display === 'none') return;
        const typing = overlay.contains(document.activeElement) && document.activeElement.matches('textarea, input[type="date"]');
        if (server === true || !waitingPhotos()) { if (!typing) read(); return; }
        if (!typing) draw();
      };

      const waitingPhotos = () => (window.photoOutbox ? photoOutbox.waiting(job.id).filter((p) => !p.failed).length : 0);
      const photos = () => Number(all ? s.photos : s.photos_today) + waitingPhotos();
      const reason = (key) => (key.startsWith('task:') ? (a.tasks[key.slice(5)] || {}).reason : a.reasons[key]) || '';
      const openTasks = () => s.tasks.filter((t) => !a.ticked.some((x) => x.id === t.id));
      const newDate = () => a.back || s.next_day;

      // The box for a reason, on the line it is about
      const form = (key, label, hint, task) => {
        const d = drafts[key] || {};
        return `<label for="jw-why">${label}</label><textarea id="jw-why" rows="2" style="margin:0;" placeholder="${esc(hint)}">${esc(d.words !== undefined ? d.words : reason(key))}</textarea>
          ${task && !all ? `<label for="jw-date">New date</label><input type="date" id="jw-date" style="margin:0;" min="${esc(tomorrow())}" value="${esc(d.date || (a.tasks[task.id] || {}).new_date || newDate())}">
            <small>${a.back ? 'The day you are back' : 'Your next day on this job, or the next working day'}. Pick a later one if you need to.</small>` : ''}
          <div class="jw-form-msg"></div><div class="jw-btns"><button type="button" data-save="${esc(key)}">Save reason</button>${key === 'materials' ? '' : '<button type="button" class="secondary" data-cancel>Cancel</button>'}</div>`;
      };
      const tomorrow = () => { const d = new Date(`${sydneyDateKey(new Date())}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return sydneyDateKey(d); };
      const why = (key) => `<button type="button" class="secondary" data-why="${esc(key)}">Give a reason</button>`;
      const said = (key, extra = '') => `<div class="jw-said">"${esc(reason(key))}"${extra} <button type="button" class="jw-link" data-why="${esc(key)}">Change</button></div>`;
      const line = (colour, title, status, body = '') => `<div class="jw-line ${colour}"><div class="jw-head"><span>${title}</span><span>${status}</span></div>${body}</div>`;

      function photoLine() {
        const n = photos(), failed = window.photoOutbox ? photoOutbox.waiting(job.id).filter((p) => p.failed).length : 0;
        const add = `<label class="btn" style="cursor:pointer;">Add photos<input type="file" data-photos accept="image/*" multiple style="display:none;"></label>`;
        const bad = failed ? `<small style="color:var(--red);">${plural(failed, 'photo')} would not send. Add ${failed === 1 ? 'it' : 'them'} again.</small>` : '';
        if (n) return line('green', 'Photos', `${n} added`, bad);
        if (open === 'photos') return line('red', 'Photos', 'None yet', form('photos', 'Why not?', 'e.g. Fault find only'));
        if (reason('photos')) return line('amber', 'Photos', 'Reason given', `${said('photos')}<div class="jw-btns">${add}</div>`);
        return line('red', 'Photos', all ? 'None yet' : 'None from today', `${bad}<div class="jw-btns">${add}${why('photos')}</div>`);
      }
      function reportLine() {
        const btn = '<button type="button" data-report>Site report</button>';
        if (s.report) {
          const by = `<small>${esc((s.report.who || 'Someone').split(' ')[0])}, ${esc(timeOf(s.report.at))}</small>`;
          if (Number(s.materials) > 0) return line('green', 'Site report', 'Done', '');
          if (reason('materials') && open !== 'materials') return line('green', 'Site report', 'Done, no materials', by + said('materials'));
          return line('red', 'Site report', 'No materials', by + form('materials', 'No materials in the report. Why not?', 'e.g. Same rails and clips reused'));
        }
        if (open === 'report') return line('red', 'Site report', 'No report', form('report', 'Why not?', 'e.g. Only dropped off gear'));
        if (reason('report')) return line('amber', 'Site report', 'Reason given', `${said('report')}<div class="jw-btns">${btn}</div>`);
        return line('red', 'Site report', outIso ? 'No report today' : 'No report', `<div class="jw-btns">${btn}${why('report')}</div>`);
      }
      // Tasks due by today, then on Complete the paperwork the job needs
      function taskLine() {
        const rows = [];
        let left = 0, amber = 0;
        const row = (title, note, key, buttons, task) => {
          const has = !!reason(key), isOpen = open === key;
          if (!has || isOpen) left++; else amber++;
          rows.push(`<div class="jw-task"><b>${title}</b>${note}${isOpen ? form(key, 'Why not?', 'e.g. No labels in the van', task)
            : has ? said(key, task && !all && a.tasks[task.id].new_date ? `. New date ${esc(dayKeyLabel(a.tasks[task.id].new_date))}.` : '') : `<div class="jw-btns">${buttons}${why(key)}</div>`}</div>`);
        };
        if (all && s.ccew.missing && s.ccew.mine) {
          if (a.ccew_done) rows.push('<div class="jw-task"><b>CCEW</b><small>Completed online <button type="button" class="jw-link" data-ccew-undo>Undo</button></small></div>');
          else row('CCEW', '<small>Done online. Upload a copy if you have it.</small>', 'ccew', `<button type="button" data-ccew>Completed</button>${uploadBtn('Upload')}`);
        }
        if (all && s.sheets) {
          ['disconnect', 'reconnect'].filter((k) => !s.sheets[k]).forEach((k) => row(k === 'disconnect' ? 'Disconnect sheet' : 'Reconnect sheet', '<small>Needed before the job is complete</small>', k, `<button type="button" data-sheet="${k}">Open sheet</button>`));
        }
        openTasks().forEach((t) => row(esc(t.words), t.due < day ? `<small class="late">Overdue, was due ${esc(dayKeyLabel(t.due))}</small>` : '<small>Due today</small>', `task:${t.id}`,
          `<button type="button" data-done="${esc(t.id)}">Done</button>`, t));
        a.ticked.forEach((t) => rows.push(`<div class="jw-task"><b>${esc(t.words)}</b><small>Done <button type="button" class="jw-link" data-undo="${esc(t.id)}">Undo</button></small></div>`));
        const rest = openTasks().filter((t) => !reason(`task:${t.id}`));
        const last = openTasks().filter((t) => reason(`task:${t.id}`)).pop();
        if (rest.length && last && !open) rows.push(`<div class="jw-foot"><button type="button" class="jw-link" data-same="${esc(last.id)}">Same reason for the other ${rest.length === 1 ? 'one' : rest.length}</button></div>`);
        let html = rows.length ? line(left ? 'red' : amber ? 'amber' : 'green', 'Tasks', left ? `${left} to answer` : amber ? `${amber} not done` : 'Done', rows.join('')) : '';
        if (all && s.ccew.missing && !s.ccew.mine) {
          html += line('', 'CCEW', s.ccew.goes_to_name ? `Goes to ${esc(s.ccew.goes_to_name.split(' ')[0])}` : 'Goes to the office', `<small>Only a tradesman can do this one. ${s.ccew.goes_to_name ? 'They will be asked for it.' : 'The office will get someone to it.'}</small>`);
        }
        return { html, left };
      }

      function draw() {
        const box = overlay.querySelector('.card'), top = box ? box.scrollTop : 0;
        const tasks = taskLine(), isLast = at === jobs.length - 1;
        const okPhotos = photos() > 0 || (reason('photos') && open !== 'photos');
        const okReport = s.report ? Number(s.materials) > 0 || (reason('materials') && open !== 'materials') : reason('report') && open !== 'report';
        const can = !!(okPhotos && okReport && !tasks.left);
        a.ready = can;
        const go = !isLast ? `Next: J${jobs[at + 1].job_number}` : outIso ? `Clock out, ${timeOf(outIso)}` : 'Save';
        overlay.innerHTML = card(`
          <h2>${resumed ? 'You are still clocked in' : `Before you ${outIso ? 'clock out' : 'finish'}`}${count()}</h2>
          <p class="subtitle" style="margin-bottom:12px;">${esc(ref(job))}. ${esc(when)}<br>${all ? 'Complete' : a.back ? `Not complete, back ${esc(dayKeyLabel(a.back))}` : 'Not finished, not booked back'}. <button type="button" class="jw-link" data-change style="padding:4px;">Change</button></p>
          ${photoLine()}${reportLine()}${tasks.html}
          <button type="button" class="jw-go" data-go ${can ? '' : 'disabled'}>${go}</button>
          <div id="cko-msg"></div>
          <div class="jw-foot subtitle">${can ? (next && isLast ? `Next up: ${esc(next)}. ` : '') : `Fill in each line or give a reason${outIso ? ' to clock out' : ''}.<br>`}<button type="button" class="jw-link" data-back>${leave}</button></div>`);
        overlay.querySelector('.card').scrollTop = top;
        wire();
      }
      const say = (html) => { const m = overlay.querySelector('#cko-msg'); if (m) { m.innerHTML = html; m.scrollIntoView({ block: 'nearest' }); } };

      // one thing saving at a time; what went wrong is said on the screen, and nothing typed is lost
      async function save(btn, words, fn) {
        if (busy) return false;
        busy = true;
        const was = btn && btn.innerHTML;
        if (btn) { btn.textContent = words; if ('disabled' in btn) btn.disabled = true; }
        try { await fn(); busy = false; return true; } catch (err) {
          busy = false;
          if (btn && btn.isConnected) { btn.innerHTML = was; btn.disabled = false; }
          draw();
          say(errorBox(friendlyError(err)));
          return false;
        }
      }
      const answered = () => { draw(); keep(kept); };

      async function setDone(ids, done) {
        for (const id of ids) {
          const { error } = await supabaseClient.from('job_tasks').update(done
            ? { completed: true, completed_by: (await supabaseClient.auth.getSession()).data.session.user.id, completed_at: new Date().toISOString() }
            : { completed: false, completed_by: null, completed_at: null }).eq('id', id);
          if (error) throw error;
        }
      }

      function wire() {
        const on = (sel, fn, type = 'click') => overlay.querySelectorAll(sel).forEach((el) => el.addEventListener(type, () => fn(el)));
        wireBack();
        on('[data-change]', () => howIsIt(job));
        on('[data-why]', (el) => { open = el.dataset.why; draw(); const box = overlay.querySelector('#jw-why'); if (box) box.focus(); });
        on('[data-cancel]', () => { delete drafts[open]; open = ''; draw(); });
        on('#jw-why', (el) => { const key = open || 'materials'; drafts[key] = { ...drafts[key], words: el.value }; }, 'input');
        on('#jw-date', (el) => { drafts[open] = { ...drafts[open], date: el.value }; }, 'change');
        on('[data-save]', (el) => {
          const key = el.dataset.save, words = overlay.querySelector('#jw-why').value.trim(), date = overlay.querySelector('#jw-date');
          const msg = overlay.querySelector('.jw-form-msg');
          if (words.length < MIN) { msg.innerHTML = errorBox(TOO_SHORT); return; }
          if (date && !(date.value >= tomorrow())) { msg.innerHTML = errorBox('Pick a later day for this one.'); return; }
          if (key.startsWith('task:')) a.tasks[key.slice(5)] = { reason: words, ...(date ? { new_date: date.value } : {}) };
          else a.reasons[key] = words;
          delete drafts[key];
          open = '';
          answered();
        });
        on('[data-same]', (el) => {
          openTasks().filter((t) => !reason(`task:${t.id}`)).forEach((t) => { a.tasks[t.id] = { ...a.tasks[el.dataset.same] }; });
          answered();
        });
        on('[data-photos]', async (el) => {
          if (!el.files.length) return;
          const files = [...el.files];
          try {
            await loadPhotoOutbox();
            let lost = 0;
            await photoOutbox.add(job.id, files, (how) => { if (how === 'unreadable') lost++; });
            if (open === 'photos') open = '';
            draw();
            if (lost) say(errorBox(`${plural(lost, 'photo')} could not be read. Try ${lost === 1 ? 'it' : 'them'} again.`));
          } catch (err) { say(errorBox(friendlyError(err))); }
        }, 'change');
        on('[data-report]', async (el) => {
          el.disabled = true;
          try { await loadReport(); } catch (err) { el.disabled = false; say(errorBox(friendlyError(err))); return; }
          overlay.style.display = 'none'; // under the report until it closes, saved or Later
          const again = () => { overlay.style.display = 'flex'; read(); };
          openSiteReportPanel({ projectId: job.id, jobLabel: ref(job), reportDate: day, onDone: again }).catch((err) => { again(); say(errorBox(friendlyError(err))); });
        });
        on('[data-done]', (el) => {
          const t = s.tasks.find((x) => x.id === el.dataset.done);
          save(el, 'Saving...', async () => {
            // its parts first: a task cannot be ticked while one is open
            const { data: parts, error } = await supabaseClient.from('job_tasks').select('id').eq('parent_task_id', t.id).eq('completed', false);
            if (error) throw error;
            const ids = [...parts.map((p) => p.id), t.id];
            await setDone(ids, true);
            a.ticked.push({ id: t.id, words: t.words, ids });
            delete a.tasks[t.id];
          }).then((ok) => ok && answered());
        });
        on('[data-undo]', (el) => {
          const t = a.ticked.find((x) => x.id === el.dataset.undo);
          save(el, 'Saving...', async () => { await setDone([...t.ids].reverse(), false); a.ticked = a.ticked.filter((x) => x !== t); }).then((ok) => { if (ok) { keep(kept); read(); } });
        });
        on('[data-ccew]', () => { a.ccew_done = true; delete a.reasons.ccew; answered(); });
        on('[data-ccew-undo]', () => { a.ccew_done = false; answered(); });
        on('[data-ccew-file]', (el) => {
          const file = el.files[0], label = el.closest('label');
          if (file) save(label, 'Uploading...', () => uploadCcew(job.id, file)).then((ok) => { if (ok) { a.ccew_done = false; delete a.reasons.ccew; read(); } });
        }, 'change');
        on('[data-sheet]', async (el) => { // comes straight back here once it is finished, or whenever TEops is next opened
          await save(el, 'Opening...', () => keep(kept));
          window.location.href = `/job-sheet.html?project=${job.id}&kind=${el.dataset.sheet}`;
        });
        on('[data-go]', go);
      }

      async function go(btn) {
        if (at < jobs.length - 1) { at++; keep(kept); show(); return; }
        const unready = jobs.findIndex((j) => !ready(j));
        if (!saved && unready >= 0) { at = unready; show(); return; }
        if (busy) return;
        busy = true;
        btn.classList.add('busy');
        overlay.querySelectorAll('button, input, textarea').forEach((el) => { el.disabled = true; });
        try {
          if (!saved) {
            const waiting = (j) => (window.photoOutbox ? photoOutbox.waiting(j.id).filter((p) => !p.failed).length : 0);
            const { data, error } = await supabaseClient.rpc('job_wrapups_save', { p_day: day, p_jobs: jobs.map((j) => {
              const x = of(j);
              return { project_id: j.id, answer: x.answer, back: x.back || null, ccew_done: !!x.ccew_done, photos_waiting: waiting(j), reasons: { ...x.reasons, tasks: x.tasks } };
            }) });
            if (error) throw error;
            saved = data;
            jobs.filter((j) => (of(j).clash || []).length).forEach((j) => logActivity('project', j.id, 'schedule_conflict', `Also booked on ${of(j).back} against: ${of(j).clash.join(', ')}`));
          }
        } catch (err) {
          busy = false;
          if (isNetworkError(err)) {
            draw();
            say(errorBox(`${friendlyError(err)}${outIso ? ` ${when}` : ''}`));
            return;
          }
          const still = await left().catch(() => null);
          if (still) jobs = jobs.filter((j) => still.includes(j.id));
          if (jobs.length) { // a line changed since it was read: from the first job again, with what is on it now
            jobs.forEach((j) => { of(j).ready = false; });
            at = 0;
            keep(kept);
            checkpoint(jobs[0], friendlyError(err));
            return;
          }
          saved = [];
        }
        busy = false;
        news.fresh = () => {};
        await finish(saved); // says for itself what went wrong; the button works again and does not sign off twice
        if (overlay.isConnected) btn.classList.remove('busy'); else stop();
      }

      await read();
    }
  }

  // ---------- the red bars ----------
  // "today", "yesterday", "on Wednesday" within the last week, or "on Wed 16 Dec"
  function onDay(day) {
    const ago = Math.round((Date.parse(sydneyDateKey(new Date())) - Date.parse(day)) / 86400000);
    if (ago < 2) return ago < 1 ? 'today' : 'yesterday';
    return `on ${ago < 7 ? new Date(`${day}T12:00:00Z`).toLocaleDateString('en-AU', { weekday: 'long', timeZone: 'UTC' }) : dayKeyLabel(day)}`;
  }
  function bars(el, rows, redraw) {
    let why = -1; // the CCEW bar whose reason is being typed
    const draw = () => {
      el.innerHTML = rows.map((r, i) => {
        const job = `J${esc(r.job_number)}`;
        if (r.kind === 'signoff') return `<div class="jw-bar"><button type="button" class="jw-ask" data-i="${i}">You missed some questions for ${job} ${esc(onDay(r.day))}. <span style="text-decoration:underline;">Answer now</span></button></div>`;
        return `<div class="jw-line red jw-bar" data-ccew-bar="${i}"><b>${job} needs its CCEW</b><small>${esc(r.name)}, marked complete ${esc(dayKeyLabel(r.day))}</small>
          ${why === i ? `<label for="jw-ccew-why">Why not?</label><textarea id="jw-ccew-why" rows="2" style="margin:0;" placeholder="e.g. Waiting on the level 2"></textarea>` : ''}
          <div class="jw-btns">${why === i ? '<button type="button" data-act="reason">Save reason</button><button type="button" class="secondary" data-act="cancel">Cancel</button>'
            : `<button type="button" data-act="done">Completed</button>${uploadBtn('Upload')}<button type="button" class="secondary" data-act="why">Give a reason</button>`}</div><div class="jw-bar-msg"></div></div>`;
      }).join('');
      el.querySelectorAll('.jw-ask').forEach((b) => b.addEventListener('click', () => {
        const r = rows[Number(b.dataset.i)];
        const overlay = document.createElement('div');
        overlay.id = 'clock-modal-overlay';
        overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:200; padding:16px;';
        document.body.appendChild(overlay);
        const close = () => { overlay.remove(); redraw(); };
        run({ overlay, jobs: [{ id: r.project_id, job_number: r.job_number, name: r.name }], day: r.day, outIso: null, back: close,
          left: async () => { const { data, error } = await supabaseClient.rpc('job_wrapups_owing'); if (error) throw error; return data.filter((o) => o.kind === 'signoff' && o.day === r.day).map((o) => o.project_id); },
          finish: async (results) => { if (results.length) showToast(resultWords(results, rows)); close(); } });
      }));
      el.querySelectorAll('[data-ccew-bar]').forEach((box) => {
        const i = Number(box.dataset.ccewBar), r = rows[i], msg = box.querySelector('.jw-bar-msg');
        const go = async (fn, done) => {
          box.querySelectorAll('button').forEach((b) => { b.disabled = true; });
          msg.innerHTML = '<small>Saving...</small>';
          try { const res = await fn(); if (res && res.error) throw res.error; showToast(done); redraw(); } catch (err) { msg.innerHTML = errorBox(friendlyError(err)); box.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
        };
        box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
          const act = b.dataset.act;
          if (act === 'why' || act === 'cancel') { why = act === 'why' ? i : -1; draw(); const t = el.querySelector('#jw-ccew-why'); if (t) t.focus(); return; }
          if (act === 'done') { go(() => supabaseClient.rpc('job_ccew_done', { p_project_id: r.project_id }), `J${r.job_number} CCEW done`); return; }
          const words = box.querySelector('textarea').value.trim();
          if (words.length < MIN) { msg.innerHTML = errorBox(TOO_SHORT); return; }
          go(() => supabaseClient.rpc('job_ccew_reason', { p_project_id: r.project_id, p_reason: words }), 'Reason saved');
        }));
        const file = box.querySelector('[data-ccew-file]');
        if (file) file.addEventListener('change', () => { if (file.files[0]) go(() => uploadCcew(r.project_id, file.files[0]), `J${r.job_number} CCEW uploaded`); });
      });
    };
    draw();
  }

  // "J7145 is now at Client Handover. J7139: back Tue 29 Dec."
  function resultWords(results, jobs) {
    return (results || []).map((r) => {
      const job = jobs.find((j) => (j.id || j.project_id) === r.project_id) || {};
      return r.back ? `J${job.job_number}: you are booked back ${dayKeyLabel(r.back)}.` : `J${job.job_number} is now at ${pipelineStageLabel(r.stage)}.`;
    }).join(' ');
  }

  window.jobSignOff = { run, bars, resultWords, uploadCcew };
})();
