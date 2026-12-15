// Reads the yearly timetable TAFE sends for one apprentice (backlog item 122) into a list of TAFE days.
// Called by read-tafe-sheet.js. Plain in, plain out: takes the file's bytes, touches no tables.
//
// The sheet is one tab: a row of MONDAY to FRIDAY, each day two columns (AM and PM, joined into one
// cell for a whole day), the class times under the day names, then one row per week with the Monday's
// date in the first column. A cell with a unit code (CD0007, EL0021) is a TAFE day. A cell joined
// across several days is a block: every day under it. TERM BREAK, NO TAFE and public holidays are not
// TAFE days, and a unit marked ABSENT was missed. Anything else is handed back as "check this one":
// nothing is guessed.

const XLSX = require('xlsx');
const { addDays } = require('../../../public/js/plan-calc.js');

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
const UNIT = /[A-Z]{2,}\d{4}\b/;
// words that mean "no class": term breaks and public holidays (Australia Day, Good Friday, the Show)
const NOT_TAFE = /\b(break|no tafe|holiday|day|friday|easter|show|birthday|christmas|closed)\b/i;
const DEFAULT_TIMES = { am: ['08:00', '12:00'], pm: ['12:30', '15:45'] };

const text = (cell) => (cell && cell.v != null ? String(cell.w != null && cell.t !== 's' ? cell.w : cell.v).trim() : '');
// a spreadsheet's day number to a date: day 1 is 31 Dec 1899
const serialToYmd = (n) => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10);
const isDateSerial = (n) => typeof n === 'number' && n > 40000 && n < 62000; // 2009 to 2069
// a time of day cell (a fraction of a day) or typed text like 8:00 or 3.45pm
function timeOf(cell) {
  if (!cell || cell.v == null) return null;
  if (typeof cell.v === 'number' && cell.v > 0 && cell.v < 1) {
    const mins = Math.round(cell.v * 1440);
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }
  const m = /^(\d{1,2})[:.](\d{2})\s*(am|pm)?$/i.exec(String(cell.v).trim());
  if (!m) return null;
  let h = Number(m[1]);
  if (m[3] && m[3].toLowerCase() === 'pm' && h < 12) h += 12;
  return h < 24 && Number(m[2]) < 60 ? `${String(h).padStart(2, '0')}:${m[2]}` : null;
}
// what goes on the Schedule beside TAFE: the cell's words without the class group line
const unitLabel = (s) => s.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^group\b/i.test(l)).join(' ').replace(/\s+/g, ' ').slice(0, 120);

