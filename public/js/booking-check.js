// The check before anyone is booked (items 145 and 204). Loaded by clearOfAway (js/supabase-client.js),
// which every screen that makes or moves a booking calls first.
//   checkBookings(bookings, { booked })  resolves to the bookings to save, or null on Cancel
// bookings: the schedule_assignments rows about to be saved, [{ id?, staff_id, assignment_date,
// start_time, end_time, block_type, ... }]. booked: other bookings in the same time, only named in the
// same box, [{ name, date, start, end, label }]. Nothing in the way: the same bookings, nothing asked.
// Grey time itself is never checked, and a failed read does not stop the booking.
// The main button fixes it: a late start moves the booking's start, an early finish its finish, for that
// person only. Someone away for all of it, or in the middle of it, can only be booked as typed.
// One check at a time: a second tap while the first is still reading or asking is let go (null).
// Writes nothing. Needs from supabase-client.js: openModal, escapeHtml, SCHEDULE_AWAY,
// scheduleAwayOn, scheduleAwayLabel, scheduleAwayLower, scheduleAwayOverlaps, scheduleAwayReach,
// dayKeyLabel, loadJsOnce; js/time-list.js.

let checkingBookings = false;
async function checkBookings(bookings, more) {
  if (checkingBookings) return null;
  checkingBookings = true;
  try { return await runBookingCheck(bookings, more); } finally { checkingBookings = false; }
}

async function runBookingCheck(bookings, { booked = [] } = {}) {
  const want = bookings.filter((b) => b.staff_id && b.block_type !== SCHEDULE_AWAY);
  let grey = [];
  if (want.length) {
    try { grey = await scheduleAwayOn(want.map((b) => b.staff_id), want.map((b) => b.assignment_date)); } catch (err) { /* no signal: the booking itself will say so */ }
  }
  const asked = bookings.map((b) => ({ b, hits: b.block_type === SCHEDULE_AWAY ? [] : grey.filter((g) => scheduleAwayOverlaps(g, b)) }));
  return booked.length || asked.some((x) => x.hits.length) ? askAboutBookings(bookings, asked, booked) : bookings;
}

async function askAboutBookings(bookings, asked, booked) {
  await loadJsOnce('/js/time-list.js?v=1', () => typeof timeOptionsHtml === 'function');
  const hm = (t) => String(t || '').slice(0, 5);
  const span = (a) => `${timeText(hm(a.start_time))} to ${timeText(hm(a.end_time))}`;

  // What the booking becomes when it is fitted around the grey time, or null when nothing is left
  function fitted(b, hits) {
    let start = hm(b.start_time), end = hm(b.end_time), left = hits, moved = true;
    // round again after each trim: one grey block can start where another ends, in any order
    while (left.length && moved) {
      moved = false;
      left = left.filter((g) => {
        const { from, to } = scheduleAwayReach(g);
        if (to <= start || from >= end) return false;
        if (from <= start && to < end) start = to;
        else if (from > start && to >= end) end = from;
        else return true;
        moved = true;
        return false;
      });
    }
    return !left.length && start < end ? { ...b, start_time: start, end_time: end } : null;
  }

  const clashing = asked.filter((x) => x.hits.length);
  clashing.forEach((x) => {
    x.fit = fitted(x.b, x.hits);
    x.later = !!x.fit && x.fit.start_time !== hm(x.b.start_time);
    x.sooner = !!x.fit && x.fit.end_time !== hm(x.b.end_time);
  });
  const canFit = clashing.filter((x) => x.fit);
  const words = ({ fit, later, sooner }) => (later && sooner ? `Book ${span(fit)}` : later ? `Start at ${timeText(fit.start_time)}` : `Finish at ${timeText(fit.end_time)}`);
  const one = clashing.length === 1 ? clashing[0] : null;
  const same = canFit.length && canFit.length === clashing.length && new Set(canFit.map(words)).size === 1;
  const fixText = !canFit.length ? '' : same ? words(canFit[0]) : 'Fit around their hours';
  const keepText = !canFit.length ? 'Book anyway' : !one || one.later === one.sooner ? 'Keep as typed' : one.later ? `Keep ${timeText(hm(one.b.start_time))}` : `Keep ${timeText(hm(one.b.end_time))}`;

  const nameOf = (x) => (x.hits[0].profiles && x.hits[0].profiles.full_name) || 'This person';
  const li = (text) => `<li style="margin:2px 0;">${text}</li>`;
  const list = (items) => `<ul style="margin:4px 0 0; padding-left:18px; max-height:34vh; overflow-y:auto;">${items.join('')}</ul>`;
  const awayHtml = !clashing.length ? '' : one
    ? `<h2 style="margin-top:0;">${escapeHtml(nameOf(one))}, ${escapeHtml(dayKeyLabel(one.b.assignment_date))}</h2>
       ${one.hits.map((g) => `<p style="margin:0 0 4px; font-weight:600;">${escapeHtml(scheduleAwayLabel(g))}</p>`).join('')}
       <p class="subtitle" style="margin:0;">This booking is ${escapeHtml(span(one.b))}.</p>`
    : `<h2 style="margin-top:0;">Not available for some of this</h2>
       ${list(clashing.map((x) => li(`<strong>${escapeHtml(nameOf(x))}</strong>, ${escapeHtml(dayKeyLabel(x.b.assignment_date))}: ${escapeHtml(x.hits.map(scheduleAwayLower).join(', '))}${canFit.length && !x.fit ? ' <span class="subtitle">(booked as typed)</span>' : ''}`)))}`;
  const bookedHtml = !booked.length ? '' : `<h2 style="margin:${clashing.length ? '14px' : '0'} 0 0;">Already booked in this time</h2>
    ${list(booked.map((x) => li(`<strong>${escapeHtml(x.name)}</strong>, ${escapeHtml(dayKeyLabel(x.date))}: ${escapeHtml(timeText(hm(x.start)))} to ${escapeHtml(timeText(hm(x.end)))}${x.label ? `, ${escapeHtml(x.label)}` : ''}`)))}`;

  return new Promise((resolve) => {
    const overlay = openModal(`${awayHtml}${bookedHtml}
      <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:14px;">
        ${fixText ? `<button type="button" data-answer="fit">${escapeHtml(fixText)}</button>` : ''}
        <button type="button" data-answer="keep"${fixText ? ' class="secondary"' : ''}>${escapeHtml(keepText)}</button>
        <button type="button" class="secondary" data-answer="">Cancel</button>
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
