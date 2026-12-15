// Book people: the panel that books staff onto a job (work) or a quote (a site visit) from the job
// page, moved out of project.html on 15 Dec 2026 (bug fix, Bugs & Updates "add extra booking"). One
// Book press takes several dates: the first row is a day or a run of days, "+ Add another date" adds
// more, so days with a gap between them (Mon, then Thu to Fri) are one booking, one clash check and
// one client email.
// Loaded on demand by loadBookPeople (js/supabase-client.js); opened from the Summary's Schedule
// staff button and the job's Schedule tab (js/job-schedule.js, which fills #sched-date for a client's
// asked-for day). Needs supabase-client.js: supabaseClient, escapeHtml, friendlyError, projectRef,
// requiredTasksBlockingSchedule, logActivity, loadFormbayNote, SCHEDULE_AWAY, scheduleAwayLabel (grey
// "Not available" time, item 145, is named as such in the clash question); js/job-schedule.js for
// loadJobSchedule and openEmailBookingOverlay (window).

// "Schedule staff" - book people onto this quote (a site visit) or job
// (work) from right here, for a date or a run of days, without going
// over to the Schedule page. Same rules as there: required pre-job tasks
// must be done before a job can be booked, double-bookings are flagged
// (not blocked), and booking a job moves it Ready to Book -> Job Booked.
async function openScheduleStaffPanel(project) {
  const isJob = !!project.job_number;
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:150; padding:16px; overflow-y:auto;';
  overlay.innerHTML = `<div class="card" style="max-width:560px; width:100%;"><p class="subtitle">Loading...</p></div>`;
  document.body.appendChild(overlay);

  const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const fmtDay = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  const hhmm = (t) => String(t).slice(0, 5);
  const toSec = (t) => (String(t).length === 5 ? t + ':00' : String(t));

  async function render() {
    const [{ data: staff }, { data: booked }] = await Promise.all([
      supabaseClient.from('profiles').select('id, full_name').eq('active', true).order('full_name'),
      supabaseClient.from('schedule_assignments')
        .select('id, staff_id, assignment_date, start_time, end_time, note, profiles(full_name)')
        .eq('project_id', project.id).order('assignment_date').order('start_time'),
    ]);
    overlay.innerHTML = `
      <div class="card" style="max-width:560px; width:100%; max-height:92vh; overflow-y:auto;">
        <h2>${isJob ? 'Schedule staff on this job' : 'Schedule a site visit'}</h2>
        <p class="subtitle" style="margin-bottom:12px;">${escapeHtml(projectRef(project))} - ${isJob ? 'books people to work on site' : 'books people to attend site for this quote'}. They'll see it on their schedule and My Day.</p>

        ${(booked || []).length ? `
          <p class="subtitle" style="margin:0 0 4px; font-weight:600;">Already booked</p>
          <div style="margin-bottom:14px;">
            ${booked.map(b => `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:5px 0; border-bottom:1px solid var(--border); ${b.assignment_date < todayIso ? 'opacity:0.6;' : ''}">
                <span style="font-size:13px;">${fmtDay(b.assignment_date)}, ${hhmm(b.start_time)}-${hhmm(b.end_time)} - <strong>${escapeHtml((b.profiles && b.profiles.full_name) || 'Someone')}</strong>${b.note ? ' (' + escapeHtml(b.note) + ')' : ''}</span>
                <button type="button" class="secondary sched-remove" data-id="${b.id}" style="font-size:13px; min-height:40px; padding:0 12px; flex-shrink:0;">Remove</button>
              </div>`).join('')}
          </div>` : ''}

        <p class="subtitle" style="margin:0 0 4px; font-weight:600;">Who</p>
        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:4px 12px; margin-bottom:12px;">
          ${(staff || []).map(p => `<label style="display:flex; align-items:center; gap:6px; margin:0; font-weight:400;"><input type="checkbox" class="sched-staff" value="${p.id}" style="width:auto;" /> ${escapeHtml(p.full_name || 'Unnamed')}</label>`).join('')}
        </div>

        <div id="sched-ranges">
          <div class="grid cols-2 sched-range">
            <div><label style="margin-top:0;">Date</label><input type="date" id="sched-date" class="sched-r-from" value="${todayIso}" /></div>
            <div><label style="margin-top:0;">To (optional, for several days)</label><input type="date" id="sched-end-date" class="sched-r-to" /></div>
          </div>
        </div>
        <button type="button" class="secondary" id="sched-add-range" style="font-size:12px; padding:6px 10px; margin-top:6px;">+ Add another date</button>
        <div class="grid cols-2">
          <div><label>Start time</label><input type="time" id="sched-start" value="${isJob ? '07:00' : '09:00'}" /></div>
          <div><label>Finish time</label><input type="time" id="sched-end" value="${isJob ? '15:30' : '10:00'}" /></div>
        </div>
        <label style="display:flex; align-items:center; gap:8px; font-weight:400;"><input type="checkbox" id="sched-weekdays" checked style="width:auto;" /> Skip weekends when booking several days</label>
        <label>Note (optional)</label>
        <input id="sched-note" placeholder="e.g. bring the ladder, meet the builder at 7" />
        ${isJob ? `<label style="display:flex; align-items:center; gap:8px; font-weight:400; margin-top:10px;"><input type="checkbox" id="sched-email-client" style="width:auto;" /> Email the client this booking (you check the email before it sends)</label>` : ''}

        <div id="sched-msg"></div>
        <div style="margin-top:14px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" id="sched-book-btn">Book</button>
          <button type="button" class="secondary" id="sched-close-btn">Close</button>
          <a class="link-quiet" href="/schedule.html" style="margin-left:auto; font-size:12px;">Open the full schedule &rarr;</a>
        </div>
      </div>`;

    loadFormbayNote().then(() => formbayInstallerNote(project.id, overlay.querySelector('#sched-msg')));   // who must be on site for the Formbay photos
    overlay.querySelector('#sched-add-range').addEventListener('click', () => {
      const row = document.createElement('div');
      row.className = 'grid cols-2 sched-range';
      row.style.marginTop = '6px';
      row.innerHTML = `<div><input type="date" class="sched-r-from" aria-label="Date" /></div>
        <div style="display:flex; gap:6px; align-items:center;"><input type="date" class="sched-r-to" aria-label="To (optional)" style="margin:0;" /><button type="button" class="secondary sched-r-del" title="Remove this date" style="font-size:12px; padding:6px 10px;">&times;</button></div>`;
      row.querySelector('.sched-r-del').addEventListener('click', () => row.remove());
      overlay.querySelector('#sched-ranges').appendChild(row);
      row.querySelector('.sched-r-from').focus();
    });
    overlay.querySelector('#sched-close-btn').addEventListener('click', () => { overlay.remove(); if (window.loadJobSchedule) loadJobSchedule(project); });
    overlay.querySelectorAll('.sched-remove').forEach(btn => btn.addEventListener('click', async () => {
      const b = (booked || []).find(x => x.id === btn.dataset.id);
      if (!confirm(b ? `Remove ${(b.profiles && b.profiles.full_name) || 'this person'}'s booking on ${fmtDay(b.assignment_date)}, ${hhmm(b.start_time)}-${hhmm(b.end_time)}?` : 'Remove this booking?')) return;
      btn.disabled = true;
      const { error } = await supabaseClient.from('schedule_assignments').delete().eq('id', btn.dataset.id);
      if (error) { overlay.querySelector('#sched-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; btn.disabled = false; return; }
      await render();
    }));

    overlay.querySelector('#sched-book-btn').addEventListener('click', async () => {
      const msg = overlay.querySelector('#sched-msg');
      const bookBtn = overlay.querySelector('#sched-book-btn');
      const staffIds = [...overlay.querySelectorAll('.sched-staff:checked')].map(c => c.value);
      // every date row: a day, or a run of days from Date to To
      const ranges = [...overlay.querySelectorAll('.sched-range')].map(r => ({ from: r.querySelector('.sched-r-from').value, to: r.querySelector('.sched-r-to').value }))
        .filter(r => r.from || r.to).map(r => ({ from: r.from || r.to, to: r.to || r.from }));
      const start = overlay.querySelector('#sched-start').value;
      const end = overlay.querySelector('#sched-end').value;
      const weekdaysOnly = overlay.querySelector('#sched-weekdays').checked;
      const note = overlay.querySelector('#sched-note').value.trim() || null;
      if (!staffIds.length) { msg.innerHTML = `<div class="error-box">Pick at least one person.</div>`; return; }
      if (!ranges.length) { msg.innerHTML = `<div class="error-box">Pick a date.</div>`; return; }
      if (ranges.some(r => r.to < r.from)) { msg.innerHTML = `<div class="error-box">A "to" date can't be before its start date.</div>`; return; }
      if (!start || !end || end <= start) { msg.innerHTML = `<div class="error-box">Finish time must be after the start time.</div>`; return; }

      const dates = [];
      ranges.forEach(({ from, to }) => {
        for (let d = new Date(from + 'T00:00:00'); d <= new Date(to + 'T00:00:00'); d.setDate(d.getDate() + 1)) {
          const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const isWeekend = d.getDay() === 0 || d.getDay() === 6;
          if (weekdaysOnly && isWeekend && to !== from) continue; // a single day picked on a weekend is still booked
          if (!dates.includes(iso)) dates.push(iso);
        }
      });
      dates.sort();
      if (!dates.length) { msg.innerHTML = `<div class="error-box">No days to book in that range (weekends skipped).</div>`; return; }
      if (dates.length * staffIds.length > 60) { msg.innerHTML = `<div class="error-box">That's ${dates.length * staffIds.length} bookings in one go - book a smaller range.</div>`; return; }

      bookBtn.disabled = true; bookBtn.textContent = 'Booking...'; msg.innerHTML = '';
      try {
        if (isJob) {
          const blocking = await requiredTasksBlockingSchedule(project.id);
          if (blocking.length) throw new Error(`This job can't be scheduled yet - required task${blocking.length > 1 ? 's' : ''} not done: ${blocking.join('; ')}`);
        }
        const { data: existing } = await supabaseClient.from('schedule_assignments')
          .select('staff_id, assignment_date, start_time, end_time, block_type, note, profiles(full_name), projects(name, job_number)')
          .in('staff_id', staffIds).gte('assignment_date', dates[0]).lte('assignment_date', dates[dates.length - 1]);
        const clashes = [];
        staffIds.forEach(sid => dates.forEach(d => {
          (existing || []).filter(e => e.staff_id === sid && e.assignment_date === d && toSec(e.start_time) < toSec(end) && toSec(start) < toSec(e.end_time))
            .forEach(e => clashes.push(`${(e.profiles && e.profiles.full_name) || 'Someone'} on ${fmtDay(d)}: ${e.block_type === SCHEDULE_AWAY ? scheduleAwayLabel(e).toLowerCase() : `already booked ${hhmm(e.start_time)}-${hhmm(e.end_time)}${e.projects ? ' (' + (e.projects.name || 'job') + ')' : ''}`}`));
        }));
        if (clashes.length && !confirm(`Some of these are already booked or not available:\n\n${clashes.slice(0, 8).join('\n')}${clashes.length > 8 ? '\n...' : ''}\n\nBook anyway?`)) {
          bookBtn.disabled = false; bookBtn.textContent = 'Book';
          return;
        }
        const rows = [];
        staffIds.forEach(sid => dates.forEach(d => rows.push({
          staff_id: sid, project_id: project.id, block_type: isJob ? 'job' : 'site_visit',
          assignment_date: d, start_time: start, end_time: end, note,
        })));
        const { data: made, error } = await supabaseClient.from('schedule_assignments').insert(rows).select('id');
        if (error) throw error;
        // The database moves Ready to Book to Job Booked on this booking (migration 20261023000000).
        await logActivity('project', project.id, 'staff_scheduled', `Scheduled ${staffIds.length} ${staffIds.length === 1 ? 'person' : 'people'} for ${dates.length} day${dates.length === 1 ? '' : 's'} from ${fmtDay(dates[0])}`);
        const emailTick = overlay.querySelector('#sched-email-client');
        if (emailTick && emailTick.checked && window.openEmailBookingOverlay) {
          overlay.remove();
          if (window.loadJobSchedule) loadJobSchedule(project);
          openEmailBookingOverlay(project, (made || []).map(r => r.id));
          return;
        }
        await render();
        overlay.querySelector('#sched-msg').innerHTML = `<div class="success-box">Booked ${rows.length} ${rows.length === 1 ? 'slot' : 'slots'}.</div>`;
      } catch (err) {
        msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
        bookBtn.disabled = false; bookBtn.textContent = 'Book';
      }
    });
  }
  await render();
}
