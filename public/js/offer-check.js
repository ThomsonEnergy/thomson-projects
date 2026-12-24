// Which dates offered to a client are taken (spec A34 and A37). Loaded by js/job-schedule.js when someone
// offers dates. The same rule as time_offer_start in the database, which has the last word when the client
// picks: someone chosen is already booked, on approved leave, or not available on one of the days.
//   offerDatesTaken(offer, spans, excludeIds)  resolves to one entry per span: why it is taken, or null
// offer: { staffIds, start, end }. spans: the days of each date offered, [['2027-01-04', '2027-01-05'], ...].
// excludeIds: a Set of booking ids about to go. Writes nothing. Needs from supabase-client.js:
// supabaseClient, SCHEDULE_AWAY, scheduleAwayOverlaps, scheduleAwayLower, isNoJobTime, noJobLabel,
// dayKeyLabel, loadJsOnce; js/time-list.js.

async function offerDatesTaken(offer, spans, excludeIds) {
  const all = spans.flat().sort();
  if (!all.length) return spans.map(() => null);
  const from = all[0], to = all[all.length - 1];
  const [{ data: bookings }, { data: leave }] = await Promise.all([
    supabaseClient.from('schedule_assignments').select('id, staff_id, project_id, assignment_date, start_time, end_time, block_type, note, profiles(full_name), projects(name, job_number)').in('staff_id', offer.staffIds).gte('assignment_date', from).lte('assignment_date', to),
    supabaseClient.from('leave_requests').select('staff_id, start_date, end_date, profiles!leave_requests_staff_id_fkey(full_name)').in('staff_id', offer.staffIds).eq('status', 'approved').lte('start_date', to).gte('end_date', from),
    loadJsOnce('/js/time-list.js?v=2', () => typeof timeSpan === 'function'),
  ]);
  const there = (bookings || []).filter((b) => !(excludeIds && excludeIds.has(b.id)));
  const who = (x) => (x.profiles && x.profiles.full_name) || 'Someone';
  return spans.map((days) => {
    const startOn = (b) => (b.assignment_date === days[0] ? timeMins(offer.start)
      : startAfterMeetings(there.filter((x) => x.staff_id === b.staff_id && x.assignment_date === b.assignment_date), offer));
    const hit = there.find((b) => days.includes(b.assignment_date) && (b.block_type === SCHEDULE_AWAY
      ? scheduleAwayOverlaps(b, { staff_id: b.staff_id, assignment_date: b.assignment_date, start_time: minsTime(startOn(b)), end_time: offer.end })
      : timeMins(b.start_time) < timeMins(offer.end) && startOn(b) < timeMins(b.end_time)));
    if (hit && hit.block_type === SCHEDULE_AWAY) return `${who(hit)}: ${scheduleAwayLower({ ...hit, note: null })} on ${dayKeyLabel(hit.assignment_date)}`;
    if (hit) {
      const what = hit.projects ? [hit.projects.job_number && `J${hit.projects.job_number}`, hit.projects.name].filter(Boolean).join(' ') : isNoJobTime(hit) ? noJobLabel(hit) : '';
      return `${who(hit)} is booked ${timeSpan(hit.start_time, hit.end_time)} on ${dayKeyLabel(hit.assignment_date)}${what ? ` (${what})` : ''}`;
    }
    const off = (leave || []).find((l) => days.some((d) => l.start_date <= d && l.end_date >= d));
    return off ? `${who(off)} is on leave ${dayKeyLabel(off.start_date)}${off.end_date !== off.start_date ? ` to ${dayKeyLabel(off.end_date)}` : ''}` : null;
  });
}

// A meeting, or other time with no job, that someone starts a later day in: the job starts after it that
// day, by two hours at most. In minutes.
function startAfterMeetings(bookings, { start, end }) {
  const first = timeMins(start);
  let from = first, next;
  do {
    next = bookings.find((b) => isNoJobTime(b) && !['tafe', SCHEDULE_AWAY].includes(b.block_type) && timeMins(b.start_time) <= from && timeMins(b.end_time) > from);
    if (next) from = timeMins(next.end_time);
  } while (next);
  return from > first + 120 || from >= timeMins(end) ? first : from;
}
