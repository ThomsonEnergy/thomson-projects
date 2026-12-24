// Notification bell in the top bar + phone push setup. Loaded on every page
// by renderMainNav() in supabase-client.js. Rows in `notifications` are made by
// database triggers and the create_notification function; this only shows and manages
// the `bell` channel. Chats and emails (`messages` channel) are on the Messages icon in
// supabase-client.js (loadChatBadge).

const NOTIF_VAPID_PUBLIC = 'BPWaE-Nk0X9vEeR7Lq3MEtE8U7e7yDNu2DwyKFAdJAJFiWnPfmvODPcV1u2AJMB2C9sl23mRsG0_TEaBzUMPS5s';
// Where each kind shows and who can get it (migration 20261120000000). The third value says
// who sees the tick box: nothing = everyone, 'pricing' = Admin, Finance and Sales,
// 'finance' = Admin and Finance, 'ops' = the ops manager people set in Settings.
const NOTIF_GROUPS = [
  { name: 'Bell', note: 'Counted on the bell and sent to your phone. Urgent messages always come through.', kinds: [
    ['tag', 'Tagged in a post or comment, or a reply to me on Updates and ideas'],
    ['comment', 'Comments on my posts, and replies to my tags'],
    ['task_assigned', 'Tasks given to me'],
    ['task_reminder', 'Task reminders'],
    ['call_reminder', 'Call requests I have claimed (5 minutes before)'],
    ['followup_done', 'Meeting follow-ups finished (for meetings I ran)'],
    ['scheduled', 'Booked onto the schedule, or a booking of mine moved or cancelled'],
    ['booking_reminder', 'A booking I made starts soon and the client has not been told; the client picked or declined time options'],
    ['lead', 'New website leads and call requests, and a 7am reminder for any still waiting', 'pricing'],
    ['quote', 'A quote I made was declined by the client', 'pricing'],
    ['variation', 'A variation I made was approved or declined by the client', 'pricing'],
    ['review', 'Client reviews received'],
    ['licence', 'Licence and insurance expiry reminders, and requests to update my licences'],
    ['incident', 'Incidents reported from site', 'finance'],
    ['knowledge', 'Knowledge Base reads I started (finished or stopped)'],
    ['ops_digest', 'Ops manager 5am digest', 'ops'],
    ['agent_alert', 'A background worker has stopped working', 'ops'],
  ] },
  { name: 'Messages', note: 'Counted on the Messages icon, never on the bell. Direct messages and @mentions still go to your phone; the rest wait for you here.', kinds: [
    ['chat_dm', 'Chat: direct messages to me'],
    ['chat_mention', 'Chat: @mentions of me (and Sparky answering me)'],
    ['chat_reply', 'Chat: replies in threads I am in'],
    ['chat_message', 'Chat: every new message in my channels (mute a channel in Chat to stop just that one)'],
    ['email', 'New emails in the shared inbox, and replies on conversations I am handling', 'pricing'],
  ] },
  { name: 'Ops manager', who: 'finance', note: 'Emailed supplier bills, price list changes, supplier statements and stock running low never notify. They sit on the Ops page under Needs me and in the 5am digest.', kinds: [] },
];

