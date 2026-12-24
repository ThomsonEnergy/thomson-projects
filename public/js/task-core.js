// Tasks, the parts the job page and the Tasks page share (item 201): which list a task is on, how one
// row looks, and the one way a task is ticked and saved. Reads and writes job_tasks; plain functions on
// window.teTasks, no page of its own.
//   A store is what a page knows about its tasks:
//     { projectId, tasks, staff, photos, userId, role, canBook, blocked, err,
//       redraw(),            draws the page's rows again
//       after(t, done) }     what the page does once a tick is saved (optional)
//   loadStore({ projectId, taskId }) reads one from the database: a job's tasks, or the office tasks
//       (no job) with the family of taskId. staff: readStaff(), when several jobs are read at once.
//   The two crew lists are job_tasks.task_type 'leaving' (Before you leave) and 'onsite'. Everything
//   else (quote, prejob, handover, and anything saved for the next visit) is Other.
// Used by js/job-tasks.js, js/job-today.js, js/task-panel.js and tasks.html, and titleOf and splitLines on the server. Needs supabase-client.js and css/tasks.css.
(function () {
  // ---------- words the server uses too (Sparky in _shared/ai-actions.js, remind-before-leaving.js) ----------
  const FROM = /^From ([JQ]\d+|an earlier job): /; // put on by the database (offer_next_visit_task)
  const titleOf = (t) => (t.source_task_id ? String(t.description || '').replace(FROM, '') : t.description || '');
  // "shed key,2 brackets" is two lines; the comma in "1,000 screws" is not a break
  const splitLines = (text) => String(text || '').split(/,(?!(?<=\d,)\d{3}(?!\d))|\n/).map((s) => s.trim()).filter(Boolean);
  if (typeof window === 'undefined') { module.exports = { titleOf, splitLines }; return; }
  if (window.teTasks) return;

  const LISTS = { leaving: 'Before you leave', onsite: 'On site', other: 'Other' };
  const KINDS = { prejob: 'Office', handover: 'Handover', next: 'Next visit', quote: 'Quote' };
  const ROLES = { admin: 'Admin', finance: 'Finance', sales: 'Sales', staff: 'Staff' };

  // ---------- which list ----------
  const listOf = (t) => (t.task_type === 'leaving' || t.task_type === 'onsite' ? t.task_type : 'other');
  const kindOf = (t) => (t.for_next_visit ? 'next' : t.task_type);
  // A step of the work is saved like the task it is under; only gear ('leaving') differs.
  const stepType = (parent) => (parent.for_next_visit ? 'onsite' : parent.task_type);
  const kidsOf = (store, id) => store.tasks.filter((t) => t.parent_task_id === id).sort(sort);
  const parentOf = (store, t) => (t.parent_task_id && store.tasks.find((p) => p.id === t.parent_task_id)) || null;
  // Gear is shown on Before you leave and not under its task. The rest stay with their task, whatever
  // they were saved as, and so does everything under a task saved for the next visit.
  const isApart = (t, parent) => !!parent && !parent.for_next_visit && (t.task_type === 'leaving') !== (parent.task_type === 'leaving');

  // A crew list ('leaving' or 'onsite'): own, its tasks, and apart, subtasks shown on it although their task is not
  const crewList = (store, list) => ({
    own: store.tasks.filter((t) => !parentOf(store, t) && !t.for_next_visit && listOf(t) === list),
    apart: store.tasks.filter((t) => (t.task_type === 'leaving') === (list === 'leaving') && isApart(t, parentOf(store, t))),
  });

  function sort(a, b) {
    return (Number(b.starred) - Number(a.starred))
      || ((a.sort_order ?? 1e9) - (b.sort_order ?? 1e9))
      || String(a.created_at).localeCompare(String(b.created_at));
  }

  // ---------- words ----------
  const fromOf = (t) => ((t.source_task_id && String(t.description || '').match(FROM)) || [])[1] || '';
  const withFrom = (t, title) => (fromOf(t) ? `From ${fromOf(t)}: ${title}` : title);
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const today = () => sydneyDateKey(new Date());
  const isLate = (t) => !!t.due_date && !t.completed && t.due_date < today();
  const dayOf = (key, year) => new Date(`${key}T12:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
  const nameOf = (store, id) => (store.staff.find((s) => s.id === id) || {}).full_name || 'Someone';
  const doneToday = (t) => t.completed && (!t.completed_at || sydneyDateKey(new Date(t.completed_at)) === today());

  // ---------- one row ----------
  // The parts of the grey line every page shows the same way, as HTML
  function bits(store, t) {
    const out = [];
    if (t.completed && t.completed_at) out.push(`Done${t.completed_by ? ' by ' + escapeHtml(nameOf(store, t.completed_by)) : ''} ${dayOf(sydneyDateKey(new Date(t.completed_at)))}`);
    if (t.recurrence) out.push(`Repeats ${escapeHtml(t.recurrence)}`);
    if (t.schedule_assignment_id) out.push('On calendar');
    if (t.notes) out.push('Has notes');
    if (t.required_before_scheduling && !t.completed) out.push('<span class="tk-red">Required before scheduling</span>');
    return out;
  }
  // meta: the grey line, right: what sits at the end of the row (a star, Pick up), below: HTML under it
  function row(store, t, { meta = [], right = '', below = '', sub = false } = {}) {
    const urgent = t.urgent && !t.completed;
    const err = store.err && store.err.id === t.id ? `<div class="error-box tk-err">${escapeHtml(store.err.text)}</div>` : '';
    return `<div class="tk-item${sub ? ' sub' : ''}${t.completed ? ' done' : ''}" data-id="${t.id}">
      <div class="tk-row">
        <label class="tk-hit" title="${t.completed ? 'Mark as not done' : 'Tick off'}"><input type="checkbox" class="tk-box" data-id="${t.id}" aria-label="${escapeHtml(titleOf(t))}" ${t.completed ? 'checked' : ''} /></label>
        <div class="tk-main" data-open="${t.id}" role="button" tabindex="0">
          <div class="tk-title">${escapeHtml(titleOf(t))}${urgent ? ' ' + teUrgent.mark : ''}</div>
          ${meta.length ? `<div class="tk-meta">${meta.join(' &middot; ')}</div>` : ''}
          ${urgent ? teUrgent.seenLine('task', t.id, t.assigned_to_user_id) : ''}
        </div>
        ${right}
      </div>${err}${below}
    </div>`;
  }
  // "Tick off its 1 open subtask first", with those subtasks there to tick
  function blockedHtml(store, t) {
    const open = store.blocked === t.id && !t.completed ? kidsOf(store, t.id).filter((k) => !k.completed) : [];
    if (!open.length) return '';
    return `<div class="tk-blocked"><p>Tick off its ${plural(open.length, 'open subtask')} first.</p>
      ${open.map((k) => row(store, k, { sub: true, meta: k.task_type === 'leaving' ? [LISTS.leaving] : [] })).join('')}</div>`;
  }

  // ---------- saving ----------
  // Saves for one task and its subtasks run in order, so a subtask is saved before its task is ticked.
  const chains = new Map();
  function queued(t, fn) {
    const key = t.parent_task_id || t.id;
    const p = (chains.get(key) || Promise.resolve()).then(fn, fn);
    writes += 1;
    chains.set(key, p);
    return p;
  }
  let writes = 0;
  // Reads tasks once every save has landed, and again if one started while it was reading: a list read in
  // the middle of a tick would show it unticked.
  async function steady(read) {
    for (;;) {
      await Promise.all(chains.values());
      const from = writes, out = await read();
      if (writes === from) return out;
    }
  }
  async function write(id, fields) {
    try {
      const { error } = await supabaseClient.from('job_tasks').update(fields).eq('id', id);
      return error || null;
    } catch (err) { return err; }
  }
  // What the database last had for each box with a save under way, and which save of it is the newest. A save
  // that fails goes back to that, never to something on screen that was itself not saved.
  const under = new WeakMap();
  function begin(t, fields) {
    const u = under.get(t) || { real: {}, newest: {} }, mark = {};
    under.set(t, u);
    Object.keys(fields).forEach((k) => { if (!(k in u.newest)) u.real[k] = t[k]; u.newest[k] = mark; });
    Object.assign(t, fields);
    return (err) => Object.keys(fields).forEach((k) => {
      if (!err) u.real[k] = fields[k];
      if (u.newest[k] !== mark) return; // a newer one is on its way
      if (err) t[k] = u.real[k];
      delete u.newest[k];
    });
  }
  function fail(store, id, text) {
    store.err = { id, text };
    store.redraw();
  }
  // On screen first, saved behind it, put back with a red note if the save fails. Returns true when saved.
  async function save(store, t, fields, failText = 'Could not save that') {
    const landed = begin(t, fields);
    store.err = null;
    store.redraw();
    const err = await queued(t, () => write(t.id, fields));
    landed(err);
    if (!err) return true;
    fail(store, t.id, `${failText}: ${friendlyError(err)}`);
    return false;
  }

  // The one way a task is ticked, on every page. A task is only done once its subtasks are (the database
  // says so too), and taking the tick off a subtask takes it off its task.
  async function setDone(store, t, done) {
    store.err = null;
    if (done && store.tasks.some((k) => k.parent_task_id === t.id && !k.completed)) {
      store.blocked = t.id;
      store.redraw();
      return false;
    }
    const fields = done ? { completed: true, completed_by: store.userId, completed_at: new Date().toISOString() } : { completed: false, completed_by: null, completed_at: null };
    const parent = done ? null : parentOf(store, t);
    const reopened = parent && parent.completed ? parent : null;
    const landed = begin(t, fields), parentLanded = reopened && begin(reopened, fields);
    if (store.blocked === t.id) store.blocked = null;
    store.redraw();
    const err = await queued(t, () => write(t.id, fields));
    landed(err);
    if (err) {
      if (reopened) parentLanded(err);
      fail(store, t.id, `${done ? 'Could not tick that off' : 'Could not reopen that'}: ${friendlyError(err)}`);
      return false;
    }
    if (reopened) {
      const err2 = await queued(reopened, () => write(reopened.id, fields));
      parentLanded(err2);
      if (err2) fail(store, reopened.id, `Could not reopen the main task: ${friendlyError(err2)}`);
    }
    if (t.project_id) await logActivity('project', t.project_id, done ? 'task_completed' : 'task_reopened', `Task ${done ? 'completed' : 'reopened'}: ${t.description || ''}`);
    if (store.after) await store.after(t, done);
    return true;
  }

  // Ticks, stars and a tap that opens a task, for any box of rows. open(id) is what a tap does; then(),
  // when given, runs on the tick and again once it is saved.
  function wire(el, getStore, open, then) {
    if (el._tkWired) return;
    el._tkWired = true;
    const find = (id) => getStore().tasks.find((t) => t.id === id);
    el.addEventListener('change', (e) => {
      const t = e.target.classList.contains('tk-box') && find(e.target.dataset.id);
      if (!t) return;
      const saved = setDone(getStore(), t, e.target.checked);
      if (then) { then(); saved.then(then); }
    });
    el.addEventListener('click', (e) => {
      const star = e.target.closest('.tk-star');
      if (star) { const t = find(star.dataset.id); if (t) save(getStore(), t, { starred: !t.starred }, 'Could not star that'); return; }
      const main = !e.target.closest('a, button') && e.target.closest('[data-open]');
      if (main) open(main.dataset.open);
    });
    el.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open]')) { e.preventDefault(); open(e.target.dataset.open); }
    });
  }

  // ---------- reading ----------
  const readStaff = () => supabaseClient.from('profiles').select('id, full_name, active').then((r) => r);
  const loadStore = (opts) => steady(() => readStore(opts));
  async function readStore({ projectId, taskId, staff: names, redraw = () => {}, after }) {
    const sb = supabaseClient;
    let own = sb.from('job_tasks').select('*').order('created_at', { ascending: true });
    if (projectId) own = own.eq('project_id', projectId);
    else own = own.is('project_id', null).or(`completed.eq.false,id.eq.${taskId},parent_task_id.eq.${taskId}`);
    const [{ data: tasks, error }, { data: staff }, { data: taken }, { data: { session } }, role] = await Promise.all([
      own,
      names || readStaff(),
      projectId ? sb.from('project_photos').select('id, url, task_id').eq('project_id', projectId).not('task_id', 'is', null).order('created_at') : { data: [] },
      sb.auth.getSession(),
      getMyRole(),
      loadUrgent(),
    ]);
    if (error) throw error;
    // A task carried from an earlier job shows that job's photos of it
    const carried = (tasks || []).filter((t) => t.source_task_id);
    const photos = taken || [];
    if (carried.length) {
      const { data: theirs } = await sb.from('project_photos').select('id, url, task_id').in('task_id', carried.map((t) => t.source_task_id)).order('created_at');
      (theirs || []).forEach((p) => carried.filter((t) => t.source_task_id === p.task_id).forEach((t) => photos.push({ ...p, task_id: t.id })));
    }
    // canBook: only Admin, Finance and Sales get "Required before..." on an open task, and the Schedule (item 159)
    return { projectId: projectId || null, tasks: tasks || [], staff: staff || [], photos, userId: session?.user?.id || null, role, canBook: isPricingRole(role), blocked: null, err: null, redraw, after };
  }

  // The Add task screen and an opened task: fetched on the first tap
  const loadPanel = () => Promise.all([
    loadJsOnce('/js/task-panel.js?v=2', () => !!window.taskPanel),
    loadJsOnce('/js/grow-box.js?v=4', () => typeof growBoxes === 'function'),
    loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function'),
    loadUrgent(),
  ]).then(() => window.taskPanel);

  window.teTasks = { LISTS, KINDS, ROLES, listOf, kindOf, stepType, kidsOf, parentOf, isApart, crewList, sort, titleOf, fromOf, withFrom, splitLines, plural, today, isLate, dayOf, nameOf, doneToday, bits, row, blockedHtml, save, steady, wire, readStaff, loadStore, loadPanel };
})();
