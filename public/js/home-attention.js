// Home > Needs attention (moved out of home.html for item 180): everything waiting on this person, as
// one list for the card on a laptop and the slim tile on a phone (js/home-tiles.js).
//   attentionItems(myUserId, myRole)   reads every check at once and returns { items, failed }. failed:
//     a read did not come back, so its lines are missing. Each item is
//     { group, label (HTML, already escaped), link, late (makes the count red), rank (what goes on the
//     closed tile first: 1 a tag, 2 an overdue follow-up, 3 my own timesheet, 4 an overdue invoice,
//     5 someone else's timesheet, then the rest), tagId and postId (a tag: its feed_mentions row, which
//     gets the tick, and its post) }
//   attentionSeen(el, isSeen, onChange)   takes the tags off the list that isSeen(item) says have been
//     seen: a tick, or the feed was opened (js/home-feed.js)
//   attentionSummary(items)            { count, late, split, top } for the closed tile
//   drawAttention(el, items, onChange) draws the groups. On a phone each group is folded (css/home.css)
//     and data-inner on its tile holds the ones that are open, so a redraw or Back keeps them.
// Who calls it: home.html. Needs supabase-client.js first (supabaseClient, escapeHtml, projectRef,
// sydneyDateKey, findTimesheetProblems, friendlyError, showToast).
// Reads job_tasks, feed_mentions, projects, invoices, time_entries, customer_assets,
// asset_reminder_log, job_variation_entries, leave_requests, employee_contracts, profiles,
// company_credentials and profile_licences. Writes feed_mentions.seen_at (the person's own tags only,
// held by the table's own policy).

const attentionSeenTests = []; // each attentionSeen on this visit, so a read that started before it cannot bring the tag back

