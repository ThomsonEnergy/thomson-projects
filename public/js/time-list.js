// Times as am and pm (Cooper, 24 Dec 2026: "use am and pm not 24hr time"). The browser's own time box
// follows each phone or laptop's setting and can show 16:00, so a time is picked from a list instead.
// Loaded by schedule.html, and when needed (loadJsOnce) by js/regular-hours.js, js/booking-check.js, js/schedule-meeting.js,
// js/offer-check.js and js/meeting-today.js.
//   timeText('14:30')  "2:30 pm"
//   timeSpan('07:00', '07:30')  "7:00 to 7:30 am", and "11:30 am to 1:00 pm" when it crosses noon
//   timeMins('07:30')  450, and minsTime(450)  '07:30'
//   timeOptionsHtml(selected, from, to)  <option>s every 15 minutes; a saved time that is not on a
//                                        quarter hour, or is outside from and to, is still in the list

function timeText(t) {
  const [h, m] = String(t || '').split(':').map(Number);
  return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

function timeSpan(from, to) {
  const a = timeText(from), b = timeText(to);
  return `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`;
}

function timeMins(t) { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + m; }
function minsTime(n) { return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; }

function timeOptionsHtml(selected, from, to) {
  const at = String(selected || '').slice(0, 5);
  const times = at ? [at] : [];
  for (let n = timeMins(from); n <= timeMins(to); n += 15) {
    const t = minsTime(n);
    if (t !== at) times.push(t);
  }
  return times.sort().map((t) => `<option value="${t}"${t === at ? ' selected' : ''}>${timeText(t)}</option>`).join('');
}
