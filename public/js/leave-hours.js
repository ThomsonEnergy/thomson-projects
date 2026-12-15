// Leave by the hour (item 118): the rules for a part day of leave, in one place.
// A leave request with `hours` set is part of one weekday; hours worked plus leave is never more
// than a full day (8 hours), so leave cannot push a day into overtime.
// Counting a leave request (item 143): staff put in the whole time away, weekends and public
// holidays included; only weekdays that are not public holidays come off their leave, at 7.6
// hours a day. Someone who is not paid public holidays (part time, casual: only full-timers
// are) has them counted as leave days like any other weekday (owner, 15 Dec 2026: "if they
// wanted to be paid for that public holiday, it would be annual leave"). A part-timer with no
// fixed days can lower the days (leave_requests.work_days). breakdown() is the one place that
// count is made; forPerson() says whose leave it is.
// Used by timesheets.html, schedule.html, my-day.html and js/leave-form.js (window.LeaveHours)
// and by netlify/functions/push-timesheets-to-xero.js (module.exports). Plain script plus the
// module.exports guard at the bottom: no DOM access, no database.
const LeaveHours = {
  // A full weekday of ordinary hours (the same 8 as dayBands in compute-labour-cost.js).
  FULL_DAY: 8,
  // Hours in one day of leave, and in a public holiday not worked: the contracts' 38 ordinary
  // hours a week (40 including 2 additional hours), the same 7.6 Xero uses.
  DAY_HOURS: 7.6,
  // Only full-timers are paid a public holiday they do not work (the same test as the push).
  paidPublicHolidays(employmentType) { return employmentType === 'full_time'; },
  // A leave request with whose it is: for someone not paid public holidays, a weekday public
  // holiday is a day of leave. Every count of a real request goes through this.
  forPerson(l, employmentType) { return { ...l, holidays_are_leave: !LeaveHours.paidPublicHolidays(employmentType) }; },
  // People whose days are not fixed, so they can say how many days they would have worked.
  noFixedDays(employmentType) { return employmentType === 'part_time' || employmentType === 'casual'; },

  addDay(ymd) {
    const d = new Date(`${ymd}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  },

  // What a request comes to. `l` is { start_date, end_date, hours, work_days } (from forPerson
  // when it is a real request); `holidays` is { 'YYYY-MM-DD': name } (or a Set of dates).
  // Returns the calendar days away, the weekdays that could be leave (workDates), the days and
  // hours of leave, the weekday public holidays inside it (counted as leave or not:
  // holidaysAreLeave) and the weekend days. Between two dates only (`from`, `to`) when given.
  breakdown(l, holidays, from, to) {
    const nameOf = (d) => (holidays instanceof Set ? (holidays.has(d) ? 'Public holiday' : null) : ((holidays || {})[d] || null));
    const out = { daysAway: 0, workDates: [], publicHolidays: [], holidaysAreLeave: !!(l && l.holidays_are_leave), weekendDays: 0, leaveDays: 0, leaveHours: 0 };
    if (!l || !l.start_date || !l.end_date || l.end_date < l.start_date) return out;
    for (let d = l.start_date, n = 0; d <= l.end_date && n < 400; d = LeaveHours.addDay(d), n++) {
      if ((from && d < from) || (to && d > to)) continue;
      out.daysAway++;
      if (!LeaveHours.isWeekday(d)) out.weekendDays++;
      else {
        if (nameOf(d)) out.publicHolidays.push({ date: d, name: nameOf(d) });
        if (!nameOf(d) || out.holidaysAreLeave) out.workDates.push(d);
      }
    }
    if (LeaveHours.isPartDay(l)) {
      out.leaveHours = out.workDates.length ? LeaveHours.round2(l.hours) : 0;
      out.leaveDays = LeaveHours.round2(out.leaveHours / LeaveHours.DAY_HOURS);
      return out;
    }
    out.leaveDays = out.workDates.length;
    if (l.work_days != null && !from && !to) out.leaveDays = Math.max(0, Math.min(Number(l.work_days) || 0, out.workDates.length));
    out.leaveHours = LeaveHours.round2(out.leaveDays * LeaveHours.DAY_HOURS);
    return out;
  },

  // The hours a request should come to in each pay period Xero split it into. `periods` is
  // [{ start, end }] in order. Whole days at 7.6h on the working days in each period; a
  // part-timer's stated days fill the periods in date order until they run out.
  hoursByPeriod(l, holidays, periods) {
    let left = LeaveHours.breakdown(l, holidays).leaveDays;
    return periods.map((p) => {
      const days = Math.min(left, LeaveHours.breakdown({ start_date: l.start_date, end_date: l.end_date, holidays_are_leave: l.holidays_are_leave }, holidays, p.start, p.end).workDates.length);
      left = LeaveHours.round2(left - days);
      return LeaveHours.round2(days * LeaveHours.DAY_HOURS);
    });
  },

  // "9 days, 68.4h + 3 public holidays" for a list ("12 days, 91.2h, including 3 public holidays"
  // for someone whose public holidays are leave).
  shortLabel(b) {
    const n = b.leaveDays;
    const ph = b.publicHolidays.length;
    const days = `${n} day${n === 1 ? '' : 's'}, ${b.leaveHours}h`;
    if (!ph) return days;
    return b.holidaysAreLeave ? `${days}, including ${ph} public holiday${ph === 1 ? '' : 's'}` : `${days} + ${ph} public holiday${ph === 1 ? '' : 's'}`;
  },

  isPartDay(l) { return !!l && l.hours != null; },

  round2(n) { return Math.round(Number(n) * 100) / 100; },

  // Hours of leave that can be paid on a day with `worked` hours clocked: what was asked, cut
  // back so worked plus leave stops at a full day.
  topUp(asked, worked) {
    const room = LeaveHours.FULL_DAY - (Number(worked) || 0);
    return LeaveHours.round2(Math.max(0, Math.min(Number(asked) || 0, room)));
  },

  isWeekday(ymd) {
    const dow = new Date(`${ymd}T12:00:00Z`).getUTCDay();
    return dow >= 1 && dow <= 5;
  },

  // Why these hours cannot be asked for, or '' when they can. `hours` is the typed text
  // (blank = the whole day, always fine here); `worked` is the hours already clocked that day.
  problem({ start, end, hours, worked, isHoliday }) {
    if (hours == null || String(hours).trim() === '') return '';
    const h = Number(hours);
    if (!Number.isFinite(h) || h <= 0) return 'Hours must be more than 0, or leave it blank for the whole day.';
    if (start !== end) return 'Hours only work for one day: make the start and end date the same, or leave Hours blank.';
    if (!LeaveHours.isWeekday(start)) return 'Leave by the hour is for weekdays only.';
    if (isHoliday) return 'That day is a public holiday, so there is no leave to take.';
    if (h >= LeaveHours.FULL_DAY) return `For ${LeaveHours.FULL_DAY} hours or more, leave Hours blank to take the whole day.`;
    const room = LeaveHours.round2(LeaveHours.FULL_DAY - (Number(worked) || 0));
    if (worked > 0 && h > room) {
      return room > 0
        ? `${LeaveHours.round2(worked)}h is already clocked that day, so the most leave is ${room}h (${LeaveHours.FULL_DAY} hours in the day).`
        : `${LeaveHours.round2(worked)}h is already clocked that day, so there is no room for leave.`;
    }
    return '';
  },

  // "2h" for a part day.
  label(l) { return `${LeaveHours.round2(l.hours)}h`; },
};

if (typeof window !== 'undefined') window.LeaveHours = LeaveHours;
if (typeof module !== 'undefined' && module.exports) module.exports = LeaveHours;
