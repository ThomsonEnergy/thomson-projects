// POST /api/push-timesheets-to-xero
// Body: { startDate, endDate }  (YYYY-MM-DD, must match a real pay period
// in Xero - Xero Payroll timesheets are tied to a payroll calendar's exact
// period boundaries, this doesn't try to guess them)
//
// Pushes each staff member's clocked hours in the range as one DRAFT
// timesheet per employee (the owner approves them in Xero; 26 Oct 2026).
// Each day's hours are banded into the same 4 award rates payroll costing
// already uses (ordinary/OT1 1.5x/OT2 2x/public holiday 2.5x - see dayBands in compute-labour-cost.js) banded
// across the employee's WHOLE day (every job), same as a real payslip.
// Hours are also split by time_entries.time_category into a small fixed set
// of Xero tracking options - Billable (Jobs), Quoting, Admin, Maintenance,
// TAFE, Training (see trackingLabelFor) - NOT one option per job number. A
// per-job tracking option was tried first but Xero caps a Tracking Category
// at 100 options, and this company's job numbering would blow through that
// within a year; the per-job cost/revenue breakdown already lives properly
// in Thomson Projects' own job costing, so Xero only needs the coarse
// split. (The old combined "Training (TAFE)" and "Non-billable (Office)"
// options are no longer used - anything already in Xero under them stays
// there; new hours post to the new names, created on first use.)
// One TimesheetLine per (tracking option, band) combination that has
// hours, each tagged with the earnings rate mapped to that band in
// Settings > Xero Mapping - so OT hours can post to a different Xero
// account than ordinary hours. Only entries that haven't been pushed
// before are pushed (xero_pushed_at is null), but a day's already-pushed
// hours still count towards its bands and its public holiday, so a re-run
// pays a late-added entry on top of the day already paid (never from
// zero) and never pays the public holiday base day twice.
//
// Xero is the check for "already pushed": before anything is built, each
// employee's timesheets in Xero are read, and an entry marked sent whose
// day is no longer inside a live Xero timesheet (deleted there when a pay
// run was redone) is sent again, while a day still held in Xero is never
// sent twice. See the "What Xero still holds" section below. Xero allows
// one timesheet per employee per period, so when it already has one for
// these exact dates (draft, approved, rejected) that timesheet is updated
// with the whole period's hours instead of a second one being created.
//
// Approved leave requests that fall in the period go to Xero too, as
// leave applications (annual, sick, unpaid), once each: the Xero id is
// kept on the request, and one Xero no longer holds is sent again.
// Only working days are leave (item 143): weekdays that are not public
// holidays, 7.6 hours each (LeaveHours.breakdown). Xero works the hours
// out from the dates first; when its figure differs (it counted a public
// holiday), the same push corrects it (_shared/leave-hours-in-xero.js).
// Leave by the hour (leave_requests.hours, item 118) goes with its hours
// stated, cut back here so hours worked plus leave is 8 at most for the
// day (LeaveHours.topUp), and only once that day is over.
//
// LAHA (living-away-from-home allowance) nights flagged at clock-out
// (time_entries.stayed_overnight, only asked for a project with
// projects.laha_approved set) are NOT sent: Xero refuses any allowance
// pay item on a timesheet ("not valid for timesheets", found 23 Nov 2026
// on the first week with LAHA nights), an allowance only goes on the
// payslip. The response lists each person's nights for the period on
// every run so they are added to the pay run by hand.

const { requireFinanceRole } = require('./_shared/require-finance-role');
const { xeroRequest } = require('./_shared/xero-client');
const { getOrCreateTrackingOptionId } = require('./_shared/xero-tracking');
const { dayBands, localDateKey, entryHours } = require('./_shared/compute-labour-cost');
const LeaveHours = require('../../public/js/leave-hours.js');
const { matchLeaveHours, xeroDateToYmd } = require('./_shared/leave-hours-in-xero');

const BAND_LABELS = ['ordinary', 'ot1', 'ot2', 'publicHoliday'];
const BAND_NAMES = { ordinary: 'Ordinary Hours', ot1: 'OT1 (1.5x)', ot2: 'OT2 (2x)', publicHoliday: 'Public holiday penalty' };

// YYYY-MM-DD plus n calendar days (UTC noon arithmetic, no server-timezone drift).
function addDays(ymd, n) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Midnight at the start of a Sydney calendar date, as a UTC ISO string.
// DST-safe: reads Sydney's real offset for that moment via Intl.
function sydneyMidnightUtc(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const asUtc = Date.UTC(y, m - 1, d, 0, 0, 0);
  const offsetAt = (ms) => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Australia/Sydney', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ms));
    const g = (t) => Number(parts.find(p => p.type === t).value);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - ms;
  };
  let guess = asUtc - offsetAt(asUtc);
  guess = asUtc - offsetAt(guess);
  return new Date(guess).toISOString();
}

const JOB_LABEL = 'Billable (Jobs)';

function trackingLabelFor(entry) {
  switch (entry.time_category) {
    case 'job': return JOB_LABEL;
    case 'quoting': return 'Quoting';
    case 'maintenance': return 'Maintenance';
    case 'tafe': return 'TAFE';
    case 'training': return 'Training';
    default: return 'Admin'; // 'admin', plus legacy 'office' / 'other'
  }
}

const round2 = (n) => Math.round(n * 100) / 100;
const fmtYmd = (ymd) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// Payroll AU 1.0 returns dates as "/Date(1760313600000+0000)/" (UTC
// midnight of the calendar date); plain ISO is accepted too: xeroDateToYmd.