async function attentionItems(myUserId, myRole) {
  const items = [];
  const seenBefore = attentionSeenTests.length;
  const today = new Date();
  // Date checks use the Sydney date, whatever the device clock says.
  const todayStr = sydneyDateKey(today);
  const in30 = new Date(today.getTime() + 30 * 86400000);
  const in30Str = sydneyDateKey(in30);
  const isPricing = isPricingRole(myRole);
  const isFinance = isFinanceRole(myRole);
  const isAdmin = myRole === 'admin';
  const none = { data: null };

  // Overlapping timesheet entries and forgotten clock-outs - your own, or
  // everyone's for admin/finance. The names lookup needs the problems
  // first, so this one runs as its own little chain.
  const timesheetProblems = async () => {
    const { overlaps, stale } = await findTimesheetProblems({ staffId: isFinance ? null : myUserId });
    let people = [];
    if (overlaps.length || stale.length) {
      const ids = [...new Set([...overlaps.map(o => o.staffId), ...stale.map(s => s.staff_id)])];
      const { data } = await supabaseClient.from('profiles').select('id, full_name').in('id', ids);
      people = data || [];
    }
    return { data: { overlaps, stale, people } };
  };

  // Every check is independent, so they all go out at once; a failed
  // one just leaves its own lines out.
  const queries = {
    myTasks: supabaseClient.from('job_tasks').select('id').eq('completed', false).eq('for_next_visit', false)
      .or(`assigned_to_user_id.eq.${myUserId},assigned_to_role.eq.${myRole}`),
    meetingActs: supabaseClient.from('job_tasks')
      .select('id, description, due_date, remind_at, completed, followed_up_at, assigned_to_user_id, meeting_id, meetings(id, title, created_by)')
      .not('meeting_id', 'is', null).is('followed_up_at', null),
    tags: supabaseClient.from('feed_mentions')
      .select('id, post_id, comment_id, feed_comments(message, profiles(full_name)), feed_posts(message, project_id, profiles(full_name), projects(id, name, job_number, quote_number))')
      .eq('profile_id', myUserId).is('seen_at', null).order('created_at', { ascending: false }),
    notComplete: supabaseClient.from('projects').select('id, name, job_number').eq('pipeline_stage', 'job_not_complete'),
    draftQuotes: isPricing ? supabaseClient.from('projects').select('id, name, quote_number').eq('pipeline_stage', 'draft_quote') : none,
    invoices: isPricing ? supabaseClient.from('invoices').select('id, invoice_number, sent_at').is('paid_at', null) : none,
    timesheets: timesheetProblems(),
    assets: isPricing ? supabaseClient.from('customer_assets')
      .select('id, next_service_due, service_interval_months, warranty_expires, clients(email)')
      .eq('status', 'active').eq('reminders_paused', false) : none,
    assetLog: isPricing ? supabaseClient.from('asset_reminder_log').select('asset_id, kind, sent_at').gte('sent_at', new Date(Date.now() - 60 * 86400000).toISOString()) : none,
    toBill: isPricing ? supabaseClient.from('job_variation_entries').select('project_id, projects(id, name, job_number)').eq('status', 'to_bill') : none,
    pendingLeave: isFinance ? supabaseClient.from('leave_requests').select('id, profiles!leave_requests_staff_id_fkey(full_name)').eq('status', 'pending') : none,
    allContracts: isFinance ? supabaseClient.from('employee_contracts').select('profile_id, status') : none,
    activeStaff: isFinance ? supabaseClient.from('profiles').select('id, full_name').eq('active', true) : none,
    myContract: supabaseClient.from('employee_contracts').select('status').eq('profile_id', myUserId).maybeSingle(),
    credentials: isAdmin ? supabaseClient.from('company_credentials').select('name, expiry_date, notes').not('expiry_date', 'is', null).lte('expiry_date', in30Str) : none,
    expiringLicences: isAdmin ? supabaseClient.from('profile_licences').select('profile_id, licence_name, expiry_date, notes').not('expiry_date', 'is', null).lte('expiry_date', in30Str) : none,
    staffForLicences: isAdmin ? supabaseClient.from('profiles').select('id, full_name') : none,
  };
  const keys = Object.keys(queries);
  const results = await Promise.all(keys.map(k => Promise.resolve(queries[k]).catch(err => {
    console.error(`Needs attention check ${k} failed:`, err);
    return { data: null, failed: true };
  })));
  const r = {};
  const failed = {};
  keys.forEach((k, i) => { r[k] = results[i].data; failed[k] = !!(results[i].failed || results[i].error); });

  // Tasks assigned to you or your role
  if (r.myTasks && r.myTasks.length) {
    items.push({ group: 'job', label: `${r.myTasks.length} task${r.myTasks.length === 1 ? '' : 's'} assigned to you`, link: '/tasks.html' });
  }

  // Follow-ups from meetings: reminders that have come due, anything
  // overdue, and (for whoever ran the meeting) done items waiting for a
  // "yes, that was followed up" confirmation.
  try {
    const nowIso = new Date().toISOString();
    let awaiting = 0, awaitingMeeting = null;
    (r.meetingActs || []).forEach(t => {
      const link = `/meetings.html?id=${t.meeting_id}`;
      const title = t.meetings ? escapeHtml(t.meetings.title) : 'a meeting';
      const snippet = escapeHtml(t.description.length > 60 ? t.description.slice(0, 60) + '...' : t.description);
      if (!t.completed && t.assigned_to_user_id === myUserId) {
        if (t.due_date && t.due_date < todayStr) items.push({ group: 'job', rank: 2, late: true, label: `Overdue follow-up from "${title}": ${snippet}`, link });
        else if (t.remind_at && t.remind_at <= nowIso) items.push({ group: 'job', label: `Reminder, follow up from "${title}": ${snippet}`, link });
      }
      if (t.completed && t.meetings && t.meetings.created_by === myUserId) { awaiting++; awaitingMeeting = awaitingMeeting === null ? t.meeting_id : (awaitingMeeting === t.meeting_id ? awaitingMeeting : ''); }
    });
    if (awaiting) items.push({ group: 'job', label: `${awaiting} meeting follow-up${awaiting === 1 ? '' : 's'} done and waiting for you to confirm`, link: awaitingMeeting ? `/meetings.html?id=${awaitingMeeting}` : '/meetings.html' });
  } catch (err) { console.error('Meeting follow-up check failed:', err); }

  // Posts someone's tagged you in that you haven't opened yet.
  try {
    (r.tags || []).forEach(t => {
      const post = t.feed_posts;
      if (!post) return;
      // Tagged in a comment: say who commented and show the comment; in a
      // post: who posted and the post.
      const source = t.feed_comments || post;
      const who = (source.profiles && source.profiles.full_name) || 'Someone';
      const snippet = escapeHtml(source.message.length > 60 ? source.message.slice(0, 60) + '...' : source.message);
      const at = `post=${t.post_id}${t.comment_id ? `&comment=${t.comment_id}` : ''}`; // js/feed.js lands on it
      const where = post.projects ? 'on ' + escapeHtml(projectRef(post.projects)) : (t.feed_comments ? 'in a comment' : 'in a post');
      items.push({
        group: 'tags', rank: 1, tagId: t.id, postId: t.post_id,
        label: `${escapeHtml(who)} tagged you ${t.feed_comments && post.projects ? 'in a comment ' : ''}${where}: "${snippet}"`,
        link: post.projects ? `/project.html?id=${post.projects.id}&tab=feed&${at}` : `/home.html?${at}`,
      });
    });
  } catch (err) { console.error('Tag check failed:', err); }

  // Jobs flagged Not Complete - relevant to everyone, no $ involved
  (r.notComplete || []).forEach(p => {
    items.push({ group: 'job', label: `Job flagged not complete: #${p.job_number || '-'} ${escapeHtml(p.name)}`, link: `/project.html?id=${p.id}` });
  });

  if (isPricing) {
    (r.draftQuotes || []).forEach(p => {
      items.push({ group: 'quotes', label: `Draft quote needs finishing: ${escapeHtml(projectRef(p))}`, link: `/project.html?id=${p.id}&tab=quote` });
    });
    (r.invoices || []).sort((x, y) => (x.sent_at < y.sent_at ? -1 : 1)).forEach(inv => { // oldest first
      const daysSince = (today - new Date(inv.sent_at)) / 86400000;
      if (daysSince > 14) {
        items.push({ group: 'invoices', rank: 4, late: true, label: `Overdue: invoice ${escapeHtml(inv.invoice_number)} (${Math.floor(daysSince)} days)`, link: '/invoices.html' });
      }
    });
  }

  // Timesheet problems link straight to the day to fix.
  try {
    if (r.timesheets) {
      const { overlaps, stale, people } = r.timesheets;
      const nameOf = (id) => (id === myUserId ? 'Your' : escapeHtml(people.find(p => p.id === id)?.full_name || 'A staff member') + "'s");
      const ref = (e) => (e.projects ? escapeHtml(projectRef(e.projects)) : 'General / Office');
      overlaps.forEach(o => {
        items.push({ group: 'timesheets', rank: o.staffId === myUserId ? 3 : 5, late: true, label: `${nameOf(o.staffId)} timesheet overlaps on ${new Date(o.date + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}: ${ref(o.a)} and ${ref(o.b)} - fix it`, link: `/timesheets.html?fix=${o.date}&staff=${o.staffId}` });
      });
      stale.forEach(s => {
        items.push({ group: 'timesheets', rank: s.staff_id === myUserId ? 3 : 5, late: true, label: `${nameOf(s.staff_id)} still clocked in to ${ref(s)} since ${new Date(s.clock_in).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} - add the clock-out`, link: `/timesheets.html?fix=${sydneyDateKey(new Date(s.clock_in))}&staff=${s.staff_id}` });
      });
    }
  } catch (err) { console.error('Timesheet check failed:', err); }

  // Customer servicing / warranty reminders waiting to be reviewed and sent.
  if (isPricing) {
    try {
      const log = r.assetLog;
      const daysTo = (iso) => Math.round((new Date(iso + 'T00:00:00') - new Date(todayStr + 'T00:00:00')) / 86400000);
      const done = (id, kind) => (log || []).some(l => l.asset_id === id && l.kind === kind);
      let due = 0;
      (r.assets || []).forEach(a => {
        if (!(a.clients && a.clients.email)) return;
        if (a.service_interval_months && a.next_service_due && daysTo(a.next_service_due) <= 30 && !done(a.id, 'service')) due++;
        if (a.warranty_expires && daysTo(a.warranty_expires) <= 90 && daysTo(a.warranty_expires) >= 0 && !done(a.id, 'warranty')) due++;
      });
      if (due) items.push({ group: 'job', label: `${due} customer reminder${due === 1 ? '' : 's'} due to send (servicing / warranty)`, link: '/assets.html#reminders' });
    } catch (err) { console.error('Asset reminder check failed:', err); }
  }

  // Out-of-scope work logged on jobs that nobody's billed or waived yet.
  if (isPricing) {
    try {
      const byJob = {};
      (r.toBill || []).forEach(v => { if (v.projects) (byJob[v.project_id] = byJob[v.project_id] || { p: v.projects, n: 0 }).n++; });
      Object.values(byJob).forEach(({ p, n }) => {
        items.push({ group: 'job', label: `${n} variation${n === 1 ? '' : 's'} logged to bill on ${escapeHtml(projectRef(p))}`, link: `/project.html?id=${p.id}&tab=variations` });
      });
    } catch (err) { console.error('Variation check failed:', err); }
  }

  if (isFinance) {
    (r.pendingLeave || []).forEach(lr => {
      items.push({ group: 'admin', label: `Leave request pending: ${lr.profiles ? escapeHtml(lr.profiles.full_name) : 'a staff member'}`, link: '/timesheets.html' });
    });

    // Onboarding no longer blocks on a pending employment contract (an
    // admin might still be drafting it), so this is Finance/Admin's own
    // visibility that one's still outstanding for an active staff
    // member - easy to lose track of otherwise since nothing else
    // surfaces it once someone's already using the app day to day.
    (r.activeStaff || []).forEach(s => {
      const c = (r.allContracts || []).find(x => x.profile_id === s.id);
      if (!c || c.status !== 'signed') {
        items.push({ group: 'admin', label: `Employment contract not completed: ${escapeHtml(s.full_name || 'a staff member')}${c ? ` (${c.status.replace(/_/g, ' ')})` : ' (not started)'}`, link: '/settings.html' });
      }
    });
  }

  // Your own employment contract, if not yet fully signed - the same
  // reason as above, just addressed to you instead of Finance/Admin.
  // Skipped when the check itself failed, rather than nagging wrongly.
  const myContract = r.myContract;
  if (!failed.myContract && (!myContract || myContract.status !== 'signed')) {
    items.push({
      group: 'admin',
      label: `Your employment contract isn't completed yet${myContract?.status === 'ready_to_sign' ? " - it's ready for you to sign" : ' - still being prepared'}`,
      link: '/onboarding.html',
    });
  }

  if (isAdmin) {
    (r.credentials || []).forEach(c => {
      const isExpired = c.expiry_date < todayStr;
      items.push({ group: 'licences', late: isExpired, label: `${isExpired ? 'Expired' : 'Expiring soon'}: ${escapeHtml(c.name)} (${new Date(c.expiry_date).toLocaleDateString('en-AU')})${c.notes ? `. Note: ${escapeHtml(c.notes)}` : ''}`, link: '/team.html' });
    });
    (r.expiringLicences || []).forEach(l => {
      const isExpired = l.expiry_date < todayStr;
      const who = (r.staffForLicences || []).find(s => s.id === l.profile_id)?.full_name || 'a staff member';
      items.push({ group: 'licences', late: isExpired, label: `${isExpired ? 'Expired' : 'Expiring soon'}: ${escapeHtml(who)}'s ${escapeHtml(l.licence_name)} (${new Date(l.expiry_date).toLocaleDateString('en-AU')})${l.notes ? `. Note: ${escapeHtml(l.notes)}` : ''}`, link: '/team.html' });
    });
  }
  const seenSince = attentionSeenTests.slice(seenBefore);
  return { items: items.filter(i => !(i.tagId && seenSince.some(isSeen => isSeen(i)))), failed: Object.values(failed).some(Boolean) };
}

