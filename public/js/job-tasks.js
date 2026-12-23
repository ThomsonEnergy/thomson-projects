// The tasks on a job (item 201): Before you leave (gear to pack), On site checklist (the work) and
// Other tasks (Office, Handover paperwork, Saved for next visit), in #job-tasks-list on project.html.
// Gear for a task is a subtask on the Before you leave list: it shows there under "For: <task>", and
// its task says "Gear: 1 of 2 packed". Nothing moves between the lists by itself.
//   loadJobTasks(projectId, { isJob })   reads and draws them; again after anything changes them
//                                        (js/supabase-client.js calls it once solar tasks are made)
//   showJobTask(id)                      unfolds whatever hides a task and returns its row (the job
//                                        search, and Needs attention in js/job-tiles.js)
// On a phone (item 197) the list to do now is open and amber: Before you leave until every box is ticked,
// and until then On site checklist is one closed line. That opens by itself once the leaving list is done or
// empty, or the person is clocked in as On site ('te-job-clock', js/job-quick-bar.js). A finished leaving
// list is one green line. A laptop has both open.
// The rows, ticking and saving are js/task-core.js; Add task and an opened task are js/task-panel.js.
// The list element keeps what was read as _jt, for Needs attention (js/job-tiles.js).
(function () {
  const T = window.teTasks;
  const FIRST = 8; // open lines shown before "Show all"
  const showAll = new Set(), doneOpen = new Set(), groupOpen = new Map(); // what a person has unfolded, by list
  let otherOpen = null; // null: opens by itself when it should
  let onsiteOpen = null, leavingOpen = false; // a phone: On site opened or closed by hand, the green line unfolded
  let clockedOnSite = false;
  const phone = matchMedia('(max-width: 900px)');
  let isJob = true;

  const GROUPS = [
    { key: 'office', label: 'Office', of: (t) => !t.for_next_visit && t.task_type !== 'handover' },
    { key: 'handover', label: 'Handover paperwork', of: (t) => !t.for_next_visit && t.task_type === 'handover' },
    { key: 'next', label: 'Saved for next visit', of: (t) => !!t.for_next_visit },
  ];

  // ---------- one line ----------
  function lineHtml(store, t, { sub = false, forTask = false } = {}) {
    const kids = T.kidsOf(store, t.id);
    const steps = kids.filter((k) => !T.isApart(k, t));
    const gear = kids.filter((k) => T.isApart(k, t) && k.task_type === 'leaving');
    const meta = [];
    if (T.fromOf(t)) meta.push(`From last visit, ${escapeHtml(T.fromOf(t))}`);
    const who = t.assigned_to_user_id ? T.nameOf(store, t.assigned_to_user_id) : t.assigned_to_role ? `Anyone in ${t.assigned_to_role}` : '';
    if (who) meta.push(escapeHtml(who));
    if (t.due_date) meta.push(`<span${T.isLate(t) ? ' class="tk-red"' : ''}>Due ${T.dayOf(t.due_date)}</span>`);
    if (steps.length) meta.push(`${steps.filter((k) => k.completed).length} of ${T.plural(steps.length, 'subtask')} done`);
    const pics = store.photos.filter((p) => p.task_id === t.id).length;
    if (pics) meta.push(T.plural(pics, 'photo'));
    meta.push(...T.bits(store, t));
    if (gear.length) {
      const packed = gear.filter((k) => k.completed).length;
      meta.push(packed === gear.length ? '<span class="tk-green">Gear: packed</span>' : `Gear: ${packed} of ${gear.length} packed`);
    }
    if (forTask) meta.push(`For ${escapeHtml(T.titleOf(T.parentOf(store, t)))}`);
    const star = `<button type="button" class="tk-star${t.starred ? ' on' : ''}" data-id="${t.id}" aria-pressed="${!!t.starred}" title="${t.starred ? 'Remove star' : 'Star this task'}">${t.starred ? '&#9733;' : '&#9734;'}</button>`;
    return T.row(store, t, { meta, right: star, sub, below: T.blockedHtml(store, t) });
  }

  // ---------- the lines of one list ----------
  // Lines ticked today stay where they are, crossed out; older ones are folded into Completed (N).
  const isOld = (t) => t.completed && !T.doneToday(t);
  // own: the tasks of this list. apart: subtasks shown here although their task is on another list.
  function linesOf(store, own, apart) {
    const now = [], old = [];
    const put = (t, opts) => (isOld(t) ? old : now).push({ t, html: () => lineHtml(store, t, isOld(t) && T.parentOf(store, t) ? { forTask: true } : opts) });
    own.sort(T.sort).forEach((t) => {
      put(t);
      // a step still open under a task that is folded away says which task, or it would look like the next one's
      T.kidsOf(store, t.id).filter((k) => !T.isApart(k, t)).forEach((k) => put(k, isOld(t) ? { forTask: true } : { sub: true }));
    });
    const heads = [...new Set(apart.map((t) => t.parent_task_id))].map((id) => store.tasks.find((p) => p.id === id)).sort(T.sort);
    heads.forEach((p) => {
      const mine = apart.filter((k) => k.parent_task_id === p.id).sort(T.sort);
      if (mine.some((k) => !isOld(k))) now.push({ html: () => `<p class="tk-for">For: <b>${escapeHtml(T.titleOf(p))}</b></p>` });
      mine.forEach((k) => put(k));
    });
    old.sort((a, b) => String(b.t.completed_at).localeCompare(String(a.t.completed_at)));
    return { now, old, open: now.filter((l) => l.t && !l.t.completed).length };
  }
  function linesHtml(key, { now, old, open }) {
    const all = showAll.has(key) || open <= FIRST;
    let seen = 0;
    let shown = all ? now : now.filter((l) => { if (seen >= FIRST) return false; if (l.t && !l.t.completed) seen += 1; return true; });
    if (!all && shown.length && !shown[shown.length - 1].t) shown = shown.slice(0, -1); // a "For:" with nothing under it
    const showOld = doneOpen.has(key);
    return `${shown.map((l) => l.html()).join('') || `<p class="tk-none">${old.length ? 'All done.' : 'Nothing on this list.'}</p>`}
      ${all ? '' : `<button type="button" class="tk-link" data-all="${key}">Show all ${open}</button>`}
      ${old.length ? `<button type="button" class="tk-link quiet" data-done="${key}" aria-expanded="${showOld}">Completed (${old.length}) ${showOld ? '&#9652;' : '&#9662;'}</button>${showOld ? old.map((l) => l.html()).join('') : ''}` : ''}`;
  }

  // ---------- the three cards ----------
  const pill = (n, amber) => `<span class="tk-pill${amber && n ? ' amber' : n ? '' : ' ok'}">${n ? `${n} to do` : 'All done'}</span>`;
  const head = (title, list, right) => `<div class="tk-head"><h2>${title}</h2>${right}<button type="button" class="secondary tk-add" data-add="${list}"${list === 'onsite' ? ' id="add-task-btn"' : ''}>+ Add</button></div>`;
  const card = (key, inner, cls = '') => `<div class="card tk-list ${cls}" data-list="${key}">${inner}</div>`;

  // Red words on the closed line: what cannot wait in there
  function alarms(open) {
    const n = (list, word) => (list.length ? [`${list.length} ${word}`] : []);
    return [...n(open.filter((t) => t.required_before_scheduling), 'required'), ...n(open.filter(T.isLate), 'overdue'), ...n(open.filter((t) => t.urgent), 'urgent')];
  }
  function otherHtml(store, tops) {
    const groups = GROUPS.map((g) => {
      const own = tops.filter(g.of);
      return { ...g, own, lines: linesOf(store, own, []) };
    });
    const open = groups.flatMap((g) => g.lines.now.filter((l) => !l.t.completed).map((l) => l.t));
    const mine = (list) => list.some((t) => t.assigned_to_user_id === store.userId);
    const show = otherOpen ?? ((store.canBook && open.length > 0) || mine(open));
    const total = groups.reduce((n, g) => n + g.lines.open, 0);
    const red = alarms(open).join(', ');
    const words = groups.filter((g) => g.lines.open).map((g) => ({ office: 'office', handover: 'handover', next: 'next visit' }[g.key]));
    const said = !total ? 'None' : red ? `${total}, <span class="tk-red">${red}</span>` : `${total}, ${[words.slice(0, -1).join(', '), words[words.length - 1]].filter(Boolean).join(' and ')}`;
    if (!show) return card('other', foldHtml('data-other', 'Other tasks', said), 'shut');
    const body = groups.filter((g) => g.own.length).map((g) => {
      const openHere = g.lines.now.filter((l) => !l.t.completed).map((l) => l.t);
      const unfold = groupOpen.get(g.key) ?? (g.key === 'office' || mine(openHere) || alarms(openHere).length > 0);
      return `<div class="tk-group" data-group="${g.key}">
        <button type="button" class="tk-link quiet" data-unfold="${g.key}" aria-expanded="${unfold}">${g.label}${unfold ? '' : `, ${g.lines.open || 'all done'}`} ${unfold ? '&#9652;' : '&#9662;'}</button>
        ${unfold ? linesHtml(g.key, g.lines) : ''}</div>`;
    }).join('');
    return card('other', `<div class="tk-head"><button type="button" class="tk-shut" data-other aria-expanded="true"><h2>Other tasks</h2> &#9652;</button>${total ? pill(total) : ''}<button type="button" class="secondary tk-add" data-add="other">+ Add</button></div>${body || '<p class="tk-none">Nothing on this list.</p>'}`);
  }

  // One closed line that opens on a tap: Other tasks, and on a phone On site checklist and a finished Before you leave
  const foldHtml = (attr, title, said) => `<button type="button" class="tk-fold" ${attr} aria-expanded="false"><b>${title}</b><span>${said} &#9662;</span></button>`;
  function crewCards(leaving, onsite, any) {
    const small = phone.matches;
    const leavingDone = any(leaving) && !leaving.open;
    const total = leaving.now.filter((l) => l.t).length + leaving.old.length;
    const none = '<span class="tk-pill">None</span>';
    const cards = [];
    if (isJob || any(leaving)) {
      if (small && leavingDone && !leavingOpen) cards.push(card('leaving', foldHtml('data-packed', `&#10003; Before you leave: ${total > 1 ? `all ${total}` : ''} done`, ''), 'shut packed'));
      else if (small && !any(leaving)) cards.push(card('leaving', head('Before you leave', 'leaving', none), 'bare'));
      else cards.push(card('leaving', head('Before you leave', 'leaving', any(leaving) ? pill(leaving.open, true) : '') + linesHtml('leaving', leaving) + (small && leavingDone ? '<button type="button" class="tk-link quiet" data-packed aria-expanded="true">Close &#9652;</button>' : ''), leaving.open ? 'amber' : ''));
    }
    const show = !small || (onsiteOpen ?? (!leaving.open || clockedOnSite));
    if (!show) cards.push(card('onsite', foldHtml('data-onsite', 'On site checklist', onsite.open ? `${onsite.open} to do` : any(onsite) ? 'All done' : 'None'), 'shut'));
    else if (small && !any(onsite)) cards.push(card('onsite', head('On site checklist', 'onsite', none), 'bare'));
    else cards.push(card('onsite', head('On site checklist', 'onsite', any(onsite) ? pill(onsite.open, small) : '') + linesHtml('onsite', onsite), small && onsite.open && !leaving.open ? 'amber' : ''));
    return cards.join('');
  }

  function draw(el) {
    const store = el._jt;
    const tops = store.tasks.filter((t) => !T.parentOf(store, t));
    const apart = store.tasks.filter((t) => T.isApart(t, T.parentOf(store, t)));
    const on = (list) => tops.filter((t) => !t.for_next_visit && T.listOf(t) === list);
    const leaving = linesOf(store, on('leaving'), apart.filter((t) => t.task_type === 'leaving'));
    const onsite = linesOf(store, on('onsite'), apart.filter((t) => t.task_type !== 'leaving'));
    const any = (l) => l.now.length || l.old.length;
    el.innerHTML = [
      crewCards(leaving, onsite, any),
      otherHtml(store, tops.filter((t) => t.for_next_visit || T.listOf(t) === 'other')),
    ].join('');
    teUrgent.fill(el);
  }

  // The header badge follows a stage move the database made (Awaiting Our Action to Ready to Book, handover; item 62)
  async function stageBadge(projectId) {
    const badge = document.getElementById('pipeline-stage-badge');
    if (!badge) return;
    const { data: p } = await supabaseClient.from('projects').select('pipeline_stage').eq('id', projectId).maybeSingle();
    if (!p || !p.pipeline_stage) return;
    if (badge.tagName === 'SELECT') badge.value = p.pipeline_stage; else badge.textContent = pipelineStageLabel(p.pipeline_stage); // a dropdown for pricing roles (js/job-stage.js)
  }

  // ---------- taps ----------
  function openTask(el, id) {
    T.loadPanel().then((panel) => panel.open(id, { getStore: () => el._jt, isQuote: !isJob, reload: () => loadJobTasks(el._projectId), edited: () => stageBadge(el._projectId) }), (err) => showToast(friendlyError(err), { error: true }));
  }
  function addTask(projectId, list) {
    T.loadPanel().then((panel) => panel.add({ projectId, list, isQuote: !isJob, added: () => loadJobTasks(projectId) }), (err) => showToast(friendlyError(err), { error: true }));
  }
  function wire(el) {
    if (el._wired) return;
    el._wired = true;
    T.wire(el, () => el._jt, (id) => openTask(el, id));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const flip = (set, key) => (set.has(key) ? set.delete(key) : set.add(key));
      const { add, all, done, unfold } = b.dataset;
      if (add) { addTask(el._projectId, add); return; }
      if (all) showAll.add(all);
      else if (done) flip(doneOpen, done);
      else if (unfold) groupOpen.set(unfold, b.getAttribute('aria-expanded') !== 'true');
      else if ('packed' in b.dataset) leavingOpen = b.getAttribute('aria-expanded') !== 'true';
      else if ('onsite' in b.dataset) onsiteOpen = true;
      else if ('other' in b.dataset) otherOpen = b.getAttribute('aria-expanded') !== 'true';
      else return;
      draw(el);
    });
  }

  const redraw = () => { const el = document.getElementById('job-tasks-list'); if (el && el._jt) draw(el); };
  document.addEventListener('te-job-clock', (e) => { if (e.detail.onSite !== clockedOnSite) { clockedOnSite = e.detail.onSite; if (phone.matches) redraw(); } });
  phone.addEventListener('change', redraw);

  window.loadJobTasks = async function loadJobTasks(projectId, opts) {
    const el = document.getElementById('job-tasks-list');
    if (!el) return;
    if (opts) isJob = opts.isJob !== false;
    el._projectId = projectId;
    wire(el);
    // + Add is there from the start, and still there when the read fails
    const frame = (inner) => { el.innerHTML = card('onsite', head('On site checklist', 'onsite', '') + inner); };
    const again = !!el._jt; // something was added, moved or deleted: that can move the job's stage too
    if (!again) frame('<div class="te-shimmer"></div><div class="te-shimmer"></div>');
    try {
      const next = await T.loadStore({ projectId, redraw: () => draw(el), after: (t, done) => (done && t.recurrence ? loadJobTasks(projectId) : null, stageBadge(projectId)) });
      if (again) Object.assign(next, { err: el._jt.err, blocked: el._jt.blocked });
      el._jt = next;
    } catch (err) {
      if (again) { showToast(friendlyError(err), { error: true }); return; } // what was read stays on screen
      frame(`<div class="error-box">${escapeHtml(friendlyError(err))}</div>`);
      return;
    }
    draw(el);
    if (again) stageBadge(projectId);
    T.loadPanel().catch(() => {}); // here before the signal goes: a task still opens on site. A tap tries again.
  };

  window.showJobTask = function showJobTask(id) {
    const el = document.getElementById('job-tasks-list');
    const row = () => el && el.querySelector(`.tk-item[data-id="${id}"]`);
    if (el && el._jt && !row()) {
      ['leaving', 'onsite', ...GROUPS.map((g) => g.key)].forEach((k) => { showAll.add(k); doneOpen.add(k); });
      GROUPS.forEach((g) => groupOpen.set(g.key, true));
      otherOpen = true;
      onsiteOpen = true;
      leavingOpen = true;
      draw(el);
    }
    return row() || el;
  };
})();
