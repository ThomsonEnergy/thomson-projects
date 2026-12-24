// "Before you leave" on Home and My Day (items 197 and 217): the gear for every job a person is booked on today,
// in one tile, because all of it is packed at the workshop in the morning. The AI finds it on the jobs'
// checklists (js/job-pack.js). Nothing is drawn when none of the jobs has any.
//   jobToday.show({ el, userId, above })   reads and draws in el. Call it again when the person comes back to the
//                    page: a read that fails leaves what is on screen and is tried again. above: on a phone the
//                    tile sits right over this element, in place of where it is on a laptop
//   Starts small, with the only amber ring in the app. Open, every job is in there in booked order, and more than
//   about eight lines scroll inside the tile. A packed job is one green line, and so is the tile when all are.
//   From noon tomorrow's tile is under it. Today's goes once the person has clocked out for the day.
//   A job's line opens the job at its On site checklist. Holding a thing's words for half a second opens the line
//   it came from (js/hold-confirm.js, js/land-on.js); Back finds the tile as it was left.
//   ?pack=1 (the morning reminder) opens the tile.
// Who calls it: home.html and my-day.html, with loadJsOnce once it is known who is logged in. Reads
// schedule_assignments, job_tasks, job_pack_reads and time_entries. Needs supabase-client.js. Look:
// css/job-today.css on top of css/tasks.css, fetched only when there is something to pack.
(function () {
  if (window.jobToday) return;
  const phone = matchMedia('(max-width: 900px)');
  const KEPT = 'te-pack'; // what was open when a job was opened from here, for Back
  const HOLD_MS = 500, SETTLE_MS = 1600; // a job packed just now stays open that long, so a wrong tap can be undone
  const unfolded = new Set(); // 'today', 'tomorrow', a packed job's key
  const settling = new Map(); // by a job's key: the timer that folds it, started again by every tick
  let T = null, root = null, home = null, me = null, kept = null;
  let jobs = [], tasks = [], pack = null, day = '', done = false, reading = 0, wait = 0, again = null;

  const isPm = () => Number(new Date().toLocaleTimeString('en-GB', { timeZone: 'Australia/Sydney', hour: '2-digit' }).slice(0, 2)) >= 12;
  const timeText = (t) => (t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) : '');
  const css = (href) => new Promise((ok, fail) => {
    if (document.querySelector(`link[href="${href}"]`)) { ok(); return; }
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: ok });
    link.onerror = () => { link.remove(); fail(new TypeError('Failed to fetch')); };
    document.head.append(link);
  });
  const rows = async (query) => { const { data, error } = await query; if (error) throw error; return data || []; };

  // ---------- reading ----------
  // The person's jobs of these days, in booked order: one entry for a job booked twice in a day
  async function booked(days) {
    const out = [];
    (await rows(supabaseClient.from('schedule_assignments')
      .select('project_id, assignment_date, start_time, note, projects(name, job_number)')
      .eq('staff_id', me).in('assignment_date', days).not('project_id', 'is', null)
      .order('assignment_date').order('start_time'))).filter((b) => b.projects && b.projects.job_number).forEach((b) => {
      const key = `${b.assignment_date}:${b.project_id}`, note = String(b.note || '').trim();
      let job = out.find((j) => j.key === key);
      if (!job) out.push(job = { key, id: b.project_id, day: b.assignment_date, no: `J${b.projects.job_number}`, name: b.projects.name || '', at: timeText(b.start_time), notes: [] });
      job.last = b.start_time;
      if (note && !job.notes.includes(note)) job.notes.push(note);
    });
    return out;
  }
  // In the afternoon: clocked on today, and off since, with no job still to start (off for lunch is not finished)
  async function finished(today, list) {
    const since = new Date(Date.now() - 20 * 3600000).toISOString();
    const mine = await rows(supabaseClient.from('time_entries').select('clock_in, clock_out').eq('staff_id', me).gte('clock_in', since));
    const now = mine.filter((e) => sydneyDateKey(new Date(e.clock_in)) === today);
    if (!now.length || now.some((e) => !e.clock_out)) return false;
    const off = new Date(Math.max(...now.map((e) => new Date(e.clock_out)))).toLocaleTimeString('en-GB', { timeZone: 'Australia/Sydney', hour: '2-digit', minute: '2-digit' });
    return list.every((j) => j.day !== today || !j.last || j.last.slice(0, 5) <= off);
  }

  async function read() {
    const mine = ++reading;
    clearTimeout(again);
    try {
      const today = sydneyDateKey(new Date()), pm = isPm();
      const next = new Date(`${today}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      const list = await booked(pm ? [today, next.toISOString().slice(0, 10)] : [today]);
      const off = pm && list.length > 0 && await finished(today, list);
      const ids = [...new Set(list.map((j) => j.id))];
      let lines = [];
      if (ids.length) {
        [lines] = await Promise.all([
          rows(supabaseClient.from('job_tasks').select('id, project_id, parent_task_id, description, task_type, for_next_visit, source_task_id, completed, sort_order, created_at').in('project_id', ids).eq('completed', false)),
          css('/css/tasks.css?v=3'), css('/css/job-today.css?v=2'),
          loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function'),
          loadJsOnce('/js/task-core.js?v=4', () => !!window.teTasks).then(() => loadJsOnce('/js/job-pack.js?v=1', () => !!window.jobPack)),
        ]);
        if (!T) { T = window.teTasks; T.wireAreas(root); }
      }
      if (mine !== reading) return;
      jobs = list; day = today; done = off; tasks = lines; wait = 0;
      if (ids.length) {
        if (!pack || pack.ids !== ids.join()) pack = Object.assign(jobPack.watch({ ids, userId: me, tasks: () => tasks, changed: draw }), { ids: ids.join() });
        pack.look(); // draws it, and again once the lines nobody has read yet are read
      } else draw();
    } catch (err) {
      // Nothing is said here: a list that could not be read is never called packed. It tries again.
      if (mine !== reading) return;
      console.error('job-today:', err.message);
      wait = Math.min((wait || 2500) * 2, 60000);
      again = setTimeout(read, wait);
    }
  }

  // ---------- the tile ----------
  const arrow = (key) => (unfolded.has(key) ? '&#9652;' : '&#9662;');
  const fold = (key, left, right, cls = '') => `<button type="button" class="tk-fold ${cls}" data-fold="${key}" aria-expanded="${unfolded.has(key)}"><b>${left}</b><span>${right} ${arrow(key)}</span></button>`;
  const leftOf = (j) => j.found.rows.filter((r) => !r.packed_at).length;
  const isPacked = (j) => j.found.rows.length > 0 && !leftOf(j) && !j.found.unread && !j.found.busy;
  const linkTo = (j) => `/project.html?id=${j.id}&list=onsite`;

  function jobHtml(j) {
    const left = leftOf(j), { rows: found, unread, busy } = j.found;
    const things = found.map((r) => jobPack.rowHtml(r, { hold: true })).join('');
    if (isPacked(j) && !settling.has(j.key)) {
      const on = unfolded.has(j.key);
      return `<div class="jt-job packed">${fold(j.key, `<i>&#10003;</i>${j.no} ${escapeHtml(j.name)}`, 'packed')}${on ? things : ''}</div>`;
    }
    const note = j.notes.length ? `<p class="jt-note"><b>Note:</b> ${j.notes.map(escapeHtml).join(', ')}</p>` : '';
    const say = busy ? 'Reading its lists for gear' : unread ? 'Could not check all of its lists for gear, read the checklist' : found.length ? '' : 'Nothing found to pack';
    return `<div class="jt-job"><div class="jt-head"><a href="${linkTo(j)}"><b>${j.no}</b> ${escapeHtml(j.name)}</a><small>${j.at}</small>${left ? `<span class="tk-pill amber" aria-label="${left} to pack">${left}</span>` : ''}</div>${note}${things}${say ? `<p class="jt-say">${say}</p>` : ''}</div>`;
  }
  // which: 'today' or 'tomorrow'. Nothing when none of its jobs has gear, unless a list could not be read.
  function tileHtml(which, list) {
    const some = list.some((j) => j.found.rows.length), unread = list.some((j) => j.found.unread);
    if (!some && !unread) return '';
    const on = unfolded.has(which), left = list.reduce((n, j) => n + leftOf(j), 0), n = list.length, tomorrow = which === 'tomorrow';
    const inside = () => `<p class="tk-say-so">${jobPack.tag} <span>Can miss some, read the ${n > 1 ? 'checklists' : 'checklist'} too</span></p>${T.scrollBox(which, list.map(jobHtml).join(''), '.tk-item:not(.done)')}`;
    if (!some) return `<div class="card tk-list quiet"><p>${tomorrow ? 'Tomorrow' : 'Before you leave'}: could not check the lists for gear, read the ${n > 1 ? 'checklists' : 'checklist'}</p></div>`;
    if (!left && !unread && !list.some((j) => j.found.busy || settling.has(j.key))) {
      const words = n === 1 ? `${list[0].no} packed` : `${n === 2 ? 'Both' : `All ${n}`} jobs packed`;
      return `<div class="card tk-list shut packed">${fold(which, `<i>&#10003;</i>${tomorrow ? 'Tomorrow: ' : ''}${words}`, 'AI suggestion')}${on ? `<div class="jt-in">${inside()}</div>` : ''}</div>`;
    }
    const title = tomorrow ? 'Tomorrow' : 'Before you leave', count = left ? jobPack.pill(left) : '';
    const jobsText = n === 1 ? `${list[0].no}${tomorrow ? '' : ' today'}` : `${n} jobs${tomorrow ? '' : ' today'}`;
    return `<div class="card tk-list shut${tomorrow ? '' : ' ring'}">${fold(which, `${title}${on ? '' : `<small>${jobPack.tag} ${jobsText}</small>`}`, count)}${on ? `<div class="jt-in">${inside()}</div>` : ''}</div>`;
  }

  function draw() {
    const withGear = jobs.map((j) => ({ ...j, found: pack.view(j.id) }));
    const today = done ? [] : withGear.filter((j) => j.day === day), tomorrow = withGear.filter((j) => j.day > day);
    const html = T ? tileHtml('today', today) + (isPm() ? tileHtml('tomorrow', tomorrow) : '') : '';
    place();
    root.hidden = !html;
    if (!T) return;
    T.keep(root, () => { root.innerHTML = html; });
    root.querySelectorAll('[data-hold]').forEach((el) => {
      el.classList.add('jt-hold');
      holdToConfirm(el, () => go(`/project.html?id=${el.dataset.job}&task=${el.dataset.hold}`), HOLD_MS);
    });
    if (kept) { // Back from a job: as it was left
      const box = root.querySelector('[data-scroll]');
      if (box) { box.scrollTop = kept.top; kept = null; }
    }
  }
  // On a phone it sits over the tags to answer; on a laptop where the page has it
  function place() {
    if (!home) return;
    const { above, parent, next } = home;
    if (phone.matches) { if (root.nextElementSibling !== above) above.before(root); } else if (root.parentElement !== parent) parent.insertBefore(root, next);
  }

  // ---------- taps ----------
  function go(href) {
    const box = root.querySelector('[data-scroll]');
    sessionStorage.setItem(KEPT, JSON.stringify({ day, open: [...unfolded], top: box ? box.scrollTop : 0 }));
    location.href = href;
  }
  function onClick(e) {
    const a = e.target.closest('.jt-head a'), hold = e.target.closest('[data-hold]'), b = e.target.closest('[data-fold]');
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); go(a.getAttribute('href')); }
    if (hold) showToast('Hold to see it on the job');
    if (!b) return;
    const key = b.dataset.fold;
    if (!unfolded.delete(key)) unfolded.add(key);
    draw();
    const now = root.querySelector(`[data-fold="${key}"]`);
    if (!now) return;
    now.focus({ preventScroll: true });
    if (now.nextElementSibling) now.nextElementSibling.classList.add('jt-open'); // only on this tap, not on every tick
  }
  // With a keyboard Enter opens it straight away
  function onKey(e) {
    if (e.key !== 'Enter' || !e.target.dataset.hold) return;
    e.preventDefault();
    e.stopPropagation();
    go(`/project.html?id=${e.target.dataset.job}&task=${e.target.dataset.hold}`);
  }
  function onTick(e) {
    const id = e.target.dataset.pack;
    if (!id) return;
    const row = pack.view().rows.find((r) => r.task_id === id);
    const mine = row ? jobs.filter((j) => j.id === row.project_id).map((j) => j.key) : [];
    // The next job comes up under the finger as this one folds: the second half of a double tap must not tick it
    mine.forEach((k) => {
      clearTimeout(settling.get(k));
      settling.set(k, setTimeout(() => {
        settling.delete(k);
        const was = root.offsetHeight;
        draw();
        if (root.offsetHeight !== was) { root.classList.add('jt-still'); setTimeout(() => root.classList.remove('jt-still'), 400); }
      }, SETTLE_MS));
    });
    pack.tick(id, e.target.checked);
  }

  window.jobToday = {
    show(opts) {
      if (!root) {
        root = opts.el;
        if (opts.above) home = { above: opts.above, parent: root.parentElement, next: root.nextElementSibling };
        root.addEventListener('click', onClick);
        root.addEventListener('keydown', onKey, true);
        root.addEventListener('change', onTick);
        phone.addEventListener('change', () => { if (T) draw(); });
        const url = new URL(location.href);
        if (url.searchParams.has('pack')) {
          unfolded.add('today');
          url.searchParams.delete('pack');
          history.replaceState(history.state, '', url);
        }
        const was = JSON.parse(sessionStorage.getItem(KEPT) || 'null');
        sessionStorage.removeItem(KEPT);
        if (was && was.day === sydneyDateKey(new Date())) { kept = was; was.open.forEach((k) => unfolded.add(k)); }
      }
      me = opts.userId;
      return read();
    },
  };
})();
