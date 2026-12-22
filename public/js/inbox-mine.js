// Inbox > Mine (items 161 and 177): the conversations the signed-in person is handling
// (email_threads.assigned_to, "I've got this"), in every inbox they can see, in three groups:
//   Client replied     they wrote last and nobody has answered: ours to do, never folded or left out
//   Follow up          quiet for company_settings.email_follow_up_days working days or more (Settings > Email Agent)
//   Waiting on client  quiet for less than that; folded to its heading
// Longest wait first. The last two are one row per job or quote (the newest email, the rest behind a
// count), and leave out what needs no answer:
//   isNotice      a booking, invoice, reminder or statement email the client has never written back on,
//                 with nothing typed after it
//   jobsInvoiced  every job it is tagged to is at Invoice Sent, Complete or archived
// Both are worked out when the list loads, so nothing is filed by hand and a job moved back brings its
// emails back. Conversations tagged only as supplier emails (a PO, a materials quote) are not clients
// and stay out. Closing the job or declining the quote marks them Done (close_threads_of_closed_job,
// migration 20270206000000).
//   loadMyEmails(myId)         { threads, groups: [{ key, title, empty, cls, folds, rows: [{ thread, others }] }] }
//   myEmailsHtml(my, opts)     the groups as rows for inbox.html, which binds the taps
//   countMyClientReplies(myId) how many clients have replied: the side list, and Home > Waiting on us
// Loaded by inbox.html and home.html after supabase-client.js; myEmailsHtml uses addrName, addrShort,
// timeAgo and whenShort from inbox.html. Reads email_threads (RLS decides which), emails,
// email_job_links, schedule_emails, invoice_events, company_settings, public_holidays. Writes nothing.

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

// The jobs and quotes a conversation is tagged to as the client's
const clientProjects = (t) => t.email_job_links.filter((l) => l.kind === 'client' && l.projects).map((l) => l.projects);

// A notice nobody needs to answer. Never one the client has written on, nor one we wrote again on
// afterwards (a question typed under it). "Pick a time" is a question until they pick or we withdraw it,
// and when they decline every time we owe them new ones. The subject catches invoices sent before their
// history was kept, and statements.
const NOTICE_SUBJECT = /^(re:\s*)?(invoice \S*\d|reminder: invoice |statement from thomson energy)/i;
function isNotice(t) {
  if (t.theirs.length) return false;
  const booking = [...t.schedule_emails].sort((a, b) => String(b.sent_at).localeCompare(String(a.sent_at)))[0];
  if (booking && booking.kind === 'time_offer' && !['picked', 'withdrawn'].includes((booking.schedule_time_offers || {}).status)) return false;
  const sentAt = [...t.schedule_emails.map((s) => s.sent_at), ...t.invoice_events.map((e) => e.created_at)];
  if (!sentAt.length && !NOTICE_SUBJECT.test(t.subject || '')) return false;
  const noticeAt = Math.max(...(sentAt.length ? sentAt : t.first.map((e) => e.sent_at)).map((at) => new Date(at).getTime()));
  return new Date(t.last_message_at || 0).getTime() <= noticeAt + 2 * 60000; // recorded a moment after it went
}
// Tagged only to a quote: it stays until the quote closes.
function jobsInvoiced(t) {
  const projects = clientProjects(t);
  return projects.some((p) => p.job_number) && projects.every((p) => ['awaiting_payment', 'complete', 'archived'].includes(p.pipeline_stage));
}

// One row per job: the newest conversation, with the older ones on the same job or quote behind it.
function foldByJob(threads) {
  const rows = [], byProject = new Map();
  [...threads].sort((a, b) => String(myEmailSince(b)).localeCompare(String(myEmailSince(a)))).forEach((t) => {
    const ids = clientProjects(t).map((p) => p.id);
    let row = ids.map((id) => byProject.get(id)).find(Boolean);
    if (row) row.others.push(t);
    else rows.push(row = { thread: t, others: [] });
    ids.forEach((id) => { if (!byProject.has(id)) byProject.set(id, row); });
  });
  return rows;
}

