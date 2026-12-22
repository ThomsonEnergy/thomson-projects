// Home > My link (backlog item 74b, point 7a): a staff member's personal link to send to people they
// bring in. The form it opens (refer.html?s=<token>) makes a lead that is theirs. The card shows the
// link with Copy and Send, what has come of it (leads, quoted, won) and their link bonuses: what is
// owed adds up as one balance and stays there until it is paid (owner, 24 Nov 2026: bonuses accrue
// on the person's page; paying them through a pay run is built later).
// My review link (item 74b point 7, Part A) is the same token on review.html?s=<token>: a thank you
// and one button to our Google review box, shown to a customer as a QR code or sent to them. Each
// open is logged against the person by the server (review_link_taps). The QR maker
// (js/vendor/qrcode.js) is only fetched when Show QR is pressed.
// Who calls it: home.html (draws into #my-link-card and shows the card around it); it starts itself once
// the person is known. On a phone it is a slim tile (js/home-tiles.js, loaded before this): one line of
// what the link has brought in, and Send.
// Reads my_staff_link(), staff_lead_stats(), staff_bonuses (their own rows), company_settings and
// projects; writes nothing (my_staff_link() makes their link the first time).

async function loadMyLink() {
  const el = document.getElementById('my-link-card');
  if (!el) return;
  const me = await getMyProfile();
  if (!me) return;
  const { data: token, error } = await supabaseClient.rpc('my_staff_link');
  if (error || !token) return;
  const url = `${location.origin}/refer.html?s=${token}`;
  const reviewUrl = `${location.origin}/review.html?s=${token}`;
  const [{ data: stats }, { data: bonuses }, { data: settings }] = await Promise.all([
    supabaseClient.rpc('staff_lead_stats', { p_profile: me.id }),
    supabaseClient.from('staff_bonuses').select('id, kind, project_id, amount, status').eq('profile_id', me.id).neq('status', 'cancelled').order('earned_at', { ascending: false }).limit(500),
    supabaseClient.from('company_settings').select('staff_link_amount, lead_reward_min_job, staff_review_amount').eq('id', 1).maybeSingle(),
  ]);
  const s = (stats && stats[0]) || { sent: 0, quoted: 0, won: 0 };
  const rows = bonuses || [];
  const jobIds = [...new Set(rows.map((b) => b.project_id).filter(Boolean))];
  const { data: jobs } = jobIds.length ? await supabaseClient.from('projects').select('id, job_number').in('id', jobIds) : { data: [] };
  const jobNo = (id) => { const j = (jobs || []).find((x) => x.id === id); return j ? `J${j.job_number}` : 'a job'; };
  const whole = (n) => `$${Number(n || 0).toLocaleString('en-AU', { maximumFractionDigits: 2 })}`;
  const total = (status) => rows.filter((b) => b.status === status).reduce((sum, b) => sum + Number(b.amount || 0), 0);
  const owed = total('due');
  const waiting = total('earned');
  const paid = total('paid');
  const word = { earned: 'waiting on the deposit', due: 'owed', paid: 'paid' };
  const terms = settings && Number(settings.staff_link_amount) > 0
    ? `${whole(settings.staff_link_amount)} when we win a job of ${whole(settings.lead_reward_min_job)} or more from a new customer you bring in.`
    : 'For new customers you bring in.';
  el.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
      <h2 class="home-laptop" style="margin:0;">My link</h2>
      <div style="display:flex; gap:8px;">
        <button type="button" class="secondary" id="ml-copy" style="font-size:12px; padding:6px 12px;">Copy</button>
        <button type="button" id="ml-send" style="font-size:12px; padding:6px 12px;">Send</button>
      </div>
    </div>
    <p class="subtitle" style="margin:6px 0 0; font-size:13px;">${escapeHtml(terms)}</p>
    <p style="margin:6px 0 0; font-size:13px;">From your link: <strong>${Number(s.sent)}</strong> ${Number(s.sent) === 1 ? 'lead' : 'leads'}, <strong>${Number(s.quoted)}</strong> quoted, <strong>${Number(s.won)}</strong> won.</p>
    ${rows.length ? `
      <p style="margin:6px 0 0; font-size:14px;"><strong>${whole(owed)} owed to you.</strong>${waiting ? ` ${whole(waiting)} more once the deposit is paid.` : ''}${paid ? ` ${whole(paid)} paid so far.` : ''}</p>
      <p class="subtitle" style="margin:2px 0 0; font-size:12px;">It adds up here and stays owed until it is paid to you through a pay run.</p>
      <details style="margin-top:4px; font-size:13px;"><summary class="subtitle" style="cursor:pointer; font-size:12px;">Each bonus</summary>
        ${rows.map((b) => `<div style="padding:2px 0;">${escapeHtml(b.kind === 'review' ? 'Google review' : jobNo(b.project_id))}: ${whole(b.amount)}, ${escapeHtml(word[b.status] || b.status)}</div>`).join('')}
      </details>` : ''}
    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-top:10px; padding-top:10px; border-top:1px solid var(--border);">
      <div><strong>My review link</strong><div class="subtitle" style="margin:0; font-size:12px;">Customer happy with the job? They scan this and review us on Google.${settings && Number(settings.staff_review_amount) > 0 ? ` ${whole(settings.staff_review_amount)} to you once it is posted.` : ''}</div></div>
      <div style="display:flex; gap:8px;">
        <button type="button" class="secondary" id="ml-qr" style="font-size:12px; padding:6px 12px;">Show QR</button>
        <button type="button" id="ml-review-send" style="font-size:12px; padding:6px 12px;">Send</button>
      </div>
    </div>
    <div id="ml-qr-box" style="display:none; margin-top:10px; padding:14px; background:#fff; border-radius:8px; text-align:center;"></div>
    <input id="ml-url" readonly value="${escapeHtml(url)}" style="display:none; margin-top:8px; font-size:12px;" />`;
  el.closest('.home-tile').style.display = '';
  // if the phone will not copy or share by itself, the link is shown to copy by hand
  const showUrl = () => { const box = el.querySelector('#ml-url'); box.style.display = ''; box.focus(); box.select(); };
  el.querySelector('#ml-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(url); showToast('Link copied.'); } catch { showUrl(); }
  });
  const send = async (text, link) => {
    if (navigator.share) { try { await navigator.share({ text, url: link }); } catch { /* closed without sending */ } return; }
    window.location.href = `sms:?&body=${encodeURIComponent(`${text} ${link}`)}`;
  };
  const sendMine = () => send('Get a quote from Thomson Energy:', url);
  el.querySelector('#ml-send').addEventListener('click', sendMine);
  const side = document.createElement('button');
  side.type = 'button';
  side.textContent = 'Send';
  side.addEventListener('click', sendMine);
  homeTiles.fill('link', {
    side,
    line: rows.length ? `${whole(owed)} owed to you, ${Number(s.won)} won` : `${Number(s.sent)} ${Number(s.sent) === 1 ? 'lead' : 'leads'}, ${Number(s.quoted)} quoted, ${Number(s.won)} won`,
  });
  el.querySelector('#ml-review-send').addEventListener('click', () => send('Thanks for choosing Thomson Energy. If you have a minute, a Google review (photos welcome) helps us a lot:', reviewUrl));
  el.querySelector('#ml-qr').addEventListener('click', () => {
    const box = el.querySelector('#ml-qr-box'), btn = el.querySelector('#ml-qr');
    const open = box.style.display === 'none';
    box.style.display = open ? '' : 'none';
    btn.textContent = open ? 'Hide QR' : 'Show QR';
    if (!open || box.querySelector('svg')) return;
    loadJsOnce('/js/vendor/qrcode.js?v=1', () => typeof qrcode === 'function').then(() => {
      const qr = qrcode(0, 'M');
      qr.addData(reviewUrl);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      const svg = box.querySelector('svg');
      svg.style.cssText = 'width:100%; max-width:260px; height:auto;';
      svg.setAttribute('aria-label', 'QR code for my review link');
    }).catch((err) => { box.textContent = `${err.message} Press Show QR again.`; box.style.color = '#1a1a1a'; });
  });
}

document.addEventListener('DOMContentLoaded', () => { loadMyLink().catch((err) => console.error('my link', err)); });
