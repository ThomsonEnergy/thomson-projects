// "Before you leave" for the jobs a person is booked on today (item 197): the same list as on the job
// page, on Home and My Day, so it is seen in the morning. Drawn only when one of those jobs has gear on
// its list. With nothing to show, the element stays hidden and only the two small reads below are done.
//   jobToday.show({ el, userId, changed })   reads and draws in el. Call it again when the person comes
//                    back to the page: a read that fails leaves what is on screen and is tried again.
//                    changed(): a tick or a change to a task has saved (My Day's own task lists)
//   The first job, by booked time, with something left to pack is open; the others are a line under it.
//   All packed: one green line. From noon, when today is packed, tomorrow is one closed line.
//   On a laptop every one of them starts as one closed line.
// Who calls it: home.html and my-day.html, with loadJsOnce once it is known who is logged in.
// The rows and the ticking are js/task-core.js (css/tasks.css), fetched here only when they are needed;
// a tap on a task opens it in js/task-panel.js. Reads schedule_assignments and job_tasks; a tick writes
// job_tasks and the job's activity log (teTasks.setDone). Needs supabase-client.js. Look: css/job-today.css.
(function () {
  if (window.jobToday) return;
  const phone = matchMedia('(max-width: 900px)');
  const unfolded = new Set(); // what the person has opened: 'today', 'tomorrow', a job's key, 'old' + key
  const seenTomorrow = new Set(); // a job of tomorrow that was shown stays when it is packed here
  let T = null, root = null, me = null, changed = () => {};
  let jobs = [], day = '', withTomorrow = false, reading = 0, wait = 0, again = null, mainKey = '';

  const isPm = () => Number(new Date().toLocaleTimeString('en-GB', { timeZone: 'Australia/Sydney', hour: '2-digit' }).slice(0, 2)) >= 12;
  const timeText = (t) => (t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) : '');
  const find = (key) => jobs.find((j) => j.key === key);
  const css = (href) => new Promise((ok, fail) => {
    if (document.querySelector(`link[href="${href}"]`)) { ok(); return; }
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: ok });
    link.onerror = () => { link.remove(); fail(new TypeError('Failed to fetch')); };
    document.head.append(link);
  });

  // ---------- reading ----------
  // The person's jobs of these days, in booked order: one entry for a job booked twice in a day
  async function booked(days) {
    const { data, error } = await supabaseClient.from('schedule_assignments')
      .select('project_id, assignment_date, start_time, note, projects(name, job_number)')
      .eq('staff_id', me).in('assignment_date', days).not('project_id', 'is', null)
      .order('assignment_date').order('start_time');
    if (error) throw error;
    const out = [];
    (data || []).filter((b) => b.projects && b.projects.job_number).forEach((b) => {
      const key = `${b.assignment_date}:${b.project_id}`, note = String(b.note || '').trim();
      let job = out.find((j) => j.key === key);
      if (!job) out.push(job = { key, id: b.project_id, day: b.assignment_date, no: `J${b.projects.job_number}`, name: b.projects.name || '', at: timeText(b.start_time), notes: [] });
      if (note && !job.notes.includes(note)) job.notes.push(note);
    });
    if (!out.length) return out;
    const { data: gear, error: noGear } = await supabaseClient.from('job_tasks').select('project_id')
      .eq('task_type', 'leaving').eq('for_next_visit', false).in('project_id', [...new Set(out.map((j) => j.id))]);
    if (noGear) throw noGear;
    return out.filter((j) => (gear || []).some((g) => g.project_id === j.id));
  }

  async function readStore(job) {
    const old = find(job.key);
    job.store = await T.loadStore({
      projectId: job.id, redraw: draw,
      after: (t, done) => {
        changed();
        if ((done && t.recurrence) || (isPm() && !withTomorrow)) read(); // the next one of a repeat, or tomorrow's turn
      },
    });
    if (old) Object.assign(job.store, { err: old.store.err, blocked: old.store.blocked });
    // The same element for as long as the job is here: the ticks are wired to it once
    job.el = (old && old.el) || document.createElement('div');
    T.wire(job.el, () => (find(job.key) || job).store, (id) => openTask(job.key, id));
  }

  async function read() {
    const mine = ++reading;
    clearTimeout(again);
    try {
      const today = sydneyDateKey(new Date()), pm = isPm();
      const next = new Date(`${today}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      const list = await booked(pm ? [today, next.toISOString().slice(0, 10)] : [today]);
      if (list.length) {
        await Promise.all([
          css('/css/tasks.css?v=2'), css('/css/job-today.css?v=1'),
          loadJsOnce('/js/task-core.js?v=2', () => !!window.teTasks),
        ]);
        T = window.teTasks;
        await Promise.all(list.map(readStore));
      }
      if (mine !== reading) return;
      jobs = list; day = today; withTomorrow = pm; wait = 0;
      draw();
    } catch (err) {
      // Nothing is said here: a list that could not be read is never called packed. It tries again.
      if (mine !== reading) return;
      wait = Math.min((wait || 2500) * 2, 60000);
      again = setTimeout(read, wait);
    }
  }

  // ---------- the lines of one job ----------
  // As js/job-tasks.js draws Before you leave: its own tasks with their steps, then gear under "For: <task>"
  function linesOf({ store }) {
    const out = [], shown = (t, more) => out.push({ t, ...more });
    const tops = store.tasks.filter((t) => !T.parentOf(store, t) && !t.for_next_visit && t.task_type === 'leaving').sort(T.sort);
    tops.forEach((t) => {
      shown(t);
      T.kidsOf(store, t.id).filter((k) => !T.isApart(k, t)).forEach((k) => shown(k, { sub: true }));
    });
    const gear = store.tasks.filter((t) => t.task_type === 'leaving' && T.isApart(t, T.parentOf(store, t)));
    [...new Set(gear.map((t) => t.parent_task_id))].map((id) => store.tasks.find((p) => p.id === id)).sort(T.sort)
      .forEach((p) => gear.filter((k) => k.parent_task_id === p.id).sort(T.sort).forEach((k) => shown(k, { of: p })));
    return out;
  }
  const leftOf = (job) => linesOf(job).filter((l) => !l.t.completed).length;

  function rowHtml(store, { t, sub }) {
    const meta = [];
    if (T.fromOf(t)) meta.push(`From last visit, ${escapeHtml(T.fromOf(t))}`);
    if (t.assigned_to_user_id && t.assigned_to_user_id !== store.userId) meta.push(escapeHtml(T.nameOf(store, t.assigned_to_user_id)));
    if (t.due_date && !t.completed) meta.push(`<span${T.isLate(t) ? ' class="tk-red"' : ''}>Due ${T.dayOf(t.due_date)}</span>`);
    if (!t.completed || t.completed_by !== store.userId) meta.push(...T.bits(store, t));
    return T.row(store, t, { meta, sub, below: T.blockedHtml(store, t) });
  }
  function rowsHtml(job) {
    const all = linesOf(job), isOld = (l) => l.t.completed && !T.doneToday(l.t);
    // Packed on an earlier day: folded away while something is still to pack
    const old = all.some((l) => !l.t.completed) ? all.filter(isOld) : [], key = `old${job.key}`;
    const now = all.filter((l) => !old.includes(l) || unfolded.has(key));
    let under = null;
    const rows = now.map((l) => {
      const head = l.of && l.of !== under ? `<p class="tk-for">For: <b>${escapeHtml(T.titleOf(l.of))}</b></p>` : '';
      under = l.of || null;
      return head + rowHtml(job.store, l);
    }).join('');
    return rows + (old.length ? `<button type="button" class="tk-link quiet" data-fold="${key}" aria-expanded="${unfolded.has(key)}">Packed earlier (${old.length}) ${arrow(key)}</button>` : '');
  }

  // ---------- the card ----------
  const arrow = (key) => (unfolded.has(key) ? '&#9652;' : '&#9662;');
  const pill = (n) => `<span class="tk-pill amber">${n} to do</span>`;
  const fold = (key, left, right, cls = '') => `<button type="button" class="tk-fold ${cls}" data-fold="${key}" aria-expanded="${unfolded.has(key)}"><b>${left}</b><span>${right} ${arrow(key)}</span></button>`;
  const slot = (job) => `<div data-slot="${job.key}"></div>`;
  const notesHtml = (job) => (job.notes.length ? `<div class="jt-note"><b>Booking note: read before starting</b>${job.notes.map((n) => `<p>${escapeHtml(n)}</p>`).join('')}</div>` : '');
  const jobHtml = (job, time = true) => `<div class="jt-job"><a href="/project.html?id=${job.id}"><b>${job.no}</b> <span>${escapeHtml(job.name)}</span></a>${time ? `<small>${job.at}</small>` : ''}</div>${notesHtml(job)}`;
  const listed = (list) => list.map((j) => j.no).join(', ');

  function todayHtml(today) {
    const main = today.find(leftOf), wide = !phone.matches;
    if (!main) {
      const n = today.length, words = n === 1 ? `${today[0].no} packed` : `${n === 2 ? 'Both' : `All ${n}`} jobs packed: ${listed(today)}`;
      return `<div class="card tk-list shut jt-ok">${fold('today', `<i>&#10003;</i>${words}`, '')}${unfolded.has('today') ? `<div class="jt-in">${today.map(slot).join('')}</div>` : ''}</div>`;
    }
    const open = today.filter(leftOf), sum = open.reduce((n, j) => n + leftOf(j), 0);
    if (wide && !unfolded.has('today')) {
      const note = open.some((j) => j.notes.length) ? '<em>Note</em>' : '';
      return `<div class="card tk-list amber shut">${fold('today', `Before you leave, <u>${listed(open)}</u>`, note + pill(sum))}</div>`;
    }
    const others = today.filter((j) => j !== main).map((j) => {
      const left = leftOf(j), then = today.indexOf(j) > today.indexOf(main) ? 'Then ' : '';
      return `<div class="jt-then">${fold(j.key, `${then}${j.no}${j.at ? `, ${j.at}` : ''}`, left ? `${left} to pack` : '<span class="tk-green">packed</span>')}${unfolded.has(j.key) ? slot(j) : ''}</div>`;
    }).join('');
    return `<div class="card tk-list amber">${wide ? fold('today', `Before you leave, <u>${listed(open)}</u>`, pill(sum), 'jt-top') : ''}${slot(main)}${others}</div>`;
  }
  function tomorrowHtml(list) {
    const left = list.reduce((n, j) => n + leftOf(j), 0);
    return `<div class="card tk-list shut">${fold('tomorrow', `Tomorrow, ${listed(list)}`, left ? `${left} to pack` : '<span class="tk-green">packed</span>')}${unfolded.has('tomorrow') ? `<div class="jt-in">${list.map(slot).join('')}</div>` : ''}</div>`;
  }

  function draw() {
    const listOf = (on) => jobs.filter((j) => on(j.day) && linesOf(j).length);
    const today = listOf((d) => d === day), parts = [];
    if (today.length) parts.push(todayHtml(today));
    if (isPm() && !today.some(leftOf)) {
      const tomorrow = listOf((d) => d > day).filter((j) => leftOf(j) || seenTomorrow.has(j.key));
      tomorrow.forEach((j) => seenTomorrow.add(j.key));
      if (tomorrow.length) parts.push(tomorrowHtml(tomorrow));
    }
    root.hidden = !parts.length;
    root.innerHTML = parts.join('');
    const main = today.find(leftOf);
    // The next job has just come up under the finger: the second half of a double tap must not tick it
    if (mainKey && main && main.key !== mainKey) { root.classList.add('jt-still'); setTimeout(() => root.classList.remove('jt-still'), 400); }
    mainKey = main ? main.key : '';
    root.querySelectorAll('[data-slot]').forEach((s) => {
      const job = find(s.dataset.slot), top = job === main;
      const head = top && phone.matches ? `<div class="tk-head"><h2>Before you leave</h2>${pill(leftOf(job))}</div>` : '';
      job.el.innerHTML = jobHtml(job, top || job.day !== day || !main) + head + rowsHtml(job);
      s.replaceWith(job.el);
    });
    if (T) teUrgent.fill(root);
  }

  // ---------- taps ----------
  function openTask(key, id) {
    const job = find(key); // its last gear can be deleted in the panel, and then the job is not on the card
    T.loadPanel().then((panel) => panel.open(id, { getStore: () => (find(key) || job).store, reload: async () => { await read(); changed(); }, edited: () => changed() }),
      (err) => showToast(friendlyError(err), { error: true }));
  }
  function onClick(e) {
    const b = e.target.closest('[data-fold]');
    if (!b) return;
    const key = b.dataset.fold;
    if (!unfolded.delete(key)) unfolded.add(key);
    draw();
    const now = root.querySelector(`[data-fold="${key}"]`);
    if (!now) return;
    now.focus({ preventScroll: true });
    if (now.nextElementSibling) now.nextElementSibling.classList.add('jt-open'); // only on this tap, not on every tick
  }

  window.jobToday = {
    show(opts) {
      if (!root) {
        root = opts.el;
        root.addEventListener('click', onClick);
        phone.addEventListener('change', draw);
      }
      me = opts.userId;
      changed = opts.changed || changed;
      return read();
    },
  };
})();
