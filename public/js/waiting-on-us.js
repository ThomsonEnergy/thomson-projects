// Home > Waiting on us (item 123 B3 and B4): one card at the top of Home with every customer who is
// waiting on us, there until it is done.
//   loadWaitingOnUs(myUserId, myRole, { keep })   draws into #waiting-card (hidden when nothing is
//     waiting). keep: a refresh, so when a read fails what is on screen stays
// On a computer the heading stays and the rows scroll (.wou-rows, css/home.css). On a phone the first two rows show, with "Show all 5" under them (item 180, css/home.css hides the rest).
// Call requests from the website (callback_requests): the ones nobody has claimed (everyone sees
// them) and the ones this person claimed. Two requests from the same phone show as one row, "asked
// 2 times". Claim, Release, and Called (marks every request in the row completed).
// Priority emails a customer has waited on for a working day or more (email_threads, last 30 days
// only so the old backlog never floods it) that nobody is handling: in people's own inboxes, their own;
// in the shared inbox, for Admin and Sales. A row opens the Inbox on it and goes once someone replies
// (send-recorded-email.js sets answered_at). The ones this person is handling are one line, "3 clients
// replied", which opens Inbox > Mine (item 161, js/inbox-mine.js, loaded before this).
// Reads callback_requests, email_threads, mailboxes (RLS limits both to what the person may see).
// Writes callback_requests (claimed_by, status). The reminders are in send-notifications.js and remind-leads.js.

const WOU_SHARED_ROLES = ['admin', 'sales']; // who picks up unassigned shared inbox mail
const WOU_MAX_EMAILS = 8;

// The time one working day ago (weekends skipped): a Monday morning email from Friday counts.
function wouWorkingDayAgo(now = new Date()) {
  const d = new Date(now.getTime() - 86400000);
  const dow = () => new Date(d.toLocaleString('en-US', { timeZone: 'Australia/Sydney' })).getDay();
  while (dow() === 0 || dow() === 6) d.setTime(d.getTime() - 86400000);
  return d;
}

function wouPhoneKey(phone) { return String(phone || '').replace(/\D/g, '').replace(/^61/, '0'); }

function wouWhen(date, time) {
  const when = new Date(`${date}T${time || '00:00'}`);
  return when.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + when.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
}

function wouAgo(iso) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return days < 1 ? 'since yesterday' : days === 1 ? '1 day' : `${days} days`;
}

async function wouCalls(myUserId) {
  const { data, error } = await supabaseClient.from('callback_requests')
    .select('id, name, phone, email, requested_date, requested_time, message, claimed_by, status, created_at')
    .in('status', ['pending', 'scheduled'])
    .or(`claimed_by.is.null,claimed_by.eq.${myUserId}`)
    .order('requested_date').order('requested_time');
  if (error) throw error;
  // One row per phone: the earliest time asked for leads, the others join it.
  const groups = new Map();
  for (const r of data || []) {
    const key = wouPhoneKey(r.phone) || r.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.values()];
}

async function wouEmails(myUserId, myRole) {
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const [{ data: boxes, error: noBoxes }, { data: threads, error }] = await Promise.all([
    supabaseClient.from('mailboxes').select('id, kind, owner_id'),
    supabaseClient.from('email_threads').select('id, subject, mailbox_id, assigned_to, last_message_at')
      .eq('section', 'priority').eq('last_direction', 'inbound').eq('is_done', false).is('answered_at', null)
      .gte('last_message_at', since30).lt('last_message_at', wouWorkingDayAgo().toISOString())
      .order('last_message_at').limit(200),
  ]);
  if (error || noBoxes) throw error || noBoxes;
  const box = Object.fromEntries((boxes || []).map(b => [b.id, b]));
  return (threads || []).filter(t => {
    const b = box[t.mailbox_id];
    if (!b || t.assigned_to === myUserId) return false;
    return b.kind === 'shared' ? !t.assigned_to && WOU_SHARED_ROLES.includes(myRole) : b.owner_id === myUserId;
  });
}