// A timesheet Xero still holds (or has paid). Anything not known to be
// dead counts as held: the cost of guessing wrong here is paying twice.
const DEAD_STATUSES = new Set(['REJECTED', 'DELETED']);
const isLiveTimesheet = (t) => !DEAD_STATUSES.has(t.status);
const isWeekday = (ymd) => { const dow = new Date(`${ymd}T12:00:00Z`).getUTCDay(); return dow >= 1 && dow <= 5; };

// Leave requests to Xero leave types: the id set in Settings > Xero Mapping,
// or the first Xero leave type whose name fits, saved back so the match is
// made once and can be corrected there.
const LEAVE_TYPE_COLUMNS = { annual: 'xero_annual_leave_type_id', sick: 'xero_sick_leave_type_id', unpaid: 'xero_unpaid_leave_type_id' };
const LEAVE_TYPE_PATTERNS = { annual: /annual/i, sick: /personal|sick|carer/i, unpaid: /without pay|unpaid/i };
const LEAVE_TITLES = { annual: 'Annual leave', sick: 'Sick leave', unpaid: 'Unpaid leave', other: 'Other leave' };

// Every timesheet Xero holds for one employee that overlaps the period, as
// { id, employeeId, start, end, status }. Asked by employee; if Xero refuses
// that filter, one full scan (kept in scanCache for the rest of the run)
// is filtered here instead. Throws when the answer cannot be trusted (the
// scan ran off the end), so the caller leaves that person's marks alone.
async function xeroTimesheetsFor(employeeId, startDate, endDate, scanCache) {
  const id = String(employeeId).toLowerCase();
  const overlaps = (t) => t.start && t.end && t.start <= endDate && t.end >= startDate;
  const shape = (t) => ({
    id: t.TimesheetID, employeeId: String(t.EmployeeID || '').toLowerCase(),
    start: xeroDateToYmd(t.StartDate), end: xeroDateToYmd(t.EndDate), status: String(t.Status || '').toUpperCase(),
  });
  const MAX_PAGES = 40;
  async function pages(query) {
    const out = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const result = await xeroRequest('payroll.au', `Timesheets?${query}page=${page}`);
      const list = (result?.Timesheets || []).map(shape);
      out.push(...list);
      if (list.length < 100) return out;
    }
    throw new Error(`more than ${MAX_PAGES * 100} timesheets in Xero, too many to check`);
  }
  if (!scanCache.all) {
    try {
      return (await pages(`where=${encodeURIComponent(`EmployeeID==Guid("${employeeId}")`)}&`)).filter(t => t.employeeId === id && overlaps(t));
    } catch (err) {
      if (err instanceof TypeError) throw err; // the network, not the filter
      console.warn('Xero timesheet filter by employee refused, scanning all:', err.message);
    }
  }
  scanCache.all ||= await pages('');
  return scanCache.all.filter(t => t.employeeId === id && overlaps(t));
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const auth = await requireFinanceRole(event);
  if (!auth) {
    return { statusCode: 403, body: JSON.stringify({ error: 'Not authorized' }) };
  }
  const { supabaseAdmin } = auth;

  try {
    const { startDate, endDate } = JSON.parse(event.body || '{}');
    if (!startDate || !endDate) {
      return { statusCode: 400, body: JSON.stringify({ error: 'startDate and endDate are required' }) };
    }

    const { data: settings } = await supabaseAdmin
      .from('company_settings')
      .select('xero_ordinary_earnings_rate_id, xero_ot1_earnings_rate_id, xero_ot2_earnings_rate_id, xero_public_holiday_earnings_rate_id, xero_ordinary_office_earnings_rate_id, xero_ot1_office_earnings_rate_id, xero_ot2_office_earnings_rate_id, xero_public_holiday_office_earnings_rate_id, xero_public_holiday_base_earnings_rate_id, xero_tracking_category_id, xero_annual_leave_type_id, xero_sick_leave_type_id, xero_unpaid_leave_type_id')
      .eq('id', 1)
      .single();
    if (!settings?.xero_ordinary_earnings_rate_id) {
      throw new Error('Set the Ordinary Hours earnings rate ID in Settings > Xero Mapping before pushing timesheets.');
    }

    // Bands with no earnings rate ID of their own fall back to Ordinary
    // Hours rather than blocking the push - tracked so the response can
    // warn that those hours posted at the wrong rate/account.
    const fallbackBands = new Set();
    // Each band has two earnings rates: a "Jobs" one (the original
    // xero_*_earnings_rate_id columns) whose Xero account is a Direct Cost,
    // and an "Office" one (xero_*_office_earnings_rate_id) whose account is
    // an overhead. Xero Payroll posts hours to the earnings rate's own
    // account and tracking never moves them, so this choice is what puts
    // job labour above gross profit and everything else below it. An
    // Office rate not set yet falls back to the Jobs rate for that band.
    const officeFallbackBands = new Set();
    function earningsRateFor(bandLabel, isJob) {
      const jobsRate = {
        ordinary: settings.xero_ordinary_earnings_rate_id,
        ot1: settings.xero_ot1_earnings_rate_id,
        ot2: settings.xero_ot2_earnings_rate_id,
        publicHoliday: settings.xero_public_holiday_earnings_rate_id,
      }[bandLabel];
      if (!isJob) {
        const officeRate = {
          ordinary: settings.xero_ordinary_office_earnings_rate_id,
          ot1: settings.xero_ot1_office_earnings_rate_id,
          ot2: settings.xero_ot2_office_earnings_rate_id,
          publicHoliday: settings.xero_public_holiday_office_earnings_rate_id,
        }[bandLabel];
        if (officeRate) return officeRate;
        officeFallbackBands.add(bandLabel);
      }
      if (jobsRate) return jobsRate;
      fallbackBands.add(bandLabel);
      return settings.xero_ordinary_earnings_rate_id;
    }

    // Cached across every staff member in this run - the 3 tracking
    // options are fixed, no need to hit Xero for the same lookup twice.
    const trackingIdCache = {};
    async function trackingIdFor(label) {
      if (!(label in trackingIdCache)) {
        trackingIdCache[label] = await getOrCreateTrackingOptionId(supabaseAdmin, label);
      }
      return trackingIdCache[label];
    }

    // Sydney pay week: Sydney midnight starting startDate up to (not
    // including) Sydney midnight after endDate, as real UTC instants.
    const { data: allEntries, error: entriesErr } = await supabaseAdmin
      .from('time_entries')
      .select('*, profiles(xero_employee_id, full_name)')
      .gte('clock_in', sydneyMidnightUtc(startDate))
      .lt('clock_in', sydneyMidnightUtc(addDays(endDate, 1)))
      .not('clock_out', 'is', null);
    if (entriesErr) throw entriesErr;

    const { data: staffProfiles, error: profilesErr } = await supabaseAdmin.from('profiles')
      .select('id, full_name, xero_employee_id, employment_type, employment_start_date, active');
    if (profilesErr) throw profilesErr;
    const profileById = Object.fromEntries((staffProfiles || []).map(p => [p.id, p]));

    const { data: holidays } = await supabaseAdmin.from('public_holidays').select('holiday_date');
    const holidaySet = new Set((holidays || []).map(h => h.holiday_date));

    // Public holidays are paid as base + penalty (migration 152). The base
    // (ordinary rate, overhead account) is owed to full-time staff for a
    // weekday public holiday even if they don't work it, so those days are
    // pushed below as a day of base hours (7.6, the same as a day of leave:
    // owner, 15 Dec 2026). public_holiday_pay_pushes stops a re-run
    // paying the same day twice. Part-timers' hours vary, so they're listed
    // as a warning to add by hand in Xero instead.
    const FULL_TIME_PUBLIC_HOLIDAY_HOURS = LeaveHours.DAY_HOURS;
    const weekdayHolidaysInRange = [...holidaySet].filter(d => d >= startDate && d <= endDate)
      .filter(d => { const dow = new Date(`${d}T12:00:00Z`).getUTCDay(); return dow >= 1 && dow <= 5; });
    let paidHolidayRowsInRange = [];
    if (weekdayHolidaysInRange.length) {
      const { data: paid, error: paidErr } = await supabaseAdmin.from('public_holiday_pay_pushes')
        .select('profile_id, holiday_date').in('holiday_date', weekdayHolidaysInRange);
      if (paidErr) throw paidErr;
      paidHolidayRowsInRange = paid || [];
    }

    // ---- What Xero still holds ----
    // xero_pushed_at only says this app sent the entry once; it cannot see
    // a timesheet deleted in Xero since (a pay run redone on a new payroll
    // calendar, 26 Oct 2026). So Xero is asked: an entry marked sent whose
    // Sydney day is inside no live Xero timesheet for that employee is sent
    // again in this run (un-marked here, marked again below once Xero has
    // it); a day still inside a live timesheet is never sent twice. The
    // same check frees a public holiday base day. ServiceM8 imports are
    // never sent. When Xero cannot be asked for someone, their marks stay
    // as they are: never worse than before this check existed.
    const warnings = [];
    const resent = [];
    const held = [];
    const unmarkIds = new Set();
    const clearHolidayRows = [];
    const sentEntries = (allEntries || []).filter(e => e.xero_pushed_at && !e.sm8_activity_uuid);
    const staffToCheck = new Set([...sentEntries.map(e => e.staff_id), ...paidHolidayRowsInRange.map(r => r.profile_id)]);
    const scanCache = {};
    // staffId -> { list } of their Xero timesheets overlapping the period, or { error }; read once per run
    const xeroByStaff = {};
    async function timesheetsInXero(staffId) {
      if (!(staffId in xeroByStaff)) {
        const employeeId = profileById[staffId]?.xero_employee_id;
        if (!employeeId) xeroByStaff[staffId] = { list: [] };
        else {
          try { xeroByStaff[staffId] = { list: await xeroTimesheetsFor(employeeId, startDate, endDate, scanCache) }; }
          catch (err) { xeroByStaff[staffId] = { error: err.message }; }
        }
      }
      return xeroByStaff[staffId];
    }
    for (const staffId of staffToCheck) {
      const profile = profileById[staffId];
      const staffName = profile?.full_name || staffId;
      if (!profile?.xero_employee_id) continue;
      const got = await timesheetsInXero(staffId);
      if (got.error) {
        warnings.push(`${staffName}: could not check Xero for timesheets already there (${got.error}), so their hours already sent were left as sent.`);
        continue;
      }
      const live = got.list.filter(isLiveTimesheet);
      const holder = (ymd) => live.find(t => t.start <= ymd && ymd <= t.end);
      let freedHours = 0, heldHours = 0, freedHolidays = 0;
      const holders = new Set();
      sentEntries.filter(e => e.staff_id === staffId).forEach(e => {
        const t = holder(localDateKey(e.clock_in));
        if (t) { heldHours += entryHours(e); holders.add(`${fmtYmd(t.start)} to ${fmtYmd(t.end)} (${t.status.toLowerCase()})`); }
        else { unmarkIds.add(e.id); freedHours += entryHours(e); }
      });
      paidHolidayRowsInRange.filter(r => r.profile_id === staffId).forEach(r => {
        if (!holder(r.holiday_date)) { clearHolidayRows.push(r); freedHolidays++; }
      });
      if (freedHours > 0 || freedHolidays) {
        resent.push(`${staffName}: ${round2(freedHours)}h${freedHolidays ? ` and ${freedHolidays} public holiday base day${freedHolidays === 1 ? '' : 's'}` : ''} sent before but no longer in a Xero timesheet, so they are in this push.`);
      }
      if (heldHours > 0) {
        held.push(`${staffName}: ${round2(heldHours)}h already in Xero timesheet ${[...holders].join(', ')}, not sent again. If that timesheet is from before the pay run was redone, delete it in Xero (Payroll > Timesheets) and push again.`);
      }
    }
    if (unmarkIds.size) {
      const { error: unmarkErr } = await supabaseAdmin.from('time_entries')
        .update({ xero_pushed_at: null }).in('id', [...unmarkIds]);
      if (unmarkErr) throw unmarkErr;
    }
    for (const r of clearHolidayRows) {
      const { error: clearErr } = await supabaseAdmin.from('public_holiday_pay_pushes')
        .delete().eq('profile_id', r.profile_id).eq('holiday_date', r.holiday_date);
      if (clearErr) throw clearErr;
    }

    // Entries already pushed (and ServiceM8 imports, paid through Xero
    // already) are never pushed again, but their hours stay in the picture:
    // a re-run bands a late-added entry on top of the day already paid, and
    // sees a public holiday that was worked as worked.
    const isPushed = (e) => (!!e.xero_pushed_at && !unmarkIds.has(e.id)) || !!e.sm8_activity_uuid;
    const entries = (allEntries || []).filter(e => !isPushed(e));
    // staffId -> Sydney date -> paid hours already pushed for that day
    const pushedHoursByStaffDay = {};
    (allEntries || []).filter(isPushed).forEach(e => {
      const staffDays = (pushedHoursByStaffDay[e.staff_id] ||= {});
      const key = localDateKey(e.clock_in);
      staffDays[key] = (staffDays[key] || 0) + entryHours(e);
    });

    // Holiday base days already paid, less the ones Xero no longer holds.
    const clearedHolidayKeys = new Set(clearHolidayRows.map(r => `${r.profile_id}|${r.holiday_date}`));
    const alreadyPaidHoliday = new Set(paidHolidayRowsInRange.map(r => `${r.profile_id}|${r.holiday_date}`).filter(k => !clearedHolidayKeys.has(k)));
    // A holiday still to be dealt with for this person: not pushed before,
    // and not from before they started (nobody is owed a day they were not
    // yet employed for).
    const holidayPending = (profileId, profile, d) => !alreadyPaidHoliday.has(`${profileId}|${d}`)
      && !(profile.employment_start_date && profile.employment_start_date > d);

    const byStaff = {};
    entries.forEach(e => { (byStaff[e.staff_id] ||= []).push(e); });
    // Full-timers with an unpaid weekday public holiday in range get a
    // timesheet even if they logged no hours at all this period.
    (staffProfiles || []).filter(p => p.active && p.xero_employee_id && p.employment_type === 'full_time')
      .forEach(p => {
        if (weekdayHolidaysInRange.some(d => holidayPending(p.id, p, d))) byStaff[p.id] ||= [];
      });

    const results = [];
    const skipped = [];
    const pushedEntryIds = [];
    const paidHolidayRows = [];

    const periodLabel = `${fmtYmd(startDate)} to ${fmtYmd(endDate)}`;
    for (const staffId of Object.keys(byStaff)) {
      let staffEntries = byStaff[staffId];
      const staffProfile = profileById[staffId] || staffEntries[0]?.profiles || {};
      const employeeId = staffProfile.xero_employee_id;
      const staffName = staffProfile.full_name || staffId;

      if (!employeeId) {
        skipped.push(`${staffName} has no Xero Employee ID set (Settings > Users & Roles)`);
        continue;
      }

      // Xero keeps one timesheet per employee per period. One already there
      // for these exact dates is updated with the WHOLE period's hours (so
      // its lines are replaced, never added to); one that overlaps with
      // different dates would pay those days twice, so that person waits
      // until it is deleted in Xero or the push uses its dates; one in a
      // posted pay run cannot change at all.
      const got = await timesheetsInXero(staffId);
      if (got.error) {
        skipped.push(`${staffName}: could not check Xero for an existing timesheet (${got.error}), nothing sent for them this run.`);
        continue;
      }
      const existing = got.list.find(t => t.start === startDate && t.end === endDate) || null;
      const overlapOther = got.list.filter(t => isLiveTimesheet(t) && t !== existing);
      const newHours = round2(staffEntries.reduce((s, e) => s + entryHours(e), 0));
      if (existing && existing.status === 'PROCESSED') {
        skipped.push(`${staffName}: their ${periodLabel} timesheet is already in a posted pay run, so the ${newHours}h added since cannot go on it. Add those hours to the next pay run by hand.`);
        continue;
      }
      if (overlapOther.length) {
        skipped.push(`${staffName}: Xero has a timesheet ${overlapOther.map(t => `${fmtYmd(t.start)} to ${fmtYmd(t.end)} (${t.status.toLowerCase()})`).join(', ')} that overlaps these dates, so those days would be paid twice. Delete it in Xero (Payroll > Timesheets) or push with its dates.`);
        continue;
      }
      // Replacing: every entry of theirs in the period goes on, banded from zero.
      if (existing) staffEntries = (allEntries || []).filter(e => e.staff_id === staffId && !e.sm8_activity_uuid);

      // Xero wants a fixed-length NumberOfUnits array, one slot per day of
      // the timesheet period, in order from startDate to endDate - shared
      // across every line below.
      const days = [];
      for (let d = startDate; d <= endDate; d = addDays(d, 1)) days.push(d);
      const daySet = new Set(days);

      // Band each CALENDAR DAY's hours (Sydney local date) across the
      // employee's WHOLE day - every entry together, same as payroll
      // costing (dayBands in compute-labour-cost.js) - then attribute
      // each band's hours to whichever tracking option (billable/office/
      // training) the entry that earned them belongs to.
      // trackingLabel -> bandLabel -> dateKey -> hours
      const unitsByLabelBandDay = {};
      const byDay = {};
      staffEntries.forEach(e => { (byDay[localDateKey(e.clock_in)] ||= []).push(e); });
      const pushedHoursByDay = existing ? {} : (pushedHoursByStaffDay[staffId] || {});
      Object.keys(byDay).forEach(dateKey => {
        const dayEntries = byDay[dateKey].slice().sort((a, b) => new Date(a.clock_in) - new Date(b.clock_in));
        const bands = dayBands(dateKey, holidaySet.has(dateKey), { ordinary: 'ordinary', ot1: 'ot1', ot2: 'ot2', publicHoliday: 'publicHoliday' });
        // Hours already pushed for this day took the first bands when they
        // were paid, so the new hours start where those left off.
        let cumulative = pushedHoursByDay[dateKey] || 0;
        dayEntries.forEach(e => {
          const hours = entryHours(e);
          const start = cumulative, entryEnd = cumulative + hours;
          const label = trackingLabelFor(e);
          bands.forEach(band => {
            const overlapStart = Math.max(start, band.from);
            const overlapEnd = Math.min(entryEnd, band.to);
            if (overlapEnd > overlapStart) {
              const labelBands = (unitsByLabelBandDay[label] ||= {});
              const bandDays = (labelBands[band.rate] ||= {});
              bandDays[dateKey] = (bandDays[dateKey] || 0) + (overlapEnd - overlapStart);
            }
          });
          cumulative = entryEnd;
        });
      });

      // Unworked weekday public holidays still owed to this person, and the
      // worked ones (their base is paid per hour next to the penalty below,
      // and recorded in public_holiday_pay_pushes once pushed so a re-run
      // never adds the unworked base day on top).
      const unworkedHolidays = [];
      const workedHolidays = [];
      weekdayHolidaysInRange.forEach(d => {
        const pending = existing
          ? !(staffProfile.employment_start_date && staffProfile.employment_start_date > d)
          : holidayPending(staffId, staffProfile, d);
        if (!pending) return;
        const workedHours = (byDay[d] || []).reduce((s, e) => s + entryHours(e), 0) + (pushedHoursByDay[d] || 0);
        if (workedHours > 0) workedHolidays.push({ date: d, hours: workedHours });
        if (staffProfile.employment_type === 'full_time') {
          if (workedHours === 0) unworkedHolidays.push(d);
          else if (workedHours < FULL_TIME_PUBLIC_HOLIDAY_HOURS) warnings.push(`${staffName} worked ${Math.round(workedHours * 100) / 100}h on the ${d} public holiday - check whether a top-up to ${FULL_TIME_PUBLIC_HOLIDAY_HOURS}h base pay is owed and add it in Xero if so.`);
        } else if (staffProfile.employment_type === 'part_time' && workedHours === 0) {
          warnings.push(`${staffName} (part-time) didn't work the ${d} public holiday - if it was one of their normal days, add their usual hours on the "Public holiday" pay item in Xero.`);
        }
      });
      const hasPublicHolidayHours = Object.values(unitsByLabelBandDay).some(b => b.publicHoliday);
      // No safe fallback: without the base rate, worked public holiday hours
      // would only get the penalty (1.5x) and unworked days nothing at all.
      if ((hasPublicHolidayHours || unworkedHolidays.length) && !settings.xero_public_holiday_base_earnings_rate_id) {
        skipped.push(`${staffName}: has public holiday pay this period but no "Public holiday (base)" earnings rate is set (Settings > Xero Mapping) - set that first so it isn't underpaid.`);
        continue;
      }

      const timesheetLines = [];
      let allEntriesForThisStaff = [];
      for (const label of Object.keys(unitsByLabelBandDay)) {
        const trackingItemId = await trackingIdFor(label);

        let labelHasLine = false;
        BAND_LABELS.forEach(bandLabel => {
          const bandDays = unitsByLabelBandDay[label][bandLabel];
          if (!bandDays) return;
          const numberOfUnits = days.map(d => Math.round(((bandDays[d] || 0)) * 100) / 100);
          if (numberOfUnits.every(n => n === 0)) return;
          timesheetLines.push({
            EarningsRateID: earningsRateFor(bandLabel, label === JOB_LABEL),
            NumberOfUnits: numberOfUnits,
            TrackingItemID: trackingItemId || undefined,
          });
          // Public holiday hours worked: the line above is the penalty only,
          // so the same hours also go on the base rate (ordinary rate).
          if (bandLabel === 'publicHoliday') {
            timesheetLines.push({
              EarningsRateID: settings.xero_public_holiday_base_earnings_rate_id,
              NumberOfUnits: numberOfUnits,
              TrackingItemID: trackingItemId || undefined,
            });
          }
          labelHasLine = true;
        });

        if (labelHasLine) {
          // Only mark entries whose Sydney day is actually in this timesheet,
          // so hours outside the pushed days are never marked paid.
          allEntriesForThisStaff = allEntriesForThisStaff.concat(staffEntries.filter(e => trackingLabelFor(e) === label && daySet.has(localDateKey(e.clock_in))));
        }
      }

      if (unworkedHolidays.length) {
        timesheetLines.push({
          EarningsRateID: settings.xero_public_holiday_base_earnings_rate_id,
          NumberOfUnits: days.map(d => unworkedHolidays.includes(d) ? FULL_TIME_PUBLIC_HOLIDAY_HOURS : 0),
        });
      }

      if (!timesheetLines.length) { continue; }

      try {
        // Payroll AU wants a bare JSON array as the request body (same as
        // Employees) - wrapping the timesheet in a plain object gets
        // rejected as a deserialization error before Xero looks at it.
        const timesheet = { EmployeeID: employeeId, StartDate: startDate, EndDate: endDate, Status: 'DRAFT', TimesheetLines: timesheetLines };
        const result = existing
          ? await xeroRequest('payroll.au', `Timesheets/${encodeURIComponent(existing.id)}`, { method: 'POST', body: [{ TimesheetID: existing.id, ...timesheet }] })
          : await xeroRequest('payroll.au', 'Timesheets', { method: 'POST', body: [timesheet] });
        const ts = result?.Timesheets?.[0] || {};
        const timesheetId = ts.TimesheetID || existing?.id || null;
        const sentUnits = round2(timesheetLines.reduce((s, l) => s + l.NumberOfUnits.reduce((a, b) => a + b, 0), 0));
        results.push({ staff: staffName, timesheetId, action: existing ? 'updated' : 'created' });
        if (existing) {
          resent.push(`${staffName}: Xero timesheet ${periodLabel} updated with all ${sentUnits}h (was ${existing.status.toLowerCase()}, now draft).`);
          // Xero's own total after the write, against what was sent: lines
          // added to instead of replaced would show as more.
          let xeroHours = Number(ts.Hours);
          if (!Number.isFinite(xeroHours) && timesheetId) {
            try { xeroHours = Number((await xeroRequest('payroll.au', `Timesheets/${encodeURIComponent(timesheetId)}`))?.Timesheets?.[0]?.Hours); } catch { xeroHours = NaN; }
          }
          if (Number.isFinite(xeroHours) && xeroHours > sentUnits + 0.05) {
            warnings.push(`${staffName}: Xero shows ${round2(xeroHours)}h on their ${periodLabel} timesheet but the app sent ${sentUnits}h. Open it in Xero and check the lines before the pay run.`);
          }
        }
        allEntriesForThisStaff.forEach(e => pushedEntryIds.push(e.id));
        unworkedHolidays.forEach(d => paidHolidayRows.push({ profile_id: staffId, holiday_date: d, hours: FULL_TIME_PUBLIC_HOLIDAY_HOURS }));
        workedHolidays.forEach(w => paidHolidayRows.push({ profile_id: staffId, holiday_date: w.date, hours: Math.round(w.hours * 100) / 100 }));
      } catch (err) {
        if (existing) {
          skipped.push(`${staffName}: Xero would not update their ${periodLabel} timesheet (${existing.status.toLowerCase()}): ${err.message}. Delete it in Xero (Payroll > Timesheets) and push again.`);
        } else if (/already exists/i.test(err.message)) {
          skipped.push(`${staffName}: Xero has a timesheet for ${periodLabel} that it does not list (most likely rejected). In Xero: Payroll > Timesheets, show rejected timesheets, delete it, then push again.`);
        } else {
          skipped.push(`${staffName}: ${err.message}`);
        }
      }
    }

    if (pushedEntryIds.length) {
      await supabaseAdmin
        .from('time_entries')
        .update({ xero_pushed_at: new Date().toISOString() })
        .in('id', pushedEntryIds);
    }
    if (paidHolidayRows.length) {
      await supabaseAdmin.from('public_holiday_pay_pushes').upsert(paidHolidayRows, { onConflict: 'profile_id,holiday_date' });
    }

    // ---- Approved leave in the period, as Xero leave applications ----
    // Once each: the Xero id stays on the request; a request whose
    // application Xero no longer holds is sent again. Xero works out the
    // hours from the person's ordinary hours and splits them across pay
    // periods itself, so a request is sent whole the first time any period
    // it touches is pushed.
    const leaveSent = [];
    const { data: leaveRows, error: leaveErr } = await supabaseAdmin.from('leave_requests')
      .select('*')
      .eq('status', 'approved').lte('start_date', endDate).gte('end_date', startDate)
      .order('created_at');
    if (leaveErr) throw leaveErr;
    let xeroLeaveTypes = null;
    async function leaveTypeIdFor(kind) {
      const col = LEAVE_TYPE_COLUMNS[kind];
      if (!col) return null;
      if (settings[col]) return settings[col];
      if (!xeroLeaveTypes) xeroLeaveTypes = (await xeroRequest('payroll.au', 'PayItems'))?.PayItems?.LeaveTypes || [];
      const match = xeroLeaveTypes.find(lt => LEAVE_TYPE_PATTERNS[kind].test(String(lt.Name || '')));
      if (!match) return null;
      settings[col] = match.LeaveTypeID;
      await supabaseAdmin.from('company_settings').update({ [col]: match.LeaveTypeID }).eq('id', 1);
      return match.LeaveTypeID;
    }
    // Requests of the same kind for the same person that Xero holds or got this run, to catch a double request
    const leaveInXero = [];
    const sameLeave = (a, b) => a.staffId === b.staffId && a.kind === b.kind && a.start <= b.end && a.end >= b.start;
    for (const lr of leaveRows || []) {
      const profile = profileById[lr.staff_id] || {};
      const staffName = profile.full_name || lr.staff_id;
      const title = (LEAVE_TITLES[lr.leave_type] || 'Leave').toLowerCase();
      const span = lr.start_date === lr.end_date ? fmtYmd(lr.start_date) : `${fmtYmd(lr.start_date)} to ${fmtYmd(lr.end_date)}`;
      const thisLeave = { staffId: lr.staff_id, kind: lr.leave_type, start: lr.start_date, end: lr.end_date };
      // Worth a look whatever happens below: hours clocked on a leave day, a public holiday inside the leave
      const leaveDays = [];
      for (let d = lr.start_date; d <= lr.end_date && leaveDays.length < 400; d = addDays(d, 1)) leaveDays.push(d);
      const workedOnLeave = (allEntries || []).filter(e => e.staff_id === lr.staff_id && !e.sm8_activity_uuid && leaveDays.includes(localDateKey(e.clock_in)));
      // A part day (item 118): hours worked plus leave stops at a full day, so leave never makes overtime.
      const partDay = LeaveHours.isPartDay(lr);
      const workedHours = round2(workedOnLeave.reduce((s, e) => s + entryHours(e), 0));
      const partUnits = partDay ? LeaveHours.topUp(lr.hours, workedHours) : null;
      const asked = partDay ? `${LeaveHours.label(lr)} of ${title} ${span}` : '';
      if (workedOnLeave.length && !partDay) warnings.push(`${staffName} also clocked ${round2(workedOnLeave.reduce((s, e) => s + entryHours(e), 0))}h on ${title} days (${span}): check the leave hours in Xero.`);
      const holidaysInLeave = leaveDays.filter(d => holidaySet.has(d) && isWeekday(d));
      if (partDay && lr.xero_leave_application_id && Number(lr.xero_units) > partUnits) warnings.push(`${staffName}: ${asked} is in Xero as ${round2(lr.xero_units)}h, but ${workedHours}h is now clocked that day so only ${partUnits}h fits in ${LeaveHours.FULL_DAY} hours. Change the leave in Xero.`);
      // What a whole-day request comes to: working days only, 7.6h each. Someone with no fixed
      // days who was not asked for their days (a request from before item 143) is left as Xero
      // works it out: the app cannot know which weekdays they would have worked.
      const count = LeaveHours.breakdown(lr, holidaySet);
      const countKnown = !partDay && !(lr.work_days == null && LeaveHours.noFixedDays(profile.employment_type));

      if (lr.leave_type === 'other') { warnings.push(`${staffName}: "other" leave ${span} is approved but has no Xero leave type, add it in Xero by hand if it is paid.`); continue; }
      if (!profile.xero_employee_id) { skipped.push(`${staffName}: ${title} ${span} not sent, no Xero Employee ID set (Settings > Users & Roles)`); continue; }
      if (lr.xero_leave_application_id) {
        let stillThere;
        try {
          stillThere = ((await xeroRequest('payroll.au', `LeaveApplications/${encodeURIComponent(lr.xero_leave_application_id)}`))?.LeaveApplications || []).length > 0;
        } catch (err) {
          if (/404|not found/i.test(err.message)) stillThere = false;
          else { warnings.push(`${staffName}: could not check Xero for their ${title} ${span} (${err.message}), left as sent.`); leaveInXero.push(thisLeave); continue; }
        }
        if (stillThere) {
          held.push(`${staffName}: ${title} ${span} already in Xero${lr.xero_units ? ` (${round2(lr.xero_units)}h)` : ''}.`);
          if (countKnown && Number(lr.xero_units) > 0 && Math.abs(Number(lr.xero_units) - count.leaveHours) > 0.01) warnings.push(`${staffName}: ${title} ${span} is in Xero as ${round2(lr.xero_units)}h, it should be ${count.leaveHours}h (${count.leaveDays} working day${count.leaveDays === 1 ? '' : 's'}). Change it in Xero: Payroll > Employees > ${staffName} > Leave.`);
          leaveInXero.push(thisLeave);
          continue;
        }
      }
      if (leaveInXero.some(l => sameLeave(l, thisLeave))) {
        warnings.push(`${staffName}: a second approved ${title} request covers ${span}, not sent. Decline the duplicate on the Leave card.`);
        continue;
      }
      if (partDay) {
        if (holidaysInLeave.length || !isWeekday(lr.start_date)) { skipped.push(`${staffName}: ${asked} not sent, that day is not an ordinary working day.`); continue; }
        // The day has to be over first, or the hours worked are not known yet.
        if (lr.start_date >= localDateKey(new Date().toISOString())) { held.push(`${staffName}: ${asked} waits until the day is over, so it can be set against the hours worked.`); continue; }
        if (!(partUnits > 0)) { skipped.push(`${staffName}: ${asked} not sent, ${workedHours}h was worked that day so there is no room for leave (${LeaveHours.FULL_DAY} hours in the day).`); continue; }
      }
      if (!partDay && !count.workDates.length) { skipped.push(`${staffName}: ${title} ${span} not sent, there are no working days in it (weekends and public holidays only).`); continue; }
      let leaveTypeId;
      try { leaveTypeId = await leaveTypeIdFor(lr.leave_type); }
      catch (err) { skipped.push(`${staffName}: ${title} ${span} not sent, could not read Xero's leave types (${err.message})`); continue; }
      if (!leaveTypeId) { skipped.push(`${staffName}: ${title} ${span} not sent, no Xero leave type set for ${lr.leave_type} leave (Settings > Xero Mapping, Look up IDs)`); continue; }
      let app;
      const leaveBody = {
        EmployeeID: profile.xero_employee_id,
        LeaveTypeID: leaveTypeId,
        StartDate: lr.start_date,
        EndDate: lr.end_date,
        Title: `${LEAVE_TITLES[lr.leave_type]} (TEops)`,
        Description: String(lr.notes || '').slice(0, 200) || undefined,
      };
      try {
        const result = await xeroRequest('payroll.au', 'LeaveApplications', {
          method: 'POST',
          // Stated hours need the pay period's own dates, or Xero works the hours out itself.
          body: [{ ...leaveBody, LeavePeriods: partDay ? [{ PayPeriodStartDate: startDate, PayPeriodEndDate: endDate, NumberOfUnits: partUnits }] : undefined }],
        });
        app = result?.LeaveApplications?.[0] || {};
      } catch (err) {
        skipped.push(`${staffName}: ${title} ${span}: ${err.message}`);
        continue;
      }
      let units = round2((app.LeavePeriods || []).reduce((s, p) => s + (Number(p.NumberOfUnits) || 0), 0));
      // Recorded before anything else is asked of Xero, so a push that stops here cannot send it twice.
      const { error: saveErr } = await supabaseAdmin.from('leave_requests')
        .update({ xero_leave_application_id: app.LeaveApplicationID || null, xero_pushed_at: new Date().toISOString(), xero_units: units })
        .eq('id', lr.id);
      leaveInXero.push(thisLeave);
      if (saveErr) {
        // Xero has it; the app must not forget that or the next push sends it twice.
        console.error('Leave sent to Xero but not recorded', lr.id, app.LeaveApplicationID, saveErr.message);
        warnings.push(`${staffName}: ${title} ${span} went to Xero (id ${app.LeaveApplicationID || '?'}) but the app could not record it (${saveErr.message}). Do not push again until that is fixed, or it goes twice.`);
        continue;
      }
      // A whole-day request: Xero's hours are made to match the working days (item 143).
      let hoursNote = '';
      if (countKnown) {
        let matched;
        try { matched = await matchLeaveHours({ xeroRequest, application: app, body: leaveBody, leave: lr, holidays: holidaySet }); }
        catch (err) { matched = { units, corrected: false, fix: `Xero has ${units}h, it should be ${count.leaveHours}h, and the check stopped (${err.message})` }; }
        if (matched.corrected) {
          hoursNote = ` Xero worked out ${matched.from}h, corrected to ${matched.units}h.`;
          const { error: unitsErr } = await supabaseAdmin.from('leave_requests').update({ xero_units: matched.units }).eq('id', lr.id);
          if (unitsErr) warnings.push(`${staffName}: ${title} ${span} is ${matched.units}h in Xero but the app still shows ${units}h (${unitsErr.message}).`);
        }
        units = matched.units;
        if (matched.fix) warnings.push(`${staffName}: ${title} ${span}: ${matched.fix}. Change it in Xero: Payroll > Employees > ${staffName} > Leave.`);
        if (count.publicHolidays.length) hoursNote += ` ${count.publicHolidays.length} public holiday${count.publicHolidays.length === 1 ? '' : 's'} inside it, not counted as leave.`;
      } else if (!partDay && count.publicHolidays.length) {
        warnings.push(`${staffName}: ${title} ${span} has ${count.publicHolidays.length} public holiday${count.publicHolidays.length === 1 ? '' : 's'} inside it and their days are not fixed, so Xero's ${units}h was left as it is. Check it in Xero: Payroll > Employees > ${staffName} > Leave.`);
      }
      leaveSent.push(`${staffName}: ${title} ${span} sent to Xero, ${units}h.${hoursNote}${partDay && partUnits < Number(lr.hours) ? ` Asked for ${LeaveHours.label(lr)}, worked ${workedHours}h, so ${partUnits}h tops the day up to ${LeaveHours.FULL_DAY}.` : ''}`);
      if (partDay && Math.abs(units - partUnits) > 0.01) warnings.push(`${staffName}: Xero recorded ${units}h for ${asked}, not the ${partUnits}h sent. Change it in Xero: Payroll > Employees > ${staffName} > Leave.`);
      else if (!(units > 0)) warnings.push(`${staffName}: Xero worked out 0 hours for that leave. Check their hours per day in Xero (Payroll > Employees > Employment) and the leave application.`);
    }

    // LAHA nights in the period, one per person per day, whether or not the
    // hours have gone to Xero: listed on every run so they cannot be lost.
    const lahaDaysByStaff = {};
    (allEntries || []).filter(e => e.stayed_overnight === true && !e.sm8_activity_uuid).forEach(e => {
      (lahaDaysByStaff[e.staff_id] ||= new Set()).add(localDateKey(e.clock_in));
    });
    const lahaNights = Object.keys(lahaDaysByStaff).map(staffId => {
      const nights = [...lahaDaysByStaff[staffId]].sort();
      const staffName = (profileById[staffId] || {}).full_name || staffId;
      return `${staffName}: ${nights.length} LAHA night${nights.length === 1 ? '' : 's'} (${nights.map(fmtYmd).join(', ')}) to add to their payslip in Xero. Xero does not take an allowance on a timesheet: in the draft pay run, open their payslip, Add Earnings Line, pick the LAHA item, ${nights.length}.`;
    }).sort();

    warnings.unshift(...lahaNights);
    warnings.push(
      ...[...fallbackBands].map(b => `${BAND_NAMES[b]} has no earnings rate ID set - those hours were pushed at the Ordinary Hours rate instead (Settings > Xero Mapping).`),
      ...[...officeFallbackBands].map(b => `${BAND_NAMES[b]} (Office) has no earnings rate ID set - non-job hours in that band were pushed to the Jobs rate, so they landed in Direct Costs (Settings > Xero Mapping).`),
    );

    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true, pushed: results.length, results, resent, leaveSent, held, skipped, warnings, message: results.length || leaveSent.length ? undefined : 'No new hours or leave to send.' }),
    };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: JSON.stringify({ ok: false, error: err.message }) };
  }
};