(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let me = null, items = [], unread = 0, open = false, prefs = {}, prefsOpen = false, baseTitle = document.title, pushMsg = '', myRole = null, opsIds = [];

  function ago(iso) {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    if (s < 7 * 86400) return Math.floor(s / 86400) + 'd ago';
    return new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  }

  function addStyles() {
    if (document.getElementById('notif-styles')) return;
    const st = document.createElement('style');
    st.id = 'notif-styles';
    st.textContent = `
      #notif-bell { position:relative; }
      #notif-badge { position:absolute; top:-5px; right:-6px; min-width:17px; height:17px; padding:0 4px; border-radius:9px; background:#e5484d; color:#fff; font-size:11px; font-weight:700; display:none; align-items:center; justify-content:center; line-height:1; }
      #notif-panel { position:fixed; top:56px; right:10px; width:min(400px, 94vw); max-height:78vh; overflow-y:auto; background:var(--surface); color:var(--text); border:1px solid var(--border); border-radius:12px; box-shadow:0 10px 30px rgba(0,0,0,.45); z-index:250; display:none; }
      #notif-panel.open { display:block; }
      .nf-head { display:flex; justify-content:space-between; align-items:center; padding:12px 14px; border-bottom:1px solid var(--border); position:sticky; top:0; background:var(--surface); }
      .nf-head h3 { margin:0; font-size:15px; }
      .nf-link { background:none; border:none; color:var(--accent); font-size:12px; cursor:pointer; padding:2px 4px; }
      .nf-item { display:flex; gap:10px; padding:11px 14px; border-bottom:1px solid var(--border); cursor:pointer; }
      .nf-item:hover { background:var(--surface-2); }
      .nf-dot { width:9px; height:9px; border-radius:50%; background:transparent; margin-top:5px; flex-shrink:0; }
      .nf-item.unread .nf-dot { background:var(--accent); }
      .nf-item.unread .nf-title { font-weight:700; }
      .nf-item.urgent { border-left:4px solid #c9353a; }
      .nf-item.urgent .nf-dot { background:#c9353a; }
      .nf-seen { margin:0 0 0 auto; width:auto; flex:none; align-self:center; min-height:36px; padding:6px 12px; font-size:12px; }
      .nf-title { font-size:14px; word-break:break-word; }
      .nf-body { font-size:12px; color:var(--muted); margin-top:2px; word-break:break-word; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
      .nf-time { font-size:11px; color:var(--muted); margin-top:3px; }
      .nf-foot { padding:12px 14px; font-size:13px; }
      .nf-foot p { margin:0 0 8px; }
      .nf-foot button { font-size:12px; padding:6px 10px; }
      .nf-prefs label { display:flex; gap:8px; align-items:flex-start; margin:0 0 6px; font-weight:400; font-size:13px; }
      .nf-prefs input { width:auto; margin-top:2px; }
    `;
    document.head.appendChild(st);
  }

  // ---------- push helpers ----------
  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function keyBytes(b64) { const pad = '='.repeat((4 - b64.length % 4) % 4); const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); }
  const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);

  async function currentSubscription() {
    if (!('serviceWorker' in navigator)) return null;
    const reg = await navigator.serviceWorker.getRegistration('/sw.js') || await navigator.serviceWorker.getRegistration();
    return reg ? reg.pushManager.getSubscription() : null;
  }
  // Inside the TEgo iPhone app, native.js handles push (Apple push, not web push).
  const isApp = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  function loadNative() {
    if (!isApp() || window.TEgoNative) return Promise.resolve();
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = '/js/native.js?v=1';
      s.onload = s.onerror = () => resolve();
      document.head.appendChild(s);
    });
  }

  async function pushStatus() {
    if (window.TEgoNative) return window.TEgoNative.pushStatus();
    if (isIos() && !isStandalone()) return 'ios-install';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission === 'granted' && await currentSubscription()) return 'on';
    return 'off';
  }
  async function saveSubscription(sub) {
    const j = sub.toJSON();
    const { error } = await supabaseClient.from('push_subscriptions').upsert({
      user_id: me, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200),
    }, { onConflict: 'endpoint' });
    if (error) throw error;
  }
  async function enablePush() {
    if (window.TEgoNative) return window.TEgoNative.enablePush();
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications were not allowed. You can change this in your browser or phone settings for this site.');
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(NOTIF_VAPID_PUBLIC) });
    await saveSubscription(sub);
  }
  async function disablePush() {
    if (window.TEgoNative) return window.TEgoNative.disablePush();
    const sub = await currentSubscription();
    if (sub) { const endpoint = sub.endpoint; await sub.unsubscribe(); await supabaseClient.from('push_subscriptions').delete().eq('endpoint', endpoint); }
  }
  async function sendTest() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch('/.netlify/functions/notify-test', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'Could not send the test');
    return data;
  }

  // ---------- data ----------
  async function loadCount() {
    const { count } = await supabaseClient.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', me).eq('channel', 'bell').is('read_at', null);
    unread = count || 0;
    const badge = document.getElementById('notif-badge');
    if (badge) { badge.textContent = unread > 99 ? '99+' : String(unread); badge.style.display = unread ? 'flex' : 'none'; }
    window.__teApplyTitle();
    try { if (navigator.setAppBadge) { unread ? navigator.setAppBadge(unread) : navigator.clearAppBadge(); } } catch (e) { /* optional */ }
  }
  // setPageTitle (supabase-client.js) keeps the record name in __teBaseTitle; the unread count goes in front
  window.__teApplyTitle = () => { document.title = (unread ? `(${unread}) ` : '') + (window.__teBaseTitle || baseTitle); };
  async function loadItems() {
    const mine = () => supabaseClient.from('notifications').select('*').eq('user_id', me).eq('channel', 'bell').order('created_at', { ascending: false });
    // urgent ones not seen yet stay on top, however old (item 162)
    const [{ data: urgent }, { data }] = await Promise.all([mine().eq('kind', 'urgent').is('read_at', null), mine().limit(40)]);
    items = (urgent || []).concat((data || []).filter(n => !isUrgent(n)));
  }
  const isUrgent = (n) => n.kind === 'urgent' && !n.read_at;

  // ---------- panel ----------
  async function renderPanel() {
    const panel = document.getElementById('notif-panel');
    if (!panel) return;
    const status = await pushStatus();
    let pushHtml;
    if (status === 'ios-install') pushHtml = '<p>To get notifications on your iPhone lock screen, first add this app to your Home Screen (Share button, then Add to Home Screen), open it from there, and turn them on here.</p>';
    else if (status === 'unsupported') pushHtml = '<p>This browser cannot show phone notifications. Try Chrome or Safari.</p>';
    else if (status === 'denied') pushHtml = window.TEgoNative ? '<p>Notifications are turned off for TEgo. Turn them on in the iPhone Settings app, under TEgo, then Notifications.</p>' : '<p>Notifications are blocked for this site. Allow them in your browser or phone settings, then come back here.</p>';
    else if (status === 'on') pushHtml = '<p style="color:#3fb97a;">Phone notifications are on for this device.</p><button type="button" class="secondary" id="nf-test">Send a test</button> <button type="button" class="secondary" id="nf-off">Turn off</button>';
    else pushHtml = '<p>Get these on your lock screen, even when the app is closed.</p><button type="button" id="nf-on">Turn on phone notifications</button>';

    panel.innerHTML = `
      <div class="nf-head"><h3>Notifications</h3><button type="button" class="nf-link" id="nf-readall">Mark all read</button></div>
      ${items.length ? items.map(n => `
        <div class="nf-item ${n.read_at ? '' : 'unread'} ${isUrgent(n) ? 'urgent' : ''}" data-id="${n.id}" data-link="${esc(n.link || '')}">
          <span class="nf-dot"></span>
          <div style="min-width:0;"><div class="nf-title">${esc(n.title)}</div>${n.body ? `<div class="nf-body">${esc(n.body)}</div>` : ''}<div class="nf-time">${ago(n.created_at)}</div></div>
          ${isUrgent(n) ? '<button type="button" class="nf-seen">Seen</button>' : ''}
        </div>`).join('') : '<p class="subtitle" style="padding:16px 14px; margin:0;">Nothing to do. Tags, tasks, bookings and reminders show here. Chats and emails are under the Messages icon.</p>'}
      <div class="nf-foot">
        ${pushHtml}
        <div id="nf-push-msg" style="font-size:12px; margin-top:6px;">${pushMsg}</div>
        <p style="margin:12px 0 6px;"><button type="button" class="nf-link" id="nf-prefs-toggle">${prefsOpen ? 'Hide' : 'Choose'} what I get notified about</button></p>
        ${prefsOpen ? `<div class="nf-prefs">${prefsHtml()}</div>` : ''}
      </div>`;
  }

  // Only the kinds this person can get are offered (see NOTIF_GROUPS).
  function canGet(who) {
    if (!who) return true;
    if (who === 'pricing') return ['admin', 'finance', 'sales'].includes(myRole);
    if (who === 'finance') return ['admin', 'finance'].includes(myRole);
    if (who === 'ops') return opsIds.includes(me);
    return false;
  }
  function prefsHtml() {
    return NOTIF_GROUPS.filter(g => canGet(g.who)).map(g => {
      const kinds = g.kinds.filter(([, , who]) => canGet(who));
      if (!kinds.length && !g.note) return '';
      return `<div style="margin:10px 0 4px; font-weight:700; font-size:13px;">${esc(g.name)}</div>` +
        (g.note ? `<p style="margin:0 0 6px; font-size:12px; color:var(--muted);">${esc(g.note)}</p>` : '') +
        kinds.map(([k, label]) => `<label><input type="checkbox" data-kind="${k}" ${prefs[k] === false ? '' : 'checked'} /> ${esc(label)}</label>`).join('');
    }).join('');
  }

  async function openPanel() {
    open = true;
    document.getElementById('notif-panel').classList.add('open');
    await Promise.all([
      loadItems(),
      supabaseClient.from('profiles').select('notification_prefs, role').eq('id', me).maybeSingle().then(r => { prefs = (r.data && r.data.notification_prefs) || {}; myRole = r.data ? r.data.role : null; }),
      supabaseClient.from('company_settings').select('ops_manager_user_ids').eq('id', 1).maybeSingle().then(r => { opsIds = (r.data && r.data.ops_manager_user_ids) || []; }, () => { opsIds = []; }),
    ]);
    await renderPanel();
  }
  function closePanel() { open = false; const p = document.getElementById('notif-panel'); if (p) p.classList.remove('open'); }

  async function markRead(ids) {
    if (!ids.length) return;
    await supabaseClient.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids).eq('user_id', me);
  }

  // The count, the open list, and anything else on the page that shows notifications (js/urgent.js)
  async function refresh() {
    await loadCount();
    if (open) { await loadItems(); await renderPanel(); }
    window.dispatchEvent(new Event('te-notifications'));
  }
  window.teNotifRefresh = refresh;

  function wirePanel() {
    const panel = document.getElementById('notif-panel');
    panel.addEventListener('click', async (e) => {
      const item = e.target.closest('.nf-item');
      if (item) {
        const link = item.dataset.link;
        // an urgent one stays until Seen is pressed, so opening it does not count
        if (e.target.closest('.nf-seen')) { e.target.disabled = true; await markRead([item.dataset.id]); await refresh(); return; }
        if (!item.classList.contains('urgent')) await markRead([item.dataset.id]);
        if (link) window.location.href = link; else { await loadCount(); await loadItems(); await renderPanel(); }
        return;
      }
      const id = e.target.id;
      if (id === 'nf-readall') { await markRead(items.filter(n => !n.read_at && !isUrgent(n)).map(n => n.id)); await Promise.all([loadCount(), loadItems()]); await renderPanel(); }
      else if (id === 'nf-prefs-toggle') { prefsOpen = !prefsOpen; await renderPanel(); }
      else if (id === 'nf-on') {
        try { await enablePush(); pushMsg = ''; } catch (err) { pushMsg = `<span style="color:var(--red);">${esc(err.message)}</span>`; }
        await renderPanel();
      } else if (id === 'nf-off') { try { await disablePush(); pushMsg = ''; } catch (err) { pushMsg = esc(err.message); } await renderPanel(); }
      else if (id === 'nf-test') {
        const btn = e.target; btn.disabled = true; btn.textContent = 'Sending...';
        try {
          const r = await sendTest();
          pushMsg = r.sent ? 'Sent. It should arrive on your device in a moment.' : (r.devices ? '<span style="color:var(--red);">It could not be delivered. Try turning phone notifications off and on again.</span>' : '<span style="color:var(--red);">No device is registered yet. Turn on phone notifications first.</span>');
        } catch (err) { pushMsg = `<span style="color:var(--red);">${esc(err.message)}</span>`; }
        await Promise.all([loadCount(), loadItems()]); await renderPanel();
      }
    });
    panel.addEventListener('change', async (e) => {
      const k = e.target.dataset && e.target.dataset.kind;
      if (!k) return;
      prefs = { ...prefs, [k]: e.target.checked };
      await supabaseClient.from('profiles').update({ notification_prefs: prefs }).eq('id', me);
    });
  }

  async function init() {
    const right = document.querySelector('.topbar-right');
    if (!right || document.getElementById('notif-bell')) return;
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;
    me = session.user.id;
    // this page was opened by a link to one thing on it
    if (/[?&](task|booking|variation|callback|licence)=/.test(location.search)) loadLandOn().then(() => landOnLink(), () => {});
    await loadNative();
    addStyles();

    const bell = document.createElement('a');
    bell.href = '#'; bell.id = 'notif-bell'; bell.className = 'topbar-icon-link'; bell.title = 'Notifications';
    bell.innerHTML = '&#128276;<span id="notif-badge"></span>';
    right.insertBefore(bell, right.firstChild);
    const panel = document.createElement('div');
    panel.id = 'notif-panel';
    document.body.appendChild(panel);
    wirePanel();

    bell.addEventListener('click', async (e) => { e.preventDefault(); if (open) closePanel(); else await openPanel(); });
    // the click carries on to the page, so an open Messages or Mail window closes (item 209)
    document.addEventListener('click', (e) => { if (open && !panel.contains(e.target) && !bell.contains(e.target)) closePanel(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanel(); });

    await loadCount();
    setInterval(refresh, 60000);
    try {
      supabaseClient.channel('notif-' + me)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${me}` }, refresh)
        .subscribe();
    } catch (e) { /* the 60 second refresh still keeps it current */ }

    // keep this device's push registration fresh (once per browser session)
    try {
      if (!window.TEgoNative && !sessionStorage.getItem('te-push-synced') && (await pushStatus()) === 'on') {
        const sub = await currentSubscription();
        if (sub) { await saveSubscription(sub); sessionStorage.setItem('te-push-synced', '1'); }
      }
    } catch (e) { /* not critical */ }
    askToTurnOn().catch(() => {});
  }

  // Someone who has never turned phone notifications on, on any device, is asked once in a pop up
  // (owner, 8 Dec 2026), on a device where one tap can turn them on. "Not now" waits a week. Never
  // over the first login tour, whose last card covers the same thing.
  async function askToTurnOn() {
    const KEY = 'te-push-asked';
    let last = 0;
    try { last = Number(localStorage.getItem(KEY)) || 0; } catch (e) { /* storage blocked: ask */ }
    if (Date.now() - last < 7 * 86400000 || document.getElementById('app-tour')) return;
    if (/\/(onboarding|policy-update)\.html$/.test(location.pathname)) return; // not over signing
    if ((await pushStatus()) !== 'off') return;
    const { count, error } = await supabaseClient.from('push_subscriptions').select('endpoint', { count: 'exact', head: true }).eq('user_id', me);
    if (error || count) return;
    if (document.getElementById('app-tour') || document.getElementById('push-ask')) return;
    const wrap = document.createElement('div');
    wrap.id = 'push-ask';
    wrap.setAttribute('role', 'dialog');
    wrap.style.cssText = 'position:fixed; inset:0; z-index:4900; background:rgba(0,0,0,0.55); display:flex; align-items:center; justify-content:center; padding:16px;';
    wrap.innerHTML = `
      <div class="card" style="max-width:400px; width:100%; margin:0; text-align:center;">
        <div style="font-size:40px; line-height:1;">&#128276;</div>
        <h2 style="margin:10px 0 8px;">Turn on notifications</h2>
        <p style="margin:0 0 12px; font-size:15px;">Be told about a new booking, a change to your day or a message, even when TEops is closed.</p>
        <div id="push-ask-msg" style="font-size:13px; margin-bottom:8px;"></div>
        <div style="display:flex; gap:8px;">
          <button type="button" class="secondary" id="push-ask-no" style="min-height:44px;">Not now</button>
          <button type="button" id="push-ask-yes" style="min-height:44px; flex:1;">Turn on</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    const done = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { /* asked again next page */ } wrap.remove(); };
    wrap.querySelector('#push-ask-no').onclick = done;
    wrap.querySelector('#push-ask-yes').onclick = async (e) => {
      e.target.disabled = true;
      try { await enablePush(); done(); }
      catch (err) { wrap.querySelector('#push-ask-msg').innerHTML = `<span style="color:var(--red);">${esc(err.message)}</span>`; e.target.disabled = false; }
    };
  }

  init().catch(err => console.error('Notifications failed to start:', err));
})();
