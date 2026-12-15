// Leave hours in Xero match the app's count (item 143).
// Xero works out a leave application's hours from its dates and can count a public holiday as a
// leave day. After push-timesheets-to-xero.js sends a whole-day request, this compares Xero's
// hours with LeaveHours.breakdown and, when they differ, sends the application again with the
// hours stated for each pay period Xero split it into. It writes nothing to the database: the
// caller records the hours that come back.
// Called by: push-timesheets-to-xero.js. Plain inputs (the Xero caller is passed in), so it can
// be run against a pretend Xero.
//   matchLeaveHours({ xeroRequest, application, body, leave, holidays })   leave from LeaveHours.forPerson
//     -> { units, corrected, from, fix }   fix = what to change by hand when Xero would not take it
const LeaveHours = require('../../../public/js/leave-hours.js');

function xeroDateToYmd(v) {
  if (typeof v !== 'string') return null;
  const m = v.match(/\/Date\((-?\d+)/);
  if (m) return new Date(Number(m[1])).toISOString().slice(0, 10);
  const iso = v.match(/^(\d{4}-\d{2}-\d{2})/);
  return iso ? iso[1] : null;
}
const fmt = (ymd) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const sumUnits = (app) => LeaveHours.round2(((app && app.LeavePeriods) || []).reduce((s, p) => s + (Number(p.NumberOfUnits) || 0), 0));

async function matchLeaveHours({ xeroRequest, application, body, leave, holidays }) {
  const want = LeaveHours.breakdown(leave, holidays).leaveHours;
  const from = sumUnits(application);
  if (Math.abs(from - want) <= 0.01) return { units: from, corrected: false, from, fix: '' };

  const periods = ((application && application.LeavePeriods) || [])
    .map((p) => ({ start: xeroDateToYmd(p.PayPeriodStartDate), end: xeroDateToYmd(p.PayPeriodEndDate), status: p.LeavePeriodStatus }))
    .filter((p) => p.start && p.end)
    .sort((a, b) => (a.start < b.start ? -1 : 1));
  const hours = LeaveHours.hoursByPeriod(leave, holidays, periods);
  const split = periods.map((p, i) => `${hours[i]}h for the pay period ${fmt(p.start)} to ${fmt(p.end)}`).join(', ');
  const fix = `Xero has ${from}h, it should be ${want}h${periods.length > 1 ? ` (${split})` : ''}`;
  // Xero's periods do not cover the request (or it gave none back): nothing safe to send.
  if (!application || !application.LeaveApplicationID || Math.abs(hours.reduce((s, h) => s + h, 0) - want) > 0.01) {
    return { units: from, corrected: false, from, fix };
  }
  try {
    const result = await xeroRequest('payroll.au', `LeaveApplications/${encodeURIComponent(application.LeaveApplicationID)}`, {
      method: 'POST',
      body: [{
        ...body,
        LeaveApplicationID: application.LeaveApplicationID,
        LeavePeriods: periods.map((p, i) => ({ PayPeriodStartDate: p.start, PayPeriodEndDate: p.end, LeavePeriodStatus: p.status, NumberOfUnits: hours[i] })),
      }],
    });
    const units = sumUnits(result && result.LeaveApplications && result.LeaveApplications[0]);
    if (Math.abs(units - want) <= 0.01) return { units, corrected: true, from, fix: '' };
    return { units, corrected: false, from, fix: `Xero has ${units}h, it should be ${want}h${periods.length > 1 ? ` (${split})` : ''}` };
  } catch (err) {
    return { units: from, corrected: false, from, fix: `${fix}. Xero would not take the change (${err.message})` };
  }
}

module.exports = { matchLeaveHours, xeroDateToYmd };
