// Every 15 minutes from 4am to 7pm Sydney (netlify.toml): half an hour before a person's booked
// start on a job today, one notification (bell and phone) when something on that job's Before you leave
// list is still not ticked (item 197). One per person per job per day, so two jobs in a day are one each
// at their own time. A run that was missed is caught up by the next one, never after the start.
// Not sent for a quote, to someone already clocked in to that job today, or to someone on leave all day.
// create_notification leaves out people who are not active or have turned "Task reminders" off, and
// send-notifications.js puts it on the phone within the minute.
// Reads schedule_assignments, job_tasks, time_entries, leave_requests, notifications. Writes
// notifications (kind 'task_reminder', key before-leave:<job>:<day>). Called by the schedule only.

const { getAdminClient } = require('./_shared/require-admin');
const { runAgent } = require('./_shared/agent-log');
const { sydneyLocalToUtc } = require('./send-notifications');
const LeaveHours = require('../../public/js/leave-hours.js');

const LEAD_MS = 30 * 60000;
const DEFAULT_START = '07:00'; // what the database puts on a booking saved with no start time
const SHOWN = 3; // things named in the notification, then "and 2 more"
const sydneyDay = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
const keyOf = (b) => `${b.staff_id} ${b.project_id}`;

// Which of today's bookings to remind about at this moment: the person's first one on each job, from half
// an hour before it starts until it starts. Quotes and time with no job are left out.
function dueBookings(bookings, now) {
  const first = new Map();
  for (const b of bookings) {
    if (!b.project_id || !b.projects || !b.projects.job_number) continue;
    const start = sydneyLocalToUtc(b.assignment_date, String(b.start_time || DEFAULT_START).slice(0, 5));
    const had = first.get(keyOf(b));
    if (!had || start < had.start) first.set(keyOf(b), { staff_id: b.staff_id, project_id: b.project_id, job_number: b.projects.job_number, start });
  }
  return [...first.values()].filter((b) => now >= b.start - LEAD_MS && now < b.start);
}

// The words. A line brought over from an earlier job is saved as "From J7001: ...", as js/task-core.js reads it.
const FROM = /^From ([JQ]\d+|an earlier job): /;
const short = (t) => {
  const s = (t.source_task_id ? t.description.replace(FROM, '') : t.description).trim();
  return s.length > 60 ? `${s.slice(0, 57).trim()}...` : s;
};
function wording(jobNumber, open) {
  const more = open.length - SHOWN;
  return {
    title: `J${jobNumber}: ${open.length} to pack before you leave`,
    body: open.slice(0, SHOWN).map(short).join(', ') + (more > 0 ? ` and ${more} more` : ''),
  };
}

async function read(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function remind(admin, now = Date.now()) {
  const today = sydneyDay(now);
  const due = dueBookings(await read(admin.from('schedule_assignments')
    .select('staff_id, project_id, assignment_date, start_time, projects(job_number)')
    .eq('assignment_date', today).not('project_id', 'is', null)), now);
  if (!due.length) return { quiet: true, summary: 'Nobody starts a job in the next half hour.' };

  const jobs = [...new Set(due.map((b) => b.project_id))], people = [...new Set(due.map((b) => b.staff_id))];
  const dedupe = (b) => `before-leave:${b.project_id}:${today}`;
  const [tasks, clocked, leave, told] = await Promise.all([
    // the same lines as Before you leave on the job page: gear under a task too, not what is saved for the next visit
    read(admin.from('job_tasks').select('project_id, description, source_task_id').in('project_id', jobs)
      .eq('task_type', 'leaving').eq('completed', false).eq('for_next_visit', false)
      .order('starred', { ascending: false }).order('sort_order', { ascending: true, nullsFirst: false }).order('created_at')),
    read(admin.from('time_entries').select('staff_id, project_id').in('staff_id', people).in('project_id', jobs)
      .gte('clock_in', new Date(sydneyLocalToUtc(today, '00:00')).toISOString())),
    read(admin.from('leave_requests').select('staff_id, hours').in('staff_id', people).eq('status', 'approved').lte('start_date', today).gte('end_date', today)),
    read(admin.from('notifications').select('user_id, dedupe_key').in('user_id', people).in('dedupe_key', [...new Set(due.map(dedupe))])),
  ]);
  const started = new Set(clocked.map(keyOf));
  const away = new Set(leave.filter((l) => !LeaveHours.isPartDay(l)).map((l) => l.staff_id));
  const done = new Set(told.map((n) => `${n.user_id} ${n.dedupe_key}`));

  const sent = new Map(); // job number: how many people
  let failure = null;
  for (const b of due) {
    const open = tasks.filter((t) => t.project_id === b.project_id);
    if (!open.length || started.has(keyOf(b)) || away.has(b.staff_id) || done.has(`${b.staff_id} ${dedupe(b)}`)) continue;
    const { title, body } = wording(b.job_number, open);
    const { error } = await admin.rpc('create_notification', {
      p_user: b.staff_id, p_kind: 'task_reminder', p_title: title, p_body: body, p_link: `/project.html?id=${b.project_id}`, p_actor: null, p_dedupe: dedupe(b),
    });
    if (error) failure = error; else sent.set(b.job_number, (sent.get(b.job_number) || 0) + 1);
  }
  if (failure) throw failure; // the others have gone; the next run tries this one again
  const total = [...sent.values()].reduce((a, n) => a + n, 0);
  return { quiet: !total, summary: `${total} reminder(s) to pack before leaving.`, details: [...sent].map(([job, n]) => `J${job}: ${n}`).join(', ') || null };
}

exports.dueBookings = dueBookings;
exports.remind = remind;
exports.handler = () => runAgent('remind-before-leaving', () => remind(getAdminClient()));
