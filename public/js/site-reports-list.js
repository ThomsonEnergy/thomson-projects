// Site reports on show (backlog item 151). The report itself is written in js/site-report.js.
//   renderSiteReportsOwing(el)
//     My Day: a red bar for each do and charge job the person has on-site time on, in the last two
//     weeks, with no report from anyone for that day (site_reports_owing). Tapping one opens the
//     report for that job and day; the bar goes when a crew member saves it.
//   renderSiteReportsCard(project, el)
//     The job Summary: one row per report, newest first (who, when, work done, used, left to do),
//     with a Site report button for anyone on the job. A day with two or more reports (item 169)
//     shows the combined report on top (each job and part once, written by
//     netlify/functions/site-report-combine-background.js) with its double ups: counted once,
//     or "Check: possible double up" with Count once and Keep both for the office (Admin, Finance,
//     Sales; the site_report_double_settle database function checks the role and moves the stock
//     and the cost). The reports as written fold under it. A day not read together yet is started
//     from here and shown when it lands.
// Reads site_reports, site_report_days, site_report_doubles and company_settings (the start day). Loaded by my-day.html and (on
// demand) project.html. Needs supabaseClient, escapeHtml, projectRef, poQty, getMyRole,
// isPricingRole, friendlyError, showToast, loadSiteReport, and openSiteReportPanel and
// startSiteReportCombine (js/site-report.js, loaded when needed).
const siteReportDay = (day) => new Date(day + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });

async function renderSiteReportsOwing(el) {
  if (!el) return;
  const { data, error } = await supabaseClient.rpc('site_reports_owing');
  if (error || !data || !data.length) { el.innerHTML = ''; return; }
  el.innerHTML = data.map((r, i) => `
    <button type="button" class="site-report-owing" data-i="${i}" style="display:block; width:100%; text-align:left; margin:0 0 8px; padding:12px 14px; min-height:44px; background:#c0272d; color:#fff; border:0; border-radius:8px; font-size:15px; font-weight:700;">
      Site report needed: J${escapeHtml(String(r.job_number))} ${escapeHtml(r.name || '')}, ${escapeHtml(siteReportDay(r.report_date))}. <span style="text-decoration:underline;">Write it now</span>
    </button>`).join('');
  el.querySelectorAll('.site-report-owing').forEach(b => b.addEventListener('click', async () => {
    const r = data[Number(b.dataset.i)];
    await loadSiteReport();
    openSiteReportPanel({ projectId: r.project_id, jobLabel: `J${r.job_number} ${r.name || ''}`.trim(), reportDate: r.report_date, onDone: () => renderSiteReportsOwing(el) });
  }));
}

const SITE_REPORT_STYLE = `
  .sr-day { padding:8px 0; border-top:1px solid var(--border); font-size:14px; }
  .sr-double { margin-top:6px; padding:6px 8px; border-radius:6px; background:var(--surface-2); font-size:13px; }
  .sr-double.check { border-left:3px solid #c0272d; }
  .sr-double button { margin:4px 6px 0 0; width:auto; min-height:36px; padding:6px 10px; font-size:12px; }
  .sr-reading { height:18px; margin:6px 0; border-radius:6px; background:linear-gradient(90deg, var(--surface-2) 25%, var(--border) 50%, var(--surface-2) 75%); background-size:200% 100%; animation:sr-shimmer 1.1s linear infinite; }
  @keyframes sr-shimmer { to { background-position:-200% 0; } }
  .sr-busy { position:relative; overflow:hidden; }
  .sr-busy::after { content:''; position:absolute; left:0; bottom:0; height:3px; width:100%; background:currentColor; opacity:0.5; transform-origin:left; animation:sr-progress 1.2s ease-out forwards; }
  @keyframes sr-progress { from { transform:scaleX(0); } to { transform:scaleX(0.9); } }
  @media (prefers-reduced-motion: reduce) { .sr-reading, .sr-busy::after { animation:none; } .sr-busy::after { transform:scaleX(0.9); } }`;
const siteReportCombineTried = new Set();   // days this page has already asked to be read together
const siteReportIds = (ids) => (ids || []).slice().sort().join();