// word: how the closed tile counts the group ("4 quotes, 1 invoice").
const ATTENTION_GROUPS = [
  { key: 'tags', title: 'Tags', word: ['tag', 'tags'] },
  { key: 'job', title: 'Job specific', word: ['job', 'jobs'] },
  { key: 'timesheets', title: 'Timesheets', word: ['timesheet', 'timesheets'] },
  { key: 'quotes', title: 'Quotes', word: ['quote', 'quotes'] },
  { key: 'invoices', title: 'Overdue invoices', word: ['invoice', 'invoices'] },
  { key: 'admin', title: 'Admin', word: ['admin', 'admin'] },
  { key: 'licences', title: 'Licences', word: ['licence', 'licences'] },
];

const attentionGroups = (items) => ATTENTION_GROUPS.map(g => ({ ...g, items: items.filter(i => i.group === g.key) })).filter(g => g.items.length);

function attentionSummary(items) {
  const top = items.reduce((best, i) => (!best || (i.rank || 9) < (best.rank || 9) ? i : best), null);
  const split = attentionGroups(items).map(g => `${g.items.length} ${g.word[g.items.length === 1 ? 0 : 1]}`).join(', ');
  return { count: items.length, late: items.some(i => i.late), split, top: top ? top.label : 'Nothing needs your attention right now' };
}

