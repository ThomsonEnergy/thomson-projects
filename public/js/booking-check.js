// The check before anyone is booked (items 145, 204 and 205). Loaded by clearOfAway (js/supabase-client.js),
// which every screen that makes or moves a booking calls first.
//   checkBookings(bookings, { booked })  resolves to the bookings to save, or null on Cancel
// bookings: the schedule_assignments rows about to be saved, [{ id?, staff_id, assignment_date,
// start_time, end_time, block_type, project_id?, ... }]. booked: other jobs in the same time, only named
// in the same box, [{ name, date, start, end, label }]. Nothing in the way: the same bookings, nothing asked.
// What it asks about: grey "Not available" time, for any booking; and for a job or a visit, that person's
// time with no job (a meeting, maintenance, training, admin, TAFE). Grey time itself is never checked,
// and a failed read does not stop the booking.
// The main button fixes it: what is in the way at the start moves the booking's start, at the end its
// finish, for that person and day only. Someone away for all of it, in the middle of it, or for most of
// it (a TAFE day) can only be booked as typed.
// One check at a time: a second tap while the first is still reading or asking is let go (null).
// Writes nothing. Needs from supabase-client.js: supabaseClient, openModal, escapeHtml, SCHEDULE_AWAY,
// scheduleAwayLabel, scheduleAwayLower, scheduleAwayOverlaps, scheduleAwayReach, noJobLabel, projectRef,
// dayKeyLabel, loadJsOnce; js/time-list.js.

let checkingBookings = false;
async function checkBookings(bookings, more) {
  if (checkingBookings) return null;
  checkingBookings = true;
  try { return await runBookingCheck(bookings, more); } finally { checkingBookings = false; }
}

async function runBookingCheck(bookings, { booked = [] } = {}) {
  const hm = (t) => String(t || '').slice(0, 5);
  const onSite = (b) => !!b.project_id || ['job', 'site_visit', 'site_inspection'].includes(b.block_type);
  const want = bookings.filter((b) => b.staff_id && b.block_type !== SCHEDULE_AWAY);
  let there = [];
  if (want.length) {
    const kinds = want.some(onSite) ? [SCHEDULE_AWAY, 'meeting', 'maintenance', 'training', 'admin', 'office', 'tafe', 'quoting', 'other'] : [SCHEDULE_AWAY];
    const { data } = await supabaseClient.from('schedule_assignments').select('id, staff_id, assignment_date, start_time, end_time, block_type, note, profiles(full_name)')
      .is('project_id', null).in('block_type', kinds).in('staff_id', [...new Set(want.map((b) => b.staff_id))]).in('assignment_date', [...new Set(want.map((b) => b.assignment_date))]);
    there = data || []; // no signal: the booking itself will say so
  }
  const inTheWay = (g, b) => (g.block_type === SCHEDULE_AWAY ? scheduleAwayOverlaps(g, b)
    : onSite(b) && g.id !== b.id && g.staff_id === b.staff_id && g.assignment_date === b.assignment_date && hm(g.start_time) < hm(b.end_time) && hm(b.start_time) < hm(g.end_time));
  const asked = bookings.map((b) => ({ b, hits: b.block_type === SCHEDULE_AWAY ? [] : there.filter((g) => inTheWay(g, b)) }));
  return booked.length || asked.some((x) => x.hits.length) ? askAboutBookings(bookings, asked, booked) : bookings;
}

