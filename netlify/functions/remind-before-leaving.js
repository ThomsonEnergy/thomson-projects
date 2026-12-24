// Every 15 minutes from 4am to 7pm Sydney (netlify.toml): half an hour before a person's first booked start
// on a job today, one notification (bell and phone) with the gear still to pack for every job they are on that
// day, because all of it is packed at the workshop in the morning (items 197 and 217). One per person per day.
// The gear is what the AI finds on the jobs' checklists (_shared/job-pack-read.js): lines nobody has opened yet
// are read here first, and someone whose lists could not be read is told to read them. A run that was missed is caught up by the next one, never after the start.
// Quotes do not count. Not sent to someone already clocked in to one of the jobs today, or on leave all day.
// create_notification leaves out people who are not active or have turned "Task reminders" off, and
// send-notifications.js puts it on the phone within the minute. A tap opens Home on the card (js/job-today.js).
// Reads schedule_assignments, job_tasks, job_pack_reads, time_entries, leave_requests, notifications. Writes
// job_pack_reads and notifications (kind 'task_reminder', key before-leave:<day>). Called by the schedule only.

const { getAdminClient } = require('./_shared/require-admin');
const { runAgent } = require('./_shared/agent-log');
const { getIntegrationKey } = require('./_shared/get-integration-key');
const { readPacks } = require('./_shared/job-pack-read');
const { sydneyLocalToUtc } = require('./send-notifications');
const LeaveHours = require('../../public/js/leave-hours.js');

const LEAD_MS = 30 * 60000;
const DEFAULT_START = '07:00'; // what the database puts on a booking saved with no start time
const SHOWN = 3; // things named in the notification, then "and 2 more"
const sydneyDay = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });

// Who to remind at this moment: { staff_id, jobs: [{ id, no }] in booked order }, from half an hour before
// their first job of the day until it starts. Quotes and time with no job are left out.
function duePeople(bookings, now) {
  const people = new Map();
  bookings.filter((b) => b.project_id && b.projects && b.projects.job_number)
    .map((b) => ({ ...b, start: sydneyLocalToUtc(b.assignment_date, String(b.start_time || DEFAULT_START).slice(0, 5)) }))
    .sort((a, b) => a.start - b.start)
    .forEach((b) => {
      if (!people.has(b.staff_id)) people.set(b.staff_id, { staff_id: b.staff_id, start: b.start, jobs: [] });
      const { jobs } = people.get(b.staff_id);
      if (!jobs.some((j) => j.id === b.project_id)) jobs.push({ id: b.project_id, no: b.projects.job_number });
    });
  return [...people.values()].filter((p) => now >= p.start - LEAD_MS && now < p.start);
}

const short = (s) => (s.length > 60 ? `${s.slice(0, 57).trim()}...` : s);
function wording(jobs, rows) {
  const packing = jobs.filter((j) => rows.some((r) => r.project_id === j.id));
  const more = rows.length - SHOWN;
  return {
    title: `${rows.length} to pack for ${packing.length === 1 ? `J${packing[0].no}` : `${packing.length} jobs`}`,
    body: `AI suggestion: ${rows.slice(0, SHOWN).map((r) => short(r.things.join(', '))).join(', ')}${more > 0 ? ` and ${more} more` : ''}`,
  };
}

async function read(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function remind(admin, now = Date.now(), getKey = () => getIntegrationKey('anthropic')) {
  const today = sydneyDay(now), key = `before-leave:${today}`;
  const due = duePeople(await read(admin.from('schedule_assignments')
    .select('staff_id, project_id, assignment_date, start_time, projects(job_number)')
    .eq('assignment_date', today).not('project_id', 'is', null)), now);
  if (!due.length) return { quiet: true, summary: 'Nobody starts their first job in the next half hour.' };

  const people = due.map((p) => p.staff_id);
  const [clocked, leave, told] = await Promise.all([
    read(admin.from('time_entries').select('staff_id, project_id').in('staff_id', people).not('project_id', 'is', null)
      .gte('clock_in', new Date(sydneyLocalToUtc(today, '00:00')).toISOString())),
    read(admin.from('leave_requests').select('staff_id, hours').in('staff_id', people).eq('status', 'approved').lte('start_date', today).gte('end_date', today)),
    read(admin.from('notifications').select('user_id').in('user_id', people).eq('dedupe_key', key)),
  ]);
  const started = (p) => clocked.some((c) => c.staff_id === p.staff_id && p.jobs.some((j) => j.id === c.project_id));
  const away = (p) => leave.some((l) => l.staff_id === p.staff_id && !LeaveHours.isPartDay(l));
  const left = due.filter((p) => !started(p) && !away(p) && !told.some((n) => n.user_id === p.staff_id));
  if (!left.length) return { quiet: true, summary: 'Everyone due has been told, has started or is away.' };

  const { rows, unread, unreadJobs } = await readPacks(admin, [...new Set(left.flatMap((p) => p.jobs.map((j) => j.id)))], getKey);
  let sent = 0, failure = null;
  for (const p of left) {
    const open = p.jobs.flatMap((j) => rows.filter((r) => r.project_id === j.id && r.things.length && !r.packed_at));
    const missed = p.jobs.some((j) => unreadJobs.includes(j.id));
    if (!open.length && !missed) continue;
    const { title, body } = open.length ? wording(p.jobs, open) : { title: 'Check what to pack before you leave', body: 'The gear on your checklists could not be read this morning, read the checklist.' };
    const { error } = await admin.rpc('create_notification', {
      p_user: p.staff_id, p_kind: 'task_reminder', p_title: title, p_body: body, p_link: '/home.html?pack=1', p_actor: null, p_dedupe: key,
    });
    if (error) failure = error; else sent += 1;
  }
  if (failure) throw failure; // the others have gone; the next run tries this one again
  return { quiet: !sent, summary: `${sent} reminder(s) to pack before leaving.`, details: unread ? `${unread} checklist line(s) could not be read for gear.` : null };
}

exports.duePeople = duePeople;
exports.wording = wording;
exports.remind = remind;
exports.handler = () => runAgent('remind-before-leaving', () => remind(getAdminClient()));