function attentionSeen(el, isSeen, onChange) {
  attentionSeenTests.push(isSeen);
  const now = el._items || []; // what is on screen by now, not when the tick was drawn
  const gone = now.filter(i => i.tagId && isSeen(i));
  if (gone.length) onChange(now.filter(i => !gone.includes(i)));
}

function drawAttention(el, items, onChange) {
  el._items = items;
  const groups = attentionGroups(items);
  if (!groups.length) { el.innerHTML = '<p class="subtitle">Nothing needs your attention right now.</p>'; return; }
  const tile = el.closest('.te-tile');
  const open = (tile.dataset.inner || '').split(' ');
  el.innerHTML = groups.map(g => {
    const isOpen = groups.length === 1 || open.includes(g.key);
    return `
    <section class="ha-group${isOpen ? ' open' : ''}" data-group="${g.key}">
      <div class="ha-head">
        <h3 class="home-laptop">${g.title} (${g.items.length})</h3>
        <button type="button" class="ha-toggle home-phone" aria-expanded="${isOpen}">${g.title} <span class="ht-count">${g.items.length}</span></button>
        ${g.key === 'tags' && g.items.length > 1 ? '<button type="button" class="secondary btn-sm ha-clear" title="Mark all of these as seen">Clear all</button>' : ''}
      </div>
      <div class="ha-items">
        ${g.items.map(i => `
        <div class="action-item">
          <span>${i.label}</span>
          ${i.link ? `<a class="link-quiet ha-view" href="${i.link}">View</a>` : ''}
          ${i.tagId ? `<button type="button" class="secondary btn-sm ha-tick" data-tag="${i.tagId}" title="Mark this tag as seen" aria-label="Mark this tag as seen">&#10003;</button>` : ''}
        </div>`).join('')}
      </div>
    </section>`;
  }).join('');

  el.querySelectorAll('.ha-toggle').forEach(btn => btn.addEventListener('click', () => {
    const group = btn.closest('.ha-group');
    btn.setAttribute('aria-expanded', String(group.classList.toggle('open')));
    tile.dataset.inner = [...el.querySelectorAll('.ha-group.open')].map(s => s.dataset.group).join(' ');
  }));
  // A tick, or Clear all: the tag is seen, so its line goes and the count drops.
  const seen = async (btn, ids) => {
    btn.disabled = true;
    const { error } = await supabaseClient.from('feed_mentions').update({ seen_at: new Date().toISOString() }).in('id', ids);
    if (error) { btn.disabled = false; showToast(friendlyError(error), { error: true }); return; }
    attentionSeen(el, i => ids.includes(i.tagId), onChange);
  };
  el.querySelectorAll('.ha-tick').forEach(btn => btn.addEventListener('click', () => seen(btn, [btn.dataset.tag])));
  el.querySelectorAll('.ha-clear').forEach(btn => btn.addEventListener('click', () => seen(btn, items.filter(i => i.tagId).map(i => i.tagId))));
}
