// Site photos that never get lost (item 181). A photo is kept on the phone the moment it is taken or
// picked (IndexedDB, squashed first, with its job, who took it and when) and taken off only once it is
// on the job. It goes by itself: straight away, when signal is back, or when any page of the app opens
// (supabase-client.js loads this file when the phone has some waiting). Nothing is sent twice: the
// photo's own id is its file name and its project_photos id, so a second try finds the first one there.
// A photo only goes for the person who took it: after someone else logs in it waits. window.photoOutbox:
//   add(projectId, files, onKept)   keeps each file and starts sending; onKept(photo) after each one.
//                                   Gives back how many the phone could not keep (storage full): those
//                                   still go if the page stays open
//   waiting(projectId)              this person's photos still to go for a job (every job without an id):
//                                   { id, projectId, takenAt, failed (why, when it was refused), preview }
//   leaving()                       the log out question when some of mine are waiting, '' when none are
//   send()                          tries now; retry(id) tries a refused one again; remove(id) drops one
//   state()                         'idle', 'sending', or 'stuck' (no signal: it will try again)
// Fires 'te-photo-outbox' on window after every change, with detail.sent = { id, projectId, url } when
// one has just landed. Loaded by js/job-quick-bar.js and by supabase-client.js (loadPhotoOutbox).
// Writes the site-photos bucket and project_photos. Needs supabase-client.js.
(function () {
  if (window.photoOutbox) return;
  const RETRY_MS = 20000;
  const FLAG = 'te-photos-waiting'; // how many are on this phone, whoever took them: read by supabase-client.js
  let me = null, list = [], now = 'idle', running = null, again = false;

  // ---------- the phone's own storage ----------
  let dbp = null;
  const db = () => (dbp = dbp || new Promise((ok, fail) => {
    const req = indexedDB.open('teops-photos', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('waiting', { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  }).catch((err) => { dbp = null; throw err; }));
  async function store(mode, fn) {
    const tx = (await db()).transaction('waiting', mode);
    const req = fn(tx.objectStore('waiting'));
    return new Promise((ok, fail) => {
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => fail(tx.error || new Error('The phone could not keep it'));
    });
  }
  const keep = (rec) => store('readwrite', (s) => s.put(rec));
  const drop = (id) => store('readwrite', (s) => s.delete(id));
  async function flag() {
    try { lsSet(FLAG, await store('readonly', (s) => s.count())); } catch (err) { /* no storage: nothing is kept there */ }
  }

  const changed = (sent) => window.dispatchEvent(new CustomEvent('te-photo-outbox', { detail: { sent } }));
  const preview = (rec) => (rec.preview = rec.preview || URL.createObjectURL(new Blob([rec.data], { type: rec.type })));
  const forget = (rec) => { list = list.filter((r) => r !== rec); if (rec.preview) URL.revokeObjectURL(rec.preview); };

  // Asked every time: someone else may have logged in on another tab. With no signal the login cannot
  // always be renewed, and then it is still the person it was.
  async function whoAmI() {
    const { data } = await supabaseClient.auth.getSession();
    const id = data.session ? data.session.user.id : me;
    if (id !== me) { [...list].forEach(forget); me = id; }
    return me;
  }
  // What is on the phone from before, and from the app's other tabs
  async function read() {
    if (!await whoAmI()) return;
    const before = list.filter((r) => !r.memory);
    let kept = [];
    try { kept = (await store('readonly', (s) => s.getAll())) || []; } catch (err) { return; }
    const mine = kept.filter((r) => r.staffId === me);
    before.filter((r) => !mine.some((k) => k.id === r.id)).forEach(forget); // sent by another tab
    mine.forEach((k) => { if (!list.some((r) => r.id === k.id)) list.push(k); });
    list.sort((a, b) => a.takenAt.localeCompare(b.takenAt));
  }
  const ready = read().then(() => { changed(); send(); });

  async function add(projectId, files, onKept) {
    // Not held up by a login that cannot be renewed with no signal: the photo is kept first
    await Promise.race([whoAmI(), new Promise((ok) => setTimeout(ok, 800))]);
    if (!me) throw new Error('Log in again, then add the photos.');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // ask the phone not to clear them
    const start = Date.now();
    let notKept = 0;
    for (const [i, file] of [...files].entries()) {
      const small = await compressImage(file);
      const ext = (small.name.match(/\.([a-z0-9]{1,5})$/i) || [, 'jpg'])[1].toLowerCase();
      const rec = {
        id: crypto.randomUUID(), projectId, staffId: me, ext, type: small.type || 'image/jpeg',
        takenAt: new Date(start + i).toISOString(), data: await small.arrayBuffer(),
      };
      try { await keep(rec); } catch (err) { rec.memory = true; notKept++; }
      list.push(rec);
      await flag();
      if (onKept) onKept({ id: rec.id });
      changed();
      send();
    }
    return notKept;
  }

  // ---------- sending ----------
  // The answers that will be the same next time. Anything else (no signal, a login being renewed, a
  // server hiccup) is tried again by itself.
  function refused(err) {
    const text = String((err && err.message) || '');
    return ['23503', '42501', '22P02'].includes(err && err.code) || ['413', '415'].includes(String(err && err.statusCode)) || /row-level security/i.test(text);
  }
  async function sendOne(rec) {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session || data.session.user.id !== rec.staffId) throw new Error('Not logged in'); // waits, never refused
    const path = `${rec.projectId}/${rec.id}.${rec.ext}`;
    const bucket = supabaseClient.storage.from('site-photos');
    const { error } = await bucket.upload(path, new Blob([rec.data], { type: rec.type }), { contentType: rec.type });
    if (error && String(error.statusCode) !== '409' && !/already exists/i.test(error.message || '')) throw error; // there from an earlier try
    const url = bucket.getPublicUrl(path).data.publicUrl;
    const { error: rowError } = await supabaseClient.from('project_photos')
      .insert({ id: rec.id, project_id: rec.projectId, staff_id: rec.staffId, url, created_at: rec.takenAt });
    if (rowError && rowError.code !== '23505') throw rowError; // 23505: the row is there from an earlier try
    return url;
  }
  async function sendAll() {
    await read();
    const jobs = new Set();
    let sent = 0;
    now = 'sending';
    let rec;
    while ((rec = list.find((r) => !r.failed))) {
      changed();
      try {
        const url = await sendOne(rec);
        if (!rec.memory) await drop(rec.id).catch(() => {}); // still there: the next try finds it sent
        forget(rec);
        jobs.add(rec.projectId);
        sent++;
        changed({ id: rec.id, projectId: rec.projectId, url });
      } catch (err) {
        if (!refused(err)) { now = 'stuck'; break; }
        rec.failed = friendlyError(err);
      }
    }
    if (now === 'sending') now = 'idle';
    await flag();
    jobs.forEach(requestPhotoTags);
    changed();
    if (sent && !document.getElementById('job-quick-bar')) showToast(`${sent} waiting photo${sent === 1 ? '' : 's'} sent.`); // the bar says it itself
  }
  // One at a time, across the app's tabs too
  function send() {
    if (running) { again = true; return running; }
    if (!list.some((r) => !r.failed)) return Promise.resolve();
    if (!navigator.onLine) { now = 'stuck'; changed(); return Promise.resolve(); } // the online event tries again
    const one = () => sendAll().catch((err) => { now = 'stuck'; console.error('Photos not sent:', err); changed(); });
    running = (navigator.locks ? navigator.locks.request('te-photo-outbox', one) : one()).finally(() => {
      running = null;
      if (again) { again = false; if (now !== 'stuck') send(); }
    });
    return running;
  }
  window.addEventListener('online', () => send());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) send(); });
  setInterval(() => { if (!document.hidden) send(); }, RETRY_MS);

  window.photoOutbox = {
    ready, add, send,
    state: () => now,
    leaving: () => {
      const n = list.length, one = n === 1;
      return n ? `${n} photo${one ? ' has' : 's have'} not been sent yet. ${one ? 'It stays' : 'They stay'} on this phone and can only go when you log in here again. Log out anyway?` : '';
    },
    waiting: (projectId) => list.filter((r) => !projectId || r.projectId === projectId)
      .map((r) => ({ id: r.id, projectId: r.projectId, takenAt: r.takenAt, failed: r.failed || '', preview: preview(r) })),
    retry: (id) => { const rec = list.find((r) => r.id === id); if (rec) rec.failed = ''; return send(); },
    remove: async (id) => {
      const rec = list.find((r) => r.id === id);
      if (!rec) return;
      if (!rec.memory) await drop(id);
      forget(rec);
      await flag();
      changed();
    },
  };
})();
