// + Add on a person's day, on a phone (the Schedule's Day view): a job at typed times, or time with no
// job, once or every week. Loaded by schedule.html on the first tap; the box itself was in the page
// until item 207. Writes schedule_assignments (RLS: Admin, Finance and Sales).
//   openMobileAddPanel(staffId, staffName, dateStr)
// Needs from schedule.html: loadDay, startingKind (which brings js/schedule-repeat.js); from
// supabase-client.js: supabaseClient, openModal, escapeHtml, friendlyError, searchProjects, projectRef,
// requiredTasksBlockingSchedule, clearOfAway.

async function openMobileAddPanel(staffId, staffName, dateStr) {
  const kind = await startingKind(staffId);
  if (!kind) return;
  const overlay = openModal(`
      <h2>Add to ${escapeHtml(staffName)}'s day</h2>
      <label style="margin-top:0">Job (leave blank for training/office time)</label>
      <input id="mobile-add-job-search" placeholder="Job number, name, client..." autocomplete="off" />
      <div id="mobile-add-job-results"></div>
      <div id="mobile-add-job-selected" class="subtitle" style="margin-top:4px;"></div>
      <div id="mobile-add-category-row" style="margin-top:10px;">
        <label style="margin-top:0">Category</label>
        <select id="mobile-add-category">
          ${scheduleCategoryOptionsHtml(kind)}
        </select>
        <label>Note (optional)</label>
        <input id="mobile-add-note" placeholder="e.g. TAFE - Cert III, or school drop off" />
        ${scheduleRepeatFieldsHtml('mobile-add', dateStr)}
      </div>
      <div class="grid cols-2" style="margin-top:10px;">
        <div>
          <label style="margin-top:0">Start time</label>
          <input type="time" id="mobile-add-start" value="07:00" />
        </div>
        <div>
          <label style="margin-top:0">Finish time</label>
          <input type="time" id="mobile-add-end" value="15:30" />
        </div>
      </div>
      <div style="margin-top:14px;">
        <button id="mobile-add-save-btn">Add</button>
        <button type="button" class="secondary" id="mobile-add-cancel-btn">Cancel</button>
      </div>
      <div id="mobile-add-msg"></div>`, { maxWidth: 420, zIndex: 200 });

  let selectedProject = null;
  let searchTimeout;
  overlay.querySelector('#mobile-add-job-search').addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    const q = e.target.value.trim();
    selectedProject = null;
    overlay.querySelector('#mobile-add-job-selected').textContent = '';
    overlay.querySelector('#mobile-add-category-row').style.display = 'block';
    if (q.length < 2) { overlay.querySelector('#mobile-add-job-results').innerHTML = ''; return; }
    searchTimeout = setTimeout(async () => {
      const results = await searchProjects(q);
      const resultsEl = overlay.querySelector('#mobile-add-job-results');
      if (!results.length) { resultsEl.innerHTML = `<p class="subtitle" style="margin-top:4px;">No matches.</p>`; return; }
      resultsEl.innerHTML = `<div style="border:1px solid var(--border); border-radius:8px; margin-top:6px;">
        ${results.map(p => `<div class="mob-job-pick" data-id="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}" data-job-number="${escapeHtml(p.job_number || '')}" data-quote-number="${escapeHtml(p.quote_number || '')}" style="padding:8px 12px; cursor:pointer; border-bottom:1px solid var(--border);">${escapeHtml(projectRef(p))}</div>`).join('')}
      </div>`;
      resultsEl.querySelectorAll('.mob-job-pick').forEach(row => {
        row.addEventListener('click', () => {
          selectedProject = { id: row.dataset.id, name: row.dataset.name, job_number: row.dataset.jobNumber || null, quote_number: row.dataset.quoteNumber || null };
          overlay.querySelector('#mobile-add-job-search').value = row.dataset.name;
          overlay.querySelector('#mobile-add-job-selected').textContent = `Selected: ${projectRef(selectedProject)}`;
          overlay.querySelector('#mobile-add-category-row').style.display = 'none';
          resultsEl.innerHTML = '';
        });
      });
    }, 250);
  });

  wireScheduleRepeatFields(overlay, 'mobile-add');
  overlay.querySelector('#mobile-add-cancel-btn').addEventListener('click', () => overlay.remove());
  overlay.querySelector('#mobile-add-save-btn').addEventListener('click', async () => {
    const msg = overlay.querySelector('#mobile-add-msg');
    const saveBtn = overlay.querySelector('#mobile-add-save-btn');
    const startTime = overlay.querySelector('#mobile-add-start').value;
    const endTime = overlay.querySelector('#mobile-add-end').value;
    if (!startTime || !endTime) { msg.innerHTML = `<div class="error-box">Pick both times.</div>`; return; }
    if (endTime <= startTime) { msg.innerHTML = `<div class="error-box">The finish time has to be after the start time.</div>`; return; }

    // Double tap guard: one booking per tap while the request is in flight.
    if (saveBtn.disabled) return;
    saveBtn.disabled = true;
    try {
      if (selectedProject) {
        const blocking = await requiredTasksBlockingSchedule(selectedProject.id);
        if (blocking.length) {
          msg.innerHTML = `<div class="error-box">This job can't be scheduled yet - required task${blocking.length > 1 ? 's' : ''} not done: ${escapeHtml(blocking.join('; '))}</div>`;
          return;
        }
      }

      const insert = {
        staff_id: staffId, assignment_date: dateStr, start_time: startTime, end_time: endTime,
      };
      if (selectedProject) {
        insert.project_id = selectedProject.id;
        insert.block_type = selectedProject.job_number ? 'job' : 'site_visit';
      } else {
        insert.project_id = null;
        insert.block_type = overlay.querySelector('#mobile-add-category').value;
        insert.note = overlay.querySelector('#mobile-add-note').value.trim() || null;
      }
      const clear = await clearOfAway([insert]); // on their grey "Not available" time: asked first
      if (!clear) return;

      const { data: added, error } = await supabaseClient.from('schedule_assignments').insert(clear[0]).select('id').single();
      if (error) { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; return; }
      // time with no job can repeat every week (item 125, js/schedule-repeat.js)
      if (!selectedProject) {
        try { await makeBookingRepeat(added.id, readScheduleRepeat(overlay, 'mobile-add')); }
        catch (err) {
          // the booking itself is saved: close and redraw, so a second tap cannot book it twice
          overlay.remove();
          await loadDay();
          alert(`Booked for the day, but it could not be made to repeat: ${friendlyError(err)}`);
          return;
        }
      }
    } finally {
      saveBtn.disabled = false;
    }
    // The database moves Ready to Book to Job Booked on this booking (migration 20261023000000).
    overlay.remove();
    await loadDay();
  });
}