// buffer: the .xls or .xlsx file. Returns
//   { student, days: [{ date, start, end, unit }], left: [{ date, text }], unread: [{ date or null, text }] }
// days: one per date, in date order. left: cells that are not TAFE days (breaks, holidays, absent).
// unread: cells the reader could not place, for a person to check. Throws when it is not a TAFE timetable.
function readTafeSheet(buffer) {
  let wb;
  try { wb = XLSX.read(buffer, { type: 'buffer' }); } catch (e) { throw new Error('That file could not be opened. Upload the spreadsheet TAFE sent (.xlsx or .xls).'); }
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws || !ws['!ref']) throw new Error('That spreadsheet is empty.');
  const range = XLSX.utils.decode_range(ws['!ref']);
  const at = (r, c) => ws[XLSX.utils.encode_cell({ r, c })];
  const merges = ws['!merges'] || [];
  const mergeAt = (r, c) => merges.find((m) => m.s.r <= r && m.e.r >= r && m.s.c <= c && m.e.c >= c);

  // the row with the day names, and each day's two columns
  let headRow = -1;
  const cols = []; // { day: 0..4, am, pm }
  for (let r = range.s.r; r <= Math.min(range.e.r, 40) && headRow < 0; r += 1) {
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const i = DAYS.indexOf(text(at(r, c)).toUpperCase());
      if (i >= 0) { headRow = r; cols.push({ day: i, am: c }); }
    }
  }
  if (headRow < 0 || !cols.some((c) => c.day === 0)) throw new Error('This does not look like a TAFE timetable: there is no row of MONDAY to FRIDAY.');
  cols.sort((a, b) => a.am - b.am);
  cols.forEach((col, i) => { const next = cols[i + 1] ? cols[i + 1].am : col.am + 2; col.pm = next - col.am >= 2 ? col.am + 1 : null; });
  const dateCol = Math.max(range.s.c, cols[0].am - 1);

  // the student number: the digits in the cell that says "Student", or in the cell beside or under it
  // (never a phone number from somewhere else on the sheet)
  let student = null;
  const digits = (cell) => { const m = /^\D*(\d{6,12})\D*$/.exec(text(cell).replace(/\s/g, '')); return m ? m[1] : null; };
  for (let r = range.s.r; r <= Math.min(range.e.r, headRow + 6) && !student; r += 1) {
    for (let c = range.s.c; c <= range.e.c && !student; c += 1) {
      const label = text(at(r, c));
      if (!/student/i.test(label)) continue;
      const own = /student\D*(\d{6,12})\b/i.exec(label.replace(/[ \t]/g, ''));
      student = (own && own[1]) || digits(at(r, c + 1)) || digits(at(r + 1, c));
    }
  }

  // class times: the first two times under each column are its start and finish
  const firstWeek = (() => { for (let r = headRow + 1; r <= range.e.r; r += 1) if (isDateSerial(at(r, dateCol) && at(r, dateCol).v)) return r; return -1; })();
  if (firstWeek < 0) throw new Error('This does not look like a TAFE timetable: no week dates were found under the day names.');
  const timesFor = (c, fallback) => {
    const found = [];
    for (let r = headRow + 1; r < firstWeek; r += 1) { const t = timeOf(at(r, c)); if (t) found.push(t); }
    return found.length >= 2 && found[0] < found[1] ? [found[0], found[1]] : fallback;
  };
  for (const col of cols) {
    col.amTimes = timesFor(col.am, DEFAULT_TIMES.am);
    col.pmTimes = col.pm == null ? null : timesFor(col.pm, DEFAULT_TIMES.pm);
  }

  const byDate = new Map(); // date -> { am: unit, pm: unit, start, end }
  const left = [];
  const unread = [];
  const put = (date, half, col, label) => {
    const d = byDate.get(date) || { units: [] };
    const [start, end] = half === 'pm' ? col.pmTimes || DEFAULT_TIMES.pm : col.amTimes;
    const whole = half === 'all' && col.pmTimes ? [col.amTimes[0], col.pmTimes[1]] : [start, end];
    d.start = d.start && d.start < whole[0] ? d.start : whole[0];
    d.end = d.end && d.end > whole[1] ? d.end : whole[1];
    if (label && !d.units.includes(label)) d.units.push(label);
    byDate.set(date, d);
  };

  let monday = null;
  for (let r = firstWeek; r <= range.e.r; r += 1) {
    const dc = at(r, dateCol);
    if (dc && isDateSerial(dc.v)) monday = serialToYmd(dc.v);
    else if (dc && dc.f && monday) monday = addDays(monday, 7); // a date worked out from the row above with no saved value
    else {
      // a row with no week date (a key of unit names, notes): never given a date. One that names a
      // unit is handed back for a person to check.
      for (const col of cols) for (const c of [col.am, col.pm]) { const words = c == null ? '' : text(at(r, c)); if (UNIT.test(words.toUpperCase())) unread.push({ date: null, text: `A row with no week date: ${unitLabel(words)}` }); }
      continue;
    }
    if (new Date(`${monday}T00:00:00Z`).getUTCDay() !== 1) { unread.push({ date: monday, text: 'This week does not start on a Monday' }); continue; }
    for (const col of cols) {
      for (const half of ['am', 'pm']) {
        const c = half === 'am' ? col.am : col.pm;
        if (c == null) continue;
        const m = mergeAt(r, c);
        if (m && m.s.c !== c) continue; // the cell's words sit in the join's first column
        // a cell joined down over two or more weeks (a block release) says the same for each of them
        const words = text(m ? at(m.s.r, m.s.c) : at(r, c));
        if (!words) continue;
        // every day this cell covers (a join across the week is a block or a break)
        const covered = cols.filter((o) => o === col || (m && o.am >= m.s.c && o.am <= m.e.c));
        const wholeDay = half === 'am' && m && col.pm != null && m.e.c >= col.pm;
        // a unit code is a TAFE day; ABSENT, a break or a holiday is left out; anything else is checked by a person
        const label = unitLabel(words);
        const absent = /absent/i.test(words);
        const kind = UNIT.test(words.toUpperCase()) && !absent ? 'tafe' : absent || NOT_TAFE.test(words) ? 'left' : 'unread';
        for (const o of covered) {
          const date = addDays(monday, o.day);
          if (kind === 'tafe') put(date, o === col ? (wholeDay ? 'all' : half) : 'all', o, label);
          else (kind === 'left' ? left : unread).push({ date, text: label });
        }
      }
    }
  }
  const days = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, d]) => ({ date, start: d.start, end: d.end, unit: d.units.join(', ').slice(0, 120) }));
  if (!days.length && !unread.length) throw new Error('No TAFE days were found in that sheet.');
  const byDay = (a, b) => String(a.date || '9').localeCompare(String(b.date || '9'));
  return { student, days, left: left.sort(byDay), unread: unread.sort(byDay) };
}

module.exports = { readTafeSheet };
