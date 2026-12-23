// Times as am and pm (Cooper, 24 Dec 2026: "use am and pm not 24hr time"). The browser's own time box
// follows each phone or laptop's setting and can show 16:00, so a time is picked from a list instead.
// Loaded when needed (loadJsOnce) by js/regular-hours.js, js/booking-check.js, js/schedule-meeting.js and
// js/meeting-today.js.
//   timeText('14:30')  "2:30 pm"
//   timeSpan('07:00', '07:30')  "7:00 to 7:30 am", and "11:30 am to 1:00 pm" when it crosses noon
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

function timeOptionsHtml(selected, from, to) {
  const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const at = String(selected || '').slice(0, 5);
  const times = at ? [at] : [];
  for (let n = mins(from); n <= mins(to); n += 15) {
    const t = `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    if (t !== at) times.push(t);
  }
  return times.sort().map((t) => `<option value="${t}"${t === at ? ' selected' : ''}>${timeText(t)}</option>`).join('');
}