async function askAboutBookings(bookings, asked, booked) {
  await loadJsOnce('/js/time-list.js?v=2', () => typeof timeSpan === 'function');
  const hm = (t) => String(t || '').slice(0, 5);
  const mins = (t) => { const [h, m] = hm(t).split(':').map(Number); return h * 60 + m; };
  const isGrey = (g) => g.block_type === SCHEDULE_AWAY;
  const span = (a) => `${timeText(hm(a.start_time))} to ${timeText(hm(a.end_time))}`;
  const lower = (g) => (isGrey(g) ? scheduleAwayLower(g) : `${noJobLabel(g)}, ${timeSpan(g.start_time, g.end_time)}`);

  // What the booking becomes when it is fitted around what is in the way, or null when it cannot be
  function fitted(b, hits) {
    let start = hm(b.start_time), end = hm(b.end_time), left = hits, moved = true;
    // round again after each trim: one block can start where another ends, in any order
    while (left.length && moved) {
      moved = false;
      left = left.filter((g) => {
        const { from, to } = isGrey(g) ? scheduleAwayReach(g) : { from: hm(g.start_time), to: hm(g.end_time) };
        if (to <= start || from >= end) return false;
        if (from <= start && to < end) start = to;
        else if (from > start && to >= end) end = from;
        else return true;
        moved = true;
        return false;
      });
    }
    if (left.length || start >= end) return null;
    // a TAFE or training day leaves an hour either side of it: that is not the job fitted around a meeting
    if (!hits.every(isGrey) && (mins(end) - mins(start)) * 2 < mins(b.end_time) - mins(b.start_time)) return null;
    return { ...b, start_time: start, end_time: end };
  }

  const clashing = asked.filter((x) => x.hits.length);
  clashing.forEach((x) => {
    x.fit = fitted(x.b, x.hits);
    x.later = !!x.fit && x.fit.start_time !== hm(x.b.start_time);
    x.sooner = !!x.fit && x.fit.end_time !== hm(x.b.end_time);
  });
  const canFit = clashing.filter((x) => x.fit);
  const words = ({ fit, later, sooner }) => (later && sooner ? `Book ${span(fit)}` : later ? `Start at ${timeText(fit.start_time)}` : `Finish at ${timeText(fit.end_time)}`);
  const typedAlike = new Set(clashing.map((x) => span(x.b))).size === 1;
  const alike = canFit.length && canFit.length === clashing.length && typedAlike && new Set(canFit.map(words)).size === 1 ? canFit[0] : null;
  const fixText = !canFit.length ? '' : alike ? words(alike) : clashing.some((x) => x.hits.some(isGrey)) ? 'Fit around their hours' : 'Fit around these';
  const keepText = !canFit.length ? 'Book anyway' : !alike || alike.later === alike.sooner ? 'Keep as typed' : `Keep ${timeText(hm(alike.later ? alike.b.start_time : alike.b.end_time))}`;

  const nameOf = (x) => (x.hits[0].profiles && x.hits[0].profiles.full_name) || 'This person';
  const li = (text) => `<li style="margin:2px 0;">${text}</li>`;
  const list = (items) => `<ul style="margin:4px 0 0; padding-left:18px; max-height:34vh; overflow-y:auto;">${items.join('')}</ul>`;

  // Everyone it is about is in the same meeting: said once, "Dave and Sam have a meeting"
  const hits = clashing.flatMap((x) => x.hits);
  const same = hits.length && !isGrey(hits[0]) && clashing.every((x) => x.hits.length === 1)
    && new Set(hits.map((g) => [g.block_type, g.note, g.start_time, g.end_time, g.assignment_date].join('|'))).size === 1 ? hits[0] : null;
  async function sameHtml() {
    const names = [...new Set(clashing.map((x) => nameOf(x)))];
    const many = names.length > 1;
    const who = names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} others` : many ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    const has = { meeting: many ? 'have a meeting' : 'has a meeting', training: many ? 'have training' : 'has training', tafe: many ? 'are at TAFE' : 'is at TAFE' }[same.block_type]
      || `${many ? 'are' : 'is'} booked on ${timeCategoryLabel(same.block_type).toLowerCase()}`;
    const { b } = clashing[0];
    const project = b.projects || (b.project_id ? (await supabaseClient.from('projects').select('name, job_number, quote_number').eq('id', b.project_id).maybeSingle()).data : null);
    return `<h2 style="margin-top:0;">${escapeHtml(who)} ${has}</h2>
      <p style="margin:0 0 4px;"><strong>${escapeHtml(noJobLabel(same))}</strong>, ${escapeHtml(dayKeyLabel(same.assignment_date))}, ${escapeHtml(timeSpan(same.start_time, same.end_time))}</p>
      <p class="subtitle" style="margin:0;">You are booking ${escapeHtml(project ? projectRef(project) : 'a job')}${typedAlike ? `, ${escapeHtml(span(b))}` : ''}.</p>`;
  }
  const one = clashing.length === 1 ? clashing[0] : null;
  const awayHtml = !clashing.length ? '' : same ? await sameHtml() : one
    ? `<h2 style="margin-top:0;">${escapeHtml(nameOf(one))}, ${escapeHtml(dayKeyLabel(one.b.assignment_date))}</h2>
       ${one.hits.map((g) => `<p style="margin:0 0 4px; font-weight:600;">${escapeHtml(isGrey(g) ? scheduleAwayLabel(g) : lower(g))}</p>`).join('')}
       <p class="subtitle" style="margin:0;">This booking is ${escapeHtml(span(one.b))}.</p>`
    : `<h2 style="margin-top:0;">${hits.some(isGrey) ? 'Not available' : 'Already booked'} for some of this</h2>
       ${list(clashing.map((x) => li(`<strong>${escapeHtml(nameOf(x))}</strong>, ${escapeHtml(dayKeyLabel(x.b.assignment_date))}: ${escapeHtml(x.hits.map(lower).join('; '))}${canFit.length && !x.fit ? ' <span class="subtitle">(booked as typed)</span>' : ''}`)))}`;
  const bookedHtml = !booked.length ? '' : `<h2 style="margin:${clashing.length ? '14px' : '0'} 0 0;">Already on a job in this time</h2>
    ${list(booked.map((x) => li(`<strong>${escapeHtml(x.name)}</strong>, ${escapeHtml(dayKeyLabel(x.date))}: ${escapeHtml(timeText(hm(x.start)))} to ${escapeHtml(timeText(hm(x.end)))}${x.label ? `, ${escapeHtml(x.label)}` : ''}`)))}`;

  return new Promise((resolve) => {
    const overlay = openModal(`${awayHtml}${bookedHtml}
      <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:14px;">
        ${fixText ? `<button type="button" data-answer="fit" style="flex:1 0 100%; text-align:center;">${escapeHtml(fixText)}</button>` : ''}
        <button type="button" data-answer="keep" style="flex:1; text-align:center;"${fixText ? ' class="secondary"' : ''}>${escapeHtml(keepText)}</button>
        <button type="button" class="secondary" data-answer="" style="flex:1; text-align:center;">Cancel</button>
      </div>`, { maxWidth: 440, zIndex: 230 });
    const done = (answer) => {
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      resolve(answer === 'fit' ? asked.map((x) => x.fit || x.b) : answer === 'keep' ? bookings : null);
    };
    // the box on top takes Escape, not the panel behind it
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(''); } };
    document.addEventListener('keydown', onKey, true);
    overlay.querySelectorAll('[data-answer]').forEach((btn) => btn.addEventListener('click', () => done(btn.dataset.answer)));
    overlay.querySelector('[data-answer]').focus();
  });
}
