const { getAdminClient } = require('./_shared/require-admin');
const { deliverPending } = require('./_shared/push');
const { runAgent } = require('./_shared/agent-log');

// Runs every minute (netlify.toml). Four jobs:
//  1. Timed reminders: a meeting action (job_tasks.remind_at) whose reminder time
//     has come becomes a "task_reminder" notification for whoever it is assigned to.
//  2. Phone push: sends every new notification row to its owner's subscribed
//     devices. (Rows themselves are made by database triggers when things happen.)
//  3. Tidy (backlog 138): tidy_notifications() removes bell rows nobody needs any more:
//     replaced by a newer one, dealt with by anyone, past their date, or news a week old.
//  4. Urgent messages (item 162): one not seen an hour on is pushed to the phone once more.

async function createDueReminders(admin) {
  const now = new Date();
  const { data: tasks, error } = await admin.from('job_tasks')
    .select('id, description, assigned_to_user_id, project_id, meeting_id, remind_at, remind_notified_at')
    .eq('completed', false).not('assigned_to_user_id', 'is', null)
    .lte('remind_at', now.toISOString()).gt('remind_at', new Date(now.getTime() - 14 * 86400000).toISOString());
  if (error) throw error;
  const due = (tasks || []).filter(t => !t.remind_notified_at || new Date(t.remind_notified_at) < new Date(t.remind_at));
  for (const t of due) {
    const link = t.meeting_id ? `/meetings.html?id=${t.meeting_id}` : (t.project_id ? `/project.html?id=${t.project_id}` : '/tasks.html');
    await admin.rpc('create_notification', {
      p_user: t.assigned_to_user_id, p_kind: 'task_reminder', p_title: 'Reminder: ' + t.description, p_body: 'This is due for follow-up. Tick it off when it is done.',
      p_link: link, p_actor: null, p_dedupe: `remind:${t.id}:${new Date(t.remind_at).getTime()}`,
    });
    await admin.from('job_tasks').update({ remind_notified_at: now.toISOString() }).eq('id', t.id);
  }
  return due.length;
}

// Call requests from the website are saved with the caller's chosen date and
// time as plain local (Sydney) values, so work out the real moment they mean,
// including daylight saving.
function sydneyLocalToUtc(dateStr, timeStr) {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = timeStr.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offsetAt = (ms) => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Australia/Sydney', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms));
    const p = Object.fromEntries(parts.filter(x => x.type !== 'literal').map(x => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms;
  };
  return guess - offsetAt(guess - offsetAt(guess));
}

// A call request becomes a "call_reminder" notification from 15 minutes before its time (and for up
// to 15 minutes after, in case a run was missed): for whoever claimed it, or Admin, Finance and Sales
// when nobody has (item 123 B3). The dedupe key means each person gets it once.
const PRICING_ROLES = ['admin', 'finance', 'sales']; // the same roles as is_pricing_role()
async function createDueCallReminders(admin) {
  const now = Date.now();
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const { data: calls, error } = await admin.from('callback_requests')
    .select('id, name, phone, requested_date, requested_time, claimed_by')
    .in('status', ['pending', 'scheduled'])
    .gte('requested_date', day(now - 2 * 86400000)).lte('requested_date', day(now + 2 * 86400000));
  if (error) throw error;
  const due = (calls || []).filter((c) => {
    const start = sydneyLocalToUtc(c.requested_date, c.requested_time);
    return now >= start - 15 * 60000 && now <= start + 15 * 60000;
  });
  if (!due.length) return 0;
  let office = null;
  if (due.some((c) => !c.claimed_by)) {
    const { data: people } = await admin.from('profiles').select('id').in('role', PRICING_ROLES).eq('active', true);
    office = (people || []).map((p) => p.id);
  }
  let made = 0;
  for (const c of due) {
    const at = new Date(sydneyLocalToUtc(c.requested_date, c.requested_time)).toLocaleTimeString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' });
    const who = c.claimed_by ? [c.claimed_by] : office;
    for (const user of who) {
      await admin.rpc('create_notification', {
        p_user: user, p_kind: 'call_reminder', p_title: `Call ${c.name || 'the customer'} at ${at}`,
        p_body: `${c.phone ? c.phone + ' - ' : ''}${c.claimed_by ? 'starting soon' : 'nobody has claimed it yet'}`, p_link: '/home.html', p_actor: null, p_dedupe: `callback:${c.id}:${user}`,
      });
      made++;
    }
  }
  return made;
}

// Clearing pushed_at hands the row back to deliverPending below; reminded_at makes it once only. The
// two days match deliverPending's own window.
async function remindUnseenUrgent(admin) {
  const now = Date.now();
  const { data, error } = await admin.from('notifications').update({ reminded_at: new Date(now).toISOString(), pushed_at: null })
    .eq('kind', 'urgent').is('read_at', null).is('reminded_at', null).not('pushed_at', 'is', null)
    .lt('created_at', new Date(now - 3600000).toISOString()).gt('created_at', new Date(now - 2 * 86400000).toISOString()).select('id');
  if (error) throw error;
  return (data || []).length;
}

exports.sydneyLocalToUtc = sydneyLocalToUtc;
// Reports to the ops manager (_shared/agent-log.js) as a heartbeat only: runs every minute,
// so only failures are logged.
exports.handler = () => runAgent('send-notifications', async () => {
  const admin = getAdminClient();
  const reminders = await createDueReminders(admin);
  const callReminders = await createDueCallReminders(admin);
  const urgentReminders = await remindUnseenUrgent(admin);
  const pushed = await deliverPending(admin);
  const { data: tidied, error: tidyErr } = await admin.rpc('tidy_notifications');
  if (tidyErr) throw tidyErr;
  // housekeeping: read notifications older than 60 days, any older than 180
  await admin.from('notifications').delete().lt('created_at', new Date(Date.now() - 180 * 86400000).toISOString());
  await admin.from('notifications').delete().not('read_at', 'is', null).lt('created_at', new Date(Date.now() - 60 * 86400000).toISOString());
  return { quiet: true, response: { statusCode: 200, body: JSON.stringify({ ok: true, reminders, callReminders, urgentReminders, pushed, tidied }) } };
});
