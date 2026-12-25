// The tasks on a job (items 201 and 217), in #job-tasks-list on project.html, phone and laptop the same:
//   Before you leave      the gear the AI finds on the two lists below that name some (js/job-pack.js). Ticked
//                         when it is packed, never edited here.
//   On site checklist     always there
//   Handover paperwork    its own open card, when the job has any
//   Office, Next visit    one closed line each, when there is something in them. Office opens by itself for
//                         Admin, Finance and Sales, and either one when a task in it is yours.
// A list shows three open tasks and "4 more to do"; opened out it scrolls in its own area. A tick drops a line to
// the bottom, and from three those fold into Completed (3). Subtasks sit under their task: open on the first task
// and on yours, one line under the others. What a person folds or opens lasts until the page is left.
//   loadJobTasks(projectId, { isJob })   reads and draws them; again after anything changes them
//                                        (js/supabase-client.js calls it once solar tasks are made)
//   showJobTask(id)                      unfolds whatever hides a task and returns its row (the job
//                                        search, Needs attention in js/job-tiles.js, js/land-on.js)
//   ?list=onsite                         lands on that list, opened out (a job's line on Home and My Day)
// The rows, ticking, order and saving are js/task-core.js; dragging is js/task-drag.js; Add task and an opened task
// are js/task-panel.js. The list element keeps what was read as _jt, for Needs attention (js/job-tiles.js).
(function () {
  const T = window.teTasks;
  const FIRST = 3; // open lines shown before "4 more to do", and subtasks before "9 more subtasks"
  const SUBS_SCROLL = 6; // subtasks opened out past this many scroll in their own area
  const TITLES = { pack: 'Before you leave', onsite: 'On site checklist', handover: 'Handover paperwork', office: 'Office', next: 'Saved for next visit' };
  const ADDS = { office: 'prejob' }; // the list + Add starts on, when it is not the card's own
  const cardOf = (t) => ({ onsite: 'onsite', handover: 'handover', next: 'next' }[T.listOf(t)] || 'office'); // a quote's own tasks are office ones
  const allOpen = new Set(), doneOpen = new Set(); // lists opened out, and their Completed (3): a card's key, or a task's id for its subtasks
  const cardOpen = new Map(), subs = new Map(); // a card opened or closed by hand; a task's subtasks: 'shut', 'some' or 'all'
  let isJob = true, pack = null, tried = false, packed = new Map(), drags = [], later = 0; // tried: whether js/job-pack.js has had its chance to load. packed: by task, what is ticked on Before you leave

  // ---------- one list ----------
  const arrow = (up) => (up ? '&#9652;' : '&#9662;');
  // What is in its place, in order, and what is done, newest first
  function split(store, tasks) {
    const live = tasks.filter((t) => T.inPlace(store, t)).sort(T.sort);
    const done = tasks.filter((t) => !live.includes(t)).sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at)));
    return { live, done, open: live.filter((t) => !t.completed).length };
  }
  // Up to two done lines show, from three they are folded together
  function doneHtml(key, done, lineOf) {
    if (done.length < 3) return done.map(lineOf).join('');
    const on = doneOpen.has(key);
    return `<button type="button" class="tk-link quiet" data-done="${key}" aria-expanded="${on}">Completed (${done.length}) ${arrow(on)}</button>${on ? done.map(lineOf).join('') : ''}`;
  }
  const order = (key, html) => `<div class="tk-order" data-order="${key}">${html}</div>`; // the rows that can be dragged
  const canDrag = (live) => live.length > 1 && typeof dragRows === 'function';

  function lineHtml(store, t, { sub = false, first = false, drag = false } = {}) {
    const kids = T.kidsOf(store, t.id), meta = [];
    if (T.fromOf(t)) meta.push(`From last visit, ${escapeHtml(T.fromOf(t))}`);
    if (t.completed && kids.length) meta.push(T.plural(kids.length, 'subtask'));
    const pics = store.photos.filter((p) => p.task_id === t.id).length;
    if (pics) meta.push(T.plural(pics, 'photo'));
    meta.push(...T.bits(store, t));
    if (packed.has(t.id)) meta.push(jobPack.packedHtml(packed.get(t.id)));
    return T.row(store, t, { meta, sub, right: drag ? dragGrip(T.titleOf(t)) : '', below: t.completed || !kids.length ? '' : subsHtml(store, t, kids, first) });
  }

  // ---------- subtasks ----------
  const modeOf = (store, t, kids, first) => subs.get(t.id) || (first || T.isMine(store, t) || kids.some((k) => !k.completed && T.isMine(store, k)) ? 'some' : 'shut');
  function subsHtml(store, t, kids, first) {
    const { live, done, open } = split(store, kids), ticked = kids.filter((k) => k.completed).length;
    const blocked = store.blocked === t.id && open;
    const mode = blocked && modeOf(store, t, kids, first) === 'shut' ? 'some' : modeOf(store, t, kids, first), shut = mode === 'shut';
    const lineOf = (k) => lineHtml(store, k, { sub: true });
    const drag = canDrag(live);
    const shown = mode === 'all' ? live : live.slice(0, FIRST), more = live.slice(shown.length).filter((k) => !k.completed).length;
    const rows = shown.length ? order(t.id, shown.map((k) => lineHtml(store, k, { sub: true, drag })).join('')) : '';
    const body = mode === 'all'
      ? `${T.scrollBox(t.id, rows + doneHtml(t.id, done, lineOf), '.tk-item:not(.done)', 'subs')}${live.length > FIRST ? `<button type="button" class="tk-link" data-subs="${t.id}" data-to="some">Show less ${arrow(true)}</button>` : ''}`
      : `${rows}${more ? `<button type="button" class="tk-link" data-subs="${t.id}" data-to="all">${T.plural(more, 'more subtask')} ${arrow()}</button>` : ''}${doneHtml(t.id, done, lineOf)}`;
    return `<div class="tk-kids${blocked ? ' blocked' : ''}">${blocked ? T.blockedText(open) : ''}
      <button type="button" class="tk-count" data-subs="${t.id}" data-to="${shut ? 'some' : 'shut'}" aria-expanded="${!shut}"><b>${ticked} of ${T.plural(kids.length, 'subtask')} done</b><i><s style="width:${Math.round((ticked / kids.length) * 100)}%"></s></i>${shut && open ? pill(open) : ''}<u>${arrow(!shut)}</u></button>
      ${shut ? '' : body}</div>`;
  }
  // The rows of a card
  function rowsHtml(store, key, tasks) {
    const { live, done, open } = split(store, tasks);
    const lineOf = (t) => lineHtml(store, t), drag = canDrag(live);
    const out = allOpen.has(key) && live.length > FIRST;
    const shown = out ? live : live.slice(0, FIRST), more = live.slice(shown.length).filter((t) => !t.completed).length;
    const rows = `${shown.length ? order(key, shown.map((t, i) => lineHtml(store, t, { first: !i, drag })).join('')) : ''}`;
    if (!live.length && !done.length) return '<p class="tk-none">Nothing on this list.</p>';
    if (!out) return `${rows}${more ? `<button type="button" class="tk-more-btn" data-all="${key}">${more} more to do ${arrow()}</button>` : ''}${doneHtml(key, done, lineOf)}`;
    // never a scroll inside a scroll: with a long list of subtasks opened out, the card is as long as it is
    const flat = live.some((t) => subs.get(t.id) === 'all' && T.kidsOf(store, t.id).length > SUBS_SCROLL);
    return `${T.scrollBox(key, rows + doneHtml(key, done, lineOf), '.tk-item:not(.sub):not(.done)', flat ? 'flat' : '')}<button type="button" class="tk-link" data-all="${key}">Show less ${arrow(true)}</button>`;
  }

  // ---------- the cards ----------
  const pill = (n) => `<span class="tk-pill ${n ? 'amber' : 'ok'}">${n ? `${n} to do` : 'All done'}</span>`;
  const card = (key, inner, cls = '') => `<div class="card tk-list ${cls}" data-list="${key}">${inner}</div>`;
  const addBtn = (key) => `<button type="button" class="secondary tk-add" data-add="${ADDS[key] || key}"${key === 'onsite' ? ' id="add-task-btn"' : ''}>+ Add</button>`;
  const head = (key, right) => `<div class="tk-head"><h2>${TITLES[key]}</h2>${right}${addBtn(key)}</div>`;
  const openCount = (tasks) => tasks.filter((t) => !t.completed).length;
  const openHtml = (store, key, tasks) => card(key, head(key, tasks.length ? pill(openCount(tasks)) : '') + rowsHtml(store, key, tasks));

  // Office and Next visit: one line, with the red words that cannot wait in there
  function alarms(open) {
    const n = (list, word) => (list.length ? [`${list.length} ${word}`] : []);
    return [...n(open.filter((t) => t.required_before_scheduling), 'required'), ...n(open.filter(T.isLate), 'overdue'), ...n(open.filter((t) => t.urgent), 'urgent')].join(', ');
  }
  function foldHtml(store, key, tasks) {
    const open = tasks.filter((t) => !t.completed);
    const show = cardOpen.get(key) ?? (open.length > 0 && ((key === 'office' && store.canBook) || open.some((t) => T.isMine(store, t))));
    if (show) return card(key, `<div class="tk-head"><button type="button" class="tk-shut" data-card="${key}" aria-expanded="true"><h2>${TITLES[key]}</h2> ${arrow(true)}</button>${pill(open.length)}${addBtn(key)}</div>${rowsHtml(store, key, tasks)}`);
    const red = alarms(open);
    return card(key, `<button type="button" class="tk-fold" data-card="${key}" aria-expanded="false"><b>${TITLES[key]}</b><span>${red ? `<em class="tk-red">${red}</em>` : ''}${pill(open.length)} ${arrow()}</span></button>`, 'shut');
  }

  // Before you leave. Three things, then "4 more to pack", the same as the lists under it.
  function packHtml() {
    if (!isJob) return '';
    const quiet = (words) => card('pack', `<p>${window.jobPack ? jobPack.tag : ''} ${words}</p>`, 'quiet');
    if (!pack) return quiet(tried ? 'Could not check the lists for gear, read the checklist' : 'Reading the lists for gear to pack');
    const { rows, unread, busy } = pack.view(), left = rows.filter((r) => !r.packed_at).length;
    if (!rows.length) return quiet(busy ? 'Reading the lists for gear to pack' : unread ? 'Could not check the lists for gear, read the checklist' : 'Nothing on the lists to pack');
    const allPacked = !left && !unread && !busy, show = cardOpen.get('pack');
    const rowOf = (r) => jobPack.rowHtml(r, { from: true });
    if (allPacked && !show) return card('pack', `<button type="button" class="tk-fold" data-card="pack" aria-expanded="false"><b>&#10003; Before you leave: packed</b><span>AI suggestion ${arrow()}</span></button>`, 'shut packed');
    const all = allOpen.has('pack'), more = all ? 0 : rows.length - FIRST;
    return card('pack', `<div class="tk-head"><h2>${TITLES.pack}</h2>${left ? jobPack.pill(left) : ''}${allPacked ? `<button type="button" class="tk-link quiet" data-card="pack" aria-expanded="true">Close ${arrow(true)}</button>` : ''}</div>
      <p class="tk-say-so">${jobPack.tag} <span>${unread ? '<span class="tk-red">Some lines could not be checked for gear, read the checklist</span>' : 'It can miss some, so read the checklist too'}</span></p>
      ${all && rows.length > FIRST ? `${T.scrollBox('pack', rows.map(rowOf).join(''), '.tk-item:not(.done)')}<button type="button" class="tk-link" data-all="pack">Show less ${arrow(true)}</button>` : rows.slice(0, FIRST).map(rowOf).join('')}
      ${more > 0 ? `<button type="button" class="tk-more-btn" data-all="pack">${more} more to pack ${arrow()}</button>` : ''}`, 'ai');
  }

  function draw(el) {
    clearTimeout(later);
    if (drags.some((d) => d.busy())) { later = setTimeout(() => draw(el), 200); return; } // a line is held: the finger keeps it
    const store = el._jt, tops = store.tasks.filter((t) => !T.parentOf(store, t));
    const on = (key) => tops.filter((t) => cardOf(t) === key);
    packed = new Map((pack ? pack.view().rows : []).filter((r) => r.packed_at).map((r) => [r.task_id, r]));
    const cards = [packHtml(), openHtml(store, 'onsite', on('onsite'))];
    if (on('handover').length) cards.push(openHtml(store, 'handover', on('handover')));
    ['office', 'next'].forEach((key) => { if (on(key).length) cards.push(foldHtml(store, key, on(key))); });
    T.keep(el, () => { el.innerHTML = cards.join(''); });
    drags = typeof dragRows !== 'function' ? [] : [...el.querySelectorAll('[data-order]')].filter((box) => box.children.length > 1).map((box) => dragRows(box, {
      row: '.tk-item', name: '.tk-title',
      onDrop: (keys, id) => { // on what is read now: that can have changed while the line was held
        const now = el._jt, key = box.dataset.order;
        return T.reorder(now, key in TITLES ? now.tasks.filter((t) => !T.parentOf(now, t) && cardOf(t) === key) : T.kidsOf(now, key), keys.filter((k) => now.tasks.some((t) => t.id === k)), id);
      },
    }));
    teUrgent.fill(el);
  }

  // The header badge follows a stage move the database made (Awaiting Our Action to Ready to Book, handover; item 62),
  // and so does Assigned to: a job that gets to Ready to Book goes to whoever books (item 225, js/assigned-to.js)
  async function stageBadge(projectId) {
    const badge = document.getElementById('pipeline-stage-badge');
    if (!badge) return;
    const { data: p } = await supabaseClient.from('projects').select('pipeline_stage, next_step_person').eq('id', projectId).maybeSingle();
    if (!p || !p.pipeline_stage) return;
    const assigned = document.getElementById('job-assigned');
    if (assigned && assigned.nowWith) assigned.nowWith(p.next_step_person);
    if (badge.tagName === 'SELECT') badge.value = p.pipeline_stage; else badge.textContent = pipelineStageLabel(p.pipeline_stage); // a dropdown for pricing roles (js/job-stage.js)
  }

  // ---------- taps ----------
  function openTask(el, id) {
    const edited = () => { stageBadge(el._projectId); const v = pack && pack.view(); if (v && (v.unread || v.busy)) pack.look(); }; // new words are read again
    T.loadPanel().then((panel) => panel.open(id, { getStore: () => el._jt, isQuote: !isJob, reload: () => loadJobTasks(el._projectId), edited }), (err) => showToast(friendlyError(err), { error: true }));
  }
  function addTask(projectId, list) {
    T.loadPanel().then((panel) => panel.add({ projectId, list, isQuote: !isJob, added: () => loadJobTasks(projectId) }), (err) => showToast(friendlyError(err), { error: true }));
  }
  // One list of subtasks is opened out at a time: the others go back to how they start
  function setSubs(id, to) {
    if (to === 'all') [...subs].forEach(([k, v]) => { if (v === 'all') subs.delete(k); });
    subs.set(id, to);
  }
  function wire(el) {
    if (el._wired) return;
    el._wired = true;
    T.wire(el, () => el._jt, (id) => openTask(el, id));
    el.addEventListener('change', (e) => { if (e.target.dataset.pack) pack.tick(e.target.dataset.pack, e.target.checked); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const flip = (set, key) => (set.has(key) ? set.delete(key) : set.add(key));
      const { add, all, done, subs: of, to, card: key } = b.dataset;
      if (add) { addTask(el._projectId, add); return; }
      if (all) flip(allOpen, all);
      else if (done) flip(doneOpen, done);
      else if (of) { setSubs(of, to); if (to === 'shut' && el._jt.blocked === of) el._jt.blocked = null; }
      else if (key) cardOpen.set(key, b.getAttribute('aria-expanded') !== 'true');
      else return;
      draw(el);
    });
  }

  // ?list=onsite, once: the card opened out, at the top of the screen
  function landOnList(el) {
    const url = new URL(location.href), key = url.searchParams.get('list');
    if (!key) return;
    url.searchParams.delete('list');
    history.replaceState(history.state, '', url);
    if (!(key in TITLES)) return;
    allOpen.add(key);
    draw(el);
    const at = () => el.querySelector(`[data-list="${key}"]`);
    if (at()) loadLandOn().then(() => landWhen(() => { if (window.jobTiles && at()) jobTiles.reveal(at()); return at(); }), () => at().scrollIntoView());
  }

  window.loadJobTasks = async function loadJobTasks(projectId, opts) {
    const el = document.getElementById('job-tasks-list');
    if (!el) return;
    if (opts) isJob = opts.isJob !== false;
    el._projectId = projectId;
    wire(el);
    // + Add is there from the start, and still there when the read fails
    const frame = (inner) => { el.innerHTML = card('onsite', head('onsite', '') + inner); };
    const again = !!el._jt; // something was added, moved or deleted: that can move the job's stage too
    if (!again) frame('<div class="te-shimmer"></div><div class="te-shimmer"></div>');
    const parts = Promise.all([T.loadDrag(), loadJsOnce('/js/job-pack.js?v=1', () => !!window.jobPack)]).catch(() => {}); // no signal: the lists still show
    try {
      const next = await T.loadStore({ projectId, redraw: () => draw(el), after: (t, done) => (done && t.recurrence ? loadJobTasks(projectId) : null, stageBadge(projectId)) });
      if (again) Object.assign(next, { err: el._jt.err, blocked: el._jt.blocked, just: el._jt.just });
      el._jt = next;
    } catch (err) {
      if (again) { showToast(friendlyError(err), { error: true }); return; } // what was read stays on screen
      frame(`<div class="error-box">${escapeHtml(friendlyError(err))}</div>`);
      return;
    }
    draw(el); // the lists first: on a weak signal the rest can take a while
    await parts;
    tried = true;
    if (!pack && window.jobPack && isJob) pack = jobPack.watch({ ids: [projectId], userId: el._jt.userId, tasks: () => el._jt.tasks, changed: () => draw(el) });
    if (pack) pack.look(); // draws it again when it knows
    draw(el);
    if (!again) landOnList(el);
    if (again) stageBadge(projectId);
    T.loadPanel().catch(() => {}); // here before the signal goes: a task still opens on site. A tap tries again.
  };

  window.showJobTask = function showJobTask(id) {
    const el = document.getElementById('job-tasks-list');
    const row = (of) => el && el.querySelector(`.tk-item[data-id="${of}"]`);
    const store = el && el._jt, t = store && store.tasks.find((x) => x.id === id);
    if (!t || row(id)) return row(id) || el;
    const top = T.parentOf(store, t) || t, key = cardOf(top);
    cardOpen.set(key, true);
    allOpen.add(key);
    if (top.completed) doneOpen.add(key);
    if (top !== t) { setSubs(top.id, 'all'); if (t.completed) doneOpen.add(top.id); }
    draw(el);
    return row(id) || row(top.id) || el; // a subtask of a done task is under its task, which opens on a tap
  };
})();
