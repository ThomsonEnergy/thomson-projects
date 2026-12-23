// The quick buttons on a job on a phone (item 181): Clock, Photo, Post, Call, Map and Email in one row
// under the job's name, staying at the top of the screen on every tab; the "..." menu and the search icon that
// keep the rest of the header short; and the "On this job now" card, which shares the clock with the row.
//   initJobQuickBar(project)      draws the row (phones only, up to 900 px; css/job.css hides it on a laptop)
//   feedReady()                   loads js/feed.js; false, and a message, when there is no signal for it
//   loadClockHereCard(project)    draws the card on Summary and the row's Clock button
// Photos go through js/photo-outbox.js, which keeps them on the phone until they are on the job, and
// show greyed on Site Photos while they wait. Call and Email read job_contacts on the tap, so they are
// always current. A button with nothing behind it is not shown.
//   jobTilesReady(), drawJobTiles(view)   the job's slim tiles (item 193): only a phone fetches them, and
//                                 the first draw waits up to 3 seconds for them, so the long page is not
//                                 seen; later than that the plain cards show, and fold when they land
//   cardUnread(el, error)         a card on the job whose read failed says so instead of looking empty
// Who calls it: project.html, on every draw of the job. Uses its openJobEmailComposer and loadSitePhotos,
// and supabase-client.js (the clock windows, loadFeed, loadPhotoOutbox). Reads time_entries, job_contacts.
(function () {
  const phone = matchMedia('(max-width: 900px)');
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const byId = (id) => document.getElementById(id);
  const many = (n) => `${n} photo${n === 1 ? '' : 's'}`;
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
    photo: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    post: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'),
    call: svg('<path d="M6 3h3l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z"/>'),
    map: svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    email: svg('<path d="M3 6h18v12H3z"/><path d="M3 7l9 6 9-6"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  };
  let job = null; // the job on screen, as project.html last read it

  // ---------- the clock: the row's button and the card on Summary ----------
  async function loadClockHereCard(project) {
    const el = byId('clock-here-card');
    if (!el) return;
    const { data: { session } } = await supabaseClient.auth.getSession();
    const user = session && session.user;
    if (!user) { clockAgain(project); return; } // no signal: leave what is there
    const [here, { data: mine, error }] = await Promise.all([
      fetchActiveClockIns(project.id),
      supabaseClient.from('time_entries').select('*, projects(name, job_number, quote_number)').eq('staff_id', user.id).is('clock_out', null).order('clock_in', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (error) { clockAgain(project); return; }
    const mineHere = mine && mine.project_id === project.id;
    const press = () => {
      const refresh = () => loadClockHereCard(project);
      if (mineHere) openClockOutModal(mine, refresh);
      else if (mine) openClockOutModal(mine, refresh, { switchTo: { projectId: project.id, label: projectRef(project) } });
      else openJobClockInModal(project, refresh);
    };
    const canClock = mineHere || !!project.job_number; // only jobs take a clock in; a quote shows who is clocked to it
    const label = mineHere ? 'Clock out' : mine ? 'Switch' : 'Clock in';
    drawClockButton(canClock && label, press);
    if (!project.job_number && !here.length) { el.innerHTML = ''; return; }

    if (phone.matches) { // one line, only when it says something
      const people = here.map((r) => `<b>${escapeHtml(r.staff_id === user.id ? 'You' : (r.full_name || 'Someone'))}</b> since ${clockSinceText(r.clock_in)}`).join(', ');
      const elsewhere = mine && !mineHere ? `You are clocked in to ${escapeHtml(mine.projects ? projectRef(mine.projects) : timeCategoryLabel(mine.time_category) || 'General')} since ${clockSinceText(mine.clock_in)}.` : '';
      el.innerHTML = people || elsewhere ? `<p class="jqb-here">${people ? `<span class="on">On site now: ${people}</span>` : ''}${elsewhere ? `<span>${elsewhere}</span>` : ''}</p>` : '';
      return;
    }

    el.innerHTML = `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <h2 style="margin:0;">${here.length ? 'On this job now' : 'Nobody clocked in here'}</h2>
          ${canClock ? `<button type="button" ${mineHere ? 'class="danger" ' : ''}id="clock-here-btn">${label === 'Switch' ? 'Switch to this job' : label}</button>` : ''}
        </div>
        ${here.map((r) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; padding:8px 0; border-top:1px solid var(--border); margin-top:8px;">
            <div style="min-width:0;">
              <strong>${escapeHtml(r.staff_id === user.id ? 'You' : (r.full_name || 'Someone'))}</strong>
              ${r.stage_names && r.stage_names.length ? `<span class="subtitle" style="font-size:12px;"> &middot; ${r.stage_names.map(escapeHtml).join(', ')}</span>` : ''}
            </div>
            <span class="subtitle" style="font-size:12px;">since ${clockSinceText(r.clock_in)} &middot; ${clockElapsedText(r.clock_in)}</span>
          </div>`).join('')}
        ${mine && !mineHere ? `<p class="subtitle" style="margin:6px 0 0; font-size:12px;">You're clocked in to ${mine.projects ? escapeHtml(projectRef(mine.projects)) : escapeHtml(timeCategoryLabel(mine.time_category) || 'General')} since ${clockSinceText(mine.clock_in)}.</p>` : ''}
      </div>`;
    if (canClock) byId('clock-here-btn').addEventListener('click', press);
  }
  // One bar of signal: the read failed though the phone never counted as offline
  let clockTimer = null;
  function clockAgain(project) {
    clearTimeout(clockTimer);
    clockTimer = setTimeout(() => {
      if (job !== project || !navigator.onLine) return; // the online event below
      if (document.hidden) clockAgain(project); else loadClockHereCard(project);
    }, 5000);
  }
  function drawClockButton(label, press) {
    const btn = byId('jqb-clock');
    if (!btn) return;
    btn.hidden = !label;
    btn.disabled = false;
    btn.classList.toggle('out', label === 'Clock out');
    btn.querySelector('span').textContent = label || '';
    btn.onclick = press;
  }

  const feedReady = () => loadFeed().then(() => true, (err) => { showToast(friendlyError(err), { error: true }); return false; });

  // ---------- a small sheet from the bottom of the screen ----------
  // rows: HTML of links or buttons. A tap on any of them, on Cancel or outside closes it. onPick(row, index).
  function sheet(title, rows, onPick) {
    const o = document.createElement('div');
    o.className = 'jqb-sheet';
    o.innerHTML = `<div role="dialog" aria-label="${escapeHtml(title)}"><h2>${escapeHtml(title)}</h2>${rows.join('')}<button type="button" class="secondary">Cancel</button></div>`;
    o.addEventListener('click', (e) => {
      const row = e.target.closest('.jqb-row');
      if (!row && e.target !== o && !e.target.closest('.secondary')) return;
      o.remove();
      if (row && onPick) onPick(row, [...o.querySelectorAll('.jqb-row')].indexOf(row));
    });
    document.body.appendChild(o);
  }
  const personRow = (p, detail, href) => {
    const inside = `<b>${escapeHtml(p.name)}</b><small>${escapeHtml(p.role)}</small><span>${escapeHtml(detail)}</span>`;
    return href ? `<a class="jqb-row" href="${escapeHtml(href)}">${inside}</a>` : `<button type="button" class="jqb-row">${inside}</button>`;
  };

  // ---------- who to call and email ----------
  const roleOf = (r) => (r.role === 'other' ? r.role_label || (r.side === 'thomson' ? 'our team' : 'other') : `${r.side === 'thomson' ? 'our ' : ''}${r.role === 'renter' ? 'tenant' : r.role.replace(/_/g, ' ')}`);
  const digits = (p) => String(p || '').replace(/[^\d+]/g, '');
  const sameNumber = (p) => digits(p).replace(/^\+61/, '0');
  // The site's people first, then the client's, then the client card itself, then ours. Each number and
  // each email once.
  async function people(project) {
    const { data, error } = await supabaseClient.from('job_contacts')
      .select('side, role, role_label, name, phone, email, profile_id, profiles!job_contacts_profile_id_fkey(full_name, mobile_number)')
      .eq('project_id', project.id).order('sort_order').order('created_at');
    if (error) throw error;
    const { data: { session } } = await supabaseClient.auth.getSession();
    // Not on the job: the client card's own (the office only: the card does not open for the crew)
    let card = null;
    if (project.client_id && !(project.client_phone && project.client_email)) {
      ({ data: card } = await supabaseClient.from('clients').select('phone, email').eq('id', project.client_id).maybeSingle());
    }
    const side = (key) => data.filter((r) => r.side === key).map((r) => (key === 'thomson'
      ? { name: r.profiles?.full_name || 'Someone', role: roleOf(r), phone: r.profile_id === session?.user.id ? '' : r.profiles?.mobile_number }
      : { name: r.name, role: roleOf(r), phone: r.phone, email: r.email }));
    const all = [...side('site'), ...side('client'), { name: project.client_name || 'The client', role: 'client', phone: project.client_phone || card?.phone, email: project.client_email || card?.email }, ...side('thomson')];
    const once = (list, key) => list.filter((p, i) => key(p) && list.findIndex((q) => key(q) === key(p)) === i);
    return { call: once(all, (p) => sameNumber(p.phone)), email: once(all, (p) => String(p.email || '').trim().toLowerCase()) };
  }
  // Nobody to call or email: no button. Looked at again when the Key people card changes, which is when
  // js/job-contacts.js has filled the contacts in or someone has edited them.
  async function showPeopleButtons(project) {
    const found = await people(project).catch(() => null);
    if (!found || job !== project || !byId('jqb-call')) return;
    byId('jqb-call').hidden = !found.call.length;
    byId('jqb-email').hidden = !found.email.length;
  }
  async function askPeople(kind) {
    try { return (await people(job))[kind]; } catch (err) { showToast(friendlyError(err), { error: true }); return []; }
  }
  // Always says who before it rings
  async function call() {
    const list = await askPeople('call');
    if (list.length === 1) {
      const [p] = list;
      sheet(`Call ${p.name}, ${p.role}?`, [`<a class="jqb-row jqb-go" href="tel:${escapeHtml(digits(p.phone))}"><b>Call</b><span>${escapeHtml(p.phone)}</span></a>`]);
    } else if (list.length) sheet('Who to call', list.map((p) => personRow(p, p.phone, `tel:${digits(p.phone)}`)));
  }
  async function email() {
    const list = await askPeople('email');
    const write = (p) => openJobEmailComposer(job, null, { person: p });
    if (list.length === 1) write(list[0]);
    else if (list.length) sheet('Who to email', list.map((p) => personRow(p, p.email)), (row, i) => write(list[i]));
  }

  // ---------- post to the job's feed, over whatever tab is open ----------
  async function post() {
    if (!await feedReady()) return;
    const project = job;
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (byId('jqb-post-box')) return; // tapped twice
    const o = document.createElement('div');
    o.id = 'jqb-post-box';
    o.className = 'jqb-sheet';
    o.innerHTML = `<div role="dialog" aria-label="Post to the job feed"><div class="jqb-post-head"><h2>Post to the job feed</h2><button type="button" class="secondary" aria-label="Close">&times;</button></div><div class="jqb-composer"></div></div>`;
    document.body.appendChild(o);
    const box = o.querySelector('.jqb-composer');
    const written = () => box.querySelector('.feed-new-text')?.value.trim() || box.querySelector('.feed-pending img');
    o.querySelector('.jqb-post-head button').addEventListener('click', () => { if (!written() || confirm('Close without posting?')) o.remove(); });
    o.addEventListener('click', (e) => { if (e.target === o && !written()) o.remove(); }); // a tap outside, with nothing written
    await mountFeedComposer(box, {
      myUserId: session?.user.id, projectId: project.id,
      onPosted: () => { o.remove(); showToast('Posted to the job feed'); refreshFeed(); },
    });
    box.querySelector('.feed-new-text').focus();
  }
  // the Feed tab, when it is the one open (it reads again by itself when it is opened)
  function refreshFeed() {
    const tab = document.querySelector('#job-tabs .settings-tab.active[data-panel="feed"]');
    if (tab) tab.click();
  }

  // ---------- photos ----------
  // batch: the photos added since the last Post to feed on this job, so Add more joins them in one post.
  let batch = null;
  const newBatch = (projectId) => ({ projectId, sent: new Map(), keeping: 0, notKept: 0 });
  function photo() {
    if (isIos) { byId('jqb-roll').click(); return; } // the iPhone asks Take Photo or Photo Library itself
    sheet('Add photos', ['Take photo', 'Choose from camera roll'].map((t) => `<button type="button" class="jqb-row"><b>${t}</b></button>`),
      (row, i) => byId(i ? 'jqb-roll' : 'jqb-camera').click());
  }
  async function addPhotos(input) {
    const files = [...input.files];
    input.value = '';
    if (!files.length) return;
    const mine = batch;
    mine.keeping += files.length;
    drawPhotos();
    let unreadable = 0;
    try {
      await photoOutbox.add(mine.projectId, files, (how) => {
        mine.keeping--;
        if (how === 'memory') mine.notKept++;
        if (how === 'unreadable') unreadable++;
      });
      if (unreadable) showToast(`${many(unreadable)} could not be read from this phone. Pick ${unreadable === 1 ? 'it' : 'them'} again.`, { error: true, ms: 8000 });
    } catch (err) {
      mine.keeping = 0;
      showToast(friendlyError(err), { error: true });
    }
    drawPhotos();
    showSent();
  }
  function onOutbox(e) {
    if (!batch) return;
    const { sent } = e.detail;
    if (sent && sent.projectId === batch.projectId) batch.sent.set(sent.id, sent.url);
    drawPhotos();
    showSent();
  }
  // On the job now: the Site Photos tab reads them in once they have all gone (not if it was never
  // opened: it reads them when it is)
  function showSent() {
    if (!loadSitePhotos.flight || batch.keeping || !batch.sent.size || photoOutbox.state() === 'sending' || batch.shown === batch.sent.size) return;
    batch.shown = batch.sent.size;
    loadSitePhotos(batch.projectId);
  }
  function drawPhotos() {
    const line = byId('jqb-photos');
    if (!line || !batch) return;
    const waiting = photoOutbox.waiting(batch.projectId);
    drawWaiting(waiting);
    const refused = waiting.filter((p) => p.failed);
    const left = waiting.length - refused.length + batch.keeping;
    const total = batch.sent.size + left + refused.length;
    const stuck = left && !batch.keeping && photoOutbox.state() === 'stuck';
    const btn = byId('jqb-photo');
    btn.style.setProperty('--done', left && !stuck ? batch.sent.size / total : 0);
    line.hidden = !total;
    if (!total) return;
    let html;
    if (stuck) html = `<span>${many(left)} waiting to send. ${left === 1 ? 'It goes' : 'They go'} by ${left === 1 ? 'itself' : 'themselves'} when there is signal.</span>`;
    else if (left) html = `<span>Uploading ${Math.min(batch.sent.size + 1, total)} of ${total}...</span>`;
    else if (!refused.length) html = `<span>${many(batch.sent.size)} added</span><button type="button" class="secondary" data-do="more">Add more</button><button type="button" data-do="post">Post to feed</button><button type="button" class="secondary" data-do="done" aria-label="Close">&times;</button>`;
    else html = '';
    if (refused.length) html += `<span class="bad">${many(refused.length)} did not go: ${escapeHtml(refused[0].failed)}</span><button type="button" class="secondary" data-do="retry">Retry</button><button type="button" class="secondary" data-do="drop">Remove</button>`;
    if (batch.notKept && left) html += `<span class="bad">This phone is out of space and could not keep ${many(batch.notKept)}: stay on this page until ${batch.notKept === 1 ? 'it has' : 'they have'} gone.</span>`;
    if (line.dataset.html !== html) { line.dataset.html = html; line.innerHTML = html; }
  }
  async function photoLine(e) {
    const what = e.target.closest('button')?.dataset.do;
    const refused = photoOutbox.waiting(batch.projectId).filter((p) => p.failed);
    if (what === 'more') photo();
    else if (what === 'retry') refused.forEach((p) => photoOutbox.retry(p.id));
    else if (what === 'drop') { if (confirm(`Remove ${many(refused.length)} for good? ${refused.length === 1 ? 'It is' : 'They are'} not on the job.`)) refused.forEach((p) => photoOutbox.remove(p.id)); }
    else if (what === 'done') { batch = newBatch(batch.projectId); drawPhotos(); }
    else if (what === 'post') {
      const mine = batch;
      if (!await feedReady()) return;
      openFeedPhotoPost({
        projectId: mine.projectId, photos: [...mine.sent].map(([id, url]) => ({ id, url })),
        onPosted: () => { if (batch === mine) { batch = newBatch(mine.projectId); drawPhotos(); } showToast('Posted to the job feed'); refreshFeed(); },
      });
    }
  }
  // Site Photos: the ones still on the phone, greyed, above the list
  function drawWaiting(waiting) {
    const list = byId('site-photos-list');
    if (!list) return;
    let el = byId('site-photos-waiting');
    if (!el) { list.insertAdjacentHTML('beforebegin', '<div id="site-photos-waiting"></div>'); el = byId('site-photos-waiting'); }
    const html = waiting.map((p) => `<figure><img src="${p.preview}" alt="" /><figcaption>${p.failed ? 'Did not go' : 'Waiting to send'}</figcaption></figure>`).join('');
    if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
  }

  // ---------- the "..." menu and the search icon ----------
  // The buttons themselves stay where a laptop shows them; on a phone css/job.css hides them and the
  // menu presses them.
  const MENU = [['go-quote-link', 'Go to quote'], ['edit-toggle-btn', 'Edit stages'], ['schedule-staff-btn', 'Schedule staff'], ['job-address-email-btn', 'Change address, phone or email']];
  function headIcons() {
    const el = byId('jqb-icons');
    const items = MENU.filter(([id]) => byId(id));
    el.innerHTML = `${byId('job-search-wrap') ? `<button type="button" class="secondary" id="jqb-search" aria-label="Search this job" aria-expanded="false">${ICONS.search}</button>` : ''}
      ${items.length ? `<button type="button" class="secondary" id="jqb-more" aria-label="More" aria-expanded="false">&middot;&middot;&middot;</button>
      <div id="jqb-menu" class="te-grow in" hidden>${items.map(([id, label]) => `<button type="button" data-press="${id}">${label}</button>`).join('')}</div>` : ''}`;
    byId('jqb-search')?.addEventListener('click', (e) => {
      const wrap = byId('job-search-wrap');
      const open = wrap.classList.toggle('jqb-open');
      e.currentTarget.setAttribute('aria-expanded', String(open));
      if (open) byId('job-search-input').focus();
    });
    byId('jqb-menu')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) byId(b.dataset.press).click(); });
  }
  document.addEventListener('click', (e) => {
    const menu = byId('jqb-menu');
    if (!menu) return;
    const on = menu.hidden && !!e.target.closest('#jqb-more'); // any other tap closes it
    menu.hidden = !on;
    byId('jqb-more').setAttribute('aria-expanded', String(on));
  });

  // ---------- the slim tiles (js/tiles.js, js/job-tiles.js, js/quote-tiles.js) ----------
  let view = null;
  let coming = null;
  function jobTilesReady() {
    if (!phone.matches) return Promise.resolve();
    coming ||= loadTiles()
      .then(() => { if (view) drawJobTiles(view); })
      .catch((err) => { coming = null; console.error('Tiles:', err); });
    return Promise.race([coming, new Promise((ok) => setTimeout(ok, 3000))]);
  }
  async function loadTiles() {
    const css = (href) => new Promise((ok, no) => {
      const look = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: ok, onerror: () => no(new Error(`no signal for ${href}`)) });
      document.head.append(look);
    });
    await Promise.all([css('/css/tiles.css?v=1'), css('/css/job-tiles.css?v=1'), loadJsOnce('/js/tiles.js?v=1', () => typeof makeTiles === 'function')]);
    await loadJsOnce('/js/quote-tiles.js?v=1', () => !!window.quoteTiles);
    await loadJsOnce('/js/job-tiles.js?v=1', () => !!window.jobTiles);
  }
  function drawJobTiles(next) {
    view = next;
    if (window.jobTiles) jobTiles.draw(view);
  }
  function cardUnread(el, error) {
    el.innerHTML = `<div class="card load-error"><div class="error-box">${escapeHtml(friendlyError(error))}</div></div>`;
  }

  // ---------- the row ----------
  let watched = null;
  function initJobQuickBar(project) {
    job = project;
    const bar = byId('job-quick-bar');
    if (!bar || !phone.matches) return;
    const button = (key, label, attrs = '') => `<button type="button" id="jqb-${key}" ${attrs}>${ICONS[key]}<span>${label}</span></button>`;
    bar.innerHTML = `
      <div class="jqb-buttons">
        ${button('clock', 'Clock', project.job_number ? 'disabled' : 'hidden')}
        ${button('photo', 'Photo')}
        ${button('post', 'Post')}
        ${button('call', 'Call', project.client_phone ? '' : 'hidden')}
        ${project.client_address ? `<a id="jqb-map" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(project.client_address)}" target="_blank" rel="noopener">${ICONS.map}<span>Map</span></a>` : ''}
        ${button('email', 'Email', project.client_email ? '' : 'hidden')}
      </div>
      <div id="jqb-photos" role="status" hidden></div>
      <input type="file" id="jqb-roll" accept="image/*" multiple hidden />
      <input type="file" id="jqb-camera" accept="image/*" capture="environment" hidden />`;
    headIcons();
    Object.entries({ photo, post, call, email }).forEach(([key, fn]) => byId(`jqb-${key}`).addEventListener('click', fn));
    ['jqb-roll', 'jqb-camera'].forEach((id) => byId(id).addEventListener('change', (e) => addPhotos(e.target)));
    byId('jqb-photos').addEventListener('click', photoLine);

    if (watched) watched.disconnect();
    watched = new MutationObserver(() => showPeopleButtons(project));
    if (byId('job-key-people')) watched.observe(byId('job-key-people'), { childList: true, attributes: true });
    showPeopleButtons(project);

    // Fetched now, not on the tap: with no signal it has to be here already
    const photoBtn = byId('jqb-photo');
    photoBtn.disabled = !window.photoOutbox;
    if (!batch || batch.projectId !== project.id) batch = newBatch(project.id);
    loadPhotoOutbox().then(() => photoOutbox.ready).then(() => {
      if (job !== project) return;
      photoBtn.disabled = false;
      drawPhotos();
    }).catch(() => {});
  }
  window.addEventListener('te-photo-outbox', onOutbox);
  window.addEventListener('online', () => { if (job) loadClockHereCard(job); });
  // a tablet turned around
  phone.addEventListener('change', () => {
    if (job) { initJobQuickBar(job); loadClockHereCard(job); }
    if (window.jobTiles) drawJobTiles(view); else jobTilesReady();
  });

  window.initJobQuickBar = initJobQuickBar;
  window.feedReady = feedReady;
  window.jobTilesReady = jobTilesReady;
  window.drawJobTiles = drawJobTiles;
  window.cardUnread = cardUnread;
  window.loadClockHereCard = loadClockHereCard;
})();
