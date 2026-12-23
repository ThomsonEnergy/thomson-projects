// Urgent messages (items 162 and 187): the Urgent tick on a feed post or comment, a chat message, a task,
// a meeting action or a reply on Updates and ideas, the red strip at the top of Home that stays until each person taps Seen, and "Seen by ..." for the sender. The
// database does the telling: an urgent row in `notifications` for each person it is aimed at
// (migrations 20270207000000 and 20270214000000), Seen is its read_at. window.teUrgent:
//   tick(cls)                 the tick's HTML, hidden until aim() says it is for someone
//   aim(root, on)             shows it (on) or hides and unticks it
//   ticked(root)              is it ticked
//   mark                      the red "Urgent" pill
//   seenLine(kind, id, who)   the sender's line, empty for anyone else; fill(root) writes it
//   fill(root)                asks who has seen what (rpc urgent_seen, the sender's own only)
//   taskTick(panel, on)       the tick in an Add or Edit task panel (#at-assign-type, #at-person)
//   taskEdit(task, myId)      the tick in an open task on a job, taskMark(task) its pill and seen line
//   strip()                   draws #urgent-strip on Home and keeps it current
// Loaded by home.html, chat.html, tasks.html, meetings.html and bugs.html, and by js/feed.js and the job's Tasks card with
// loadJsOnce. The bell shows the same rows (js/notifications.js, which fires te-notifications here).
(function () {
  if (window.teUrgent) return;
  const PEOPLE = 'They get it on their phone even with the chat muted, and it stays at the top of their Home until they tap Seen.';

  const st = document.createElement('style');
  st.textContent = `
    .urg-tick { display:inline-flex; align-items:center; gap:6px; margin:0; font-weight:700; font-size:13px; color:var(--red); cursor:pointer; min-height:32px; }
    .urg-tick[hidden] { display:none; }
    .urg-tick input { width:auto; margin:0; accent-color:var(--red); }
    .urg-mark { display:inline-block; background:#c9353a; color:#fff; font-size:11px; font-weight:700; border-radius:20px; padding:1px 8px; vertical-align:middle; }
    .urg-seen { font-size:12px; color:var(--muted); margin-top:4px; }
    .urg-seen:empty { display:none; }
    #urgent-strip:empty { display:none; }
    #urgent-strip { border:2px solid #c9353a; border-radius:10px; background:var(--surface); margin:0 0 12px; overflow-y:auto; max-height:40vh; flex:none; }
    .urg-row { display:flex; align-items:center; gap:10px; padding:8px 12px; border-bottom:1px solid var(--border); transition:opacity .2s, transform .2s; }
    .urg-row:last-child { border-bottom:none; }
    .urg-row.gone { opacity:0; transform:translateX(24px); }
    .urg-row a { flex:1; min-width:0; color:var(--text); text-decoration:none; }
    .urg-row b { display:block; font-size:14px; overflow-wrap:anywhere; }
    .urg-row a > span { display:block; font-size:12px; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .urg-row button { margin:0; width:auto; flex:none; min-height:40px; }
    @media (prefers-reduced-motion: reduce) { .urg-row { transition:none; } }`;
  document.head.appendChild(st);

  const mark = '<span class="urg-mark">Urgent</span>';
  const tick = (cls = '') => `<label class="urg-tick ${cls}" title="${PEOPLE}" hidden><input type="checkbox" class="urg-check" /> Urgent</label>`;
  const aim = (root, on) => {
    const el = root.querySelector('.urg-tick');
    if (!el) return;
    el.hidden = !on;
    if (!on) el.querySelector('input').checked = false;
  };
  // editing an urgent task given to me: there is no tick to show, and saving must not take Urgent off
  const ticked = (root) => {
    const el = root.querySelector('.urg-check');
    return !!(el && el.checked) || !!(root.dataset.urgentFor && root.querySelector('#at-person').value === root.dataset.urgentFor && el.closest('.urg-tick').hidden && root.querySelector('#at-assign-type').value === 'person');
  };
  const myId = async () => { const { data: { session } } = await supabaseClient.auth.getSession(); return session && session.user.id; };

  // ---------- who has seen it ----------
  const seenLine = (kind, id, who) => `<div class="urg-seen" data-urgent-key="urgent-${kind}:${id}${who ? ':' + who : ''}"></div>`;
  async function fill(root = document) {
    const els = [...root.querySelectorAll('[data-urgent-key]')];
    if (!els.length) return;
    const { data } = await supabaseClient.rpc('urgent_seen', { p_keys: [...new Set(els.map((e) => e.dataset.urgentKey))] });
    if (!data) return;
    els.forEach((el) => {
      const rows = data.filter((r) => r.key === el.dataset.urgentKey);
      const names = (list) => list.map((r) => r.full_name || 'Someone').join(', ');
      const seen = rows.filter((r) => r.seen_at), not = rows.filter((r) => !r.seen_at);
      el.dataset.waiting = not.length ? '1' : '';
      el.textContent = [seen.length ? 'Seen by ' + names(seen) : '', not.length ? 'Not seen yet by ' + names(not) : ''].filter(Boolean).join('. ');
    });
  }
  // someone else's Seen does not reach the sender by itself, so look again each minute while one is waiting
  setInterval(() => { if (!document.hidden && document.querySelector('.urg-seen[data-waiting="1"]')) fill(); }, 60000);

  // ---------- tasks ----------
  async function taskTick(panel, on) {
    const type = panel.querySelector('#at-assign-type'), person = panel.querySelector('#at-person');
    panel.querySelector('#at-person-section').insertAdjacentHTML('beforeend', tick());
    const me = await myId();
    const show = () => aim(panel, type.value === 'person' && !!person.value && person.value !== me);
    show();
    if (on && person.value === me) panel.dataset.urgentFor = me;
    if (on && !panel.querySelector('.urg-tick').hidden) panel.querySelector('.urg-check').checked = true;
    type.addEventListener('change', show);
    person.addEventListener('change', show);
  }
  const taskEdit = (t, me) => (t.completed ? ''
    : `<label class="urg-tick" title="${PEOPLE}" data-me="${me}" ${!t.assigned_to_user_id || t.assigned_to_user_id === me ? 'hidden' : ''}><input type="checkbox" class="jt-urgent" data-id="${t.id}" ${t.urgent ? 'checked' : ''} /> Urgent</label>`);
  // given to someone else in the open panel: the tick comes or goes with them
  document.addEventListener('change', (e) => {
    const el = e.target.matches('.jt-assign') && e.target.closest('.jt-detail').querySelector('.urg-tick');
    if (el) el.hidden = !e.target.value || e.target.value === el.dataset.me;
  });
  const taskMark = (t) => mark + seenLine('task', t.id, t.assigned_to_user_id);

  // ---------- Home ----------
  let stripMe = null;
  async function drawStrip() {
    const el = document.getElementById('urgent-strip');
    const { data } = await supabaseClient.from('notifications').select('id, title, body, link, dedupe_key, created_at')
      .eq('user_id', stripMe).eq('kind', 'urgent').is('read_at', null).order('created_at', { ascending: false }).limit(50);
    if (!data) return;
    const when = (iso) => new Date(iso).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    el.innerHTML = data.map((n) => `<div class="urg-row" data-id="${n.id}">
        <a href="${escapeHtml(n.link || '/home.html')}" data-key="${escapeHtml(n.dedupe_key || '')}"><b>${mark} ${escapeHtml(String(n.title).replace(/^Urgent: /, ''))}</b><span>${escapeHtml(when(n.created_at))}${n.body ? ' &middot; ' + escapeHtml(n.body) : ''}</span></a>
        <button type="button" class="urg-seen-btn">Seen</button>
      </div>`).join('');
  }
  async function strip() {
    const el = document.getElementById('urgent-strip');
    stripMe = await myId();
    if (!el || !stripMe) return;
    el.addEventListener('click', async (e) => {
      const row = e.target.closest('.urg-row');
      if (!row) return;
      const btn = e.target.closest('.urg-seen-btn');
      if (btn) {
        btn.disabled = true;
        const { error } = await supabaseClient.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', row.dataset.id).eq('user_id', stripMe);
        if (error) { btn.disabled = false; showToast(friendlyError(error)); return; }
        row.classList.add('gone');
        setTimeout(drawStrip, 200);
        if (window.teNotifRefresh) window.teNotifRefresh();
        return;
      }
      // the post is already on this page: go to it (and the comment) rather than load Home again
      const a = e.target.closest('a');
      const [, kind, id] = (a && a.dataset.key.match(/^urgent-(post|comment):(.+)$/)) || [];
      if (!kind || typeof feedShow !== 'function') return;
      const post = kind === 'post' ? id : new URL(a.href).searchParams.get('post');
      if (feedShow(document.getElementById('feed-list'), post, kind === 'comment' ? id : '')) e.preventDefault();
    });
    window.addEventListener('te-notifications', drawStrip);
    await drawStrip();
  }

  window.teUrgent = { tick, aim, ticked, mark, seenLine, fill, taskTick, taskEdit, taskMark, strip };
})();
