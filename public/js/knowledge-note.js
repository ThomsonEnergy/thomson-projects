// The open Knowledge entry (item 186, spec A32): tap the writing and type, it saves by itself.
//
// Called by js/knowledge-list.js: kbNote.open(entry, row, query) fills the list row, kbNote.close()
// saves and folds it (false when something typed could not be saved, so it stays open).
// What is typed goes to this device first and then to the server (js/knowledge-drafts.js).
// A PDF's text is read only (Read again would write over it); its title and category change.
//
// Writes: knowledge_entries, knowledge_photos and the knowledge-files bucket, activity_log
// (once per sitting). Old copies come from knowledge_versions, put back by kb_restore_version().

const KB_CATEGORIES = ['Install Guides', 'Best Practices', 'AUS Standards', 'Credentials', 'Other'];
const kbIsPdf = (e) => !!e.file_path && /\.pdf$/i.test(e.file_name || '');
const kbDay = (d) => new Date(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Australia/Sydney' });
const kbTime = (d) => new Date(d).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Sydney' });

// The text with the searched words marked and, in Credentials, a Copy button after each "Name: value".
function kbTextHtml(text, query, withCopy) {
  const find = query ? new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi') : null;
  let left = 400; // marks: enough for any note, and a 600 page standard stays quick
  const marked = (s) => {
    if (!find || left <= 0) return escapeHtml(s);
    let out = '', at = 0;
    for (const m of s.matchAll(find)) {
      if (left-- <= 0) break;
      out += `${escapeHtml(s.slice(at, m.index))}<mark>${escapeHtml(m[0])}</mark>`;
      at = m.index + m[0].length;
    }
    return out + escapeHtml(s.slice(at));
  };
  if (!withCopy) return marked(text);
  return text.split('\n').map(line => {
    const m = line.match(/^\s*([^:]{1,40}?)\s*:\s*(\S.*?)\s*$/);
    if (!m || m[2].startsWith('//') || /^tags$/i.test(m[1])) return marked(line);
    return `${marked(line)}<span class="kb-copy-at"><button type="button" class="kb-copy" data-copy="${escapeHtml(m[2])}" aria-label="Copy ${escapeHtml(m[1])}">Copy</button></span>`;
  }).join('\n');
}

const kbNote = (() => {
  let n = null;          // the open entry, or null
  let ctx = null;        // from the list: { uid, canDelete, nameOf, changed, deleted, reread }
  const pending = {};    // entry id -> photos still going up, or failed and waiting for Retry
  const $ = (sel) => n.row.querySelector(sel);
  const dirty = () => Object.keys(n.now).some(f => n.now[f] !== n.base[f]);
  // typed and not on the server, or sent with no answer yet
  const unsaved = () => dirty() || n.sent.length > 0;
  let turn = 0;          // the newest open or close: a slower one before it gives way
  const same = (a, b) => Object.keys(a).every(f => a[f] === b[f]);

  // find() gives { entry, row } as they are now: the list may be redrawn while the text loads.
  async function open(id, find, query) {
    const mine = ++turn;
    // One tab per draft, taken before the text loads: a second tab on the same entry keeps its own.
    // One left behind (by a tab since closed) is picked up first.
    await ctx.sent(id);
    const left = kbDrafts.keys(ctx.uid).filter(k => k.split('~')[0] === id).sort();
    let key, release = null;
    for (key of new Set([...left, id, ...[2, 3, 4, 5, 6, 7, 8, 9].map(i => `${id}~${i}`)])) {
      release = await kbHold(`kb-note:${ctx.uid}:${key}`);
      if (release) break;
    }
    if (!release) { showToast('This entry is open in too many tabs. Close some first.', { error: true }); return false; }
    const opened = await load(id, find, query, { mine, key, release });
    if (!opened) release();
    return opened;
  }
  async function load(id, find, query, { mine, key, release }) {
    const { data, error } = await supabaseClient.from('knowledge_entries')
      .select('title, category, content, updated_at, updated_by, extraction_error').eq('id', id).maybeSingle();
    if (mine !== turn) return false;
    if (error) { showToast(friendlyError(error), { error: true }); return false; }
    if (!data) { showToast('This entry has been deleted.', { error: true }); return false; }
    const { entry, row } = find() || {};
    if (!row) return false;
    const pdf = kbIsPdf(entry);
    const text = data.content || '';
    const base = { title: data.title || '', category: data.category || '' };
    if (!pdf) base.content = text;
    n = { entry, row, key, release, sent: [], query, pdf, text, base, now: { ...base }, opened: { ...base }, at: data.updated_at,
      reading: !text && (pdf || ctx.waitingForText({ ...entry, extraction_error: data.extraction_error })), busy: Promise.resolve(), timer: 0, logged: false, photos: [] };
    const draft = kbDrafts.get(ctx.uid, key);
    if (draft) { n.base = draft.base; n.now = draft.now; n.at = draft.at; n.sent = draft.sent || []; }
    draw();
    loadPhotos();
    if (draft) save();
    return true;
  }

  function draw() {
    const e = n.entry;
    const cats = KB_CATEGORIES.includes(n.now.category) ? KB_CATEGORIES : [n.now.category, ...KB_CATEGORIES];
    n.row.querySelector('.kb-open')?.remove();
    n.row.classList.add('is-open');
    n.row.insertAdjacentHTML('beforeend', `
      <div class="kb-open">
        <div class="kb-bar">
          <div class="kb-bar-line">
            <input class="kb-title-in" aria-label="Title" maxlength="300" />
            <span class="kb-state" role="status" aria-live="polite"></span>
            <button type="button" class="secondary btn-sm kb-close">Close</button>
          </div>
          <div class="kb-bar-line kb-tools">
            <select class="kb-cat-in" aria-label="Category">${cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c || 'Uncategorised')}</option>`).join('')}</select>
            <label class="btn secondary btn-sm kb-photo-btn">&#128247; Photo<input type="file" class="kb-photo-in" accept="image/*" multiple hidden /></label>
            ${e.file_path ? '<button type="button" class="secondary btn-sm kb-open-file">Open file</button>' : ''}
            ${kbIsPdf(e) ? '<button type="button" class="secondary btn-sm kb-reread">Read again</button>' : ''}
            ${ctx.canDelete(e) ? '<button type="button" class="secondary btn-sm kb-delete" title="Hold to delete">Hold to delete</button>' : ''}
            <button type="button" class="secondary btn-sm kb-next" hidden></button>
            <button type="button" class="kb-link kb-changed"></button>
            <button type="button" class="secondary btn-sm kb-undo" hidden>Undo</button>
          </div>
          <div class="kb-problem" hidden></div>
        </div>
        ${n.pdf ? '<div class="kb-text kb-read"></div>'
    : n.reading ? '<p class="subtitle">Being read now. The text shows here by itself when it is done.</p>'
      : `<div class="kb-text kb-edit"><div class="kb-mirror" aria-hidden="true"></div><textarea class="kb-text-in" aria-label="Text" spellcheck="false" autocapitalize="sentences"></textarea></div>
        <form class="kb-line"><input class="kb-line-in" placeholder="Add a line to the end..." autocomplete="off" maxlength="5000" enterkeyhint="send" /><button type="submit" class="secondary btn-sm">Add</button></form>
        <div class="kb-lines-waiting"></div>`}
        <div class="kb-photos"></div>
      </div>`);
    fill();
    drawChanged();
    drawLines();
    if (n.pdf) $('.kb-text').innerHTML = n.text ? kbTextHtml(n.text, n.query, false) : '<span class="subtitle">No text has been read from this PDF yet.</span>';
    wire();
    drawMatches();
  }

  // Puts n.now into the boxes, leaving alone any that already match (so the cursor stays put).
  function fill() {
    const put = (sel, v) => {
      const el = $(sel);
      if (!el || el.value === v) return;
      const at = el === document.activeElement && el.selectionStart;
      el.value = v;
      if (typeof at === 'number') el.setSelectionRange(at, at);
    };
    put('.kb-title-in', n.now.title);
    put('.kb-cat-in', n.now.category);
    if (!n.pdf) put('.kb-text-in', n.now.content);
    mirror();
  }
  function mirror() {
    const el = $('.kb-mirror');
    // the space keeps the last empty line as tall as the box needs
    if (el) el.innerHTML = `${kbTextHtml(n.now.content, n.query, n.now.category === 'Credentials')} `;
    const undo = $('.kb-undo');
    undo.hidden = same(n.now, n.opened);
    undo.textContent = n.undone ? 'Redo' : 'Undo';
  }
  function drawChanged() {
    const e = n.entry;
    $('.kb-changed').textContent = e.updated_by ? `Changed by ${ctx.nameOf(e.updated_by)}, ${kbDay(e.updated_at)}` : `Added ${kbDay(e.created_at)}`;
    $('.kb-changed').title = 'See the old copies';
  }
  function drawLines() {
    const el = $('.kb-lines-waiting');
    if (!el) return;
    el.innerHTML = kbDrafts.lines(ctx.uid).filter(l => l.entry_id === n.entry.id)
      .map(l => `<p class="subtitle">${escapeHtml(l.text)} <em>(${l.error ? escapeHtml(l.error) : 'waiting to send'})</em></p>`).join('');
  }
  function drawMatches() {
    const marks = [...n.row.querySelectorAll('.kb-text mark')];
    const btn = $('.kb-next');
    btn.hidden = marks.length < 1;
    n.match = -1;
    btn.textContent = `Find 1 of ${marks.length}`;
    btn.onclick = () => {
      const now = [...n.row.querySelectorAll('.kb-text mark')]; // typing redraws them
      if (!now.length) { btn.hidden = true; return; }
      n.match = (n.match + 1) % now.length;
      now.forEach((m, i) => m.classList.toggle('on', i === n.match));
      now[n.match].scrollIntoView({ block: 'center' });
      btn.textContent = now.length > 1 ? `${n.match + 1} of ${now.length}, next` : '1 of 1';
    };
  }

  function wire() {
    // Only while this is still the open entry: a box on its way out must not write into the next one.
    const note = n;
    const on = (sel, type, fn) => $(sel)?.addEventListener(type, (e) => { if (n === note) fn(e); });
    on('.kb-title-in', 'input', (e) => typed('title', e.target.value));
    on('.kb-cat-in', 'change', (e) => { typed('category', e.target.value); soon(150); });
    on('.kb-text-in', 'input', (e) => typed('content', e.target.value));
    for (const sel of ['.kb-title-in', '.kb-text-in']) on(sel, 'blur', () => { if (dirty()) soon(150); });
    on('.kb-title-in', 'keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
    on('.kb-close', 'click', close);
    on('.kb-undo', 'click', () => {
      const was = n.now;
      n.now = { ...n.opened };
      n.opened = was;
      n.undone = !n.undone;
      keep();
      fill();
      save();
    });
    on('.kb-changed', 'click', openHistory);
    on('.kb-text', 'click', async (e) => {
      const btn = e.target.closest('.kb-copy');
      if (!btn) return;
      try { await navigator.clipboard.writeText(btn.dataset.copy); showToast('Copied'); }
      catch (err) { showToast('Could not copy. Hold on the text to copy it.', { error: true }); }
    });
    $('.kb-line')?.addEventListener('submit', (e) => { e.preventDefault(); if (n === note) addLine(); });
    on('.kb-photo-in', 'change', (e) => { addPhotos([...e.target.files]); e.target.value = ''; });
    on('.kb-open-file', 'click', () => kbOpenFile(n.entry));
    on('.kb-reread', 'click', () => ctx.reread(n.entry));
    const del = $('.kb-delete');
    if (del) holdToConfirm(del, () => remove(del));
  }

  // ---------- typing and saving ----------
  function typed(field, value) {
    n.now[field] = value;
    n.undone = false;
    if (field !== 'title') mirror(); else $('.kb-undo').hidden = same(n.now, n.opened);
    keep();
    soon(1000);
  }
  function keep() {
    if (!unsaved()) { kbDrafts.drop(ctx.uid, n.key); return; }
    n.kept = kbDrafts.put(ctx.uid, n.key, { base: n.base, now: n.now, at: n.at, sent: n.sent });
  }
  function soon(ms) { clearTimeout(n.timer); n.timer = setTimeout(save, ms); }
  function state(text, bad) {
    const el = $('.kb-state');
    el.textContent = text;
    el.classList.toggle('bad', !!bad);
  }
  function problem(html, wireIt) {
    const el = $('.kb-problem');
    el.hidden = !html;
    el.innerHTML = html || '';
    if (html && wireIt) wireIt(el);
  }

  // One thing at a time per entry: a save and a line going up never cross.
  function inTurn(fn) {
    const note = n;
    n.busy = n.busy.then(() => (n === note ? fn() : null)).catch(err => { if (n === note) state(friendlyError(err), true); });
    return n.busy;
  }
  function save() { clearTimeout(n.timer); return inTurn(saveNow); }

  async function saveNow() {
    if (!unsaved()) { if (n.saveState !== 'saved') { n.saveState = 'saved'; state(''); problem(''); } return; }
    const note = n;
    const sent = kbFilled(n); // a cleared title waits here while the rest is saved
    if (same(sent, n.base) && !n.sent.length) { n.saveState = 'empty'; problem(''); return state('Not saved: it cannot be empty', true); }
    state('Saving...');
    const res = await kbPush(ctx.uid, n.key, { base: n.base, now: sent, at: n.at, sent: n.sent });
    if (n !== note) return;
    n.saveState = res.state;
    if (res.state !== 'conflict' && res.state !== 'error' && res.state !== 'gone') problem('');
    if (res.state === 'saved') return saved(sent, res);
    if (res.state === 'waiting') return state(n.kept === false ? 'No signal, and this device is full: keep this page open' : 'Waiting to send', n.kept === false);
    state('Not saved', true);
    if (res.state === 'conflict') return conflict(res.latest);
    if (res.state === 'gone') return problem('Someone deleted this entry. What you typed is kept on this device: bring the entry back from Recently deleted, then open it again.');
    problem(`${escapeHtml(friendlyError(res.error))} <button type="button" class="secondary btn-sm">Try again</button>`, el => { el.querySelector('button').onclick = save; });
  }

  function saved(sent, res) {
    // More may have been typed while it was going up, and someone else's line may have come back with it.
    const mine = kbMerge({ base: sent, now: n.now }, res.values);
    const undo = kbMerge({ base: sent, now: n.opened }, res.values);
    n.now = mine.values;
    n.opened = undo.conflict ? { ...res.values } : undo.values;
    n.base = { ...res.values };
    n.at = res.at;
    n.sent = [];
    Object.assign(n.entry, { title: n.base.title, category: n.base.category, updated_at: n.at, updated_by: res.wrote ? ctx.uid : n.entry.updated_by });
    keep();
    fill();
    drawChanged();
    ctx.changed(n.entry);
    if (res.wrote && !n.logged) { n.logged = true; logActivity('knowledge_entry', n.entry.id, 'updated', `Updated "${n.base.title}" in the Knowledge Base`); }
    if (dirty()) soon(300); else state('Saved');
  }

  function conflict(latest) {
    const who = latest.updated_by ? ctx.nameOf(latest.updated_by) : 'Someone';
    problem(`${escapeHtml(who)} changed this while you were typing. Your text is still here. <button type="button" class="btn-sm kb-mine">Keep mine</button> <button type="button" class="secondary btn-sm kb-theirs">Use theirs</button> <span class="subtitle">Either way the other one stays in the old copies or under Undo.</span>`, el => {
      const theirs = {};
      for (const f of Object.keys(n.now)) theirs[f] = latest[f] || '';
      el.querySelector('.kb-mine').onclick = () => {
        // only what clashed: a title they changed and I did not stays theirs
        n.now = kbMerge({ base: n.base, now: n.now, sent: n.sent }, latest).values;
        n.base = theirs; n.at = latest.updated_at; n.sent = [];
        keep(); fill(); save();
      };
      el.querySelector('.kb-theirs').onclick = () => {
        n.opened = n.now; n.now = { ...theirs }; n.base = theirs; n.at = latest.updated_at; n.sent = []; n.undone = false;
        n.entry.updated_by = latest.updated_by; n.entry.updated_at = latest.updated_at;
        keep(); fill(); drawChanged(); n.saveState = 'saved'; problem(''); state('');
      };
    });
  }

  // Everything typed goes up, a line still in its box included. False when it is not safe to leave.
  async function settle() {
    const note = n;
    if (!addLine()) return false;
    const filled = kbFilled(n);
    if (!same(filled, n.now)) {
      n.now = filled;
      keep();
      fill();
      showToast(n.pdf || filled.content === n.base.content ? 'Left as it was: an entry cannot be empty.' : 'The title was left as it was: it cannot be empty.');
    }
    if (unsaved()) await save(); else await n.busy;
    return n !== note || !unsaved() || (n.saveState === 'waiting' && n.kept !== false) || n.saveState === 'gone';
  }
  async function close() {
    turn++; // an entry still loading does not open after this
    if (!n) return true;
    const note = n;
    if (!await settle()) return false;
    if (n === note) fold();
    return true;
  }
  function fold() {
    const { row, entry, release, timer } = n;
    clearTimeout(timer);
    release();
    n = null;
    row.classList.remove('is-open');
    row.querySelector('.kb-open').remove();
    ctx.closed(entry, row);
  }

  // ---------- add a line ----------
  const lineTyped = () => ($('.kb-line-in')?.value || '').trim();
  function addLine() {
    const input = $('.kb-line-in');
    const text = lineTyped();
    if (!text) return true;
    const lines = kbDrafts.lines(ctx.uid);
    lines.push({ key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, entry_id: n.entry.id, text });
    if (!kbDrafts.putLines(ctx.uid, lines)) { showToast('This device is full, so the line could not be kept. It is still in the box.', { error: true }); return false; }
    input.value = '';
    drawLines();
    if (dirty()) save();
    inTurn(() => ctx.sendLines());
    return true;
  }
  // A line reached the server: show it, on top of anything typed since.
  function lineSent(line, result) {
    if (!n || n.entry.id !== line.entry_id) return;
    const theirs = { ...n.base, content: result.content };
    const mine = kbMerge({ base: n.base, now: n.now, sent: n.sent }, theirs);
    if (!mine.conflict) { // otherwise the next save sorts it out
      const undo = kbMerge({ base: n.base, now: n.opened, sent: n.sent }, theirs);
      n.now = mine.values; n.base = theirs; n.at = result.updated_at; n.sent = [];
      if (!undo.conflict) n.opened = undo.values;
      keep();
      fill();
      if (!dirty()) { n.saveState = 'saved'; state('Saved'); }
    }
    Object.assign(n.entry, { updated_at: result.updated_at, updated_by: ctx.uid });
    drawChanged();
    drawLines();
  }

  // ---------- photos ----------
  async function loadPhotos() {
    const note = n;
    const { data, error } = await supabaseClient.from('knowledge_photos').select('id, file_path, caption, created_by').eq('entry_id', n.entry.id).order('created_at');
    if (n !== note) return;
    if (error) { $('.kb-photos').innerHTML = `<p class="subtitle">${escapeHtml(isNetworkError(error) ? 'Photos show when there is signal.' : friendlyError(error))}</p>`; return; }
    let urls = {};
    if (data.length) {
      const { data: signed } = await supabaseClient.storage.from('knowledge-files').createSignedUrls(data.map(p => p.file_path), 3600);
      urls = Object.fromEntries((signed || []).map(s => [s.path, s.signedUrl]));
    }
    if (n !== note) return;
    n.photos = data.map(p => ({ ...p, url: urls[p.file_path] || '' }));
    drawPhotos();
  }
  function drawPhotos() {
    const going = pending[n.entry.id] || [];
    $('.kb-photos').innerHTML = n.photos.map((p, i) => `
      <button type="button" class="kb-photo" data-i="${i}"><img src="${escapeHtml(p.url)}" alt="${escapeHtml(p.caption || 'Photo')}" loading="lazy" /><span>${escapeHtml(p.caption || 'Add a caption')}</span></button>`).join('')
      + going.map((p, i) => `<div class="kb-photo going"><img src="${escapeHtml(p.preview)}" alt="" />${p.error ? `<button type="button" class="btn-sm kb-retry" data-i="${i}" title="${escapeHtml(p.error)}">Retry</button>` : '<span>Uploading...</span>'}</div>`).join('');
    $('.kb-photos').querySelectorAll('button.kb-photo').forEach(b => b.addEventListener('click', () => viewPhotos(Number(b.dataset.i))));
    $('.kb-photos').querySelectorAll('.kb-retry').forEach(b => b.addEventListener('click', () => upload(n.entry.id, going[Number(b.dataset.i)])));
  }
  function viewPhotos(start) {
    const photos = [...n.photos];
    const mine = (i) => photos[i].created_by === ctx.uid || ctx.pricing;
    openPhotoLightbox(photos.map(p => p.url), start, {
      captions: photos.map(p => p.caption || ''),
      canDelete: mine,
      onRename: async (i, caption) => {
        const { error } = await supabaseClient.from('knowledge_photos').update({ caption: caption || null }).eq('id', photos[i].id);
        if (error) throw new Error(friendlyError(error));
        photos[i].caption = caption;
      },
      onDelete: async (i) => {
        const { data, error } = await supabaseClient.from('knowledge_photos').delete().eq('id', photos[i].id).select('id');
        if (error || !data.length) throw new Error(error ? friendlyError(error) : 'Only whoever added a photo, or the office, can delete it.');
        await supabaseClient.storage.from('knowledge-files').remove([photos[i].file_path]);
        photos.splice(i, 1);
      },
      onClose: () => { if (n) loadPhotos(); },
    });
  }
  function addPhotos(files) {
    const id = n.entry.id;
    pending[id] = pending[id] || [];
    for (const file of files) {
      const p = { file, preview: URL.createObjectURL(file) };
      pending[id].push(p);
      upload(id, p);
    }
  }
  async function upload(entryId, p) {
    p.error = '';
    if (n && n.entry.id === entryId) drawPhotos();
    try {
      if (!p.path) {
        const file = await compressImage(p.file);
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const { error } = await supabaseClient.storage.from('knowledge-files').upload(path, file);
        if (error) throw error;
        p.path = path; // a retry after this only adds the row
      }
      const { error } = await supabaseClient.from('knowledge_photos').insert({ entry_id: entryId, file_path: p.path, created_by: ctx.uid });
      if (error) throw error;
      pending[entryId] = pending[entryId].filter(x => x !== p);
      URL.revokeObjectURL(p.preview);
      if (n && n.entry.id === entryId) loadPhotos();
    } catch (err) {
      p.error = friendlyError(err);
      if (n && n.entry.id === entryId) drawPhotos();
      showToast(`A photo did not upload: ${p.error}`, { error: true });
    }
  }

  // ---------- old copies, delete ----------
  async function openHistory() {
    await settle();
    if (!n) return;
    const { entry, key } = n;
    const overlay = openModal('<h2>Old copies</h2><p class="subtitle">Loading...</p>', { maxWidth: 640, closeOnBackdrop: true });
    const card = overlay.querySelector('.card');
    const { data, error } = await supabaseClient.from('knowledge_versions').select('id, title, category, content, changed_by, changed_at')
      .eq('entry_id', entry.id).eq('kind', 'edit').order('changed_at', { ascending: false });
    // a copy with no text of its own had the text of the next newer one that has it
    let text = n && !n.pdf ? n.base.content : null;
    const rows = (data || []).map(v => { if (v.content != null) text = v.content; return { ...v, text }; });
    card.innerHTML = `
      <div class="kb-modal-head"><h2>Old copies of ${escapeHtml(entry.title)}</h2><button type="button" class="secondary btn-sm kb-x">Close</button></div>
      ${error ? `<div class="error-box">${escapeHtml(friendlyError(error))}</div>` : ''}
      ${!error && !rows.length ? '<p class="subtitle">None yet. A copy is kept here each time someone changes this entry.</p>' : ''}
      ${rows.map(v => `
        <details class="kb-old">
          <summary>Before ${escapeHtml(v.changed_by ? ctx.nameOf(v.changed_by) : 'a')}${v.changed_by ? "'s" : ''} change, ${kbTime(v.changed_at)}</summary>
          <p><strong>${escapeHtml(v.title || '')}</strong> <span class="subtitle">${escapeHtml(v.category || '')}</span></p>
          ${v.text != null ? `<div class="kb-old-text">${escapeHtml(v.text)}</div>` : ''}
          <button type="button" class="btn-sm kb-back" data-id="${v.id}">Put this back</button>
        </details>`).join('')}`;
    card.querySelector('.kb-x').onclick = () => overlay.remove();
    card.querySelectorAll('.kb-back').forEach(b => b.addEventListener('click', async () => {
      if (n && unsaved()) { showToast('What you typed is not saved yet. Sort that out first, then put this back.', { error: true }); return; }
      b.disabled = true;
      const { error: err } = await supabaseClient.rpc('kb_restore_version', { p_version_id: b.dataset.id });
      if (err) { b.disabled = false; showToast(friendlyError(err), { error: true }); return; }
      logActivity('knowledge_entry', entry.id, 'updated', `Put back an old copy of "${entry.title}" in the Knowledge Base`);
      overlay.remove();
      kbDrafts.drop(ctx.uid, key);
      showToast('Put back. What was there is now in the old copies.');
      await ctx.reopen(entry.id);
    }));
  }

  async function remove(btn) {
    const { entry, key } = n;
    btn.disabled = true;
    const { data, error } = await supabaseClient.from('knowledge_entries').delete().eq('id', entry.id).select('id');
    if (error || !data.length) {
      btn.disabled = false;
      showToast(`Not deleted: ${error ? friendlyError(error) : 'only whoever added it, or the office, can delete it.'}`, { error: true });
      return;
    }
    kbDrafts.drop(ctx.uid, key);
    logActivity('knowledge_entry', entry.id, 'deleted', `Deleted "${entry.title}" from the Knowledge Base`);
    showToast('Deleted. It is kept in Recently deleted.');
    drop();
    ctx.deleted(entry);
  }
  // Lets go of the open entry without saving (deleted, or about to be loaded again).
  function drop() {
    turn++;
    if (!n) return;
    clearTimeout(n.timer);
    n.release();
    n.row.classList.remove('is-open');
    n.row.querySelector('.kb-open')?.remove();
    n = null;
  }

  window.addEventListener('beforeunload', (e) => {
    const losing = n && ((unsaved() && n.saveState !== 'waiting') || lineTyped());
    if (losing || Object.values(pending).some(list => list.length)) { e.preventDefault(); e.returnValue = ''; }
  });

  return {
    setUp(c) { ctx = c; },
    open, close, drop, save, lineSent, drawLines,
    get id() { return n ? n.entry.id : null; },
    get key() { return n ? n.key : null; },
    get row() { return n ? n.row : null; },
    get reading() { return !!n && n.reading; },
    waiting: () => !!n && n.saveState === 'waiting',
  };
})();

// Opens an entry's own file: a PDF or picture in the app, anything else in a new tab.
async function kbOpenFile(entry) {
  const name = entry.file_name || entry.file_path || '';
  try {
    if (/\.pdf$/i.test(name)) { openPdfViewer(entry.file_path, entry.title, { bucket: 'knowledge-files' }); return; }
    if (/\.(jpe?g|png|webp|gif)$/i.test(name)) { openPhotoLightbox([await getSignedDocUrl(entry.file_path, 'knowledge-files')], 0); return; }
    // First await in this branch, so the tab opens on the tap (iPhone).
    await openSignedDocInNewTab(entry.file_path, 'knowledge-files');
  } catch (err) {
    showToast(`Could not open: ${friendlyError(err)}`, { error: true });
  }
}
