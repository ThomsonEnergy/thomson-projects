// Home > Needs attention (items 180 and 225): what is read and what counts as this person's own. How the
// lines look and what their buttons do is js/home-steps.js.
//   attentionItems({ id, role, name })   reads every check at once and gives back { mine, held, office, signoffs, failed }
//     mine      this person's own lines, in the order they show: jobs to book, quotes to finish, tasks (late ones
//               first), their timesheet, their contract; for the crew the not complete jobs they worked on.
//               { group, id, badge, late, words, sub, href, step (the my_next_steps row, for Assign and Book), task }
//     held      for whoever owns the bookings: one per other person with jobs to book, { name, n, oldest, late }
//     office    one per type of everyone's work: { key, words, late (how many), href } or, when no page lists
//               them, { ..., rows: [{ words, href }] } to unfold. Finance and Sales have the types they always had
//     signoffs  jobs not done as expected (item 218, js/signoff-office.js draws them, with their Ask buttons)
//     failed    a read did not come back, so its lines are missing and nothing here may say All done
//   attentionSummary(data)   { count, late, line } for the closed tile: the person's own lines only
// Red (late) is past the days quiet limit in Settings (my_next_steps works it out) or past a date.
// Words are plain text here and escaped where they are drawn. Tags have their own tile (js/home-tags.js).
// Who calls it: home.html. Needs supabase-client.js first (supabaseClient, projectRef, sydneyDateKey,
// findTimesheetProblems). Reads rpc my_next_steps and job_wrapups_missing, job_tasks, company_settings, invoices,
// time_entries, customer_assets, asset_reminder_log, job_variation_entries, leave_requests,
// employee_contracts, profiles, company_credentials and profile_licences. Writes nothing.

const ATTENTION_GROUPS = [ // word: how the closed tile counts the group ("4 to book, 1 quote")
  { key: 'book', title: 'To book', word: ['to book', 'to book'] },
  { key: 'incomplete', title: 'Jobs not complete', word: ['job not complete', 'jobs not complete'] },
  { key: 'quote', title: 'Quotes to finish', word: ['quote', 'quotes'] },
  { key: 'task', title: 'Your tasks', word: ['task', 'tasks'] },
  { key: 'timesheet', title: 'Your timesheet', word: ['timesheet', 'timesheets'] },
  { key: 'contract', title: 'Your contract', word: ['contract', 'contracts'] },
];

