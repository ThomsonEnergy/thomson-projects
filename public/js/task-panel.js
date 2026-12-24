// The one Add task screen and the one panel any task opens in (item 201), on the job and on the Tasks
// page: full screen under the top bar on a phone, down the right side on a laptop.
//   taskPanel.add({ projectId, list, isQuote, pickJob, prefill, added })
//       list: 'leaving' | 'onsite' | 'other', the one it was opened from. pickJob: with a job search at
//       the top (the Tasks page; blank is an office task). prefill: what Sparky filled in
//       (?ai_prefill=, form 'task'). added(): draw the page again.
//   taskPanel.open(id, { getStore, reload, edited, pickJob })
//       getStore(): the store (js/task-core.js) the task is in. reload(projectId): read it again after
//       subtasks, photos, moves or a delete. edited(): any one box was saved (optional).
// Writes job_tasks, project_photos (a photo on a task), schedule_assignments ("on their Schedule") and
// the job's activity log. Say it: js/say-it.js; sorting what was said, and "Is this something to
// bring?": /.netlify/functions/sort-job-task. Fetched on the first tap by teTasks.loadPanel().
(function () {
  if (window.taskPanel) return;
  const T = window.teTasks;
  const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  const CAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  let sheet = null; // the one that is open

  // ---------- the frame ----------
  function openSheet(label, onClose) {
    if (sheet) sheet.close();
    const back = document.activeElement;
    const scrim = document.createElement('div');
    scrim.className = 'tk-scrim';
    scrim.innerHTML = `<section class="tk-sheet" role="dialog" aria-modal="true" aria-label="${label}"></section>`;
    // under the top bar and whatever banner is over it; the whole screen once those are scrolled away
    const bar = document.querySelector('.topbar');
    scrim.style.top = `${Math.max(0, bar ? bar.getBoundingClientRect().bottom : 0)}px`;
    document.body.append(scrim);
    const el = scrim.firstElementChild;
    const me = { el, close, leave: close, busy: () => false }; // leave: what a tap beside it, Escape and Close do
    const keys = (e) => { if (e.key === 'Escape' && !me.busy()) me.leave(); };
    function close() {
      if (el.contains(document.activeElement)) document.activeElement.blur(); // a box being typed in saves first
      document.removeEventListener('keydown', keys);
      scrim.remove();
      if (sheet === me) sheet = null;
      if (back && back.isConnected) back.focus({ preventScroll: true });
      if (onClose) onClose();
    }
    // a tap beside it closes it, unless something is typed and not added yet
    scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim && !me.busy()) { e.preventDefault(); me.leave(); } });
    document.addEventListener('keydown', keys);
    sheet = me;
    return me;
  }

  // ---------- pieces both use ----------
  const seg = (name, options, on) => `<div class="tk-seg" role="group">${options.map(([v, label]) => `<button type="button" data-${name}="${v}" aria-pressed="${v === on}">${label}</button>`).join('')}</div>`;
  const listSeg = (on, lists = T.LISTS) => seg('list', Object.entries(lists), on);
  const kindSeg = (on, quote) => seg('kind', Object.entries(T.KINDS).filter(([k]) => k !== 'quote' || quote || on === 'quote'), on);
  const box = (tag, name, attrs, value = '') => `<div class="tk-say">${tag === 'textarea' ? `<textarea ${attrs} rows="1" data-f="${name}" data-no-writing-help>${escapeHtml(value)}</textarea>` : `<input ${attrs} data-f="${name}" autocomplete="off" enterkeyhint="done" />`}
    <button type="button" class="secondary" data-mic="${name}" title="Say it" aria-label="Say it">${MIC}</button><button type="button" class="secondary" data-cam="${name}" title="Photo of a label" aria-label="Photo of a label">${CAM}</button></div>${name === 'sub' ? '<div class="tk-pick"><button type="button" class="tk-link" data-pick aria-expanded="false">Pick from a list &#9662;</button><div data-tiles hidden></div></div>' : ''}`;
  const tick = (attrs, text, on) => `<label class="tk-tick"><input type="checkbox" ${attrs} ${on ? 'checked' : ''} /> <span>${text}</span></label>`;
  const REPEATS = [['', 'Never'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
  const repeats = (on) => `<label>Repeats</label><select data-f="recurrence">${REPEATS.map(([v, l]) => `<option value="${v}" ${v === (on || '') ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const REQUIRED = 'Required before this job can be scheduled';
  const NEXT = 'For next visit: goes onto every open and future job at this address';
  const WHO_FIRST = '<p class="tk-hint" data-urgent-hint>Urgent is for a task given to someone else.</p>';

  // Who a task is for, as one box: 'u:<id>', 'r:<role>' or '' for anyone
  const forValue = (t) => (t.assigned_to_user_id ? `u:${t.assigned_to_user_id}` : t.assigned_to_role ? `r:${t.assigned_to_role}` : '');
  function forOptions(staff, on) {
    const id = on.startsWith('u:') ? on.slice(2) : '';
    const people = staff.filter((s) => s.active !== false || s.id === id).sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)));
    const opt = (v, l) => `<option value="${v}" ${v === on ? 'selected' : ''}>${escapeHtml(l)}</option>`;
    return `${opt('', 'Anyone')}${people.map((s) => opt(`u:${s.id}`, `${s.full_name || 'Unnamed'}${s.active === false ? ' (inactive)' : ''}`)).join('')}
      <optgroup label="Anyone in a role">${Object.entries(T.ROLES).map(([v, l]) => opt(`r:${v}`, `Anyone in ${l}`)).join('')}</optgroup>`;
  }
  const forFields = (v) => ({ assigned_to_user_id: v.startsWith('u:') ? v.slice(2) : null, assigned_to_role: v.startsWith('r:') ? v.slice(2) : null });

  async function helper(body) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch('/.netlify/functions/sort-job-task', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `Could not sort that (${res.status})`);
    return data;
  }
  // What the label in a photo says, '' when no photo was taken
  async function readLabel() {
    await loadStockScan();
    const file = await stockScanPickPhoto();
    if (!file) return '';
    const l = await stockScanReadLabel(await compressImage(file, 1600, 0.85).catch(() => file));
    const said = l.name || l.description || [l.brand, l.part_number].filter(Boolean).join(' ');
    if (!said) throw new Error('Could not read that label. Type it instead.');
    return said;
  }
  // The microphone and camera beside a box. heard(words), read(label) do the filling in.
  async function wireSay(el, name, { heard, read, fail }) {
    const cam = el.querySelector(`[data-cam="${name}"]`), mic = el.querySelector(`[data-mic="${name}"]`);
    cam.addEventListener('click', async () => {
      cam.classList.add('on');
      try { const label = await readLabel(); if (label && cam.isConnected) await read(label); } catch (err) { fail(friendlyError(err)); }
      cam.classList.remove('on');
    });
    try {
      await loadJsOnce('/js/say-it.js?v=1', () => !!window.sayIt);
      sayIt(mic, { onText: heard, onError: fail });
    } catch (err) { mic.addEventListener('click', () => fail(friendlyError(err))); }
  }
  // Pick from a list (item 202): the gear tiles write a line to bring, "2 lengths of 25 mm solar conduit".
  // Words only: Stock is not looked at or changed.
  function wirePick(el, take, fail) {
    const btn = el.querySelector('[data-pick]'), at = el.querySelector('[data-tiles]');
    let drawn = false;
    btn.addEventListener('click', async () => {
      try {
        if (!drawn) {
          await loadJsOnce('/js/gear-tiles.js?v=1', () => !!window.gearTiles);
          await gearTiles.ready();
          if (!drawn) gearTiles.list(at, { stock: () => null, add: ({ text }) => take(text) });
          drawn = true;
        }
        at.hidden = !at.hidden;
        btn.setAttribute('aria-expanded', String(!at.hidden));
      } catch (err) { fail(friendlyError(err)); }
    });
  }
  // Said on a subtask box: [{ text, list }]. With no key or signal the words are only split at the commas.
  async function sortSubs(said) {
    try {
      const { sorted } = await helper({ action: 'sort', said, list: 'leaving' });
      const out = [...(sorted.task ? [{ text: sorted.task, list: 'onsite' }] : []), ...sorted.subtasks, ...sorted.bring.map((text) => ({ text, list: 'leaving' }))];
      if (out.length) return out;
    } catch (err) { console.error('sort-job-task:', err.message); }
    return T.splitLines(said).map((text) => ({ text }));
  }

  // ---------- "Is this something to bring?" ----------
  // A task put on the On site list that reads like a part: asked once, never without signal or a key.
  // One question at a time: the next waits for the answer to this one.
  let asking = Promise.resolve();
  async function askGear(id, text, then) {
    let bring = false;
    try { ({ bring } = await helper({ action: 'gear', text })); } catch (err) { return; }
    if (bring) asking = asking.then(() => new Promise((answered) => { showAsk(id, text, then, answered); }));
  }
  function showAsk(id, text, then, answered) {
    const bar = document.createElement('div');
    bar.className = 'tk-ask';
    bar.setAttribute('role', 'alertdialog');
    bar.innerHTML = `<p><b>${escapeHtml(text)}</b><br>Is this something to bring?</p><button type="button" data-yes>Yes</button><button type="button" class="secondary" data-no>No</button>`;
    document.body.append(bar);
    bar.addEventListener('click', async (e) => {
      if (!e.target.closest('button')) return;
      bar.remove();
      answered();
      if (!e.target.closest('[data-yes]')) return;
      const { error } = await supabaseClient.from('job_tasks').update({ task_type: 'leaving' }).eq('id', id);
      showToast(error ? friendlyError(error) : 'Moved to Before you leave', { error: !!error });
      if (!error) then();
    });
  }

  // ---------- Add task ----------
  function add({ projectId = null, list, isQuote = false, pickJob = false, prefill = {}, added }) {
    const s = { projectId, quote: isQuote, list: list || 'other', kind: 'prejob', chosen: !!list, subs: [], ids: [], count: 0 };
    let staff = [], me = null, canBook = false, saving = false, next = null;
    if (prefill.task_type) {
      s.chosen = true;
      s.list = T.listOf(prefill);
      if (s.list === 'other') s.kind = prefill.task_type;
    }
    const ui = openSheet('Add task');
    const el = ui.el;
    const f = (name) => el.querySelector(`[data-f="${name}"]`);
    const say = (text, bad = true) => { if (!el.isConnected) { if (text && bad) showToast(text, { error: true }); return; } el.querySelector('.tk-msg').innerHTML = text ? `<div class="${bad ? 'error-box' : 'success-box'}">${escapeHtml(text)}</div>` : ''; };

    el.innerHTML = `
      <div class="tk-sheet-head"><h2>Add task</h2><button type="button" class="secondary" data-close>Cancel</button></div>
      ${pickJob ? `<label>Job (blank for an office or general task)</label><input data-f="job" placeholder="Search job number, name, client..." autocomplete="off" /><div data-job-results></div>` : ''}
      <div data-lists></div>
      <label>Task</label>${box('textarea', 'task', 'id="at-desc" class="grow-box" enterkeyhint="done"')}
      <label>Subtasks</label>${box('input', 'sub', 'placeholder="Add a subtask"')}
      <div data-subs></div>
      <div class="tk-two"><div><label>For</label><select data-f="for" id="at-for">${forOptions([], '')}</select></div>
        <div><label>Due</label><input type="date" data-f="due" id="at-due-date" /></div></div>
      <div data-calendar hidden>${tick('data-f="calendar"', 'Also put this on their Schedule for that date')}</div>
      <details class="tk-more"><summary></summary>
        <label>Notes</label><textarea data-f="notes" placeholder="Add details..."></textarea>
        ${teUrgent.tick()}${WHO_FIRST}
        ${repeats()}
        <div data-required hidden>${tick('data-f="required"', REQUIRED)}</div>
        <div data-next hidden>${tick('data-f="next"', NEXT)}</div>
      </details>
      <button type="button" id="at-save-btn" data-save>Add task</button>
      <div class="tk-msg" role="status"></div>`;

    // ---- which list, and what goes with it ----
    const isNext = () => !!s.projectId && ((s.list === 'other' && s.kind === 'next') || (s.list === 'onsite' && f('next').checked));
    const typeFields = () => ({ task_type: s.list !== 'other' ? s.list : s.kind === 'next' ? 'onsite' : s.kind, for_next_visit: isNext() });
    // a subtask nobody has touched is gear under work on site, and a step under anything else
    const subList = (x) => (s.list === 'leaving' ? 'leaving' : x.list || (typeFields().task_type === 'onsite' ? 'leaving' : 'step'));
    const stepLabel = () => (s.list === 'other' && s.kind !== 'next' ? T.KINDS[s.kind] : T.LISTS.onsite);
    function drawLists() {
      if (!s.projectId && s.kind !== 'prejob') s.kind = 'prejob';
      el.querySelector('[data-lists]').innerHTML = listSeg(s.list) + (s.list === 'other' && s.projectId ? kindSeg(s.kind, s.quote) : '');
      el.querySelector('[data-next]').hidden = !(s.projectId && s.list === 'onsite');
      const required = el.querySelector('[data-required]');
      required.hidden = !s.projectId || isNext();
      if (required.hidden) f('required').checked = false;
      el.querySelector('summary').textContent = `More: ${['notes', 'urgent', 'repeats', ...(required.hidden ? [] : ['required']), ...(s.projectId && s.list === 'onsite' ? ['next visit'] : [])].join(', ')}`;
      f('task').placeholder = s.list === 'leaving' ? 'e.g. Shed key, silicone' : s.list === 'onsite' ? 'e.g. Fix the gutter bracket' : 'e.g. Order the LED fittings';
      drawSubs();
    }
    function drawSubs() {
      el.querySelector('[data-subs]').innerHTML = s.subs.map((x, i) => `<div class="tk-sub"><span>${escapeHtml(x.text)}</span>
        ${s.list === 'leaving' ? '' : `<button type="button" class="secondary" data-flip="${i}" title="Tap to change the list">${subList(x) === 'leaving' ? T.LISTS.leaving : stepLabel()}</button>`}
        <button type="button" class="secondary tk-x" data-drop="${i}" aria-label="Take ${escapeHtml(x.text)} off">&times;</button></div>`).join('');
    }
    function addSubs(list) { s.subs.push(...list); drawSubs(); }
    function takeSub() { addSubs(T.splitLines(f('sub').value).map((text) => ({ text }))); f('sub').value = ''; }

    // ---- for, due and what hangs off them ----
    function follow() {
      const who = forFields(f('for').value).assigned_to_user_id;
      const calendar = el.querySelector('[data-calendar]');
      calendar.hidden = !(canBook && who && f('due').value && s.projectId);
      if (calendar.hidden) f('calendar').checked = false;
      const other = !!who && who !== me;
      teUrgent.aim(el, other);
      el.querySelector('[data-urgent-hint]').hidden = other;
    }
    f('for').addEventListener('change', follow);
    f('due').addEventListener('input', follow);
    f('next').addEventListener('change', drawLists);

    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if ('close' in b.dataset) ui.close();
      else if ('save' in b.dataset) save(false);
      else if (b.dataset.list) { s.list = b.dataset.list; s.chosen = true; drawLists(); }
      else if (b.dataset.kind) { s.kind = b.dataset.kind; drawLists(); }
      else if (b.dataset.flip) { const x = s.subs[b.dataset.flip]; x.list = subList(x) === 'leaving' ? 'step' : 'leaving'; drawSubs(); }
      else if (b.dataset.drop) { s.subs.splice(b.dataset.drop, 1); drawSubs(); }
    });
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      if (e.target === f('sub')) { e.preventDefault(); takeSub(); }
      else if (e.target === f('task')) { e.preventDefault(); if (f('task').value.trim()) save(true); }
    });
    ui.busy = () => !!(f('task').value.trim() || f('sub').value.trim() || s.subs.length);

    // ---- saying it, and a label ----
    wireSay(el, 'task', {
      fail: say,
      heard: async (words) => {
        const said = [f('task').value.trim(), words].filter(Boolean).join('. ');
        f('task').value = said;
        try {
          const { sorted } = await helper({ action: 'sort', said, list: s.list });
          if (!el.isConnected || f('task').value !== said) return; // added or typed over in the meantime
          if (sorted.task) {
            f('task').value = sorted.task;
            if (s.list === 'leaving' && sorted.subtasks.length) s.list = 'onsite'; // work with its gear is a task on site
            addSubs(sorted.subtasks.map((x) => ({ text: x.text, list: x.list === 'leaving' ? 'leaving' : 'step' })));
          } else if (sorted.bring.length) {
            f('task').value = sorted.bring.join(', ');
            s.list = 'leaving';
          }
          s.chosen = true;
          drawLists();
          say('');
        } catch (err) { say(`${friendlyError(err)} Your words are in the box.`); }
        growBoxes(el);
      },
      read: (label) => {
        const now = f('task').value.trim();
        if (now && s.list !== 'leaving') { addSubs([{ text: label, list: 'leaving' }]); return; }
        f('task').value = [now, label].filter(Boolean).join(', ');
        growBoxes(el);
      },
    });
    wireSay(el, 'sub', {
      fail: say,
      heard: async (words) => addSubs((await sortSubs(words)).map((x) => ({ text: x.text, list: x.list === 'onsite' ? 'step' : x.list }))),
      read: (label) => addSubs([{ text: label }]),
    });
    wirePick(el, (text) => addSubs([{ text, list: 'leaving' }]), say);

    // ---- saving ----
    // The task and its subtasks go in together, all or nothing. stay: the screen is left open for the next
    // one, and its boxes are emptied as the save starts, so that one can be typed straight away.
    async function save(stay) {
      if (saving) { next = stay; return; } // Enter on the next one while this one is going in
      if (f('job') && f('job').value.trim() && !s.projectId) { say('Tap the job in the list under the box, or clear the box for an office task.'); f('job').focus(); return; }
      takeSub();
      const words = f('task').value.trim();
      if (!words) {
        if (s.count && !s.subs.length) ui.close(); // the last one went in with Enter
        else { say('Type the task first.'); f('task').focus(); }
        return;
      }
      if (f('recurrence').value && !f('due').value) { say('A repeating task needs a due date to count forward from.'); return; }
      const btn = el.querySelector('[data-save]');
      saving = true; btn.disabled = true; btn.textContent = 'Adding...';
      say('');
      let putBack = () => {};
      try {
        await people(); // who it is for, and who is adding it
        const due = f('due').value || null, repeat = f('recurrence').value || null, who = f('for').value;
        const name = who && f('for').selectedOptions[0].textContent;
        const notes = f('notes').value.trim() || null, required = f('required').checked, urgent = teUrgent.ticked(el), book = f('calendar').checked;
        const type = typeFields(), subs = s.subs.map((x) => ({ text: x.text, gear: subList(x) === 'leaving' }));
        // "shed key, silicone" on Before you leave is two things to bring; work on site is left as typed
        const lines = s.list === 'leaving' && !subs.length ? T.splitLines(words) : [words];
        if (!lines.length) throw new Error('Type the task first.');
        if (stay) {
          const was = { subs: s.subs, notes: f('notes').value, repeat, ticks: ['required', 'next', 'calendar'].map((k) => [k, f(k).checked]) };
          putBack = (why) => {
            if (!el.isConnected || f('task').value.trim() || f('sub').value.trim() || s.subs.length) return `"${words}" was not added: ${why}`; // closed, or the next one is being typed
            f('task').value = words; s.subs = was.subs; f('notes').value = was.notes; f('recurrence').value = was.repeat || '';
            was.ticks.forEach(([k, on]) => { f(k).checked = on; });
            if (urgent) el.querySelector('.urg-check').checked = true;
            drawLists(); growBoxes(el);
            return why;
          };
          empty();
        }
        if (book) {
          const blocking = await requiredTasksBlockingSchedule(s.projectId);
          if (blocking.length) throw new Error(`This job can't be scheduled yet, required ${blocking.length > 1 ? 'tasks' : 'task'} not done: ${blocking.join('; ')}`);
        }
        const now = Date.now(), want = lines.length + subs.length;
        while (s.ids.length < want) s.ids.push(crypto.randomUUID()); // kept for a second try, so a save that did land is never doubled
        const plain = { project_id: s.projectId, notes: null, assigned_to_user_id: null, assigned_to_role: null, due_date: null, recurrence: null, required_before_scheduling: false, urgent: false, created_by: me };
        const rows = lines.map((description, i) => ({
          ...plain, id: s.ids[i], parent_task_id: null, description, ...type, sort_order: null, created_at: new Date(now + i).toISOString(),
          notes, ...forFields(who), due_date: due, recurrence: repeat, required_before_scheduling: required, urgent,
        })).concat(subs.map((x, i) => ({
          ...plain, id: s.ids[lines.length + i], parent_task_id: s.ids[0], description: x.text,
          task_type: x.gear ? 'leaving' : type.task_type, for_next_visit: type.for_next_visit, sort_order: i + 1, created_at: new Date(now + lines.length + i).toISOString(),
        })));
        await put(rows, s.ids.slice(want));
        const first = s.ids[0];
        s.ids = []; s.count += 1;
        if (s.projectId) lines.forEach((d) => logActivity('project', s.projectId, 'task_added', `Task added: ${d}${subs.length ? ` (${T.plural(subs.length, 'subtask')})` : ''}${name ? ` (assigned to ${name})` : ''}`));
        // The task is in before the booking is made: a booking that fails never loses it, or adds it twice
        const bookErr = book ? await bookIt(first, forFields(who).assigned_to_user_id, due) : null;
        if (type.task_type === 'onsite' && !type.for_next_visit && !subs.length && s.projectId) askGear(first, lines[0], added);
        added();
        if (bookErr) showToast(`Task added, but it could not be put on the Schedule: ${friendlyError(bookErr)} Book it from the Schedule page.`, { error: true });
        if (stay) say(`Added: ${lines.join(', ')}`, false); else { s.subs = []; ui.close(); }
      } catch (err) {
        next = null;
        const why = friendlyError(err);
        say(putBack(why) || why);
      } finally {
        saving = false; btn.disabled = false; btn.textContent = 'Add task';
        if (next !== null) { const stayNext = next; next = null; if (el.isConnected) save(stayNext); }
      }
    }
    function empty() {
      ['task', 'notes', 'recurrence'].forEach((k) => { f(k).value = ''; });
      ['required', 'next', 'calendar'].forEach((k) => { f(k).checked = false; });
      s.subs = [];
      teUrgent.aim(el, false);
      drawLists();
      follow();
      growBoxes(el);
      f('task').focus();
    }
    // A first try can land with its answer lost. The second then finds its rows there: they are brought up to
    // what is on the screen now, with any new ones, and one taken off since (extra) goes.
    async function put(rows, extra) {
      const { error } = await supabaseClient.from('job_tasks').insert(rows);
      if (!error) return;
      if (error.code !== '23505') throw error;
      const { error: again } = await supabaseClient.from('job_tasks').upsert(rows, { onConflict: 'id' });
      if (again) throw again;
      if (extra.length) await supabaseClient.from('job_tasks').delete().in('id', extra);
    }
    async function bookIt(taskId, staffId, day) {
      const { data: project } = await supabaseClient.from('projects').select('job_number').eq('id', s.projectId).maybeSingle();
      const clear = await clearOfAway([{
        staff_id: staffId, project_id: s.projectId, block_type: project && project.job_number ? 'job' : 'site_visit', assignment_date: day, start_time: '07:00', end_time: '15:00',
      }]); // on their grey "Not available" time: asked first (item 204)
      if (!clear) { showToast('Task added. It was left off the Schedule.'); return null; }
      const { data: made, error } = await supabaseClient.from('schedule_assignments').insert(clear[0]).select('id').single();
      if (error) return error;
      return (await supabaseClient.from('job_tasks').update({ schedule_assignment_id: made.id }).eq('id', taskId)).error;
    }

    // ---- what is known already ----
    // Who is asking and who it can be for; read again by Add task if it did not come through
    let reading = null;
    function people() {
      reading = reading || Promise.all([
        supabaseClient.from('profiles').select('id, full_name').eq('active', true).order('full_name'),
        supabaseClient.auth.getSession(), getMyRole(),
      ]).then(([{ data, error }, { data: { session } }, role]) => {
        if (error) throw error;
        staff = data || []; me = session.user.id; canBook = isPricingRole(role);
        const on = f('for').value || (staff.some((p) => p.id === prefill.assignee_id) ? `u:${prefill.assignee_id}` : T.ROLES[prefill.assigned_to_role] ? `r:${prefill.assigned_to_role}` : '');
        f('for').innerHTML = forOptions(staff, on);
        follow();
      }).catch((err) => { reading = null; throw err; });
      return reading;
    }
    function setJob(job) {
      s.projectId = job ? job.id : null;
      s.quote = !!job && /^Q/.test(job.label || '');
      if (!s.chosen) s.list = job ? 'onsite' : 'other';
      drawLists();
      follow();
    }
    if (pickJob) wirePanelJobSearch(el, { input: '[data-f="job"]', results: '[data-job-results]' }, setJob);
    if (/^[0-9a-f-]{36}$/i.test(prefill.project_id || '')) {
      const label = String(prefill.project_label || '').slice(0, 120);
      setJob({ id: prefill.project_id, label });
      f('job').value = label;
    }
    if (typeof prefill.description === 'string') f('task').value = prefill.description;
    if (/^\d{4}-\d{2}-\d{2}$/.test(prefill.due_date || '')) f('due').value = prefill.due_date;
    if (REPEATS.some(([v]) => v && v === prefill.recurrence)) f('recurrence').value = prefill.recurrence;
    drawLists();
    follow();
    growBoxes(el);
    f(pickJob && !s.projectId ? 'job' : 'task').focus();
    people().catch((err) => say(friendlyError(err)));
  }

  // ---------- a task opened ----------
  function open(id, { getStore, reload, edited = () => {}, pickJob = false, isQuote = false }) {
    const first = id;
    let changed = false;
    // One line in the job's log for whatever was changed from the Tasks page, as its Edit always wrote
    const ui = openSheet('Task', () => {
      const t = pickJob && changed && getStore().tasks.find((x) => x.id === first);
      if (t && t.project_id) logActivity('project', t.project_id, 'task_updated', `Task updated: ${t.description || ''}`);
    });
    const el = ui.el;
    const trail = []; // tasks to go back to: a subtask opened from its task closes back to it
    let more = false, drawn = null, warned = false, dueTimer = null;
    const flying = new Set(); // saves under way, each ending in why it failed, or ''
    const task = () => getStore().tasks.find((t) => t.id === id);
    const f = (name) => el.querySelector(`[data-f="${name}"]`);
    const say = (text) => { const m = el.querySelector('.tk-msg'); if (!el.isConnected) { if (text) showToast(text, { error: true }); } else if (m) m.innerHTML = text ? `<div class="error-box">${escapeHtml(text)}</div>` : ''; };
    ui.busy = () => !!(f('sub') && f('sub').value.trim());

    // Close, Back and opening a subtask: what is typed is saved first, and the panel stays if that fails. The
    // same tap again goes without it.
    let leaving = false;
    async function moveOn(go, again) {
      if (leaving) return;
      leaving = true;
      const btn = el.querySelector('[data-close]'), face = btn.textContent;
      btn.textContent = 'Saving...';
      const why = await unsaved().catch(friendlyError);
      leaving = false;
      if (btn.isConnected) btn.textContent = face;
      if (why && !warned && el.isConnected) { warned = true; say(`${why} Tap ${again || face} again to leave without it.`); return; }
      warned = false;
      go();
    }
    const leave = () => moveOn(() => { if (trail.length && el.isConnected) { id = trail.pop(); more = false; draw(); } else ui.close(); });
    const openKid = (kid) => moveOn(() => { if (!getStore().tasks.some((t) => t.id === kid)) return; trail.push(id); id = kid; more = false; draw(); }, 'it');
    // What has not reached the database: saves under way are waited for, and what is typed is tried once more
    async function unsaved() {
      const failed = (await Promise.all(flying)).find(Boolean);
      const left = f('sub') && f('sub').value.trim() && await takeSub();
      if (left) return `The subtask was not added: ${left}`;
      const bad = (await Promise.all(['title', 'notes', 'due'].map(saveTyped))).find(Boolean);
      if (bad || failed) return bad || failed;
      const job = f('job') && f('job').value.trim();
      return job && job !== (getStore().jobLabel || '') ? 'The job was not changed: tap it in the list under the box.' : '';
    }
    function fly(saving) { flying.add(saving); return saving.finally(() => flying.delete(saving)); }
    // The subtask box: added, or back in the box in front of what has been typed since. Returns why not, or ''.
    async function takeSub() {
      const text = f('sub').value, from = id;
      f('sub').value = '';
      const why = await addSubs(T.splitLines(text).map((x) => ({ text: x })));
      if (why && id === from && f('sub')) f('sub').value = [text, f('sub').value].filter(Boolean).join(', ');
      return why;
    }
    ui.leave = leave;
    // A box that is typed in (the task, notes, due): saved without drawing the panel again, so the next tap is
    // not lost, and what is typed stays in it if the save fails. Returns why it was not saved, or ''.
    async function saveTyped(name) {
      const store = getStore(), t = task(), field = f(name);
      if (!t || !field || field.value === field.defaultValue) return ''; // not touched: someone else's newer words are left alone
      const typed = field.value.trim();
      const [key, was] = { title: ['description', T.titleOf(t)], notes: ['notes', t.notes || ''], due: ['due_date', t.due_date || ''] }[name];
      if (typed === was) return '';
      if (name === 'title' && !typed) { f(name).value = was; return ''; }
      if (name === 'due' && typed && typed < '2000') return ''; // a year still being typed
      if (name === 'due' && !typed && t.recurrence) { f(name).value = was; return 'It repeats, so it needs a due date.'; }
      const now = field.value, saved = T.save(store, t, { [key]: name === 'title' ? T.withFrom(t, typed) : typed || null });
      fly(saved.then(() => '')); // one that fails is still in its box, and tried again from there
      if (await saved) { field.defaultValue = now; warned = false; changed = true; edited(); return ''; }
      return takeErr(store);
    }
    function takeErr(store) { const why = (store.err && store.err.text) || 'Could not save that.'; store.err = null; store.redraw(); return why; }
    const typedBox = (name) => saveTyped(name).then((why) => { if (why) say(why); });
    // One tap saved: on screen first, and put back with the reason if it would not save
    async function save(fields, failText) {
      const store = getStore(), saved = T.save(store, task(), fields, failText);
      draw();
      const why = await fly(saved.then((ok) => (ok ? '' : takeErr(store))));
      if (!why) { changed = true; edited(); } else { draw(); say(why); }
      return !why;
    }
    async function again(projectId) { await reload(projectId); if (el.isConnected) draw(); }

    // ---- drawing it ----
    function draw() {
      const store = getStore(), t = task();
      if (!el.isConnected) return;
      if (!t) { if (trail.length) { id = trail.pop(); draw(); } else ui.close(); return; }
      // what is typed stays, and so does the box it is in; a recording, a label being read and a photo being
      // picked go on in the same boxes they were started from
      const same = drawn === id;
      const at = same && el.contains(document.activeElement) && document.activeElement.dataset.f;
      const typed = same ? ['title', 'notes', 'due'].map((k) => [k, f(k)]).filter(([, box]) => box.value !== box.defaultValue).map(([k, box]) => [k, box.value]) : [];
      const live = same ? ['.tk-say', '.tk-photo', '.tk-pick'].map((k) => [k, el.querySelector(k)]).filter(([, box]) => box) : [];
      const scroll = same ? el.scrollTop : 0;
      const parent = T.parentOf(store, t), kids = T.kidsOf(store, t.id);
      const tops = store.tasks.filter((x) => !x.parent_task_id && x.id !== t.id).sort(T.sort);
      const isGear = t.task_type === 'leaving';
      const list = t.for_next_visit && !parent ? 'other' : isGear ? 'leaving' : parent ? 'step' : T.listOf(t);
      const stepOf = parent && (T.stepType(parent) === 'leaving' || T.stepType(parent) === 'onsite' ? T.LISTS.onsite : T.KINDS[parent.task_type]);
      const info = [];
      if (T.fromOf(t)) info.push(`From last visit, ${escapeHtml(T.fromOf(t))}`);
      if (t.completed) info.push(T.bits(store, t)[0] || 'Done');
      if (t.schedule_assignment_id) info.push('On calendar');
      const pics = store.photos.filter((p) => p.task_id === t.id);
      const mayUrgent = !t.completed && t.assigned_to_user_id && t.assigned_to_user_id !== store.userId;
      const options = (first, picked) => `${first}${tops.map((x) => `<option value="${x.id}" ${x.id === picked ? 'selected' : ''}>${escapeHtml(T.titleOf(x))}${x.completed ? ' (done)' : ''}</option>`).join('')}`;
      const sibs = siblings(store, t);
      el.innerHTML = `
        <div class="tk-sheet-head"><textarea class="grow-box tk-name" rows="1" data-f="title" data-no-writing-help aria-label="Task">${escapeHtml(T.titleOf(t))}</textarea><button type="button" class="secondary" data-close>${trail.length ? 'Back' : 'Close'}</button></div>
        ${info.length ? `<p class="tk-meta">${info.join(' &middot; ')}</p>` : ''}
        ${t.urgent && !t.completed ? `<div class="tk-urgent">${teUrgent.mark}${teUrgent.seenLine('task', t.id, t.assigned_to_user_id)}</div>` : ''}
        ${parent ? listSeg(list, { leaving: T.LISTS.leaving, step: stepOf }) : listSeg(list)}
        ${!parent && list === 'other' && t.project_id ? kindSeg(T.kindOf(t), isQuote || /^Q/.test(store.jobLabel || '')) : ''}
        ${parent ? `<label>Subtask of</label><select data-f="parent">${options('<option value="">Nothing, its own task</option>', parent.id)}</select>` : ''}
        <div class="tk-two"><div><label>For</label><select data-f="for">${forOptions(store.staff, forValue(t))}</select></div>
          <div><label>Due</label><input type="date" data-f="due" value="${t.due_date || ''}" /></div></div>
        <label>Notes</label><textarea data-f="notes" placeholder="Add details...">${escapeHtml(t.notes || '')}</textarea>
        <div class="tk-two">${t.project_id ? '<label class="btn secondary tk-photo">Add photo<input type="file" accept="image/*" multiple data-f="photo" /></label>' : ''}
          <button type="button" class="secondary" data-star aria-pressed="${!!t.starred}">${t.starred ? '&#9733; Starred' : '&#9734; Star'}</button></div>
        ${pics.length ? `<div class="tk-photos">${pics.map((p) => (isVideoUrl(p.url) ? `<a href="${escapeHtml(p.url)}" target="_blank" rel="noopener">&#9654;</a>` : `<img src="${escapeHtml(supaImageVariant(p.url, 200, 60))}" data-pic="${escapeHtml(p.url)}" alt="Photo of this task" />`)).join('')}</div>` : ''}
        ${parent ? '' : `<label>Subtasks</label>${box('input', 'sub', 'placeholder="Add a subtask"')}
          <div data-kids>${kids.map((k) => T.row(store, k, { right: `<button type="button" class="secondary tk-flip" data-flip="${k.id}" title="Tap to change the list">${k.task_type === 'leaving' ? T.LISTS.leaving : t.for_next_visit ? T.LISTS.onsite : T.KINDS[t.task_type] || T.LISTS.onsite}</button>` })).join('')}</div>`}
        <details class="tk-more" ${more ? 'open' : ''}><summary>More: urgent, repeats, move, delete</summary>
          ${t.completed ? '' : mayUrgent || t.urgent ? tick('data-f="urgent"', '<b class="tk-red">Urgent</b>', t.urgent) : WHO_FIRST}
          ${repeats(t.recurrence)}
          ${store.canBook && t.project_id && !t.for_next_visit ? tick('data-f="required"', REQUIRED, t.required_before_scheduling) : ''}
          ${!parent && t.project_id && (T.listOf(t) === 'onsite' || t.for_next_visit) ? tick('data-f="next"', NEXT, t.for_next_visit) : ''}
          ${!parent && !kids.length && tops.length ? `<label>Make it a subtask of</label><select data-f="parent">${options('<option value="">Choose a task...</option>')}</select>` : ''}
          ${pickJob && !parent ? `<label>Job (blank for an office or general task)</label><input data-f="job" placeholder="Search job number, name, client..." autocomplete="off" value="${escapeHtml(store.jobLabel || '')}" /><div data-job-results></div>` : ''}
          <div class="tk-two">${sibs.length > 1 ? '<button type="button" class="secondary" data-move="-1">Move up</button><button type="button" class="secondary" data-move="1">Move down</button>' : ''}</div>
          <button type="button" class="danger" data-delete>Hold to delete${kids.length ? ` with its ${T.plural(kids.length, 'subtask')}` : ''}</button>
        </details>
        <div class="tk-msg" role="status"></div>`;
      live.forEach(([k, box]) => { const blank = el.querySelector(k); if (blank) blank.replaceWith(box); });
      typed.forEach(([k, v]) => { f(k).value = v; });
      growBoxes(el);
      teUrgent.fill(el);
      wireParts(t, live.some(([k]) => k === '.tk-say'));
      drawn = id;
      if (at && f(at)) f(at).focus({ preventScroll: true });
      el.scrollTop = scroll;
    }

    function wireParts(t, sayWired) {
      holdToConfirm(el.querySelector('[data-delete]'), remove);
      el.querySelector('.tk-more').addEventListener('toggle', (e) => { more = e.target.open; });
      if (f('sub')) {
        if (!sayWired) wireSay(el, 'sub', { fail: say, heard: async (words) => { const to = id; await addSubsOrSay(await sortSubs(words), to); }, read: (label) => addSubsOrSay([{ text: label }]) });
        if (!sayWired) wirePick(el, (text) => addSubsOrSay([{ text, list: 'leaving' }], id), say);
        T.wire(el.querySelector('[data-kids]'), getStore, openKid, () => { draw(); edited(); });
      }
      if (f('job')) {
        wirePanelJobSearch(el, { input: '[data-f="job"]', results: '[data-job-results]' }, (job) => { if (job) setJob(job.id); });
        f('job').addEventListener('change', () => { if (!f('job').value.trim() && t.project_id) setJob(null); });
      }
    }

    // ---- changing it ----
    const stepUnder = (parent) => (T.stepType(parent) === 'leaving' ? 'onsite' : T.stepType(parent)); // the work's side of a subtask's two lists
    async function setList(list, kind) {
      const store = getStore(), t = task(), parent = T.parentOf(store, t);
      if (parent) { await save({ task_type: list === 'leaving' ? 'leaving' : stepUnder(parent) }, 'Could not change the list'); return; }
      if (list === 'other' && !kind && (t.for_next_visit || T.listOf(t) === 'other')) return; // it is there already
      const next = kind === 'next';
      const type = list !== 'other' ? list : next ? 'onsite' : kind || 'prejob';
      if (type === t.task_type && next === !!t.for_next_visit) return;
      const kids = T.kidsOf(store, t.id);
      if (!(await save({ task_type: type, for_next_visit: next, ...(next ? { required_before_scheduling: false } : {}) }, 'Could not change the list'))) return;
      kids.forEach((k) => { k.for_next_visit = next; }); // the database does the same
      // Its steps go with it. Gear stays gear, and steps under a task put on Before you leave stay as they are.
      const steps = type === 'leaving' ? [] : kids.filter((k) => k.task_type !== 'leaving' && k.task_type !== type);
      if (steps.length) {
        const { error } = await supabaseClient.from('job_tasks').update({ task_type: type }).in('id', steps.map((k) => k.id));
        if (error) showToast(`Its subtasks did not move with it: ${friendlyError(error)}`, { error: true }); else steps.forEach((k) => { k.task_type = type; });
        edited();
      }
      store.redraw();
      draw();
    }
    // The next free place after these. Tasks from before there was an order are numbered as they stand first.
    async function placeAfter(list) {
      const order = list.slice().sort(T.sort);
      if (order.some((x) => x.sort_order == null)) {
        await Promise.all(order.map((x, n) => supabaseClient.from('job_tasks').update({ sort_order: n + 1 }).eq('id', x.id)));
        order.forEach((x, n) => { x.sort_order = n + 1; });
      }
      return order.reduce((m, x) => Math.max(m, x.sort_order), 0) + 1;
    }
    async function setParent(parentId) {
      const store = getStore(), t = task(), old = T.parentOf(store, t);
      const to = parentId ? store.tasks.find((x) => x.id === parentId) : null;
      const like = to || old;
      const fields = {
        parent_task_id: to ? to.id : null, for_next_visit: !!like.for_next_visit, task_type: t.task_type === 'leaving' || T.stepType(like) === 'leaving' ? t.task_type : T.stepType(like), // never onto Before you leave by itself
        sort_order: await placeAfter(store.tasks.filter((x) => x.id !== t.id && (x.parent_task_id || null) === (to ? to.id : null))),
      };
      if (await save(fields, 'Could not move it')) await again();
    }
    async function setJob(projectId) {
      const store = getStore(), kids = T.kidsOf(store, id).map((k) => k.id);
      if (!(await save({ project_id: projectId, ...(projectId ? {} : { required_before_scheduling: false, for_next_visit: false }) }, 'Could not change the job'))) return;
      if (kids.length) {
        const { error } = await supabaseClient.from('job_tasks').update({ project_id: projectId }).in('id', kids);
        if (error) showToast(friendlyError(error), { error: true });
      }
      if (projectId) logActivity('project', projectId, 'task_updated', `Task moved here: ${task().description || ''}`);
      await again(projectId);
    }
    // The tasks it can swap places with: the open ones beside it
    function siblings(store, t) {
      const group = (x) => (x.parent_task_id ? `${x.parent_task_id} ${x.task_type === 'leaving'}` : x.for_next_visit ? 'next' : T.listOf(x) === 'other' ? String(x.task_type === 'handover') : x.task_type);
      return store.tasks.filter((x) => (!x.completed || x.id === t.id) && group(x) === group(t)).sort(T.sort);
    }
    async function move(by) {
      const t = task(), list = siblings(getStore(), t), i = list.indexOf(t), j = i + by;
      if (j < 0 || j >= list.length) return;
      if (list[i].starred !== list[j].starred) { say('Starred tasks stay at the top.'); return; }
      [list[i], list[j]] = [list[j], list[i]];
      const saved = await Promise.all(list.map((x, n) => (x.sort_order === n + 1 ? {} : supabaseClient.from('job_tasks').update({ sort_order: n + 1 }).eq('id', x.id))));
      const bad = saved.find((r) => r.error);
      await again();
      if (bad) say(friendlyError(bad.error));
    }
    const addSubsOrSay = async (list, to) => { const why = await fly(addSubs(list, to)); if (why) say(why); };
    // A try can land with its answer lost: the ids are kept with the words, so trying again adds nothing twice.
    const tried = new Map();
    // Returns why they were not added, or ''
    async function addSubs(list, to = id) {
      const store = getStore(), t = store.tasks.find((x) => x.id === to);
      if (!list.length || !t) return '';
      const gearFirst = T.stepType(t) === 'onsite'; // under work on site a new one is gear until it is tapped
      const from = await placeAfter(T.kidsOf(store, t.id));
      const rows = list.map((x, i) => {
        const key = `${t.id} ${x.text}`, kept = tried.get(key) || [];
        return {
          id: kept.shift() || crypto.randomUUID(), project_id: t.project_id, parent_task_id: t.id, description: x.text, for_next_visit: !!t.for_next_visit, sort_order: from + i, created_by: store.userId,
          task_type: x.list === 'leaving' || (!x.list && gearFirst) ? 'leaving' : T.stepType(t),
        };
      });
      const { error } = await supabaseClient.from('job_tasks').upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
      if (error) rows.forEach((x) => { const key = `${t.id} ${x.description}`; tried.set(key, [...(tried.get(key) || []), x.id]); });
      if (error) return friendlyError(error);
      changed = true;
      await again();
      return '';
    }
    async function addPhotos(input) {
      const t = task(), store = getStore(), label = input.closest('label');
      label.firstChild.textContent = 'Uploading...';
      try {
        // A photo taken from a task is a normal site photo (Site Photos tab), captioned "#task <task>"
        const urls = await uploadPhotos(input.files, t.project_id, 'site-photos');
        const { error } = await supabaseClient.from('project_photos').insert(urls.map((url) => ({ project_id: t.project_id, staff_id: store.userId, url, task_id: t.id, caption: `#task ${t.description}`.slice(0, 200) })));
        if (error) throw error;
        requestPhotoTags(t.project_id);
        await again();
      } catch (err) { say(`Could not save the photo: ${friendlyError(err)}`); }
      label.firstChild.textContent = 'Add photo';
      input.value = '';
    }
    async function remove() {
      const t = task();
      const { error } = await supabaseClient.from('job_tasks').delete().eq('id', t.id);
      if (error) { say(`Could not delete that: ${friendlyError(error)}`); return; }
      if (t.project_id) await logActivity('project', t.project_id, 'task_deleted', `Task deleted: ${t.description || ''}`);
      const store = getStore();
      store.tasks = store.tasks.filter((x) => x.id !== t.id && x.parent_task_id !== t.id);
      showToast('Deleted');
      await again();
    }

    el.addEventListener('click', (e) => {
      const pic = e.target.closest('[data-pic]');
      if (pic) { const all = [...el.querySelectorAll('[data-pic]')].map((p) => p.dataset.pic); openPhotoLightbox(all, all.indexOf(pic.dataset.pic)); return; }
      const b = e.target.closest('button');
      if (!b) return;
      if ('close' in b.dataset) leave();
      else if (b.dataset.list) setList(b.dataset.list);
      else if (b.dataset.kind) setList('other', b.dataset.kind);
      else if ('star' in b.dataset) save({ starred: !task().starred }, 'Could not star that');
      else if (b.dataset.move) move(Number(b.dataset.move));
      else if (b.dataset.flip) {
        const store = getStore(), k = store.tasks.find((x) => x.id === b.dataset.flip);
        T.save(store, k, { task_type: k.task_type === 'leaving' ? stepUnder(task()) : 'leaving' }, 'Could not change the list').then((ok) => { if (ok) { edited(); return; } const why = takeErr(store); draw(); say(why); });
        draw();
      }
    });
    el.addEventListener('change', async (e) => {
      const { f: name } = e.target.dataset, v = e.target.value, t = task();
      if (name === 'for') {
        const to = forFields(v), other = to.assigned_to_user_id && to.assigned_to_user_id !== getStore().userId;
        save({ ...to, ...(other ? {} : { urgent: false }) }, 'Could not change who it is for'); // urgent is only ever for someone else
      } else if (name === 'due') { // a laptop says "changed" on every digit typed: saved once it stops
        clearTimeout(dueTimer);
        dueTimer = setTimeout(() => typedBox('due'), 800);
      } else if (name === 'recurrence') {
        await typedBox('due');
        if (v && !t.due_date) { draw(); say('Set a due date first: the next one counts forward from it.'); return; }
        save({ recurrence: v || null }, 'Could not change that');
      } else if (name === 'urgent') save({ urgent: e.target.checked }, 'Could not change that');
      else if (name === 'required') {
        // the database looks at the job's stage again on this change (job_tasks_sync_stage, item 62)
        const on = e.target.checked;
        if (await save({ required_before_scheduling: on }, 'Could not change that')) {
          logActivity('project', t.project_id, 'task_updated', `Task ${on ? 'now required' : 'no longer required'} before scheduling: ${t.description || ''}`);
        }
      } else if (name === 'next') setList(e.target.checked ? 'other' : 'onsite', e.target.checked ? 'next' : '');
      else if (name === 'parent') setParent(v);
      else if (name === 'photo' && e.target.files.length) addPhotos(e.target);
    });
    el.addEventListener('focusout', (e) => {
      if (['title', 'notes', 'due'].includes(e.target.dataset.f) && e.target.isConnected) typedBox(e.target.dataset.f);
    });
    el.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      if (e.target === f('title')) { e.preventDefault(); e.target.blur(); }
      if (e.target !== f('sub')) return;
      e.preventDefault();
      const why = await fly(takeSub());
      if (why) say(why);
    });
    draw();
  }

  window.taskPanel = { add, open };
})();
