// A TAFE day is always 8 paid hours: 7:00am to 3:30pm with a 30 minute unpaid
// break at 12:00, saved as ONE entry with break_minutes on it (paid hours are
// clock-out minus clock-in minus the break, the same as a clock-out), so the
// day adds up to exactly 8 hours, which is what payroll counts (bug M9).
// Refuses to double up on time already logged that day. Throws on any problem. Returns false when
// nothing was saved because the day comes to over 12 hours and the person said that is not right.
// Who calls it: timesheets.html (+ TAFE day, and its day editor fills in the same times) and my-day.html (TAFE on the Clock card). Needs
// supabase-client.js (supabaseClient, longDayOk). Writes time_entries.
const TAFE_DAY = { start: '07:00', breakStart: '12:00', end: '15:30' };
async function createTafeDay(staffId, dateStr) {
  const t = (hhmm) => new Date(`${dateStr}T${hhmm}:00`);
  const { data: clash, error: clashErr } = await supabaseClient.from('time_entries').select('id')
    .eq('staff_id', staffId).lt('clock_in', t(TAFE_DAY.end).toISOString()).or(`clock_out.is.null,clock_out.gt.${t(TAFE_DAY.start).toISOString()}`);
  if (clashErr) throw clashErr;
  if (clash && clash.length) throw new Error('You already have time logged during that day. Open the day from your week list to change it, or remove it first.');
  const shift = { clock_in: t(TAFE_DAY.start).toISOString(), clock_out: t(TAFE_DAY.end).toISOString() };
  if (!(await longDayOk({ staffId, added: [shift] }))) return false;
  const { error } = await supabaseClient.from('time_entries').insert({
    staff_id: staffId, project_id: null, time_category: 'tafe', notes: 'TAFE', ...shift,
    break_taken: true, break_start: t(TAFE_DAY.breakStart).toISOString(), break_minutes: 30, break_skip_reason: null,
  });
  if (error) throw error;
  return true;
}