const naDays = (n) => (n < 1 ? 'today' : `${n} day${n === 1 ? '' : 's'}`);
const naUpper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const naDate = (key) => new Date(`${key}T12:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
const naRef = (p) => [p.job_number ? `J${p.job_number}` : p.quote_number ? `Q${p.quote_number}` : '', p.name].filter(Boolean).join(' ') || 'Job';

async function attentionItems({ id: me, role, name: myName }) {
  // Date checks use the Sydney date, whatever the device clock says.
  const today = sydneyDateKey(new Date());
  const in30 = sydneyDateKey(new Date(Date.now() + 30 * 86400000));
  const daysTo = (key) => Math.round((new Date(`${key}T00:00:00Z`) - new Date(`${today}T00:00:00Z`)) / 86400000);
  const since = (iso) => (iso ? -daysTo(sydneyDateKey(new Date(iso))) : 0);
  const isPricing = isPricingRole(role), isFinance = isFinanceRole(role), isAdmin = role === 'admin';
  const none = { data: null };
  const sb = supabaseClient;

  // Overlapping entries and forgotten clock-outs: your own, or everyone's for Admin and Finance. The names
  // need the problems first, so this one is its own little chain.
  const timesheetProblems = async () => {
    const { overlaps, stale } = await findTimesheetProblems({ staffId: isFinance ? null : me });
    const ids = [...new Set([...overlaps.map((o) => o.staffId), ...stale.map((s) => s.staff_id)])].filter((id) => id !== me);
    const { data: people } = ids.length ? await sb.from('profiles').select('id, full_name').in('id', ids) : { data: [] };
    return { data: { overlaps, stale, people: people || [] } };
  };
  const tasks = () => sb.from('job_tasks')
    .select('id, description, due_date, remind_at, completed, urgent, project_id, parent_task_id, assigned_to_user_id, assigned_to_role, created_at, projects(name, job_number, quote_number), meetings(id, title)')
    .eq('completed', false).eq('for_next_visit', false).or(`assigned_to_user_id.eq.${me},assigned_to_role.eq.${role}`).order('created_at');

  // Every check is independent, so they all go out at once; a failed one only leaves its own lines out.
  const queries = {
    steps: sb.rpc('my_next_steps'),
    bookings: isPricing ? sb.from('company_settings').select('bookings_owner_id').eq('id', 1).maybeSingle() : none,
    signoffs: isPricing ? loadJsOnce('/js/signoff-office.js?v=3', () => !!window.signoffOffice).then(() => signoffOffice.missing()) : none,
    tasks: window.teTasks ? teTasks.steady(tasks) : tasks(), // steady: never read in the middle of a tick
    toConfirm: sb.from('job_tasks').select('id, meeting_id, meetings!inner(created_by)').eq('completed', true).is('followed_up_at', null).eq('meetings.created_by', me),
    timesheets: timesheetProblems(),
    myContract: sb.from('employee_contracts').select('status').eq('profile_id', me).maybeSingle(),
    invoices: isPricing ? sb.from('invoices').select('id, invoice_number, sent_at').is('paid_at', null) : none,
    toBill: isPricing ? sb.from('job_variation_entries').select('project_id, created_at, projects(id, name, job_number)').eq('status', 'to_bill') : none,
    assets: isPricing ? sb.from('customer_assets').select('id, next_service_due, service_interval_months, warranty_expires, clients(email)').eq('status', 'active').eq('reminders_paused', false) : none,
    assetLog: isPricing ? sb.from('asset_reminder_log').select('asset_id, kind').gte('sent_at', new Date(Date.now() - 60 * 86400000).toISOString()) : none,
    leave: isFinance ? sb.from('leave_requests').select('id, created_at, start_date, profiles!leave_requests_staff_id_fkey(full_name)').eq('status', 'pending') : none,
    contracts: isFinance ? sb.from('employee_contracts').select('profile_id, status') : none,
    staff: isFinance ? sb.from('profiles').select('id, full_name, active') : none,
    credentials: isAdmin ? sb.from('company_credentials').select('name, expiry_date, notes').lte('expiry_date', in30) : none,
    licences: isAdmin ? sb.from('profile_licences').select('profile_id, licence_name, expiry_date, notes').lte('expiry_date', in30) : none,
  };
  const r = {}, bad = {};
  await Promise.all(Object.keys(queries).map(async (k) => {
    try {
      const { data, error } = await queries[k];
      if (error) throw error;
      r[k] = data;
    } catch (err) { bad[k] = true; console.error(`Needs attention check ${k} failed:`, err); }
  }));
  delete bad.bookings; // only says where the other people's jobs to book show

  const mine = [], held = [], office = [];
  // One line for a type. rows: { words, href, days, late }, oldest first. what(n) says how many. all: the page
  // that lists them; without one the line unfolds.
  const line = (key, rows, what, all) => {
    if (!rows.length) return;
    const late = rows.filter((x) => x.late).length, oldest = Math.max(...rows.map((x) => x.days ?? -1));
    if (rows.length === 1) office.push({ key, late, words: rows[0].words, href: rows[0].href });
    else office.push({ key, late, words: what(rows.length) + (oldest >= 0 ? `, oldest ${naDays(oldest)}` : ''), ...(all ? { href: all } : { rows }) });
  };

  // ---------- quotes and jobs with a next step (my_next_steps gives them oldest first) ----------
  const steps = r.steps || [], ofKind = (kind) => steps.filter((s) => s.kind === kind);
  const people = new Map(steps.map((s) => [s.person_id, s.person || 'Someone']));
  const first = (name) => { // "Nathan", or the whole name when two people share it
    const one = String(name || 'Someone').trim().split(/\s+/)[0];
    return [...new Set([...people.values(), myName])].filter((n) => String(n || '').trim().split(/\s+/)[0] === one).length > 1 ? name : one;
  };
  const jobHref = (s) => `/project.html?id=${s.id}`, quoteHref = (s) => `${jobHref(s)}&tab=quote`;
  const own = (s, group, sub, href) => mine.push({ group, id: s.id, badge: naUpper(naDays(s.days)), late: s.late, words: naRef(s), sub, href, step: s });
  const quotedBy = (s) => (s.quoted_by ? `Quoted by ${s.quoted_by === myName ? 'you' : first(s.quoted_by)}` : '');
  const stageWords = (s) => (s.stage === 'job_not_complete' || s.kind === 'not_complete' ? `Not complete${s.reason ? `: "${s.reason}"` : ''}` : 'Ready to book');
  ofKind('book').filter((s) => s.mine).forEach((s) => own(s, 'book', [stageWords(s), quotedBy(s)].filter(Boolean).join('. '), jobHref(s)));
  ofKind('not_complete').forEach((s) => own(s, 'incomplete', s.reason ? `"${s.reason}"` : s.client_address || '', jobHref(s)));
  ofKind('quote').filter((s) => s.mine).forEach((s) => own(s, 'quote', s.client_name ? `For ${[s.client_name, s.client_address].filter(Boolean).join(', ')}` : s.client_address || '', quoteHref(s)));

  const row = (s, href) => ({ words: `${naRef(s)}, with ${first(s.person)}, ${naDays(s.days)}`, href: href(s), days: s.days, late: s.late });
  const booksOfOthers = ofKind('book').filter((s) => !s.mine);
  if (r.bookings && r.bookings.bookings_owner_id === me) {
    people.forEach((name, id) => {
      const theirs = booksOfOthers.filter((s) => s.person_id === id);
      if (theirs.length) held.push({ name: first(name), n: theirs.length, oldest: Math.max(...theirs.map((s) => s.days)), late: theirs.some((s) => s.late) });
    });
  } else if (isAdmin) line('book', booksOfOthers.map((s) => row(s, jobHref)), (n) => `${n} jobs to book with others`);
  line('quotes', ofKind('quote').filter((s) => !s.mine).map((s) => row(s, quoteHref)), (n) => `${n} quotes with others`, '/quotes.html?person=others');

  // ---------- your tasks: late ones first, then by date, the ones with no date last ----------
  const dueIn = (t) => (t.due_date ? daysTo(t.due_date) : null);
  const reminded = (t) => !!t.remind_at && new Date(t.remind_at) <= new Date();
  const rank = (t) => (t.due_date && t.due_date <= today ? 0 : reminded(t) ? 1 : t.due_date ? 2 : 3);
  (r.tasks || []).filter((t) => t.assigned_to_user_id === me || !t.assigned_to_user_id)
    .sort((a, b) => rank(a) - rank(b) || String(a.due_date || '').localeCompare(String(b.due_date || '')) || (a.created_at < b.created_at ? -1 : 1))
    .forEach((t) => {
      const due = dueIn(t), late = due !== null && due < 0;
      mine.push({
        group: 'task', id: t.id, task: t, late, href: `/tasks.html?task=${t.id}`, words: t.description || 'Task', urgent: t.urgent,
        badge: due === null ? 'No date' : due > 0 ? new Date(`${t.due_date}T12:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : naUpper(naDays(-due)),
        sub: [late ? `Was due ${naDate(t.due_date)}` : due === 0 ? 'Due today' : due ? `Due ${naDate(t.due_date)}` : '', reminded(t) && !late && 'Reminder due',
          t.projects && naRef(t.projects), t.meetings && `Meeting: ${t.meetings.title}`, !t.assigned_to_user_id && `Anyone in ${naUpper(role)}`].filter(Boolean).join(', '),
      });
    });
  const confirm = r.toConfirm || [], meetings = new Set(confirm.map((t) => t.meeting_id));
  if (confirm.length) {
    mine.push({
      group: 'task', id: 'confirm', badge: 'Done', words: `${confirm.length} meeting follow-up${confirm.length === 1 ? '' : 's'} to confirm`,
      sub: 'Ticked off, waiting for you to confirm', href: meetings.size === 1 ? `/meetings.html?id=${confirm[0].meeting_id}` : '/meetings.html',
    });
  }

  // ---------- timesheets: each opens the day to fix ----------
  const { overlaps = [], stale = [], people: named = [] } = r.timesheets || {};
  const at = (e) => (e.projects ? projectRef(e.projects) : 'General / Office');
  const theirs = [];
  [...overlaps.map((o) => ({ who: o.staffId, date: o.date, what: `overlaps: ${at(o.a)} and ${at(o.b)}` })),
    ...stale.map((s) => ({ who: s.staff_id, date: sydneyDateKey(new Date(s.clock_in)), what: `has no clock-out: ${at(s)}` }))]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .forEach(({ who, date, what }) => {
      const days = Math.max(0, -daysTo(date)), late = days > 0, href = `/timesheets.html?fix=${date}&staff=${who}`;
      if (who === me) mine.push({ group: 'timesheet', id: `${date} ${what}`, badge: naUpper(naDays(days)), late, words: `${naDate(date)} ${what}`, sub: 'Tap to fix it', href });
      else theirs.push({ words: `${(named.find((p) => p.id === who) || {}).full_name || 'Someone'}'s timesheet to fix, ${naDate(date)}`, href, days, late });
    });
  if (r.myContract && r.myContract.status === 'ready_to_sign') {
    mine.push({ group: 'contract', id: 'contract', badge: 'Sign', words: 'Your employment contract', sub: 'It is ready for you to sign', href: '/onboarding.html' });
  }

  // ---------- the office: one line for each type ----------
  // Which invoices count as overdue is item 195 (Jasper's): here it stays 14 days after it was sent
  line('invoices', (r.invoices || []).map((i) => ({ i, days: Math.floor((Date.now() - new Date(i.sent_at)) / 86400000), over: Date.now() - new Date(i.sent_at) > 14 * 86400000 }))
    .filter((x) => x.over).map(({ i, days }) => ({ words: `Invoice ${i.invoice_number} overdue, ${naDays(days)}`, href: `/invoices.html?id=${i.id}`, days, late: true })),
  (n) => `${n} invoices overdue`, '/invoices.html');
  const byJob = new Map();
  (r.toBill || []).filter((v) => v.projects).forEach((v) => byJob.set(v.project_id, [...(byJob.get(v.project_id) || []), v]));
  const entries = [...byJob.values()].reduce((n, list) => n + list.length, 0), toBill = (n) => `${n} variation${n === 1 ? '' : 's'} to bill`;
  line('variations', [...byJob.values()].map((list) => ({ words: `${toBill(list.length)} on ${naRef(list[0].projects)}`, href: `/project.html?id=${list[0].project_id}&tab=variations`, days: Math.max(...list.map((v) => since(v.created_at))) }))
    .sort((a, b) => b.days - a.days), (n) => `${toBill(entries)} on ${n} jobs`);
  const sent = (id, kind) => (r.assetLog || []).some((l) => l.asset_id === id && l.kind === kind);
  const due = (r.assets || []).filter((a) => a.clients && a.clients.email).flatMap((a) => [
    a.service_interval_months && a.next_service_due && daysTo(a.next_service_due) <= 30 && !sent(a.id, 'service'),
    a.warranty_expires && daysTo(a.warranty_expires) <= 90 && daysTo(a.warranty_expires) >= 0 && !sent(a.id, 'warranty'),
  ]).filter(Boolean);
  if (!bad.assetLog) line('reminders', due.map(() => ({ words: '1 customer reminder to send', href: '/assets.html#reminders' })), (n) => `${n} customer reminders to send`, '/assets.html#reminders');
  line('leave', (r.leave || []).map((l) => ({ words: `Leave request to approve: ${(l.profiles && l.profiles.full_name) || 'a staff member'}, from ${naDate(l.start_date)}`, href: `/timesheets.html?leave=${l.id}`, days: since(l.created_at), late: l.start_date < today })),
    (n) => `${n} leave requests to approve`, '/timesheets.html');
  line('timesheets', theirs, (n) => `${n} timesheets to fix`, '/timesheets.html');
  const staff = r.staff || [], contractOf = (id) => (r.contracts || []).find((c) => c.profile_id === id);
  if (!bad.contracts) {
    line('contracts', staff.filter((s) => s.active && !['signed', s.id === me && 'ready_to_sign'].includes((contractOf(s.id) || {}).status)).map((s) => {
      const c = contractOf(s.id);
      return { words: `Contract not signed: ${s.full_name || 'a staff member'} (${c ? c.status.replace(/_/g, ' ') : 'not started'})`, href: `/staff.html?id=${s.id}${isAdmin ? '&edit=1' : ''}` };
    }), (n) => `${n} contracts not signed`);
  }
  line('licences', [...(r.credentials || []).map((c) => ({ ...c, what: c.name })),
    ...(r.licences || []).map((l) => ({ ...l, what: `${(staff.find((s) => s.id === l.profile_id) || {}).full_name || 'A staff member'}'s ${l.licence_name}` }))]
    .map((l) => ({ words: `${l.what} ${l.expiry_date < today ? 'expired' : 'expires'} ${naDate(l.expiry_date)}${l.notes ? `. Note: ${l.notes}` : ''}`, href: '/team.html#insurance-section', late: l.expiry_date < today })),
  (n) => `${n} licences expired or expiring`, '/team.html#insurance-section');

  // Jobs signed off with something missing, or finished without it: gone by itself once it is there or explained
  return { mine, held, office, signoffs: r.signoffs || [], failed: Object.keys(bad).length > 0 };
}

function attentionSummary({ mine, failed }) {
  const top = mine.find((i) => i.late) || mine[0];
  const split = ATTENTION_GROUPS.map((g) => [mine.filter((i) => i.group === g.key).length, g.word]).filter(([n]) => n)
    .map(([n, word]) => `${n} ${word[n === 1 ? 0 : 1]}`).join(', ');
  return {
    count: mine.length, late: mine.some((i) => i.late),
    line: top ? `${split}<br>${escapeHtml(top.words)}` : failed ? 'Could not load everything' : 'All done',
  };
}
