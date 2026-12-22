// Inbox > Mine (item 161): every open conversation the signed-in person is handling
// (email_threads.assigned_to, "I've got this"), in every inbox they can see, in two groups:
//   Client replied     they wrote last and nobody has answered: ours to do, oldest first
//   Waiting on client  we wrote last: how long ago, orange "Follow up" once it has been
//                      company_settings.email_follow_up_days working days (Settings > Email Agent)
// Conversations tagged only as supplier emails (a PO, a materials quote) are not clients and stay out.
// Nothing to file by hand: a reply moves the row down, their answer moves it back up, and closing the
// job or declining the quote takes it out (close_threads_of_closed_job, migration 20270206000000).
//   loadMyEmails(myId)         { groups: [{ title, empty, threads }], status(thread) } for inbox.html
//   countMyClientReplies(myId) how many clients have replied: the side list, and Home > Waiting on us
//   myEmailJobChips(thread)    the J or Q number chips on a row
// Loaded by inbox.html and home.html after supabase-client.js. Reads email_threads (RLS decides which),
// email_job_links, company_settings, public_holidays. Writes nothing.

const myEmailsQuery = (myId, select) => supabaseClient.from('email_threads').select(select)
  .eq('assigned_to', myId).eq('is_done', false).eq('is_supplier_bill', false).order('last_message_at', { nullsFirst: false }).limit(1000);
const withClient = (t) => !t.email_job_links.length || t.email_job_links.some((l) => !['supplier', 'materials_quote'].includes(l.kind));

// The same rule as Priority: they wrote last, and nobody has emailed them another way (item 80).
async function countMyClientReplies(myId) {
  const { data, error } = await myEmailsQuery(myId, 'id, email_job_links(kind)').eq('last_direction', 'inbound').is('answered_at', null);
  if (error) throw error;
  return data.filter(withClient).length;
}
const clientRepliedLast = (t) => t.last_direction === 'inbound' && !t.answered_at;
// When the wait started: their email, or our last word to them.
const myEmailSince = (t) => (t.last_direction === 'inbound' && t.answered_at) || t.last_message_at || t.created_at;

// Working days since a moment (Sydney dates): weekends and public holidays never count, nor the day itself.
function workingDaysSince(iso, holidays, now = new Date()) {
  const day = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const today = day(now);
  let n = 0;
  for (const d = new Date(day(iso) + 'T00:00:00Z'); ;) {
    d.setUTCDate(d.getUTCDate() + 1);
    const key = d.toISOString().slice(0, 10);
    if (key > today) return n;
    if (d.getUTCDay() % 6 !== 0 && !holidays.has(key)) n++;
  }
}

async function loadMyEmails(myId) {
  const [{ data: all, error }, { data: cs }, { data: hols }] = await Promise.all([
    myEmailsQuery(myId, '*, clients(name), email_job_links(kind, project_id, projects(id, name, job_number, quote_number))'),
    supabaseClient.from('company_settings').select('email_follow_up_days').eq('id', 1).maybeSingle(),
    supabaseClient.from('public_holidays').select('holiday_date'),
  ]);
  if (error) throw error;
  const data = all.filter(withClient);
  const followUp = (cs && cs.email_follow_up_days) || 3;
  const holidays = new Set((hols || []).map((h) => h.holiday_date));
  const oldestFirst = (a, b) => String(myEmailSince(a)).localeCompare(String(myEmailSince(b)));
  const replied = data.filter(clientRepliedLast).sort(oldestFirst);
  const waiting = data.filter((t) => !clientRepliedLast(t)).sort(oldestFirst);
  const status = (t) => {
    const ago = timeAgo(myEmailSince(t));
    if (clientRepliedLast(t)) return { cls: 'waiting', text: `Replied ${ago}` };
    return workingDaysSince(myEmailSince(t), holidays) >= followUp
      ? { cls: 'onit', text: `Follow up: ${ago}` } : { cls: '', text: `We wrote ${ago}` };
  };
  return {
    status,
    groups: [
      { title: 'Client replied', hot: true, threads: replied, empty: 'No client is waiting on you.' },
      { title: 'Waiting on client', hot: false, threads: waiting, empty: 'You are not waiting on anyone.' },
    ],
  };
}

function myEmailJobChips(t) {
  return (t.email_job_links || []).filter((l) => l.projects)
    .map((l) => `<span class="chip" title="${escapeHtml(l.projects.name || '')}">${escapeHtml(projectRef(l.projects).split(' - ')[0])}</span>`).join('');
}
