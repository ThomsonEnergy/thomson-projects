// The buttons a job has under the thumb (items 181 and 197). On a phone: Directions, Call and Email under
// the job's name; a bar at the bottom of the screen on every tab with Photo, Gear used, Post and Clock in,
// Clock out or Switch (Sparky keeps its own place beside them); and the "..." menu for the rest of the header, + Happy client first.
// On every screen: the clock card, which shares the clock with the bar, and the files the Summary is made of.
//   initJobQuickBar(project)      draws the bar, the clock card (with the other jobs at this site,
//                                 js/site-swap.js), the notes, the Installer summary, and today's photos
//                                 and gear (js/job-note.js, js/job-summary.js, js/job-onsite.js)
//   feedReady()                   loads js/feed.js; false, and a message, when there is no signal for it
//   jobTilesReady(), drawJobTiles(view)   the Summary's closed lines (js/job-tiles.js): the first draw waits
//                                 up to 3 seconds for these files, so the plain cards are not seen first
//   cardUnread(el, error)         a card on the job whose read failed says so instead of looking empty
// Photos go through js/photo-outbox.js, which keeps them on the phone until they are on the job, and
// show greyed on Site Photos while they wait. Call and Email read job_contacts on the tap, so they are
// always current. A button with nothing behind it is not shown.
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
    gear: svg('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'),
  };
  let job = null; // the job on screen, as project.html last read it

  // ---------- the clock: the bar's button and the card on Summary ----------
  const clockParts = () => Promise.all([loadJsOnce('/js/clock-activity.js?v=4', () => typeof renderClockActivityButtons === 'function'), loadSiteSwap().catch(() => {})]); // the card works without the second
  const DOING = { packing: 'Packing', travel: 'Travelling', onsite: 'On site' };
  async function loadClockHereCard(project) {
    const el = byId('clock-here-card');
    if (!el) return;
    const { data: { session } } = await supabaseClient.auth.getSession();
    const user = session && session.user;
    if (!user) { clockAgain(project); return; } // no signal: leave what is there
    const since = new Date(Date.now() - 2 * 86400000).toISOString();
    const parts = clockParts().catch(() => {});
    // the other jobs at this site, read alongside; only the Switch button waits for it
    const atSite = parts.then(() => (project.job_number && window.siteSwap ? siteSwap.jobsAt(project.id) : [])).catch((err) => { console.error('Other jobs at this site:', err); return []; });
    const [here, { data: recent, error }] = await Promise.all([
      fetchActiveClockIns(project.id),
      supabaseClient.from('time_entries').select('*, projects(name, job_number, quote_number)').eq('staff_id', user.id).or(`clock_out.is.null,clock_in.gte."${since}"`).order('clock_in', { ascending: false }),
      parts,
    ]);
    if (error || job !== project) { if (error) clockAgain(project); return; }
    const mine = recent.find((r) => !r.clock_out);
    const mineHere = mine && mine.project_id === project.id;
    // after a swap to another job at this site, that job's own page: photos and gear go where the clock is
    const refresh = (saved) => {
      if (saved && saved.swappedTo && saved.swappedTo !== project.id) window.location.href = `/project.html?id=${saved.swappedTo}`;
      else return loadClockHereCard(project);
    };
    const press = () => {
      if (mineHere) openClockOutModal(mine, refresh);
      else if (mine) openClockOutModal(mine, refresh, { switchTo: { projectId: project.id, label: projectRef(project) } });
      else openJobClockInModal(project, refresh);
    };
    const canClock = mineHere || !!project.job_number; // only jobs take a clock in; a quote shows who is clocked to it
    const label = mineHere ? 'Clock out' : mine ? 'Switch' : 'Clock in';
    // Clocked in to another job at this site: Switch is the same one second hold as on the card (item 219)
    const swap = canClock && label === 'Switch' && (await atSite).some((j) => j.id === mine.project_id) && await swapHere(project, mine, refresh);
    if (job !== project) return;
    drawClockButton(canClock && label, press, swap);
    if (!project.job_number && !here.length) { el.innerHTML = ''; return; }

    const others = here.filter((r) => r.staff_id !== user.id);
    const nameOf = (r) => escapeHtml(r.full_name || 'Someone');
    const elsewhere = mine && !mineHere ? `You are clocked in to ${escapeHtml(mine.projects ? projectRef(mine.projects) : timeCategoryLabel(mine.time_category) || 'General')} since ${clockSinceText(mine.clock_in)}.` : '';
    // Mine: what I am doing since when, how long, and the three buttons. A tap on one starts a new piece of
    // the same run, so the run's own start shows too once it is earlier.
    const start = mineHere && typeof shiftRunRows === 'function' ? (shiftRunRows(mine, recent)[0] || mine).clock_in : mine && mine.clock_in;
    const mineHtml = mineHere ? `
      <div class="jc-row"><b>${DOING[mine.activity] || 'On site'} since ${clockSinceText(mine.clock_in)}</b><b data-since="${mine.clock_in}">${clockElapsedText(mine.clock_in)}</b></div>
      ${start !== mine.clock_in ? `<p class="jc-small">On this job since ${clockSinceText(start)}</p>` : ''}
      <div class="jc-doing"></div>` : '';

    if (phone.matches) {
      const names = others.map((r) => `${nameOf(r)}`).join(', ');
      el.innerHTML = mineHere ? `<div class="card jc-card on">${mineHtml}${names ? `<p class="jc-small jc-also">Also here: ${names}</p>` : ''}</div>`
        : names || elsewhere ? `<p class="jqb-here">${names ? `<span class="on">On site now: ${others.map((r) => `<b>${nameOf(r)}</b> since ${clockSinceText(r.clock_in)}`).join(', ')}</span>` : ''}${elsewhere ? `<span>${elsewhere}</span>` : ''}</p>` : '';
    } else {
      // what each is doing, for those whose shifts this login can read (their names show either way)
      const { data: doing } = others.length ? await supabaseClient.from('time_entries').select('id, activity').in('id', others.map((r) => r.entry_id)) : { data: [] };
      if (job !== project) return;
      const doingOf = (r) => { const d = (doing || []).find((x) => x.id === r.entry_id); return d ? `, ${(DOING[d.activity] || 'On site').toLowerCase()}` : ''; };
      el.innerHTML = `
        <div class="card jc-card${here.length ? ' on' : ''}">
          <div class="jn-head"><h2>On site now</h2>${canClock ? `<button type="button" ${mineHere ? 'class="danger" ' : ''}id="clock-here-btn">${label === 'Switch' ? 'Switch to this job' : label}</button>` : ''}</div>
          ${mineHtml}
          ${others.map((r) => `<div class="jc-row line"><span>${nameOf(r)}${doingOf(r)}${r.stage_names && r.stage_names.length ? `<small>${r.stage_names.map(escapeHtml).join(', ')}</small>` : ''}</span><small>since ${clockSinceText(r.clock_in)}, ${clockElapsedText(r.clock_in)}</small></div>`).join('')}
          ${here.length ? '' : '<p class="subtitle">Nobody clocked in here.</p>'}
          ${elsewhere ? `<p class="jc-small">${elsewhere}</p>` : ''}
        </div>`;
      if (swap) swap(byId('clock-here-btn'), byId('clock-here-btn'));
      else if (canClock) byId('clock-here-btn').addEventListener('click', press);
    }
    if (mineHere && typeof renderClockActivityButtons === 'function') renderClockActivityButtons(el.querySelector('.jc-doing'), mine, refresh);
    if (!mineHere && project.job_number && window.siteSwap) {
      const jobs = el.appendChild(document.createElement('div')); // so the right one is picked at the start
      atSite.then((list) => siteSwap.links(jobs, list));
    }
  }
  // null when that job is somewhere else, or it could not be read: Switch then goes through clock-out as always
  async function swapHere(project, mine, refresh) {
    try {
      const target = (await siteSwap.jobsAt(mine.project_id)).find((j) => j.id === project.id);
      if (!target) return null;
      await siteSwap.loadHold();
      const say = (html) => { const words = Object.assign(document.createElement('div'), { innerHTML: html }).textContent; if (words) showToast(words, { error: true, ms: 8000 }); };
      return (btn, label) => siteSwap.holdToSwap(btn, label, { entry: mine, job: target, onChanged: refresh, say });
    } catch (err) { return null; }
  }
  setInterval(() => { if (!document.hidden) document.querySelectorAll('.jc-card [data-since]').forEach((b) => { b.textContent = clockElapsedText(b.dataset.since); }); }, 30000);
  // One bar of signal: the read failed though the phone never counted as offline
  let clockTimer = null;
  function clockAgain(project) {
    clearTimeout(clockTimer);
    clockTimer = setTimeout(() => {
      if (job !== project || !navigator.onLine) return; // the online event below
      if (document.hidden) clockAgain(project); else loadClockHereCard(project);
    }, 5000);
  }
  function drawClockButton(label, press, swap) {
    const old = byId('jqb-clock');
    if (!old) return;
    const btn = old.cloneNode(true); // a new one each time, so a hold from the last draw is gone
    btn.classList.remove('hold-confirm', 'holding', 'ss-hold');
    old.replaceWith(btn);
    btn.hidden = !label;
    btn.disabled = false;
    btn.classList.toggle('out', label === 'Clock out');
    btn.querySelector('span').textContent = label || '';
    btn.removeAttribute('title');
    if (swap) swap(btn, btn.querySelector('span')); else btn.onclick = press;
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
    if (btn) btn.style.setProperty('--done', left && !stuck ? batch.sent.size / total : 0);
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

  // ---------- the "..." menu ----------
  // The buttons themselves stay where a laptop shows them; on a phone css/job.css hides them and the menu
  // presses them. Its last line is what a laptop has beside the name: status, stage and the other numbers.
  const MENU = [['happy-client-btn', '+ Happy client'], ['go-quote-link', 'Go to quote'], ['edit-toggle-btn', 'Edit stages'], ['schedule-staff-btn', 'Schedule staff'], ['job-address-email-btn', 'Change address, phone or email']];
  function headMenu() {
    const items = MENU.filter(([id]) => byId(id));
    const stage = byId('pipeline-stage-badge');
    const said = [job.status[0].toUpperCase() + job.status.slice(1).replace('_', ' '), stage && stage.tagName !== 'SELECT' ? stage.textContent : '', job.quote_number ? `Q${job.quote_number}` : '', job.sm8_job_number ? `ServiceM8 #${job.sm8_job_number}` : ''].filter(Boolean).join(', ');
    byId('jqb-icons').innerHTML = `<button type="button" class="secondary" id="jqb-more" aria-label="More" aria-expanded="false">&middot;&middot;&middot;</button>
      <div id="jqb-menu" class="te-grow in" hidden>${byId('job-search-wrap') ? '<button type="button" id="jqb-search">Search this job</button>' : ''}${items.map(([id, label]) => `<button type="button" data-press="${id}">${label}</button>`).join('')}${job.job_number ? `<p>${escapeHtml(said)}</p>` : ''}</div>`;
    byId('jqb-menu').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.press) { byId(b.dataset.press).click(); return; }
      const open = byId('job-search-wrap').classList.toggle('jqb-open');
      if (open) byId('job-search-input').focus();
    });
  }
  document.addEventListener('click', (e) => {
    const menu = byId('jqb-menu');
    if (!menu) return;
    const on = menu.hidden && !!e.target.closest('#jqb-more'); // any other tap closes it
    menu.hidden = !on;
    byId('jqb-more').setAttribute('aria-expanded', String(on));
  });

  // ---------- the files the Summary is made of ----------
  let view = null;
  let coming = null;
  function jobTilesReady() {
    coming ||= loadParts()
      .then(() => { if (view) drawJobTiles(view); if (job) drawParts(); })
      .catch((err) => { coming = null; console.error('Job page parts:', err); });
    return Promise.race([coming, new Promise((ok) => setTimeout(ok, 3000))]);
  }
  async function loadParts() {
    const css = (href) => new Promise((ok, no) => {
      const look = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: ok, onerror: () => no(new Error(`no signal for ${href}`)) });
      document.head.append(look);
    });
    await Promise.all([css('/css/tiles.css?v=1'), css('/css/job-tiles.css?v=3'), loadJsOnce('/js/tiles.js?v=2', () => typeof makeTiles === 'function'),
      loadJsOnce('/js/job-note.js?v=1', () => typeof drawJobNote === 'function'), loadJsOnce('/js/job-summary.js?v=1', () => typeof drawInstallerSummary === 'function'),
      loadJsOnce('/js/job-onsite.js?v=1', () => typeof drawJobToday === 'function')]);
    await loadJsOnce('/js/quote-tiles.js?v=2', () => !!window.quoteTiles);
    await loadJsOnce('/js/job-tiles.js?v=5', () => !!window.jobTiles);
  }
  let drawn = null; // the draw of the page these are on
  function drawParts() {
    const now = byId('panel-summary');
    if (!window.jobTiles || drawn === now) return;
    drawn = now;
    drawJobNote(job);
    drawInstallerSummary(job);
    drawJobToday(job);
    wirePhotos();
  }
  function drawJobTiles(next) {
    view = next;
    if (window.jobTiles) jobTiles.draw(view);
  }
  function cardUnread(el, error) {
    el.innerHTML = `<div class="card load-error"><div class="error-box">${escapeHtml(friendlyError(error))}</div></div>`;
  }

  // ---------- the bar ----------
  let watched = null;
  function initJobQuickBar(project) {
    job = project;
    const bar = byId('job-quick-bar');
    if (!bar) return;
    drawn = null;
    const happy = byId('happy-client-btn'); // item 223
    if (happy) happy.onclick = () => loadJsOnce('/js/happy-client.js?v=1', () => !!window.happyClient).then(() => happyClient.add(project), (err) => showToast(friendlyError(err), { error: true }));
    if (!phone.matches) { bar.innerHTML = ''; byId('jqb-icons').innerHTML = ''; }
    drawParts();
    loadClockHereCard(project);
    if (!phone.matches) return;
    const isJob = !!project.job_number;
    const button = (key, label, attrs = '') => `<button type="button" id="jqb-${key}" ${attrs}>${ICONS[key]}<span>${label}</span><i class="jqb-n" hidden></i></button>`;
    const client = document.querySelector('.job-line a[href^="/clients.html"]');
    const where = [client ? client.outerHTML : escapeHtml(project.client_name || ''), escapeHtml(project.client_address || '')].filter(Boolean).join(', ');
    bar.innerHTML = `
      ${isJob ? `<p class="jqb-where">${where}</p>` : ''}
      <div class="jqb-people">
        ${project.client_address ? `<a id="jqb-map" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(project.client_address)}" target="_blank" rel="noopener">${ICONS.map}<span>Directions</span></a>` : ''}
        ${button('call', 'Call', project.client_phone ? '' : 'hidden')}
        ${button('email', 'Email', project.client_email ? '' : 'hidden')}
      </div>
      <div id="jqb-dock">
        <div id="jqb-photos" role="status" hidden></div>
        <div class="jqb-buttons">
          ${button('photo', 'Photo')}
          ${isJob ? button('gear', 'Gear used') : ''}
          ${button('post', 'Post')}
          ${button('clock', 'Clock', isJob ? 'disabled' : 'hidden')}
        </div>
      </div>
      <input type="file" id="jqb-roll" accept="image/*" multiple hidden />
      <input type="file" id="jqb-camera" accept="image/*" capture="environment" hidden />`;
    headMenu();
    Object.entries({ photo, post, call, email }).forEach(([key, fn]) => byId(`jqb-${key}`).addEventListener('click', fn));
    if (isJob) byId('jqb-gear').addEventListener('click', () => (typeof openGearUsed === 'function' ? openGearUsed(project) : showToast('No signal to open it yet. Try again in a moment.', { error: true })));
    wirePhotos();

    if (watched) watched.disconnect();
    watched = new MutationObserver(() => showPeopleButtons(project));
    if (byId('job-key-people')) watched.observe(byId('job-key-people'), { childList: true, attributes: true });
    showPeopleButtons(project);
  }

  // The photo buttons: the bar's on a phone; on a laptop + Photo on Photos today, with its own line
  function wirePhotos() {
    const project = job;
    const add = byId('job-photo-add');
    if (add && !add.onclick) {
      if (!phone.matches && !byId('jqb-roll')) add.closest('.card').insertAdjacentHTML('beforeend', '<div id="jqb-photos" role="status" hidden></div><input type="file" id="jqb-roll" accept="image/*" multiple hidden />');
      add.onclick = () => {
        if (!window.photoOutbox) { showToast('Not ready for photos yet. Try again in a moment.', { error: true }); return; }
        if (phone.matches) photo(); else byId('jqb-roll').click();
      };
    }
    ['jqb-roll', 'jqb-camera'].forEach((id) => { if (byId(id)) byId(id).onchange = (e) => addPhotos(e.target); });
    if (!byId('jqb-photos')) return;
    byId('jqb-photos').onclick = photoLine;
    // Fetched now, not on the tap: with no signal it has to be here already
    const photoBtn = phone.matches ? byId('jqb-photo') : add;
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
    if (job) initJobQuickBar(job);
    if (window.jobTiles) drawJobTiles(view); else jobTilesReady();
  });

  window.initJobQuickBar = initJobQuickBar;
  window.feedReady = feedReady;
  window.jobTilesReady = jobTilesReady;
  window.drawJobTiles = drawJobTiles;
  window.cardUnread = cardUnread;
})();
