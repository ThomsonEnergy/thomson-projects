// Switch job (My Day and Home): search for another job and move the clock onto it. Picking one runs
// the normal clock-out (stages, the 6-hour break question, photos, the Site report) and finishing
// that clocks straight into the new job, so the gap is whatever the wrap-up took. A job at the same
// site is quicker: see js/site-swap.js.
//
// Who calls it: openJobSwitchModal in js/supabase-client.js, which loads this file on the first tap.
// It needs openClockOutModal, searchProjects, projectRef and escapeHtml from that file.
//
//   jobSwitchPanel(entry, onDone)
//     entry: the open time_entries row, as for openClockOutModal; onDone: once the switch is done.

function jobSwitchPanel(entry, onDone) {
  if (document.getElementById('switch-job-overlay')) return; // tapped twice while this file was on its way
  const overlay = document.createElement('div');
  overlay.id = 'switch-job-overlay';
  overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:200; padding:16px;';
  document.body.appendChild(overlay);

  overlay.innerHTML = `
    <div class="card" style="max-width:460px; width:100%; max-height:85vh; overflow-y:auto;">
      <h2>Switch job</h2>
      <p class="subtitle" style="margin-bottom:12px;">Search for the job you're moving onto, you'll be asked to wrap up your current one first.</p>
      <input id="switch-job-search" placeholder="Job number, name, client, address..." autocomplete="off" />
      <div id="switch-job-results" style="margin-top:8px;"></div>
      <button type="button" class="secondary" id="switch-job-cancel-btn" style="margin-top:14px; width:100%;">Cancel</button>
    </div>`;

  function renderResults(results, label) {
    const resultsEl = overlay.querySelector('#switch-job-results');
    if (!results.length) { resultsEl.innerHTML = label ? '' : `<p class="subtitle">No matches.</p>`; return; }
    resultsEl.innerHTML = `
      ${label ? `<p class="subtitle" style="margin:0 0 4px; font-size:12px;">${label}</p>` : ''}
      <div style="border:1px solid var(--border); border-radius:8px;">
        ${results.filter(p => p.id !== entry.project_id).map(p => `<div class="job-pick-row" data-id="${p.id}" data-label="${escapeHtml(projectRef(p))}" style="padding:8px 12px; cursor:pointer; border-bottom:1px solid var(--border);">${escapeHtml(projectRef(p))} <span class="subtitle">${escapeHtml(p.client_name || '')}</span></div>`).join('')}
      </div>`;
    resultsEl.querySelectorAll('.job-pick-row').forEach(row => {
      row.addEventListener('click', () => {
        overlay.remove();
        openClockOutModal(entry, onDone, { switchTo: { projectId: row.dataset.id, label: row.dataset.label } });
      });
    });
  }

  async function showRecent() {
    const { data } = await supabaseClient
      .from('time_entries')
      .select('project_id, clock_in, projects(id, name, job_number, quote_number, client_name)')
      .eq('staff_id', entry.staff_id)
      .not('project_id', 'is', null)
      .order('clock_in', { ascending: false })
      .limit(50);
    const seen = new Set();
    const recent = [];
    for (const row of data || []) {
      if (!row.projects || seen.has(row.project_id)) continue;
      seen.add(row.project_id);
      recent.push(row.projects);
      if (recent.length >= 8) break;
    }
    renderResults(recent, 'Recent jobs');
  }

  overlay.querySelector('#switch-job-search').addEventListener('focus', (e) => {
    if (e.target.value.trim().length < 2) showRecent();
  });
  let searchTimeout;
  overlay.querySelector('#switch-job-search').addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    const q = e.target.value.trim();
    if (q.length === 0) { showRecent(); return; }
    if (q.length < 2) { overlay.querySelector('#switch-job-results').innerHTML = ''; return; }
    searchTimeout = setTimeout(async () => renderResults(await searchProjects(q)), 250);
  });
  overlay.querySelector('#switch-job-cancel-btn').addEventListener('click', () => overlay.remove());

  showRecent();
}
