// "Ready to invoice" (item 218): the small pill beside the job number, in sight on every tab. A tap grows a
// list from it over the page: Complete, Photos, Site report, Materials, CCEW, the Disconnect and Reconnect
// sheets, and each task that is due. A tap on a row goes to it, and a missing one has Ask (js/signoff-office.js).
//   jobReadyPill(project)   draws it in #job-ready, on every draw of the job
// Admin, Finance and Sales only (the database refuses anyone else), on a job somebody has worked on that is
// not invoiced yet. Green: ready. Amber: ready, with notes to read (a reason was given and
// nobody has ticked Happy with that, item 222). Red: something is missing. Grey: not marked
// complete yet, so nothing is missing yet. It only tells: no invoice is stopped or changed by it.
// Read when the job is drawn, when it is opened and after an Ask. A read that fails leaves it out.
// Who calls it: project.html, which fetches it. Needs supabase-client.js, js/motion.js (fetched here) and
// css/motion.css; uses showJobTask (js/job-tasks.js) and jobTiles (js/job-tiles.js). Reads rpc job_ready_state.
(function () {
  const STYLE = `
    #job-ready:empty { display: none; }
    #job-ready, .job-line.for-job > #job-ready { display: inline-block; vertical-align: middle; margin-left: 8px; }
    .jr-pill { margin: 0; padding: 3px 10px; min-height: 26px; gap: 5px; border-radius: 999px; border: 1.5px solid currentColor; font-size: 13px; line-height: 1.3; white-space: nowrap; }
    .jr-pill::after { content: '\\25BE'; }
    .jr-pill[aria-expanded="true"]::after { content: '\\25B4'; }
    .jr-pill.tick { color: var(--green); background: var(--green-dim); }
    .jr-pill.amber { color: var(--amber); background: var(--amber-dim); }
    .jr-pill.cross { color: var(--red); background: var(--red-dim); }
    .jr-pill.wait { color: var(--muted); background: var(--surface-2); }
    #job-ready-list { position: absolute; z-index: 55; width: min(400px, calc(100vw - 20px)); overflow-y: auto; overscroll-behavior: contain; padding: 4px 14px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 14px 34px rgba(0, 0, 0, .45); font-size: 14px; line-height: 1.4; }
    #job-ready-list[hidden] { display: none; }
    .jr-row { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 0 4px; padding: 6px 0; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; }
    .jr-row:last-child { border-bottom: 0; }
    .jr-mark { align-self: start; font-weight: 700; }
    .jr-row.tick .jr-mark { color: var(--green); }
    .jr-row.amber .jr-mark, .jr-why { color: var(--amber); }
    .jr-row.cross .jr-mark { color: var(--red); }
    .jr-row.wait .jr-mark, .jr-row small { color: var(--muted); }
    .jr-row small { display: block; font-size: 13px; font-weight: 400; }
    .jr-row small.jr-why { color: var(--amber); }
    .jr-go { display: block; margin: 0; padding: 0; min-height: 0; background: none; color: var(--text); text-align: left; font-family: inherit; font-size: 14px; font-weight: 700; line-height: 1.4; }
    button.jr-go:hover { color: var(--link); }
    .jr-row .so-ask { margin: 0; }
    .jr-row .so-ask:not(.open) { text-align: right; }
    .jr-row .so-ask.open, .jr-row .so-ask:has(.so-asked) { grid-column: 2 / -1; text-align: left; margin-top: 4px; }
    .jr-row .so-draft { margin-left: -26px; }
    .jr-do { display: flex; flex-direction: column; align-items: flex-end; }
    .jr-do:has(.so-ask.open), .jr-do:has(.so-asked), .jr-row .so-ask.jr-ok { grid-column: 2 / -1; align-items: stretch; text-align: left; }
    .jr-row .so-box { background: var(--surface); }
    .so-small { background: none; color: var(--link); padding: 4px 0 4px 10px; font-size: 14px; }
    .so-ask:has(.so-asked) > .so-small { padding-left: 0; }
    @media (max-width: 900px) {
      .job-line.for-job:has(.jr-pill) { display: flex; align-items: center; } /* one line: the stage, then the pill */
      .job-line.for-job:has(.jr-pill) > select { flex: 0 1 auto; min-width: 0; text-overflow: ellipsis; }
      .job-line.for-job > #job-ready { flex: none; margin: 0 0 0 8px; }
      .jr-pill { min-height: 34px; padding: 3px 12px; position: relative; }
      .jr-pill::before { content: ''; position: absolute; inset: -5px 0; }
      .jr-go { min-height: 44px; }
      .jr-row { padding: 2px 0; }
      .jr-mark { padding-top: 12px; }
      .so-small { min-height: 44px; }
    }`;
  const MARKS = { tick: '&#10003;', amber: '!', cross: '&#10005;', wait: '&middot;' };
  const byId = (id) => document.getElementById(id);
  let job = null, state = null, menu = null; // the job drawn, what the database says of it, the list (on the page once opened)
  const isOpen = () => !!menu && !menu.hidden;

  // ---------- the words ----------
  function pillWords() {
    const count = (s) => state.rows.filter((r) => r.state === s).length, missing = count('cross'), reasons = count('amber');
    if (!state.complete) return ['wait', 'Not complete yet'];
    if (missing) return ['cross', `${missing} missing`];
    return reasons ? ['amber', `Ready, ${reasons} note${reasons === 1 ? '' : 's'}`] : ['tick', 'Ready to invoice'];
  }
  // What stands under a row's name
  function saidOf(r) {
    const { first, when } = signoffOffice, day = (key) => (key ? dayKeyLabel(key) : '');
    const list = (...parts) => parts.filter(Boolean).join(', ');
    if (r.kind === 'complete') return r.state === 'tick' ? list(r.who && first(r.who), r.at && when(r.at)) : 'Not marked complete yet';
    if (r.kind === 'tasks') return '';
    if (r.kind === 'task') return r.due ? `Task, due ${day(r.due)}` : 'Task';
    if (r.state === 'wait') return r.kind === 'report' ? 'Finished before site reports started' : 'Due when the job is complete';
    if (r.state === 'tick' && !r.ok_by) {
      if (r.kind === 'photos') return `${r.n} photo${r.n === 1 ? '' : 's'}`;
      if (r.kind === 'materials') return `${r.n} part${r.n === 1 ? '' : 's'}`;
      if (r.kind === 'report') return list(r.who && first(r.who), day(r.due));
      return list(r.words || (r.kind === 'ccew' ? 'On the job' : 'Finished'), r.who && first(r.who), r.at && day(sydneyDateKey(new Date(r.at))));
    }
    if (r.kind === 'signoff') return signoffOffice.officeOut(r);
    if (!state.complete) return r.reason ? '' : 'None yet';
    if (r.kind === 'ccew') return r.reason ? 'Not done' : r.ask_to ? `Not done, waiting on ${first(r.ask_name)}` : 'Not done, no tradesman on this job';
    if (r.kind === 'report') return `None for ${day(r.due)}`;
    return r.kind === 'photos' || r.kind === 'materials' ? 'None' : 'Not finished';
  }
  function rowHtml(r, i) {
    const look = r.state === 'cross' && !state.complete ? 'wait' : r.state, said = saidOf(r), moved = signoffOffice.movedHtml({ ...r, new_date: null }); // the due date is the new one
    const words = `${escapeHtml(signoffOffice.title(r))}${said ? `<small>${escapeHtml(said)}</small>` : ''}${r.reason ? `<small class="${r.ok_by ? '' : 'jr-why'}">${signoffOffice.quoted(r)}</small>` : ''}${moved ? `<small class="jr-why">${moved}</small>` : ''}`;
    return `<div class="jr-row ${look}"><span class="jr-mark" aria-hidden="true">${MARKS[look]}</span>
      ${r.kind === 'complete' ? `<div class="jr-go">${words}</div>` : `<button type="button" class="jr-go" data-row="${i}">${words}</button>`}${r.ok_by ? `<div class="so-ask jr-ok">${signoffOffice.okdHtml(r)}</div>` : look === 'wait' || look === 'tick' ? '' : `<div class="jr-do">${signoffOffice.okHtml(state, [r], { small: true })}${signoffOffice.askHtml(state, [r], { small: true })}</div>`}</div>`;
  }

  // ---------- reading and drawing ----------
  async function read() {
    const of = job;
    const { data, error } = await supabaseClient.rpc('job_ready_state', { p_project_id: of.id });
    if (error) console.error('Ready to invoice could not be read:', error.message);
    if (of !== job) return;
    if (!error) state = data && !data.invoiced ? data : null;
    draw();
  }
  function draw() {
    const box = byId('job-ready');
    if (!box) return;
    if (!state) { shut(); box.innerHTML = ''; return; }
    if (!box.firstElementChild) {
      box.innerHTML = '<button type="button" aria-haspopup="true" aria-controls="job-ready-list"></button>';
      box.firstElementChild.addEventListener('click', (e) => (isOpen() ? shut() : show(e)));
    }
    const pill = box.firstElementChild, [look, words] = pillWords();
    pill.className = `jr-pill ${look}`;
    pill.innerHTML = `${look === 'wait' ? '' : `<span aria-hidden="true">${MARKS[look]}</span>`}${words}`;
    pill.setAttribute('aria-expanded', String(isOpen()));
    if (!isOpen()) return;
    if (!signoffOffice.busy(menu)) {
      menu.innerHTML = state.rows.map(rowHtml).join('');
      signoffOffice.slot(menu);
    }
    place();
  }
  // Under the pill, inside the window. It scrolls by itself, so the page does not have to
  function place() {
    const at = byId('job-ready').getBoundingClientRect(), wide = document.documentElement.clientWidth, dock = byId('jqb-dock');
    const top = at.bottom + 6, bottom = dock && dock.offsetHeight ? dock.getBoundingClientRect().top : innerHeight;
    menu.style.left = `${Math.max(10, Math.min(at.left, wide - menu.offsetWidth - 10)) + scrollX}px`;
    menu.style.top = `${top + scrollY}px`;
    menu.style.maxHeight = `${Math.max(240, bottom - top - 10)}px`;
  }

  // ---------- open and close ----------
  function show(e) {
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'job-ready-list';
      menu.className = 'te-grow';
      menu.setAttribute('role', 'group');
      menu.setAttribute('aria-label', 'Ready to invoice');
      document.body.append(menu);
      signoffOffice.wire(menu, { onSent: read, onFree: draw });
      menu.addEventListener('click', (ev) => { const b = ev.target.closest('.jr-go[data-row]'); if (b) goTo(state.rows[b.dataset.row]); });
    }
    menu.hidden = false;
    draw();
    const pill = byId('job-ready').getBoundingClientRect();
    growFrom(menu, e.clientX || pill.left, pill.bottom);
    read();
  }
  function shut() {
    if (!isOpen()) return;
    menu.hidden = true;
    const pill = byId('job-ready') && byId('job-ready').firstElementChild;
    if (pill) pill.setAttribute('aria-expanded', 'false');
  }
  document.addEventListener('pointerdown', (e) => { if (isOpen() && !menu.contains(e.target) && !e.target.closest('#job-ready')) shut(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen()) return;
    shut();
    byId('job-ready').firstElementChild.focus({ preventScroll: true });
  });
  addEventListener('resize', () => { if (isOpen()) place(); });

  // Where a row is put right
  function goTo(row) {
    shut();
    document.querySelector(`#job-tabs .settings-tab[data-panel="${row.kind === 'photos' ? 'photos' : 'summary'}"]`).click();
    if (row.kind === 'photos') return;
    const el = row.kind === 'task' && typeof showJobTask === 'function' ? showJobTask(row.task_id)
      : byId({ ccew: 'ccew-section', disconnect: 'job-type-area', reconnect: 'job-type-area', tasks: 'job-tasks-list' }[row.kind] || 'site-reports-card');
    if (!el) return;
    if (window.jobTiles) jobTiles.reveal(el);
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('js-flash');
    void el.offsetWidth;
    el.classList.add('js-flash');
  }

  window.jobReadyPill = async function jobReadyPill(project) {
    if (!isPricingRole(await getMyRole())) return;
    if (!job || job.id !== project.id) { state = null; shut(); }
    job = project;
    if (!byId('job-ready-style')) {
      const s = document.createElement('style');
      s.id = 'job-ready-style';
      s.textContent = STYLE;
      document.head.appendChild(s);
    }
    await Promise.all([
      loadJsOnce('/js/signoff-office.js?v=3', () => !!window.signoffOffice).then(() => signoffOffice.ready()),
      loadJsOnce('/js/motion.js?v=3', () => typeof growFrom === 'function'),
    ]);
    draw(); // what was there before the job was drawn again, until the read is back
    return read();
  };
})();
