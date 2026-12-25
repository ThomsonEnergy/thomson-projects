// Tasks, the parts the job page and the Tasks page share (item 201): which list a task is on, how one
// row looks, and the one way a task is ticked and saved. Reads and writes job_tasks; plain functions on
// window.teTasks, no page of its own.
//   A store is what a page knows about its tasks:
//     { projectId, tasks, staff, photos, userId, role, canBook, blocked, err,
//       redraw(),            draws the page's rows again
//       after(t, done) }     what the page does once a tick is saved (optional)
//     and just, the ids ticked a moment ago: they keep their place for SETTLE_MS, so a wrong tap can be undone
//   loadStore({ projectId, taskId }) reads one from the database: a job's tasks, or the office tasks
//       (no job) with the family of taskId.
//   A job has four lists (item 217): On site, Handover paperwork, Office and Saved for next visit. Before you
//   leave is not one of them: the AI reads it off the first and the last (js/job-pack.js).
//   Rows can be folded to three and opened out to scroll in their own area: scrollBox, keep and wire.
// Used by js/job-tasks.js, js/job-pack.js, js/job-today.js, js/task-panel.js, tasks.html and my-day.html, and
// titleOf and gearLines on the server. Needs supabase-client.js and css/tasks.css; reorder needs a list drawn
// with js/task-drag.js.
(function () {
  // ---------- what the server uses too (_shared/job-pack-read.js) ----------
  const FROM = /^From ([JQ]\d+|an earlier job): /; // put on by the database (offer_next_visit_task)
  const titleOf = (t) => (t.source_task_id ? String(t.description || '').replace(FROM, '') : t.description || '');
  const sort = (a, b) => ((a.sort_order ?? 1e9) - (b.sort_order ?? 1e9)) || String(a.created_at).localeCompare(String(b.created_at));
  // The open lines the AI looks through for gear, in the order the lists have them: On site, then Saved for next
  // visit, each task with its subtasks. tasks: of one job or of several.
  function gearLines(tasks) {
    const ids = new Set(tasks.map((t) => t.id));
    return tasks.filter((t) => !ids.has(t.parent_task_id) && (t.for_next_visit || t.task_type === 'onsite'))
      .sort((a, b) => Number(!!a.for_next_visit) - Number(!!b.for_next_visit) || sort(a, b))
      .flatMap((t) => [t, ...tasks.filter((k) => k.parent_task_id === t.id).sort(sort)])
      .filter((t) => !t.completed && String(t.description || '').trim());
  }
  if (typeof window === 'undefined') { module.exports = { titleOf, gearLines }; return; }
  if (window.teTasks) return;

  const LISTS = { onsite: 'On site', handover: 'Handover', prejob: 'Office', next: 'Next visit', quote: 'Quote' };
  const SETTLE_MS = 1600;
  const ROLES = { admin: 'Admin', finance: 'Finance', sales: 'Sales', staff: 'Staff' };

  // ---------- which list ----------
  const listOf = (t) => (t.for_next_visit ? 'next' : LISTS[t.task_type] ? t.task_type : 'prejob');
  const typeOf = (list) => ({ task_type: list === 'next' ? 'onsite' : list, for_next_visit: list === 'next' });
  // a subtask is on its task's list, whatever it was saved as
  const kidsOf = (store, id) => store.tasks.filter((t) => t.parent_task_id === id).sort(sort);
  const parentOf = (store, t) => (t.parent_task_id && store.tasks.find((p) => p.id === t.parent_task_id)) || null;
  const isMine = (store, t) => !!store.userId && t.assigned_to_user_id === store.userId;
  // Still in its place: open, or ticked only a moment ago
  const inPlace = (store, t) => !t.completed || !!(store.just && store.just.has(t.id));

  // ---------- words ----------
  // "shed key,2 brackets" is two subtasks; the comma in "1,000 screws" is not a break
  const splitLines = (text) => String(text || '').split(/,(?!(?<=\d,)\d{3}(?!\d))|\n/).map((s) => s.trim()).filter(Boolean);
  const fromOf = (t) => ((t.source_task_id && String(t.description || '').match(FROM)) || [])[1] || '';
  const withFrom = (t, title) => (fromOf(t) ? `From ${fromOf(t)}: ${title}` : title);
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const today = () => sydneyDateKey(new Date());
  const isLate = (t) => !!t.due_date && !t.completed && t.due_date < today();
  const dayOf = (key) => new Date(`${key}T12:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', ...(key.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) });
  const nameOf = (store, id) => (store.staff.find((s) => s.id === id) || {}).full_name || 'Someone';
  const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' });
  const doneText = (store, t) => (t.completed_at ? `Done${t.completed_by ? ` by ${escapeHtml(nameOf(store, t.completed_by))}` : ''} ${dayOf(sydneyDateKey(new Date(t.completed_at)))}, ${timeOf(t.completed_at)}` : 'Done');

  // ---------- one row ----------
  // Who it is for: their initials and name, yours is blue and says You, nothing when it is for nobody
  function whoChip(store, t) {
    if (isMine(store, t)) return `<span class="tk-who me"><b>${initials(nameOf(store, t.assigned_to_user_id))}</b>You</span>`;
    const name = t.assigned_to_user_id ? nameOf(store, t.assigned_to_user_id) : '';
    if (name) return `<span class="tk-who"><b>${initials(name)}</b>${escapeHtml(name)}</span>`;
    const role = ROLES[t.assigned_to_role];
    return role ? `<span class="tk-who"><b>${role[0]}</b>Anyone in ${role}</span>` : '';
  }
  const initials = (name) => escapeHtml(name.trim().split(/\s+/).map((w) => w[0]).filter((c, i, all) => !i || i === all.length - 1).join('').toUpperCase());
  function dueText(t) {
    if (!t.due_date) return '';
    if (isLate(t)) return `<span class="tk-red">Overdue: ${dayOf(t.due_date)}</span>`;
    return !t.completed && t.due_date === today() ? '<b>Due today</b>' : `Due ${dayOf(t.due_date)}`;
  }
  // The line under a task's words: who it is for, when, urgent
  const tags = (store, t) => (t.completed ? '' : [whoChip(store, t), dueText(t), t.urgent ? teUrgent.mark : ''].filter(Boolean).join(' '));
  // The parts of the grey line every page shows the same way, as HTML
  function bits(store, t) {
    const out = [];
    if (t.completed) out.push(doneText(store, t));
    if (t.recurrence) out.push(`Repeats ${escapeHtml(t.recurrence)}`);
    if (t.schedule_assignment_id) out.push('On calendar');
    if (t.required_before_scheduling && !t.completed) out.push('<span class="tk-red">Required before scheduling</span>');
    return out;
  }
  const notesOpen = new Set(); // opened out with "more", until the page is left
  function notesHtml(t) {
    const words = !t.completed && String(t.notes || '').trim();
    return words ? `<div class="tk-notes${notesOpen.has(t.id) ? ' open' : ''}" data-notes="${t.id}"><p>${escapeHtml(words)}</p><button type="button" data-more>more</button></div>` : '';
  }
  // meta: the grey line, right: what sits at the end of the row (the dots, Pick up), below: HTML under it
  function row(store, t, { meta = [], right = '', below = '', sub = false } = {}) {
    const err = store.err && store.err.id === t.id ? `<div class="error-box tk-err">${escapeHtml(store.err.text)}</div>` : '';
    const line = tags(store, t);
    return `<div class="tk-item${sub ? ' sub' : ''}${t.completed ? ' done' : ''}" data-id="${t.id}" data-key="${t.id}">
      <div class="tk-row">
        <label class="tk-hit" title="${t.completed ? 'Mark as not done' : 'Tick off'}"><input type="checkbox" class="tk-box" data-id="${t.id}" aria-label="${escapeHtml(titleOf(t))}" ${t.completed ? 'checked' : ''} /></label>
        <div class="tk-main" data-open="${t.id}" role="button" tabindex="0">
          <div class="tk-title">${escapeHtml(titleOf(t))}</div>
          ${notesHtml(t)}
          ${line ? `<div class="tk-tags">${line}</div>` : ''}
          ${meta.length ? `<div class="tk-meta">${meta.join(' &middot; ')}</div>` : ''}
          ${t.urgent && !t.completed ? teUrgent.seenLine('task', t.id, t.assigned_to_user_id) : ''}
        </div>
        ${right}
      </div>${err}${below}
    </div>`;
  }
  // "Tick off its 1 open subtask first", with those subtasks there to tick
  const blockedText = (n) => `<p>Tick off its ${plural(n, 'open subtask')} first.</p>`;
  function blockedHtml(store, t) {
    const open = store.blocked === t.id && !t.completed ? kidsOf(store, t.id).filter((k) => !k.completed) : [];
    if (!open.length) return '';
    return `<div class="tk-blocked">${blockedText(open.length)}${open.map((k) => row(store, k, { sub: true })).join('')}</div>`;
  }

  // ---------- a long list in its own area ----------
  // Rows that scroll inside their card, with "Scroll for 16 more" under them. key: the same one each time it is
  // drawn, so it stays where it was scrolled to. count: which rows the button counts.
  const scrollBox = (key, html, count, cls = '') => `<div class="tk-scroll ${cls}" data-scroll="${key}" data-count="${count}">${html}</div><button type="button" class="tk-link tk-down" data-down hidden></button>`;
  function fitScroll(box) {
    const btn = box.nextElementSibling;
    if (!btn || !('down' in btn.dataset)) return;
    const over = box.scrollHeight - box.clientHeight > 4, floor = box.getBoundingClientRect().bottom - 12;
    const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
    btn.hidden = !over;
    btn.classList.toggle('end', end); // its place is kept, so nothing jumps at the last row
    box.classList.toggle('fade', over && !end);
    if (!over || end) return;
    const more = [...box.querySelectorAll(box.dataset.count)].filter((el) => el.getBoundingClientRect().bottom > floor).length;
    btn.innerHTML = `Scroll for ${more ? `${more} ` : ''}more &#9662;`;
  }
  function fit(el) {
    el.querySelectorAll('.tk-notes:not(.open)').forEach((n) => { const p = n.firstElementChild; n.classList.toggle('cut', p.scrollHeight > p.clientHeight + 2); });
    el.querySelectorAll('[data-scroll]').forEach(fitScroll);
  }
  // Draws el again with paint(), every area in it still scrolled to where it was
  function keep(el, paint) {
    const was = [...el.querySelectorAll('[data-scroll]')].map((b) => [b.dataset.scroll, b.scrollTop]);
    paint();
    was.forEach(([key, top]) => { const box = top && el.querySelector(`[data-scroll="${key}"]`); if (box) box.scrollTop = top; });
    fit(el);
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
    store.just = store.just || new Map(); // by task: the timer that drops it to the bottom
    clearTimeout(store.just.get(t.id));
    store.just.delete(t.id);
    if (done) store.just.set(t.id, setTimeout(() => { store.just.delete(t.id); store.redraw(); }, SETTLE_MS));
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

  // A drag has put some rows of a list in a new order. list: every task on it as it stands, keys: the rows that
  // were dragged among, in their new order. The rest keep their places. Saved all or nothing.
  async function reorder(store, list, keys, moved) {
    const some = new Set(keys), next = keys.slice();
    const ids = list.slice().sort(sort).map((t) => (some.has(t.id) ? next.shift() : t.id));
    const landed = ids.map((id, i) => begin(store.tasks.find((t) => t.id === id), { sort_order: i + 1 }));
    store.err = null;
    store.redraw();
    const err = await queued({ id: 'order' }, async () => {
      try { return (await supabaseClient.rpc('job_tasks_order', { p_ids: ids })).error; } catch (e) { return e; }
    });
    landed.forEach((done) => done(err));
    if (err) fail(store, moved, `Could not move that: ${friendlyError(err)}`);
    return !err;
  }

  // Ticks, "more", a long list's button, and a tap that opens a task, for any box of rows. open(id) is what a tap does; then(),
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
    wireAreas(el);
    el.addEventListener('click', (e) => {
      const main = !e.target.closest('a, button') && e.target.closest('[data-open]');
      if (main) open(main.dataset.open);
    });
    el.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open]')) { e.preventDefault(); open(e.target.dataset.open); }
    });
  }

  // The parts that need no store: a box of rows that are not tasks uses this alone (js/job-today.js)
  function wireAreas(el) {
    el.addEventListener('click', (e) => {
      const more = e.target.closest('[data-more]'), down = e.target.closest('[data-down]');
      if (more) { const n = more.parentElement; notesOpen.add(n.dataset.notes); n.classList.remove('cut'); n.classList.add('open'); fit(el); }
      if (down) { const box = down.previousElementSibling; box.scrollBy({ top: box.clientHeight * 0.8, behavior: 'smooth' }); }
    });
    el.addEventListener('scroll', (e) => { if (e.target.dataset && 'scroll' in e.target.dataset) fitScroll(e.target); }, true);
    // a closed tile has no size: measured again once it is opened, or the screen is turned
    new ResizeObserver(() => fit(el)).observe(el);
  }

  // ---------- reading ----------
  const loadStore = (opts) => steady(() => readStore(opts));
  async function readStore({ projectId, taskId, redraw = () => {}, after }) {
    const sb = supabaseClient;
    let own = sb.from('job_tasks').select('*').order('created_at', { ascending: true });
    if (projectId) own = own.eq('project_id', projectId);
    else own = own.is('project_id', null).or(`completed.eq.false,id.eq.${taskId},parent_task_id.eq.${taskId}`);
    const [{ data: tasks, error }, { data: staff }, { data: taken }, { data: { session } }, role] = await Promise.all([
      own,
      sb.from('profiles').select('id, full_name, active'),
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
    return { projectId: projectId || null, tasks: tasks || [], staff: staff || [], photos, userId: session?.user?.id || null, role, canBook: isPricingRole(role), blocked: null, err: null, just: new Map(), redraw, after };
  }

  const loadDrag = () => loadJsOnce('/js/motion.js?v=4', () => typeof edgeScroller === 'function').then(() => loadJsOnce('/js/task-drag.js?v=1', () => typeof dragRows === 'function'));
  // The Add task screen and an opened task: fetched on the first tap
  const loadPanel = () => Promise.all([
    loadJsOnce('/js/task-panel.js?v=3', () => !!window.taskPanel),
    loadJsOnce('/js/grow-box.js?v=4', () => typeof growBoxes === 'function'),
    loadDrag(),
    loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function'),
    loadUrgent(),
  ]).then(() => window.taskPanel);

  window.teTasks = { LISTS, ROLES, listOf, typeOf, kidsOf, parentOf, isMine, inPlace, gearLines, sort, titleOf, fromOf, withFrom, splitLines, plural, today, isLate, dayOf, timeOf, nameOf, tags, notesHtml, bits, row, blockedHtml, blockedText, scrollBox, keep, save, steady, reorder, wire, wireAreas, loadStore, loadDrag, loadPanel };
})();
