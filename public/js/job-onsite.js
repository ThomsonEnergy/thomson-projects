// Today on this job (item 197): the photos added today and the gear used today, on the job page.
//   drawJobToday(project)   #job-photos-today (thumbnails, + Photo) and #job-gear-today (laptop only: on a
//                           phone the Gear used button and its count are enough), and the counts on the
//                           phone's bottom bar (#jqb-photo and #jqb-gear, js/job-quick-bar.js)
//   openGearUsed(project)   the Site report (js/site-report.js) opened at "What did you use?"
//   jobPhotosToday                { photos, error }: what was read, for the closed line on a phone (js/job-tiles.js)
// Gear is what is on today's saved Site reports. Until a report is saved its gear is only on that person's
// phone, so the count on the bar adds what is waiting on this phone, and the laptop box says so.
// Who calls it: js/job-quick-bar.js, for project.html. Reads project_photos, site_reports, site_report_days.
// Needs supabase-client.js (openPhotoLightbox, supaImageVariant, loadSiteReport).
(function () {
  const byId = (id) => document.getElementById(id);
  const SHOWN = 10;
  let project = null;
  let watched = null;
  window.jobPhotosToday = { photos: null, error: null };

  // on this phone and not saved yet: on the report, or still being asked about (js/site-report.js)
  const waitingGear = () => { const { lines = [], asks = [] } = lsGet(`teops-site-report:${project.id}:${sydneyDateKey(new Date())}`, null) || {}; return [...lines, ...asks]; };

  function count(id, n) {
    const badge = document.querySelector(`#${id} .jqb-n`);
    if (!badge) return;
    badge.hidden = !n;
    badge.textContent = n > 99 ? '99+' : n;
  }

  // ---------- photos ----------
  async function loadPhotos() {
    const mine = project;
    const { data, error } = await supabaseClient.from('project_photos').select('id, url, caption, created_at, profiles(full_name)')
      .eq('project_id', mine.id).gte('created_at', sydneyMidnightUtc(sydneyDateKey(new Date())).toISOString()).order('created_at', { ascending: false });
    if (mine !== project) return;
    if (error && jobPhotosToday.photos) return; // what was read stays
    window.jobPhotosToday = { photos: data || null, error };
    drawPhotos();
  }
  function drawPhotos() {
    const el = byId('job-photos-today');
    const { photos, error } = jobPhotosToday;
    count('jqb-photo', (photos || []).length);
    if (!el) return;
    const body = el.querySelector('[data-pt]');
    if (error) { body.innerHTML = `<p class="subtitle load-error">Could not load. ${escapeHtml(friendlyError(error))}</p>`; return; }
    const pics = photos.filter((p) => !isVideoUrl(p.url));
    body.innerHTML = photos.length ? `
      <div class="pt-row">${pics.slice(0, SHOWN).map((p, i) => `<img src="${escapeHtml(supaImageVariant(p.url, 200, 60))}" alt="" loading="lazy" decoding="async" data-i="${i}" />`).join('')}</div>
      <button type="button" class="tk-link" data-all>${photos.length > SHOWN || pics.length < photos.length ? `All ${photos.length} today` : 'All site photos'}</button>`
      : '<p class="subtitle">None yet today.</p>';
    body.onclick = (e) => {
      const img = e.target.closest('img');
      if (img) openPhotoLightbox(pics.map((p) => p.url), Number(img.dataset.i), { captions: pics.map((p) => p.caption || '') });
      else if (e.target.closest('[data-all]')) document.querySelector('#job-tabs .settings-tab[data-panel="photos"]').click();
    };
  }

  // ---------- gear ----------
  // From what the Site reports card has read (js/site-reports-list.js), and drawn again whenever it is
  function drawGear() {
    const mount = byId('site-reports-mount');
    if (!mount || !mount._reports) return;
    const { error } = mount._reports, day = sydneyDateKey(new Date()), waiting = waitingGear();
    const [reports, days] = ['reports', 'days'].map((k) => (mount._reports[k] || []).filter((r) => r.report_date === day));
    // two people's reports read together count each part once (item 169)
    const together = days.find((d) => siteReportIds(d.report_ids) === siteReportIds(reports.map((r) => r.id)));
    const used = together ? together.used || [] : reports.flatMap((r) => r.used || []);
    count('jqb-gear', used.length + waiting.length);
    const el = byId('job-gear-today');
    if (!el) return;
    const line = (u) => `<li><span>${escapeHtml(u.name)}</span><b>${poQty(u.quantity)}${u.unit === 'm' ? ' m' : ''}</b></li>`;
    el.querySelector('[data-gt]').innerHTML = [
      error ? `<p class="subtitle load-error">Could not load. ${escapeHtml(friendlyError(error))}</p>` : '',
      used.length ? `<ul class="gt-list">${used.map(line).join('')}</ul>` : '',
      waiting.length ? `<p class="gt-wait">${waiting.length} more added here, not saved yet.</p>` : '',
      !error && !used.length && !waiting.length ? '<p class="subtitle">Nothing saved yet. Shows here when the crew save their report.</p>' : '',
    ].join('');
  }
  const readReports = () => { if (typeof renderSiteReportsCard === 'function') renderSiteReportsCard(project, byId('site-reports-mount')); };
  async function openGearUsed(job) {
    try { await loadSiteReport(); } catch (err) { showToast(friendlyError(err), { error: true }); return; }
    openSiteReportPanel({
      projectId: job.id, jobLabel: projectRef(job), gear: true,
      onDone: (saved) => {
        if (project !== job) return;
        if (saved) readReports(); else drawGear();
      },
    }).catch((err) => showToast(friendlyError(err), { error: true }));
  }

  // ---------- the cards ----------
  function drawJobToday(job) {
    if (project !== job) window.jobPhotosToday = { photos: null, error: null };
    project = job;
    if (!job.job_number) { loadPhotos(); return; }
    const wait = '<div class="te-shimmer"></div>';
    if (byId('job-photos-today')) {
      byId('job-photos-today').innerHTML = `<div class="jn-head"><h2>Photos today</h2><button type="button" class="secondary" id="job-photo-add">+ Photo</button></div><div data-pt>${wait}</div>`;
    }
    const gear = byId('job-gear-today');
    if (gear) {
      gear.innerHTML = `<div class="jn-head"><h2>Gear used today</h2><button type="button" class="secondary" data-gear>+ Gear used</button></div><div data-gt>${wait}</div>`;
      gear.querySelector('[data-gear]').addEventListener('click', () => openGearUsed(job));
    }
    loadPhotos();
    drawGear();
    if (watched) watched.disconnect();
    watched = new MutationObserver(drawGear);
    if (byId('site-reports-mount')) watched.observe(byId('site-reports-mount'), { childList: true });
  }

  // Read again once a batch has gone, not after each photo of it
  let sent = false;
  window.addEventListener('te-photo-outbox', (e) => {
    if (project && e.detail.sent && e.detail.sent.projectId === project.id) sent = true;
    if (sent && photoOutbox.state() !== 'sending') { sent = false; loadPhotos(); }
  });
  let fresh = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !project || Date.now() - fresh < 60000) return;
    fresh = Date.now();
    loadPhotos();
    if (project.job_number) readReports();
  });
  window.drawJobToday = drawJobToday;
  window.openGearUsed = openGearUsed;
})();
