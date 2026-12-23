// Site reports on show (backlog item 151). The report itself is written in js/site-report.js.
//   renderSiteReportsOwing(el)
//     My Day: a red bar for each do and charge job the person has on-site time on, in the last two
//     weeks, with no report from anyone for that day (site_reports_owing). Tapping one opens the
//     report for that job and day; the bar goes when a crew member saves it.
//   renderSiteReportsCard(project, el)
//     The job Summary: one row per report, newest first (who, when, work done, used, left to do),
//     with a Site report button for anyone on the job.
// Reads site_reports. Loaded by my-day.html and (on demand) project.html. Needs supabaseClient,
// escapeHtml, projectRef, poQty, loadSiteReport and openSiteReportPanel (loaded when a report opens).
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

async function renderSiteReportsCard(project, el) {
  if (!el || !project || !project.job_number) return;
  const { data, error } = await supabaseClient.from('site_reports')
    .select('id, report_date, work_done, left_to_do, used, created_at, profiles(full_name)')
    .eq('project_id', project.id).order('report_date', { ascending: false }).order('created_at', { ascending: false });
  if (error) { cardUnread(el, error); return; }
  const usedText = (used) => (used || []).map(u => `${poQty(u.quantity)}${u.unit === 'm' ? 'm' : ' x'} ${escapeHtml(u.name)} <span class="subtitle">(${escapeHtml(u.source === 'bought' ? 'bought' : u.place || '')}${u.po_number ? ', ' + escapeHtml(u.po_number) : ''})</span>`).join(', ');
  const rows = (data || []).map(r => `
    <div class="sr-day" style="padding:8px 0; border-top:1px solid var(--border); font-size:14px;">
      <div class="subtitle" style="font-size:12px;">${escapeHtml(siteReportDay(r.report_date))}, ${escapeHtml((r.profiles && r.profiles.full_name) || 'Someone')}</div>
      <div style="white-space:pre-wrap;">${escapeHtml(r.work_done)}</div>
      ${(r.used || []).length ? `<div style="margin-top:2px;"><strong>Used:</strong> ${usedText(r.used)}</div>` : '<div class="subtitle" style="margin-top:2px;">No parts used</div>'}
      ${r.left_to_do ? `<div style="margin-top:2px;"><strong>Left to do:</strong> ${escapeHtml(r.left_to_do.split('\n').join('; '))}</div>` : ''}
    </div>`).join('');
  el.innerHTML = `
    <div class="card" id="site-reports-card">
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
}
