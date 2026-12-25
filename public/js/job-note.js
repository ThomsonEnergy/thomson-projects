// Job notes (item 197): one note per job that stays put and anyone on staff can change (the tenant's
// wifi, where the key is). It is projects.notes, in #job-note-card on the job page, phone and laptop.
//   drawJobNote(project)    draws the card. project.notes is kept up to date as it saves.
// Tap the writing or Edit and type: it saves by itself a second after the last key, and on Done. What is
// typed is kept on this phone until it has saved (localStorage, one per job), so a lost signal or a closed
// app loses nothing. Two people at once: the second save writes nothing and shows both (job_note_save).
// Old copies: the database keeps the note as it was before each change (project_note_copies).
// A long note scrolls inside the card, read or typed, so what is under it stays in reach (css/job-tiles.css).
// Never shown to a client. Passwords typed here can be read by every staff login.
// Who calls it: js/job-quick-bar.js, for project.html. Reads projects.notes and project_note_copies;
// writes projects.notes through the job_note_save RPC. Needs supabase-client.js.
(function () {
  const WAIT = 1000, AGAIN = 8000;
  const draftKey = (id) => `teops-job-note:${id}`;
  // The note on screen: { project, el, was (what the database has), box, clash, timer, saving, tries }.
  // tries: what was sent and never answered. It may have been saved, so finding it there is not a clash.
  let n = null;

  const clean = (text) => String(text || '').trim();
  const when = (iso) => {
    const d = new Date(iso), key = sydneyDateKey(d), today = sydneyDateKey(new Date());
    const time = d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Sydney' });
    return `${key === today ? 'today' : d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'Australia/Sydney', ...(key.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })} ${time}`;
  };
  const nameOf = (row) => (row.profiles && row.profiles.full_name) || 'Someone';
  const part = (name) => n.el.querySelector(`[data-jn="${name}"]`);
  // .jn-more: there is more under the bottom edge (an iPhone hides the scroll bar)
  const edge = (el) => el.classList.toggle('jn-more', el.scrollTop + el.clientHeight < el.scrollHeight - 16);
  const sizes = new ResizeObserver((entries) => entries.forEach((e) => edge(e.target)));
  function scrolls(el) {
    el.addEventListener('scroll', () => edge(el), { passive: true });
    sizes.observe(el); // its line opening counts too
  }

  // ---------- drawing ----------
  function drawJobNote(project) {
    const el = document.getElementById('job-note-card');
    if (!el) return;
    if (n) clearTimeout(n.timer);
    n = { project, el, was: project.notes || '', box: null, clash: null, timer: null, saving: null, tries: [] };
    delete el.dataset.unsaved;
    el.classList.remove('editing');
    el.innerHTML = `
      <div class="jn-head"><h2>Job notes</h2><button type="button" class="secondary" data-jn="edit"></button></div>
      <div data-jn="body"></div>
      <div data-jn="clash"></div>
      <div class="jn-foot"><span data-jn="said" role="status"></span><button type="button" class="tk-link" data-jn="old" hidden>Old copies</button></div>`;
    part('edit').addEventListener('click', () => (n.box ? done() : edit()));
    part('body').addEventListener('click', (e) => { if (!n.box && !e.target.closest('a, button') && !String(getSelection())) edit(); });
    part('old').addEventListener('click', openOld);
    const kept = lsGet(draftKey(project.id), null);
    if (kept && kept.text !== undefined && clean(kept.text) !== clean(n.was)) { // typed here earlier and never saved
      edit(kept.text);
      n.was = kept.was;
      n.tries = kept.tries || [];
      save();
    } else { lsSet(draftKey(project.id), null); show(); }
    loadChanged();
  }
  function show() {
    n.box = null;
    n.el.classList.remove('editing');
    const text = clean(n.was);
    part('edit').textContent = text ? 'Edit' : '+ Add a job note';
    part('body').innerHTML = text ? `<div class="jn-text">${escapeHtml(text)}</div>` : '';
    if (text) scrolls(part('body').firstElementChild);
    say('');
  }
  // data-unsaved: for the closed line on a phone (js/job-tiles.js)
  const say = (text, bad = false) => {
    const el = part('said'), words = text || n.changed || '';
    if (bad) n.el.dataset.unsaved = 1; else delete n.el.dataset.unsaved;
    el.classList.toggle('bad', bad);
    if (el.textContent !== words) el.textContent = words; // not on every key: the closed lines are written again when it changes
  };

  async function loadChanged() {
    const mine = n;
    const { data, error } = await supabaseClient.from('project_note_copies').select('last_at, changed_by, profiles(full_name)')
      .eq('project_id', mine.project.id).order('changed_at', { ascending: false }).limit(1);
    if (error || mine !== n) return;
    n.changed = data.length ? `Changed by ${data[0].changed_by ? nameOf(data[0]) : 'the client portal'}, ${when(data[0].last_at)}` : '';
    part('old').hidden = !data.length;
    if (!n.box) say('');
  }

  // ---------- typing ----------
  // The cursor starts on a new line at the top: notes brought across can be long, and the newest thing is
  // what the next person needs to see first.
  async function edit(text) {
    const typed = text !== undefined;
    const mine = n;
    n.el.classList.add('editing');
    part('edit').textContent = 'Done';
    part('body').innerHTML = '<textarea class="jn-box" aria-label="Job notes" placeholder="The wifi, where the key is, who to ask for"></textarea>';
    const box = part('body').firstElementChild;
    n.box = box;
    scrolls(box);
    box.value = typed ? text : n.was ? `\n${n.was}` : '';
    grow(box);
    if (!typed) { box.focus(); toTop(box); say(''); }
    box.addEventListener('input', () => {
      grow(box);
      keep(mine);
      say('Saving...');
      soon(WAIT);
    });
    if (typed) return;
    // someone may have changed it since the page opened
    const { data } = await supabaseClient.from('projects').select('notes').eq('id', mine.project.id).maybeSingle();
    if (!data || n !== mine || n.box !== box || (data.notes || '') === n.was) return;
    const start = box.value === (n.was ? `\n${n.was}` : '');
    if (!start) return; // already typing: the save finds out and shows both
    n.was = data.notes || '';
    mine.project.notes = data.notes;
    box.value = n.was ? `\n${n.was}` : '';
    grow(box);
    toTop(box);
  }
  const keep = (note) => lsSet(draftKey(note.project.id), { was: note.was, text: note.box.value, tries: note.tries });
  function grow(box) { box.style.height = 'auto'; box.style.height = `${box.scrollHeight + 2}px`; edge(box); }
  function toTop(box) { box.setSelectionRange(0, 0); box.scrollTop = 0; }
  function soon(ms) { clearTimeout(n.timer); n.timer = setTimeout(save, ms); }
  async function done() {
    const mine = n;
    if (!await save() || n !== mine) return;
    show();
    loadChanged();
  }

  // ---------- saving ----------
  // One at a time, in order. True when what is in the box is on the job.
  async function save() {
    const mine = n;
    clearTimeout(mine.timer);
    while (mine.saving) await mine.saving;
    if (!mine.box || mine.clash) return !mine.clash;
    const text = mine.box.value;
    if (clean(text) === clean(mine.was)) { lsSet(draftKey(mine.project.id), null); if (n === mine) say(mine.saved ? 'Saved' : ''); return true; }
    mine.saving = send(mine, text);
    const ok = await mine.saving;
    mine.saving = null;
    if (ok && mine.box && clean(mine.box.value) !== clean(mine.was)) return save(); // typed on while it went
    return ok;
  }
  async function send(mine, text, putBack = false) {
    if (n === mine) say('Saving...');
    if (!putBack && !mine.tries.includes(text)) mine.tries.push(text);
    if (!putBack) keep(mine);
    let data, error;
    try { ({ data, error } = await supabaseClient.rpc('job_note_save', { p_project_id: mine.project.id, p_was: mine.was, p_now: text, p_put_back: putBack })); } catch (err) { error = err; }
    if (error) {
      if (n !== mine) return false;
      const lost = isNetworkError(error);
      say(lost ? 'No signal. Kept on this phone, and it saves when signal is back.' : `Not saved: ${friendlyError(error)}`, true);
      mine.timer = setTimeout(() => { if (n === mine) save(); }, AGAIN);
      return false;
    }
    const [row] = data;
    if (!row.saved && mine.tries.some((t) => clean(t) === clean(row.notes))) { // our own words, saved when the answer was lost
      mine.was = row.notes || '';
      mine.tries = [];
      return send(mine, text, putBack);
    }
    if (!row.saved) { mine.clash = { theirs: row.notes || '' }; if (n === mine) showBoth(); return false; }
    mine.was = row.notes || '';
    mine.saved = true;
    mine.tries = [];
    mine.project.notes = row.notes;
    const left = mine.box && clean(mine.box.value) !== clean(mine.was);
    lsSet(draftKey(mine.project.id), left ? { was: mine.was, text: mine.box.value, tries: [] } : null);
    if (n === mine) { say('Saved'); part('old').hidden = false; }
    return true;
  }

  // ---------- two people at once ----------
  function showBoth() {
    const { theirs } = n.clash;
    say('Not saved yet', true);
    part('clash').innerHTML = `
      <div class="jn-both" role="alert">
        <p><b>Someone else changed this note while you were typing.</b> Yours is in the box above. Theirs:</p>
        <div class="jn-theirs">${theirs ? escapeHtml(theirs) : '<i>They cleared it.</i>'}</div>
        <div class="jn-btns"><button type="button" data-keep="both">Keep both</button><button type="button" class="secondary" data-keep="mine">Only mine</button><button type="button" class="secondary" data-keep="theirs">Only theirs</button></div>
      </div>`;
    part('clash').querySelectorAll('[data-keep]').forEach((b) => b.addEventListener('click', () => {
      const keep = b.dataset.keep;
      const mine = clean(n.box.value);
      n.was = theirs;
      n.project.notes = theirs || null;
      n.clash = null;
      part('clash').innerHTML = '';
      n.box.value = keep === 'theirs' ? theirs : keep === 'mine' || !theirs ? mine : bothOf(mine, theirs);
      grow(n.box);
      save();
    }));
  }
  // Mine, then the lines of theirs that mine does not have
  function bothOf(mine, theirs) {
    const have = new Set(mine.split('\n').map((l) => l.trim()));
    const more = theirs.split('\n').filter((l) => l.trim() && !have.has(l.trim()));
    return [mine, ...more].filter(Boolean).join('\n');
  }

  // ---------- old copies ----------
  async function openOld() {
    if (n.box && !await save()) { showToast('What you typed is not saved yet.', { error: true }); return; }
    const mine = n;
    const overlay = openModal('<h2>Old copies</h2><p class="subtitle">Loading...</p>', { maxWidth: 640, closeOnBackdrop: true });
    const { data, error } = await supabaseClient.from('project_note_copies').select('id, notes, changed_at, changed_by, profiles(full_name)')
      .eq('project_id', mine.project.id).order('changed_at', { ascending: false });
    const rows = (data || []).filter((r) => r.notes);
    overlay.querySelector('.card').innerHTML = `
      <div class="jn-head"><h2>Old copies</h2><button type="button" class="secondary" data-x>Close</button></div>
      ${error ? `<div class="error-box">${escapeHtml(friendlyError(error))}</div>` : ''}
      ${!error && !rows.length ? '<p class="subtitle">None yet. A copy is kept each time the note is changed.</p>' : ''}
      ${rows.map((r, i) => `
        <div class="jn-copy"><p class="subtitle">Before ${escapeHtml(r.changed_by ? `${nameOf(r)}'s` : 'a')} change, ${when(r.changed_at)}</p>
          <div class="jn-theirs">${escapeHtml(r.notes)}</div>
          <button type="button" class="secondary" data-back="${i}">Put this back</button></div>`).join('')}`;
    overlay.querySelector('[data-x]').addEventListener('click', () => overlay.remove());
    overlay.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      const ok = await send(mine, rows[Number(b.dataset.back)].notes, true);
      clearTimeout(mine.timer);
      if (!ok) {
        b.disabled = false;
        if (mine.clash) { mine.was = mine.clash.theirs; mine.project.notes = mine.was || null; mine.clash = null; if (n === mine) { part('clash').innerHTML = ''; show(); } }
        showToast('The note has just been changed, or there is no signal. Look at it, then try again.', { error: true });
        return;
      }
      overlay.remove();
      lsSet(draftKey(mine.project.id), null);
      if (n === mine) { show(); loadChanged(); }
      showToast('Put back. What was there is now in the old copies.');
    }));
  }

  window.addEventListener('online', () => { if (n && n.box) save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && n && n.box) save(); });
  window.drawJobNote = drawJobNote;
})();
