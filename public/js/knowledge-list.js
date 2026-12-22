// The Knowledge page's list (item 186, spec A32): search, favourites, one entry open at a time,
// reading PDFs on the server, and Recently deleted.
//
// Called by knowledge.html: kbList.start({ uid, role }) once the person is signed in, then
// kbList.added(id) after the add form saves and kbList.queueRead(id, mode) for a new PDF.
// The open entry itself is js/knowledge-note.js, saving is js/knowledge-drafts.js.
//
// Writes: knowledge_favourites, knowledge_read_jobs, and deleted entries through
// kb_restore_deleted() and kb_remove_deleted().

const kbList = (() => {
  // The list loads without the full text (whole standards); an entry's text is fetched when it is opened.
  const COLUMNS = 'id, title, category, entry_type, source_url, file_path, file_name, created_by, created_at, updated_at, updated_by, extraction_error';
  const READ_WAIT_MS = 15 * 60 * 1000; // a website or picture still without text after this is not coming
  let me = null, pricing = false;
  let entries = [], hasText = new Set(), names = {}, favourites = new Set();
  let matches = null, query = '', searchSeq = 0, searchTimer = null, poll = null;
  let jobs = {}; // entry id -> its newest read
  let stuck = {}; // entry id -> why a draft kept on this device could not be sent
  const el = (id) => document.getElementById(id);
  const inProgress = (j) => !!j && (j.status === 'queued' || j.status === 'running');
  const canDelete = (e) => pricing || e.created_by === me;
  const waitingForText = (e) => e.entry_type !== 'text' && !hasText.has(e.id) && !e.extraction_error && Date.now() - new Date(e.created_at) < READ_WAIT_MS;

  // ---------- loading ----------
  async function load() {
    const [list, withText, people, favs] = await Promise.all([
      supabaseClient.from('knowledge_entries').select(COLUMNS),
      supabaseClient.from('knowledge_entries').select('id').not('content', 'is', null), // which have text, without downloading it
      supabaseClient.from('profiles').select('id, full_name'),
      supabaseClient.from('knowledge_favourites').select('entry_id'),
      loadJobs(),
    ]);
    if (list.error) {
      if (!entries.length) el('kb-list').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(list.error))}</div>`;
      return;
    }
    // the open entry keeps its own object, the editor is holding it
    const open = kbNote.id && entries.find(e => e.id === kbNote.id);
    const fresh = list.data.find(e => e.id === kbNote.id);
    entries = list.data.map(e => (open && e.id === open.id ? open : e));
    hasText = new Set((withText.data || []).map(r => r.id));
    names = Object.fromEntries((people.data || []).map(p => [p.id, p.full_name]));
    favourites = new Set((favs.data || []).map(f => f.entry_id));
    watchReads();
    if (kbNote.reading && fresh && (hasText.has(fresh.id) || (!kbIsPdf(fresh) && !waitingForText(fresh)))) await reopen(kbNote.id); // its text has arrived, or why it will not
    render();
  }
  async function loadJobs() {
    const { data } = await supabaseClient.from('knowledge_read_jobs').select('id, entry_id, status, mode, pdf_pages, total_pages, pages_done, pages_failed, error, created_at').order('created_at', { ascending: false }).limit(200);
    if (!data) return;
    jobs = {};
    for (const j of data) if (!jobs[j.entry_id]) jobs[j.entry_id] = j;
  }
  function watchReads() {
    const busy = Object.values(jobs).some(inProgress) || entries.some(waitingForText);
    if (busy && !poll) poll = setInterval(load, 5000);
    if (!busy && poll) { clearInterval(poll); poll = null; }
  }

  // ---------- the list ----------
  function shown() {
    const cat = el('kb-filter-category').value;
    // Favourites first, then by title with numbers compared as numbers ("AS/NZS 3000" before "AS/NZS 3001").
    return entries.filter(e => (!cat || e.category === cat) && (!matches || matches.has(e.id)))
      .sort((a, b) => (favourites.has(b.id) - favourites.has(a.id)) || (a.title || '').localeCompare(b.title || '', undefined, { numeric: true, sensitivity: 'base' }));
  }
  // Redraws around the open entry without touching it, so a redraw never disturbs someone typing.
  function render() {
    const box = el('kb-list');
    const list = shown();
    const openRow = kbNote.row;
    if (openRow && !list.some(e => e.id === kbNote.id)) list.unshift(entries.find(e => e.id === kbNote.id));
    [...box.children].forEach(c => { if (c !== openRow) c.remove(); });
    let passed = !openRow;
    for (const e of list.filter(Boolean)) {
      if (openRow && e.id === kbNote.id) { passed = true; openRow.querySelector('.kb-job').innerHTML = statusLine(e); wireStop(openRow); continue; }
      const row = rowFor(e);
      if (passed) box.append(row); else openRow.before(row);
    }
    if (!list.length) box.innerHTML = `<p class="subtitle">${matches || el('kb-filter-category').value ? 'Nothing found.' : 'Nothing here yet.'}</p>`;
  }
  function rowFor(e) {
    const row = document.createElement('div');
    row.className = 'kb-entry';
    row.dataset.id = e.id;
    const fav = favourites.has(e.id);
    const who = e.updated_by ? `Changed by ${names[e.updated_by] || 'someone'}, ${kbDay(e.updated_at)}` : `${names[e.created_by] || 'Someone'}, ${kbDay(e.created_at)}`;
    row.innerHTML = `
      <div class="kb-head">
        <button type="button" class="kb-star${fav ? ' on' : ''}" aria-pressed="${fav}" aria-label="Favourite" title="${fav ? 'Take off my favourites' : 'Keep at the top of my list'}">${fav ? '&#9733;' : '&#9734;'}</button>
        <button type="button" class="kb-name"><strong>${escapeHtml(e.title)}</strong> <span class="subtitle">${escapeHtml(e.category || 'Uncategorised')} &middot; ${escapeHtml(who)}</span></button>
        ${kbIsPdf(e) ? '<button type="button" class="kb-link kb-show">Show the text</button>' : ''}
        ${e.source_url && /^https?:\/\//i.test(e.source_url) ? `<a class="kb-link" href="${escapeHtml(e.source_url)}" target="_blank" rel="noopener">Open link</a>` : ''}
      </div>
      <div class="kb-job">${statusLine(e)}</div>`;
    row.querySelector('.kb-star').addEventListener('click', () => star(e));
    // A PDF opens as itself, it reads properly there; everything else opens to read and change.
    row.querySelector('.kb-name').addEventListener('click', () => (kbIsPdf(e) ? kbOpenFile(e) : open(e.id)));
    row.querySelector('.kb-show')?.addEventListener('click', () => open(e.id));
    wireStop(row);
    return row;
  }
  function statusLine(e) {
    const line = (text, bad) => `<p class="${bad ? 'kb-bad' : 'subtitle'}">${text}</p>`;
    let out = '';
    const lines = kbDrafts.lines(me).filter(l => l.entry_id === e.id);
    if (kbNote.id !== e.id) {
      if (stuck[e.id]) out += line('Your change is not saved yet: open it to sort it out.', true);
      else if (lines.length || kbDrafts.has(me, e.id)) out += line('Waiting to send.');
    }
    const j = jobs[e.id];
    const stop = j ? ` <button type="button" class="kb-link kb-stop" data-job="${j.id}">Stop</button>` : '';
    if (inProgress(j)) {
      const what = j.mode === 'failed' ? 'the failed pages' : j.mode === 'ocr' ? 'every page as pictures' : 'every page';
      out += j.status === 'queued' ? line(`Queued to read ${what}.${stop}`)
        : line(`Reading ${what}: ${j.pages_done} of ${j.total_pages || '?'} pages${j.pages_failed ? `, ${j.pages_failed} could not be read` : ''}. You can leave this page.${stop}`);
    } else if (j && j.status === 'failed') out += line(`Read stopped: ${escapeHtml(j.error || 'unknown error')}. Use Read again to retry.`, true);
    else if (j && j.status === 'cancelled') out += line(`Read stopped by hand after ${j.pages_done} pages. Use Read again to carry on.`);
    else if (waitingForText(e)) out += line('Being read now.');
    if (e.extraction_error) out += line(escapeHtml(e.extraction_error), true);
    return out;
  }
  function wireStop(row) {
    row.querySelector('.kb-stop')?.addEventListener('click', async (ev) => {
      if (!confirm('Stop this read? Pages already read are kept.')) return;
      const { data, error } = await supabaseClient.from('knowledge_read_jobs').update({ status: 'cancelled' }).eq('id', ev.target.dataset.job).select('id');
      if (error || !data.length) showToast(error && isNetworkError(error) ? friendlyError(error) : 'Only the person who started the read can stop it.', { error: true });
      await load();
    });
  }
  async function star(e) {
    const on = !favourites.has(e.id);
    if (on) favourites.add(e.id); else favourites.delete(e.id);
    render();
    const { error } = on ? await supabaseClient.from('knowledge_favourites').upsert({ user_id: me, entry_id: e.id }, { onConflict: 'user_id,entry_id', ignoreDuplicates: true })
      : await supabaseClient.from('knowledge_favourites').delete().eq('entry_id', e.id);
    if (!error) return;
    if (on) favourites.delete(e.id); else favourites.add(e.id);
    render();
    showToast(friendlyError(error), { error: true });
  }

  // ---------- opening ----------
  let opening = 0;
  async function open(id, { quiet } = {}) {
    if (kbNote.id === id) return;
    const turn = ++opening;
    if (!await kbNote.close()) { kbNote.row.scrollIntoView({ block: 'nearest' }); return; } // says why it is not saved
    if (turn !== opening) return;
    const find = () => {
      const entry = entries.find(e => e.id === id);
      const row = el('kb-list').querySelector(`[data-id="${CSS.escape(id)}"]`);
      return entry && row ? { entry, row } : null;
    };
    if (!find() || !await kbNote.open(id, find, query)) return;
    const { entry, row } = find();
    row.querySelector('.kb-job').innerHTML = statusLine(entry);
    wireStop(row);
    if (!quiet) row.scrollIntoView({ block: 'nearest' });
    if (!quiet && row.getBoundingClientRect().bottom > innerHeight) row.scrollIntoView({ block: 'start' });
  }
  async function reopen(id) {
    kbNote.drop();
    const { data } = await supabaseClient.from('knowledge_entries').select(COLUMNS).eq('id', id).maybeSingle();
    if (data) entries = entries.map(e => (e.id === id ? data : e));
    render();
    await open(id);
  }

  // ---------- search ----------
  // On the server over the title, the full text and photo captions. A newer search wins over a slower older one.
  async function search({ exact } = {}) {
    clearTimeout(searchTimer);
    const seq = ++searchSeq;
    const q = el('kb-search').value.trim();
    el('kb-search-clear').hidden = !q;
    if (q === query && !exact) return;
    if (!await kbNote.close()) { kbNote.row.scrollIntoView({ block: 'nearest' }); return; }
    if (seq !== searchSeq) return;
    query = q;
    if (!q) { matches = null; render(); return; }
    // Characters that are special in a filter or a like pattern match any single character instead
    const pattern = `%${q.replace(/[%_*"\\]/g, '_')}%`;
    const [found, captions] = await Promise.all([
      supabaseClient.from('knowledge_entries').select('id').or(`title.ilike."${pattern}",content.ilike."${pattern}"`),
      supabaseClient.from('knowledge_photos').select('entry_id').ilike('caption', pattern),
    ]);
    if (seq !== searchSeq) return;
    if (found.error) { el('kb-list').innerHTML = `<div class="error-box">Search failed: ${escapeHtml(friendlyError(found.error))}</div>`; query = null; return; }
    matches = new Set([...found.data.map(r => r.id), ...(captions.data || []).map(r => r.entry_id)]);
    render();
    const list = shown();
    const named = exact ? list.filter(e => (e.title || '').trim().toLowerCase() === q.toLowerCase()) : [];
    const one = named.length === 1 ? named[0] : list.length === 1 ? list[0] : null;
    if (one) await open(one.id, { quiet: true }); // quiet: do not scroll the search box away mid word
  }

  // ---------- what is still on this device ----------
  let sending = null, sendingDone = null, busySending = false;
  async function sendWaiting() {
    if (!me || busySending) return;
    busySending = true;
    try { await sendAllWaiting(); } finally { busySending = false; }
  }
  async function sendAllWaiting() {
    await sendLines();
    if (kbNote.waiting()) kbNote.save();
    for (const key of kbDrafts.keys(me)) {
      const id = key.split('~')[0];
      sending = id;
      sendingDone = sendDraft(key).finally(() => { sending = null; });
      const res = await sendingDone;
      if (!res) continue;
      if (res.state === 'waiting') return;
      if (res.state === 'saved') {
        delete stuck[id];
        const e = entries.find(x => x.id === id);
        if (e) Object.assign(e, { title: res.values.title, category: res.values.category, updated_at: res.at, updated_by: me });
        if (res.wrote) { logActivity('knowledge_entry', id, 'updated', `Updated "${res.values.title}" in the Knowledge Base`); showToast(`Sent: your change to ${res.values.title}`); }
        render();
      } else if (!stuck[id]) { stuck[id] = res.state; render(); }
    }
  }
  async function sendDraft(key) {
    const release = await kbHold(`kb-note:${me}:${key}`);
    if (!release) return null; // open here or in another tab: the editor there sends it
    try {
      const draft = key === kbNote.key ? null : kbDrafts.get(me, key); // (a browser without locks)
      if (!draft) return null;
      const res = await kbPush(me, key, draft);
      if (res.state === 'saved') kbDrafts.drop(me, key);
      return res;
    } finally { release(); }
  }
  const sendLines = () => kbSendLines(me, async (line, result) => {
    kbNote.lineSent(line, result);
    logActivity('knowledge_entry', line.entry_id, 'updated', 'Added a line in the Knowledge Base');
    if (kbNote.id === line.entry_id) return;
    const e = entries.find(x => x.id === line.entry_id);
    if (e) Object.assign(e, { updated_at: result.updated_at, updated_by: me });
    render();
  }).then(() => { if (kbNote.id) kbNote.drawLines(); });

  // ---------- Recently deleted ----------
  async function openDeleted() {
    const overlay = openModal(`
      <div class="kb-modal-head"><h2>Recently deleted</h2><button type="button" class="secondary btn-sm kb-x">Close</button></div>
      <input id="kb-del-search" placeholder="Search title or text..." autocomplete="off" aria-label="Search deleted entries" />
      <div id="kb-del-list" style="margin-top:10px;"><p class="subtitle">Loading...</p></div>`, { maxWidth: 640, closeOnBackdrop: true });
    const input = overlay.querySelector('#kb-del-search'), box = overlay.querySelector('#kb-del-list');
    overlay.querySelector('.kb-x').onclick = () => overlay.remove();
    let turn = 0, timer = null;
    const draw = async () => {
      const mine = ++turn;
      let ask = supabaseClient.from('knowledge_versions').select('id, entry_id, title, category, changed_by, changed_at').eq('kind', 'deleted').order('changed_at', { ascending: false }).limit(100);
      const q = input.value.trim().replace(/[%_*"\\]/g, '_');
      if (q) ask = ask.or(`title.ilike."%${q}%",content.ilike."%${q}%"`);
      const { data, error } = await ask;
      if (mine !== turn) return;
      if (error) { box.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; return; }
      box.innerHTML = data.map(v => `
        <div class="kb-del-row">
          <div><strong>${escapeHtml(v.title || '')}</strong> <span class="subtitle">${escapeHtml(v.category || 'Uncategorised')} &middot; deleted by ${escapeHtml(names[v.changed_by] || 'someone')}, ${kbTime(v.changed_at)}</span></div>
          <button type="button" class="btn-sm kb-return" data-id="${v.id}">Bring back</button>
          ${pricing ? `<button type="button" class="secondary btn-sm kb-gone" data-id="${v.id}" title="Hold to remove for good">Hold to remove for good</button>` : ''}
        </div>`).join('') || '<p class="subtitle">Nothing here.</p>';
      box.querySelectorAll('.kb-return').forEach(b => b.addEventListener('click', async () => {
        b.disabled = true;
        const { data: id, error: err } = await supabaseClient.rpc('kb_restore_deleted', { p_version_id: b.dataset.id });
        if (err) { b.disabled = false; showToast(friendlyError(err), { error: true }); return; }
        const title = data.find(v => v.id === b.dataset.id).title;
        logActivity('knowledge_entry', id, 'created', `Brought back "${title}" in the Knowledge Base`);
        overlay.remove();
        showToast(`${title} is back`);
        await added(id);
      }));
      box.querySelectorAll('.kb-gone').forEach(b => holdToConfirm(b, async () => {
        b.disabled = true;
        const { data: files, error: err } = await supabaseClient.rpc('kb_remove_deleted', { p_version_id: b.dataset.id });
        if (err) { b.disabled = false; showToast(friendlyError(err), { error: true }); return; }
        if (files && files.length) await supabaseClient.storage.from('knowledge-files').remove(files);
        const gone = data.find(v => v.id === b.dataset.id);
        logActivity('knowledge_entry', gone.entry_id, 'deleted', `Removed "${gone.title}" from the Knowledge Base for good`);
        draw();
      }, 1200));
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 250); });
    draw();
  }

  // ---------- reading a PDF ----------
  // On the server, page by page (read-knowledge-background.js): queue it here and walk away. The list
  // shows the progress and a notification lands when it is done.
  async function queueRead(entryId, mode) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) throw new Error('Not signed in.');
    // checked fresh from the database: a second read would read and pay for the same pages twice (M21)
    const { data: busy } = await supabaseClient.from('knowledge_read_jobs').select('id').eq('entry_id', entryId).in('status', ['queued', 'running']).limit(1);
    if (busy && busy.length) throw new Error('A read of this entry is already queued or running. Wait for it to finish, then Read again if pages are still missing.');
    const { data: job, error } = await supabaseClient.from('knowledge_read_jobs').insert({ entry_id: entryId, requested_by: session.user.id, mode }).select('id').single();
    if (error) throw error;
    // the poke carries the login (the function refuses anonymous pokes); the sweep picks the job up if it is lost
    fetch('/.netlify/functions/read-knowledge-background', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ job_id: job.id }),
    }).catch(() => {});
  }
  async function openReadPanel(entry) {
    const overlay = openModal('<h2 style="margin-top:0;">Read again</h2><p class="subtitle">Checking the pages...</p>', { maxWidth: 480, closeOnBackdrop: true });
    const card = overlay.querySelector('.card');
    const last = jobs[entry.id];
    if (inProgress(last)) {
      card.innerHTML = `
        <h2 style="margin-top:0;">Read again</h2>
        <p>${escapeHtml(entry.title)} is already being read (${last.status === 'queued' ? 'queued' : `${last.pages_done || 0} of ${last.total_pages || '?'} pages done`}). A second read would read and pay for the same pages twice. Wait for it to finish, then Read again if pages are still missing.</p>
        <button type="button" class="secondary" id="kb-read-cancel">Close</button>`;
      card.querySelector('#kb-read-cancel').addEventListener('click', () => overlay.remove());
      return;
    }
    // Failed pages, plus pages where the picture read failed and only the thin text layer was kept.
    const [{ count: failed }, { count: stored }] = await Promise.all([
      supabaseClient.from('knowledge_pages').select('id', { count: 'exact', head: true }).eq('entry_id', entry.id).or('read_as.eq.failed,error.not.is.null'),
      supabaseClient.from('knowledge_pages').select('id', { count: 'exact', head: true }).eq('entry_id', entry.id),
    ]);
    // how many pages the PDF has: the last read counted them; before any read, the pages stored
    const pdfPages = (last && last.pdf_pages) || stored || 0;
    const pagesText = pdfPages ? `${pdfPages} pages` : 'every page';
    const choice = (value, text, extra = '') => `<label style="display:flex; align-items:center; gap:8px; font-weight:400;"><input type="radio" name="kb-read-mode" value="${value}" style="width:auto;" ${extra} /> ${text}</label>`;
    card.innerHTML = `
      <h2 style="margin-top:0;">Read again</h2>
      <p class="subtitle" style="margin-bottom:10px;">${escapeHtml(entry.title)}: ${stored || 0} pages stored${failed ? `, ${failed} could not be read` : ''}${pdfPages ? `, ${pdfPages} pages in the PDF` : ''}. The read runs on the server in the background, a page at a time, so you can close this and leave the page. You get a notification when it is done. Every page read as a picture is one AI call and costs a few cents${pdfPages >= 100 ? `: on ${pdfPages} pages that adds up, so read only the failed pages where you can` : ''}.</p>
      ${choice('failed', `Only the failed pages (${failed || 'none'})`, failed ? 'checked' : 'disabled')}
      ${choice('auto', `Every page (${pagesText}): the PDF's own text first, pictures where the text is thin or there is a table`, failed ? '' : 'checked')}
      ${choice('ocr', `Every page as pictures (${pagesText}, one call each: slowest and dearest, most thorough)`)}
      <div style="margin-top:14px;">
        <button type="button" id="kb-read-start">Start</button>
        <button type="button" class="secondary" id="kb-read-cancel">Close</button>
      </div>
      <div id="kb-read-msg" style="margin-top:12px;"></div>`;
    card.querySelector('#kb-read-cancel').addEventListener('click', () => overlay.remove());
    card.querySelector('#kb-read-start').addEventListener('click', async (ev) => {
      const mode = card.querySelector('input[name="kb-read-mode"]:checked').value;
      // a whole long document as pictures is the dear one: say what it costs before it is queued
      if (mode === 'ocr' && pdfPages >= 50 && !confirm(`Read all ${pdfPages} pages as pictures? That is ${pdfPages} AI calls at a few cents each, and it cannot be undone once the pages are read. Only the failed pages is usually enough.`)) return;
      ev.target.disabled = true;
      try {
        await queueRead(entry.id, mode);
        overlay.remove();
        await load();
      } catch (err) {
        card.querySelector('#kb-read-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
        ev.target.disabled = false;
      }
    });
  }

  // A new or returned entry: show the list with it open.
  async function added(id) {
    if (!await kbNote.close()) { await load(); return; }
    el('kb-search').value = ''; el('kb-search-clear').hidden = true; el('kb-filter-category').value = '';
    query = ''; matches = null;
    await load();
    await open(id);
  }

  async function start({ uid, role }) {
    me = uid;
    pricing = isPricingRole(role);
    kbNote.setUp({
      uid, pricing, canDelete, waitingForText, sendLines, reopen,
      // what was typed offline may be on its way up: an entry opens once that is in
      sent: async (id) => { while (sending === id) await sendingDone.catch(() => {}); },
      nameOf: (id) => names[id] || 'Someone',
      reread: openReadPanel,
      changed: (e) => { delete stuck[e.id]; hasText.add(e.id); },
      closed: (e) => {
        render();
        // the long text above it is gone: land on the entry, not somewhere down the list
        el('kb-list').querySelector(`[data-id="${CSS.escape(e.id)}"]`)?.scrollIntoView({ block: 'nearest' });
      },
      deleted: (e) => { entries = entries.filter(x => x.id !== e.id); render(); },
    });
    el('kb-search').addEventListener('input', () => { clearTimeout(searchTimer); el('kb-search-clear').hidden = !el('kb-search').value; searchTimer = setTimeout(search, 250); });
    el('kb-search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
    el('kb-search-clear').addEventListener('click', () => { el('kb-search').value = ''; search(); el('kb-search').focus(); });
    el('kb-filter-category').addEventListener('change', async () => { await kbNote.close(); render(); });
    el('kb-deleted-btn').addEventListener('click', openDeleted);
    window.addEventListener('online', sendWaiting);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sendWaiting(); });
    setInterval(() => { if (kbNote.waiting() || kbDrafts.lines(me).length || kbDrafts.keys(me).length) sendWaiting(); }, 30000);

    await load();
    const asked = new URLSearchParams(location.search).get('q'); // from Search everything
    if (asked) { el('kb-search').value = asked; await search({ exact: true }); }
    sendWaiting();
  }

  return { start, added, queueRead };
})();
