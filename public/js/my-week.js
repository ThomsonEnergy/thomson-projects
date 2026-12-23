// "Your timesheet this week" on Timesheets (backlog item 199, spec A01): a person's own pay week, one
// block a day, with the week's hours at the top. A day that is over, had a job booking on the Schedule
// and has no time in goes amber with + Add, which opens the day editor filled in from the booking (job
// and start time, the finish left for the person). Every day opens the editor with a tap.
//   MyWeek.load({ el, userId, weekStart, openDay })   draws the 7 days from weekStart (a Friday) into el.
//     openDay(dateStr, fills) opens the editor: fills is null, or one block per job booked that day.
// Hours are the same sum as Team timesheets: start to finish of every closed shift, the unpaid break off.
// Who calls it: timesheets.html, whose own helpers it uses (paidMs, fmtDuration, fmtTime, fmtLogDay, shortRef,
// addDays, localDateStr, breakInfoFor, breakNoteHtml), with supabase-client.js, js/clock-activity.js and
// js/leave-hours.js. Reads time_entries, leave_requests, schedule_assignments, public_holidays,
// cost_centres. Writes nothing. The look is in timesheets.html (.mw-).
const MyWeek = {
  _draw: 0,

  async load({ el, userId, weekStart, openDay }) {
    const draw = ++MyWeek._draw;
    const days = Array.from({ length: 7 }, (_, i) => localDateStr(addDays(weekStart, i)));
    // a redraw of the week already on screen (after a save) changes in place, without the shimmer
    const sameWeek = el.dataset.week === days[0];
    if (!sameWeek) { el.classList.remove('te-reveal'); el.innerHTML = '<div class="te-shimmer"></div>'.repeat(7); }

    const [time, leave, booked, holidays] = await Promise.all([
      supabaseClient.from('time_entries')
        .select('id, project_id, cost_centre_id, selected_cost_centre_ids, time_category, activity, clock_in, clock_out, break_taken, break_start, break_minutes, break_skip_reason, sm8_activity_uuid, projects(name, job_number, quote_number)')
        .eq('staff_id', userId)
        .gte('clock_in', sydneyMidnightUtc(days[0]).toISOString())
        .lt('clock_in', sydneyMidnightUtc(localDateStr(addDays(weekStart, 7))).toISOString())
        .order('clock_in'),
      supabaseClient.from('leave_requests').select('start_date, end_date, leave_type, hours')
        .eq('staff_id', userId).eq('status', 'approved').lte('start_date', days[6]).gte('end_date', days[0]),
      supabaseClient.from('schedule_assignments')
        .select('project_id, block_type, assignment_date, start_time, end_time, projects(name, job_number, quote_number)')
        .eq('staff_id', userId).gte('assignment_date', days[0]).lte('assignment_date', days[6]).order('start_time'),
      supabaseClient.from('public_holidays').select('holiday_date').gte('holiday_date', days[0]).lte('holiday_date', days[6]),
    ]);
    if (draw !== MyWeek._draw) return; // another week was picked while this one was coming
    if (time.error) { el.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(time.error))}</div>`; return; }

    const stageIds = [...new Set(time.data.flatMap((e) => [e.cost_centre_id, ...(e.selected_cost_centre_ids || [])]).filter(Boolean))];
    const { data: stages } = stageIds.length ? await supabaseClient.from('cost_centres').select('id, name').in('id', stageIds) : { data: [] };
    if (draw !== MyWeek._draw) return;
    const stageName = Object.fromEntries((stages || []).map((c) => [c.id, c.name]));

    // without the leave, the bookings or the holidays a day off could look missed, so nothing is called missed
    const canTell = !leave.error && !booked.error && !holidays.error;
    const today = sydneyDateKey(new Date());
    const week = days.map((date) => {
      const all = time.data.filter((e) => sydneyDateKey(new Date(e.clock_in)) === date);
      const entries = all.filter((e) => !e.sm8_activity_uuid); // ServiceM8 imports show on the job only, already paid
      const away = (leave.data || []).filter((l) => date >= l.start_date && date <= l.end_date);
      const bookings = (booked.data || []).filter((b) => b.assignment_date === date);
      // a job booked inside "Not available" time was not worked; "Not in till 9am" before a 9 am start changes nothing
      const greyOver = (b) => bookings.some((g) => g.block_type === SCHEDULE_AWAY
        && ((g.start_time <= '07:00:00' && g.end_time >= '15:30:00') || (g.start_time <= b.start_time && g.end_time >= b.end_time)));
      const jobs = bookings.filter((b) => b.block_type === 'job' && b.project_id && !greyOver(b));
      const missed = canTell && date < today && jobs.length > 0 && !all.length
        && !away.some((l) => !LeaveHours.isPartDay(l))
        && !(holidays.data || []).some((h) => h.holiday_date === date);
      const ms = entries.reduce((sum, e) => sum + paidMs(e), 0);
      return { date, entries, leave: away[0], bookings: bookings.filter((b) => b.block_type !== SCHEDULE_AWAY), jobs, missed, ms, isToday: date === today, toCome: date >= today };
    });

    const missed = week.filter((d) => d.missed).length;
    const total = `<div class="mw-total"><span><strong>${fmtDuration(week.reduce((sum, d) => sum + d.ms, 0))}</strong> <span class="subtitle">${days[6] >= today ? 'so far' : 'for the week'}</span></span>
      ${missed ? `<span class="badge amber">${missed} ${missed === 1 ? 'day' : 'days'} to fix</span>` : ''}</div>`;
    el.innerHTML = total + week.map((d) => MyWeek._dayHtml(d, stageName)).join('');
    el.dataset.week = days[0];
    el.classList.toggle('still', sameWeek);
    el.classList.add('te-reveal');
    el.querySelectorAll('.my-week-day').forEach((row, i) => row.addEventListener('click', () => openDay(week[i].date, week[i].missed ? MyWeek._fills(week[i]) : null)));
  },

  // What + Add fills in: a block per job, from its booked start. The booked finish is only shown. The same
  // job booked twice in a row is one block; with another job in between it is two.
  _fills(day) {
    return day.jobs.reduce((fills, b) => {
      const end = b.end_time.slice(0, 5), last = fills[fills.length - 1];
      if (last && last.project_id === b.project_id) { if (end > last.booked_until) last.booked_until = end; }
      else fills.push({ project_id: b.project_id, project_label: projectRef(b.projects), start_time: b.start_time.slice(0, 5), booked_until: end });
      return fills;
    }, []);
  },

  _dayHtml(d, stageName) {
    const head = `${fmtLogDay(d.date)}${d.isToday ? ', today' : ''}`;
    const row = (cls, html) => `<div class="my-week-day ${cls}" data-date="${d.date}" title="Click to edit this day's timesheet">${html}</div>`;
    const clock = (t) => fmtTime(`${d.date}T${t}`);
    const job = (b) => escapeHtml(b.projects ? shortRef(projectRef(b.projects)) : timeCategoryLabel(b.block_type));
    const leave = d.leave ? `${LeaveHours.isPartDay(d.leave) ? `${LeaveHours.label(d.leave)} ` : 'On '}${escapeHtml(d.leave.leave_type)} leave` : '';

    if (d.missed) {
      return row('mw-missed', `<div class="mw-main"><div class="mw-head"><strong>${head}</strong><strong class="mw-none">No time yet</strong></div>
        <div class="mw-line">Booked on ${d.jobs.map((b) => `<b>${job(b)}</b>, ${clock(b.start_time)} to ${clock(b.end_time)}`).join(' and ')}</div>
        ${leave ? `<div class="mw-line">${leave}</div>` : ''}</div>
        <button type="button">+ Add</button>`);
    }
    if (!d.entries.length) {
      const said = leave || (d.toCome && d.bookings.length ? `Booked ${d.bookings.map((b) => `${job(b)}, ${clock(b.start_time)}`).join(' and ')}` : 'No entry');
      return row('mw-quiet', `<span>${head}</span><span class="mw-said">${said}</span>`);
    }

    const open = d.entries.some((e) => !e.clock_out);
    const lines = d.entries.map((e) => {
      const ids = e.selected_cost_centre_ids || [];
      const stage = !e.project_id ? ''
        : ids.length > 1 ? `, split: ${ids.map((id) => escapeHtml(stageName[id] || '?')).join(', ')}`
          : e.cost_centre_id ? `, ${escapeHtml(stageName[e.cost_centre_id] || 'Stage selected')}`
            : e.clock_out ? ', <span class="mw-red">No stage selected</span>' : '';
      const label = e.projects ? projectRef(e.projects) : 'General / Office';
      const times = e.clock_out ? `${fmtTime(e.clock_in)} to ${fmtTime(e.clock_out)}` : `since ${fmtTime(e.clock_in)}`;
      const length = d.entries.length > 1 && e.clock_out ? `<span class="mw-length">${fmtDuration(new Date(e.clock_out) - new Date(e.clock_in))}</span>` : '';
      return `<div class="mw-line week-entry-row"><span title="${escapeHtml(label)}"><b>${escapeHtml(shortRef(label))}</b> ${times}${stage} ${shiftActivityTagHtml(e)}</span>${length}</div>`;
    }).join('');
    const breakNote = breakNoteHtml(breakInfoFor(d.entries));
    return row('', `<div class="mw-main"><div class="mw-head"><strong>${head}</strong><strong>${!open ? fmtDuration(d.ms) : d.ms ? `${fmtDuration(d.ms)}, clocked in` : 'Clocked in'}</strong></div>
      ${lines}${breakNote ? `<div class="mw-line">${breakNote}</div>` : ''}${LeaveHours.isPartDay(d.leave) ? `<div class="mw-line">${leave}</div>` : ''}</div>`);
  },
};