async function renderSiteReportsCard(project, el) {
  if (!el || !project || !project.job_number) return;
  const [{ data, error }, { data: dayRows }, { data: settings }, role] = await Promise.all([
    supabaseClient.from('site_reports')
      .select('id, report_date, work_done, left_to_do, used, created_at, profiles(full_name)')
      .eq('project_id', project.id).order('report_date', { ascending: false }).order('created_at', { ascending: false }),
    supabaseClient.from('site_report_days').select('id, report_date, work_done, left_to_do, used, report_ids').eq('project_id', project.id),
    supabaseClient.from('company_settings').select('site_report_doubles_from').eq('id', 1).maybeSingle(),
    getMyRole(),
  ]);
  // days from before double ups were read are shown as they always were, report by report
  const from = (settings && settings.site_report_doubles_from) || '9999-12-31';
  el._reports = { reports: data, days: dayRows, error }; // for today's gear (js/job-onsite.js)
  if (error) { cardUnread(el, error); return; }
  const days = dayRows || [];
  const { data: doubleRows } = days.length
    ? await supabaseClient.from('site_report_doubles').select('id, day_id, keep_report_id, drop_report_id, drop_line, status, sure, auto, why, note, undone').in('day_id', days.map(d => d.id)).order('created_at')
    : { data: [] };
  const office = isPricingRole(role);
  const reports = data || [];
  const who = (r) => (r && r.profiles && r.profiles.full_name) || 'Someone';
  const usedText = (used) => (used || []).map(u => `${poQty(u.quantity)}${u.unit === 'm' ? 'm' : ' x'} ${escapeHtml(u.name)} <span class="subtitle">(${escapeHtml(u.source === 'bought' ? 'bought' : u.place || '')}${u.po_number ? ', ' + escapeHtml(u.po_number) : ''})</span>`).join(', ');
  const parts = (r) => `
      <div style="white-space:pre-wrap;">${escapeHtml(r.work_done)}</div>
      ${(r.used || []).length ? `<div style="margin-top:2px;"><strong>Used:</strong> ${usedText(r.used)}</div>` : '<div class="subtitle" style="margin-top:2px;">No parts used</div>'}
      ${r.left_to_do ? `<div style="margin-top:2px;"><strong>Left to do:</strong> ${escapeHtml(r.left_to_do.split('\n').join('; '))}</div>` : ''}`;
  const one = (r) => `
    <div class="sr-day">
      <div class="subtitle" style="font-size:12px;">${escapeHtml(siteReportDay(r.report_date))}, ${escapeHtml(who(r))}</div>${parts(r)}
    </div>`;
  const double = (d) => {
    const drop = reports.find(r => r.id === d.drop_report_id), keep = reports.find(r => r.id === d.keep_report_id);
    const line = drop && (drop.used || [])[d.drop_line];
    if (!line) return '';
    const what = `${poQty(line.quantity)} x ${escapeHtml(line.name)}`;
    const where = `on ${escapeHtml(who(drop))}'s report and ${escapeHtml(who(keep))}'s`;
    const button = (action, label) => office ? `<button type="button" class="secondary sr-settle" data-id="${escapeHtml(d.id)}" data-action="${action}">${label}</button>` : '';
    if (d.status === 'check') return `<div class="sr-double check"><strong>Check: possible double up.</strong> ${what} is ${where}.${d.why ? ' ' + escapeHtml(d.why) : ''}${d.note ? ` <span class="subtitle">Not corrected by itself: ${escapeHtml(d.note)}</span>` : d.sure ? ' <span class="subtitle">The reader was sure of this one.</span>' : ''}<div>${button('once', 'Count once')}${button('both', 'Keep both')}</div></div>`;
    if (d.status === 'once') return `<div class="sr-double"><strong>Counted once:</strong> ${what} was ${where}.${d.undone ? ` Its cost is off the job and ${poQty(d.undone.back == null ? d.undone.quantity : d.undone.back)} went back into Stock (it was on ${escapeHtml(d.undone.po_number || 'a Stock PO')}).` : ''}${d.auto && d.why ? ' ' + escapeHtml(d.why) : ''}<div>${button('both', 'Wrong? Keep both')}</div></div>`;
    return `<div class="sr-double"><strong>Both kept:</strong> ${what} is ${where}, and both are real.<div>${button('once', 'Count once')}</div></div>`;
  };

  // one block per day, newest first: a day with two or more reports is shown combined
  const byDay = new Map();
  reports.forEach(r => byDay.set(r.report_date, [...(byDay.get(r.report_date) || []), r]));
  const waiting = [];
  const rows = [...byDay.entries()].map(([day, list]) => {
    if (list.length < 2 || day < from) return list.map(one).join('');
    const combined = days.find(d => d.report_date === day && siteReportIds(d.report_ids) === siteReportIds(list.map(r => r.id)));
    const key = `${project.id}:${day}:${siteReportIds(list.map(r => r.id))}`;
    if (!combined && !siteReportCombineTried.has(key)) waiting.push({ day, key, ids: siteReportIds(list.map(r => r.id)) });
    const top = combined
      ? `${parts(combined)}${(doubleRows || []).filter(d => d.day_id === combined.id).map(double).join('')}`
      : waiting.some(w => w.day === day) ? '<div class="sr-reading" aria-label="Reading the reports together"></div>'
        : '<div class="subtitle">The reports have not been read together yet. It tries again when this page is next opened.</div>';
    return `
    <div class="sr-day">
      <div class="subtitle" style="font-size:12px;">${escapeHtml(siteReportDay(day))}, ${list.length} reports read together</div>${top}
      <details style="margin-top:4px;"><summary class="subtitle" style="cursor:pointer; font-size:12px;">As written: ${escapeHtml(list.map(who).join(', '))}</summary>${list.map(one).join('')}</details>
    </div>`;
  }).join('');

  el.innerHTML = `
    <div class="card" id="site-reports-card">
      <style>${SITE_REPORT_STYLE}</style>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <h2 style="margin:0;">Site reports</h2>
        <button type="button" class="secondary" id="site-report-add" style="font-size:12px; padding:6px 10px;">+ Site report</button>
      </div>
      ${rows ? `<div data-fold>${rows}</div>` : '<p class="subtitle" style="margin:0;">Nothing written yet. The crew are asked at clock-out: what they did, what they used and what is left.</p>'}
    </div>`;
  el.querySelector('#site-report-add').addEventListener('click', async () => {
    await loadSiteReport();
    openSiteReportPanel({ projectId: project.id, jobLabel: projectRef(project), onDone: (saved) => { if (saved) renderSiteReportsCard(project, el); } });
  });
  el.querySelectorAll('.sr-settle').forEach(b => b.addEventListener('click', async () => {
    el.querySelectorAll('.sr-settle').forEach(x => { x.disabled = true; });
    b.classList.add('sr-busy');
    const { error: settleError } = await supabaseClient.rpc('site_report_double_settle', { p_double_id: b.dataset.id, p_action: b.dataset.action });
    if (settleError) showToast(friendlyError(settleError), { error: true });
    else showToast(b.dataset.action === 'once' ? 'Counted once.' : 'Both kept.');
    renderSiteReportsCard(project, el);
  }));

  // A day not read together yet (the save's own call was lost): start it, then show it when it lands.
  if (waiting.length) {
    waiting.forEach(w => siteReportCombineTried.add(w.key));
    await loadSiteReport();
    await Promise.all(waiting.map(w => startSiteReportCombine(project.id, w.day)));
    for (let i = 0; i < 12 && el.isConnected; i++) {
      await new Promise(resolve => setTimeout(resolve, 4000));
      const { data: now } = await supabaseClient.from('site_report_days').select('report_date, report_ids').eq('project_id', project.id).in('report_date', waiting.map(w => w.day));
      if (waiting.every(w => (now || []).some(d => d.report_date === w.day && siteReportIds(d.report_ids) === w.ids))) break;
    }
    if (el.isConnected) renderSiteReportsCard(project, el);
  }
}