function wouCallRow(group, myUserId) {
  const r = group[0];
  const mine = group.some(x => x.claimed_by === myUserId);
  const ids = group.map(x => x.id).join(',');
  const tel = r.phone ? `<a href="tel:${escapeHtml(String(r.phone).replace(/[^\d+]/g, ''))}">${escapeHtml(r.phone)}</a>` : '';
  const twice = group.length > 1 ? ` <span class="badge draft">asked ${group.length} times</span>` : '';
  const msg = group.map(x => x.message).filter(Boolean)[0];
  return `
    <div class="action-item">
      <span style="min-width:0;"><strong>${escapeHtml(r.name || '(no name given)')}</strong> wants a call ${escapeHtml(wouWhen(r.requested_date, r.requested_time))}${tel ? ' - ' + tel : ''}${twice}${msg ? `<br><span class="subtitle" style="font-size:12px;">${escapeHtml(msg)}</span>` : ''}</span>
      <span style="display:flex; gap:6px; flex-shrink:0;">
        ${mine ? `<button type="button" class="secondary btn-sm wou-release" data-ids="${ids}">Release</button>`
               : `<button type="button" class="secondary btn-sm wou-claim" data-ids="${ids}">Claim</button>`}
        <button type="button" class="btn-sm wou-called" data-ids="${ids}">Called</button>
      </span>
    </div>`;
}

function wouEmailRow(t) {
  return `
    <a class="action-item link-quiet" href="/inbox.html?thread=${encodeURIComponent(t.id)}" style="text-decoration:none;">
      <span style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">Email: <strong>${escapeHtml(t.subject || '(no subject)')}</strong></span>
      <span class="subtitle" style="font-size:12px; flex-shrink:0;">waiting ${escapeHtml(wouAgo(t.last_message_at))}</span>
    </a>`;
}

async function loadWaitingOnUs(myUserId, myRole, { keep = false } = {}) {
  const card = document.getElementById('waiting-card');
  if (!card) return;
  let calls = [], emails = [], replied = 0;
  try { [calls, emails, replied] = await Promise.all([wouCalls(myUserId), wouEmails(myUserId, myRole), countMyClientReplies(myUserId)]); } catch (err) {
    if (keep) return;
    card.style.display = '';
    card.innerHTML = `<h2>Waiting on us</h2><div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
    return;
  }
  card.dataset.read = '1'; // js/land-on.js: nothing here means done, not still loading
  if (!calls.length && !emails.length && !replied) { card.style.display = 'none'; card.innerHTML = ''; return; }
  const more = emails.length - WOU_MAX_EMAILS;
  const count = calls.length + emails.length + replied;
  const rows = [
    ...calls.map(g => wouCallRow(g, myUserId)),
    ...(replied ? [`<a class="action-item link-quiet" href="/inbox.html?view=mine" style="text-decoration:none;"><span><strong>${replied} client${replied === 1 ? '' : 's'} replied</strong></span><span class="subtitle" style="font-size:12px; flex-shrink:0;">your emails &rarr;</span></a>`] : []),
    ...emails.slice(0, WOU_MAX_EMAILS).map(wouEmailRow),
    ...(more > 0 ? [`<a class="action-item link-quiet" href="/inbox.html">and ${more} more in the Inbox &rarr;</a>`] : []),
  ];
  const allLabel = () => (card.classList.contains('all') ? 'Show fewer' : `Show all ${count}`);
  const box = card.querySelector('.wou-rows'), top = box ? box.scrollTop : 0;
  card.style.display = '';
  card.innerHTML = `
    <h2 style="margin-bottom:4px;" title="Stays here until it is done. Calls remind whoever claimed them (or Admin, Finance and Sales) 15 minutes before">Waiting on us <span class="ht-count">${count}</span></h2>
    <div class="wou-rows">${rows.join('')}</div>
    ${rows.length > 2 ? `<button type="button" class="secondary btn-sm home-phone wou-all">${allLabel()}</button>` : ''}
    <div id="wou-msg"></div>`;
  card.querySelector('.wou-rows').scrollTop = top;

  const act = async (btn, patch) => {
    btn.disabled = true;
    const { error } = await supabaseClient.from('callback_requests').update(patch).in('id', btn.dataset.ids.split(','));
    if (error) { card.querySelector('#wou-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; btn.disabled = false; return; }
    await loadWaitingOnUs(myUserId, myRole);
  };
  const all = card.querySelector('.wou-all');
  if (all) all.addEventListener('click', () => { card.classList.toggle('all'); all.textContent = allLabel(); });
  card.querySelectorAll('.wou-claim').forEach(b => b.addEventListener('click', () => act(b, { claimed_by: myUserId, status: 'scheduled' })));
  card.querySelectorAll('.wou-release').forEach(b => b.addEventListener('click', () => act(b, { claimed_by: null, status: 'pending' })));
  card.querySelectorAll('.wou-called').forEach(b => b.addEventListener('click', () => act(b, { status: 'completed' })));
}