async function loadMyEmails(myId) {
  const [{ data: all, error }, { data: cs }, { data: hols }] = await Promise.all([
    myEmailsQuery(myId, '*, clients(name), email_job_links(kind, project_id, projects(id, name, job_number, quote_number, client_name, pipeline_stage)), schedule_emails(kind, sent_at, schedule_time_offers(status)), invoice_events(created_at), theirs:emails!emails_thread_id_fkey(id), first:emails!emails_thread_id_fkey(sent_at)')
      .eq('theirs.direction', 'inbound').limit(1, { referencedTable: 'theirs' })
      .order('sent_at', { referencedTable: 'first' }).limit(1, { referencedTable: 'first' }),
    supabaseClient.from('company_settings').select('email_follow_up_days').eq('id', 1).maybeSingle(),
    supabaseClient.from('public_holidays').select('holiday_date'),
  ]);
  if (error) throw error;
  const data = all.filter(withClient);
  const followUp = (cs && cs.email_follow_up_days) || 3;
  const holidays = new Set((hols || []).map((h) => h.holiday_date));
  const longestFirst = (a, b) => String(myEmailSince(a.thread)).localeCompare(String(myEmailSince(b.thread)));
  const replied = data.filter(clientRepliedLast).map((thread) => ({ thread, others: [] })).sort(longestFirst);
  const quiet = foldByJob(data.filter((t) => !clientRepliedLast(t) && !isNotice(t) && !jobsInvoiced(t))).sort(longestFirst);
  const isDue = (r) => workingDaysSince(myEmailSince(r.thread), holidays) >= followUp;
  const groups = [
    { key: 'replied', title: 'Client replied', cls: 'waiting', rows: replied, empty: 'No client is waiting on you.' },
    { key: 'chase', title: 'Follow up', cls: 'onit', rows: quiet.filter(isDue), empty: 'Nobody to chase.' },
    { key: 'quiet', title: 'Waiting on client', cls: '', folds: true, rows: quiet.filter((r) => !isDue(r)), empty: 'You are not waiting on anyone.' },
  ];
  return { groups, threads: groups.flatMap((g) => g.rows.flatMap((r) => [r.thread, ...r.others])) };
}

// opts: activeId, latest (thread id to its newest email), open (a Set: 'quiet' and the thread ids whose
// count was tapped), chips(threadId) and acts(thread) from the page, myId and staffName(id).
// Taps: data-id opens a conversation, data-fold opens a group or a count, data-chase drafts a follow up.
function myEmailsHtml(my, { activeId, latest, open, chips, acts, myId, staffName }) {
  const cls = (t, extra) => `ib-row ${extra} ${t.id === activeId ? 'active' : ''} ${t.is_read ? '' : 'unread'}`;
  const nameOf = (t, replied) => {
    const l = latest[t.id];
    const client = (t.clients && t.clients.name) || (clientProjects(t).find((p) => p.client_name) || {}).client_name || '';
    if (!replied) return escapeHtml(client || (l && addrName(l.direction === 'outbound' ? (l.to_addresses || [])[0] : l.from_address)) || 'unknown');
    const from = l ? addrShort(l.from_address) : '';
    return escapeHtml(from || client || 'unknown') + (from && client && from !== client ? ` <span style="color:var(--muted); font-weight:400;">&middot; ${escapeHtml(client)}</span>` : '');
  };
  // an older email on the same job, under its row: the subject, and who of us wrote it when
  const under = (t) => {
    const l = latest[t.id];
    const by = l && l.direction === 'outbound' && l.created_by && l.created_by !== myId ? staffName(l.created_by).split(' ')[0] : 'You';
    return `<a class="${cls(t, 'under')}" data-id="${t.id}" title="${escapeHtml(t.subject || '')}"><span class="who">${escapeHtml(t.subject || '(no subject)')}</span><span class="when">${escapeHtml(by)} wrote ${whenShort(myEmailSince(t))}</span></a>`;
  };
  const row = (g) => ({ thread: t, others }) => {
    const count = others.length + 1, isOpen = open.has(t.id);
    return `<a class="${cls(t, g.key === 'chase' ? 'chase' : '')}" data-id="${t.id}" title="${escapeHtml(t.subject || '')}">`
      + `<span class="who">${nameOf(t, g.key === 'replied')}</span><span class="when ${g.cls}">${timeAgo(myEmailSince(t)).replace(' ago', '')}</span>`
      + `<span class="mid"><span class="subj">${escapeHtml(t.subject || '(no subject)')}</span>`
      + (others.length ? `<button type="button" class="chip count" data-fold="${t.id}" aria-expanded="${isOpen}">${count} emails</button>` : '')
      + myEmailJobChips(t) + chips(t.id) + '</span>'
      + (g.key === 'chase' ? `<button type="button" class="secondary chase-btn" data-chase="${t.id}" title="Writes a short follow up for you to check and send">Follow up</button>` : '')
      + acts(t) + '</a>' + (isOpen ? others.map(under).join('') : '');
  };
  return my.groups.map((g) => {
    const shut = g.folds && !open.has(g.key);
    const inside = `<span>${g.folds ? `<span class="fold-arrow">&#9656;</span> ` : ''}${g.title}</span><span class="n ${g.rows.length ? g.cls : ''}">${g.rows.length}</span>`;
    return (g.folds ? `<button type="button" class="job-group mine" data-fold="${g.key}" aria-expanded="${!shut}">${inside}</button>` : `<div class="job-group mine ${g.rows.length ? g.cls : ''}">${inside}</div>`)
      + (shut ? '' : g.rows.map(row(g)).join('') || `<p class="subtitle" style="padding:8px 10px;">${g.empty}</p>`);
  }).join('');
}

function myEmailJobChips(t) {
  return (t.email_job_links || []).filter((l) => l.projects)
    .map((l) => `<span class="chip" title="${escapeHtml(l.projects.name || '')}">${escapeHtml(projectRef(l.projects).split(' - ')[0])}</span>`).join('');
}
