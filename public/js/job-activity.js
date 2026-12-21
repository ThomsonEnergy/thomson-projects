// Item 160: new activity dots and days quiet badges on the Pipeline board (dashboard.html) and the
// Jobs and Quotes lists (projects.html, quotes.html). A page puts an empty
// <span class="ja-slot" data-ja-id="<project id>"> where they go and this fills it: a dot when someone
// else did something since this person last opened the job (orange: the client; the count inside past 1),
// "Quiet Nd" amber a business day before the stage's limit, red at it. Tap the dot (or hover on a laptop):
// the newest three, each opening the job on its tab. js/job-seen.js (project.html) clears the dot.
//   JobActivity.show(root, fresh)        fill the slots under root, then ask for jobs not asked this minute
//                                        (fresh: ask for all of them now, e.g. a card that just moved column)
//   JobActivity.autoRefresh(root, done)  ask again every 2 minutes and when the page comes back
//   JobActivity.isNew / isClient / isQuiet(id)  the board's filters (quiet: at or over the limit)
// Own styles, the board's .ja-chip, .ja-colnum and .ja-row too, so style.css is untouched.
// Reads the job_activity RPC. Needs supabase-client.js: supabaseClient, escapeHtml, msgAgo.
const JobActivity = (() => {
  const rows = new Map(); // project id -> its job_activity row
  const asked = new Map(); // project id -> when it was last asked for
  let pop = null, popDot = null, pinned = false, hoverT = 0, leaveT = 0;

  const st = document.createElement('style');
  st.textContent = `
.ja-slot{display:inline-flex;align-items:center;gap:4px;vertical-align:middle;flex:none;margin-left:6px}
.ja-slot:empty{display:none}
.ja-row{display:flex;align-items:flex-start;justify-content:space-between;gap:4px}
.ja-row .name{min-width:0;overflow-wrap:anywhere}
.ja-dot{--c:#2f9bdb;position:relative;display:inline-flex;align-items:center;justify-content:center;width:10px;height:10px;border-radius:999px;background:var(--c);color:#fff;font-size:10px;font-weight:700;line-height:1;cursor:pointer}
.ja-dot.ja-client{--c:#f97316}
.ja-dot.ja-n{width:auto;min-width:16px;height:16px;padding:0 4px}
.ja-quiet{font-size:11px;font-weight:600;line-height:1.4;padding:0 6px;border-radius:999px;white-space:nowrap;background:var(--amber-dim);color:var(--amber)}
.ja-quiet.ja-late{background:var(--red-dim);color:var(--red)}
.ja-pop{position:fixed;z-index:400;width:max-content;max-width:min(340px,calc(100vw - 12px));padding:4px;background:var(--surface);border:1px solid var(--border);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.28);opacity:0;transform:scale(.85);transition:opacity .15s,transform .2s cubic-bezier(.2,.9,.3,1.15)}
.ja-pop.ja-in{opacity:1;transform:none}
.ja-line{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:6px;font-size:13px;color:var(--text);text-decoration:none}
.ja-line:hover{background:var(--surface-2)}
.ja-line i{flex:none;width:7px;height:7px;border-radius:50%;background:#2f9bdb}
.ja-line i.ja-c{background:#f97316}
.ja-line span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ja-line small{flex:none;color:var(--muted);font-size:11px}
.ja-chips{display:flex;gap:6px;flex-wrap:wrap}
.ja-chip{--c:#2f9bdb;width:auto;margin:0;padding:4px 10px;font-size:12px;border-radius:999px;background:var(--surface-2);color:var(--text);border:1px solid var(--border);transition:transform .12s,background-color .2s}
.ja-chip[data-f=client]{--c:#f97316}
.ja-chip[data-f=quiet]{--c:var(--red)}
.ja-chip b{color:var(--c);margin-left:2px}
.ja-chip.on{background:var(--c);border-color:var(--c);color:#fff}
.ja-chip.on b{color:#fff}
.ja-chip:active{transform:scale(.94)}
.ja-colnum{margin:0 6px 0 auto;color:#f97316}
.ja-colnum:empty{display:none}
@media (pointer:coarse){.ja-dot::after{content:'';position:absolute;inset:-12px}
.ja-line{min-height:44px}
.ja-chip{min-height:36px}}
@media (prefers-reduced-motion:reduce){.ja-pop,.ja-chip{transition:none}}`;
  document.head.appendChild(st);

  const idsIn = (root) => [...new Set([...root.querySelectorAll('[data-ja-id]')].map((el) => el.dataset.jaId))];

  async function load(ids) {
    const now = Date.now();
    ids.forEach((id) => asked.set(id, now)); // a redraw while this is out does not ask again
    const parts = [];
    for (let i = 0; i < ids.length; i += 500) parts.push(ids.slice(i, i + 500));
    // a failure leaves the badges as they were, asked again next time
    await Promise.all(parts.map(async (part) => {
      try {
        const { data, error } = await supabaseClient.rpc('job_activity', { p_ids: part });
        if (error) throw error;
        part.forEach((id) => rows.delete(id));
        (data || []).forEach((r) => rows.set(r.project_id, r));
      } catch (err) {
        console.error('job_activity failed:', err.message || err);
        part.forEach((id) => asked.set(id, 0)); // still known, so the next refresh asks again
      }
    }));
  }

  function badgesHtml(id) {
    const r = rows.get(id);
    if (!r) return '';
    const n = Number(r.new_count) || 0, q = Number(r.quiet_days) || 0, lim = r.quiet_limit == null ? null : Number(r.quiet_limit);
    let h = '';
    if (n > 0) h += `<span class="ja-dot${r.client_new ? ' ja-client' : ''}${n > 1 ? ' ja-n' : ''}" role="button" tabindex="0" data-ja-dot="${escapeHtml(id)}" aria-label="${n} new since you last looked">${n > 1 ? (n > 99 ? '99+' : n) : ''}</span>`;
    if (lim != null && q > 0 && q >= lim - 1) h += `<span class="ja-quiet${q >= lim ? ' ja-late' : ''}" title="Nothing has happened for ${q} business day${q === 1 ? '' : 's'} (limit ${lim} for this stage)">Quiet ${q}d</span>`;
    return h;
  }

  function fill(root) {
    root.querySelectorAll('[data-ja-id]').forEach((el) => { el.innerHTML = badgesHtml(el.dataset.jaId); });
    if (popDot && !popDot.isConnected) close();
  }

  // fills at once (before its first await), so a page can count straight after
  async function show(root, fresh) {
    fill(root);
    const now = Date.now();
    const stale = idsIn(root).filter((id) => fresh || !(now - (asked.get(id) || 0) < 60000));
    if (!stale.length) return;
    await load(stale);
    fill(root);
  }

  // only jobs asked for before; Back from a job always asks, so the dot just cleared goes
  function autoRefresh(root, done) {
    let last = Date.now();
    const run = async () => {
      last = Date.now();
      await load(idsIn(root).filter((id) => asked.has(id)));
      fill(root);
      if (done) done();
    };
    setInterval(() => { if (document.visibilityState === 'visible') run(); }, 120000);
    window.addEventListener('pageshow', (e) => { if (e.persisted) run(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 60000) run(); });
  }

  const isNew = (id) => (Number(rows.get(id)?.new_count) || 0) > 0;
  const isClient = (id) => !!rows.get(id)?.client_new && isNew(id);
  const isQuiet = (id) => { const r = rows.get(id); return !!r && r.quiet_limit != null && Number(r.quiet_days) >= Number(r.quiet_limit); };

  // The popover: grows out of the dot it came from (the origin-aware menu in docs/MOTION.md).
  function open(dot, hover) {
    close();
    const id = dot.dataset.jaDot, r = rows.get(id);
    if (!r) return;
    const href = (tab) => escapeHtml(`/project.html?id=${encodeURIComponent(id)}${tab ? '&tab=' + encodeURIComponent(tab) : ''}`);
    const items = r.items || [];
    const more = (Number(r.new_count) || 0) - items.length;
    pop = document.createElement('div');
    pop.className = 'ja-pop';
    pop.innerHTML = items.map((it) => `<a class="ja-line" href="${href(it.tab)}"><i${it.kind === 'client' ? ' class="ja-c"' : ''}></i><span>${escapeHtml(it.text)}</span><small>${escapeHtml(msgAgo(it.at))}</small></a>`).join('')
      + (more > 0 ? `<a class="ja-line" href="${href()}"><span>and ${more} more</span></a>` : '');
    document.body.appendChild(pop);
    popDot = dot;
    pinned = !hover;
    dot.setAttribute('aria-expanded', 'true');
    // offset sizes: the popover is still scaled down for its entrance, the box would be too small
    const d = dot.getBoundingClientRect(), p = { width: pop.offsetWidth, height: pop.offsetHeight };
    let left = d.left;
    if (left + p.width > innerWidth - 6) left = d.right - p.width;
    left = Math.max(6, left);
    const below = d.bottom + 6 + p.height <= innerHeight - 6 || d.top < p.height + 12;
    pop.style.left = left + 'px';
    pop.style.top = (below ? d.bottom + 6 : d.top - 6 - p.height) + 'px';
    pop.style.transformOrigin = `${d.left + d.width / 2 - left}px ${below ? 0 : p.height}px`;
    pop.addEventListener('pointerenter', () => clearTimeout(leaveT));
    pop.addEventListener('pointerleave', (e) => { if (!pinned && e.pointerType === 'mouse') leaveT = setTimeout(close, 250); });
    requestAnimationFrame(() => requestAnimationFrame(() => pop && pop.classList.add('ja-in')));
  }

  function close() {
    clearTimeout(hoverT);
    clearTimeout(leaveT);
    if (pop) pop.remove();
    if (popDot) popDot.removeAttribute('aria-expanded');
    pop = popDot = null;
  }

  const dotOf = (e) => e.target.closest?.('[data-ja-dot]');
  // capture, so a tap on a dot inside a card link or a clickable row opens the list and nothing else
  document.addEventListener('click', (e) => {
    const dot = dotOf(e);
    if (!dot) return;
    e.preventDefault();
    e.stopPropagation();
    if (popDot === dot) { if (pinned) close(); else pinned = true; return; }
    open(dot, false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { close(); return; }
    const dot = (e.key === 'Enter' || e.key === ' ') && dotOf(e);
    if (dot) { e.preventDefault(); e.stopPropagation(); open(dot, false); }
  }, true);
  document.addEventListener('pointerdown', (e) => { if (pop && !pop.contains(e.target) && !popDot.contains(e.target)) close(); }, true);
  window.addEventListener('scroll', (e) => { if (pop && !pop.contains(e.target)) close(); }, true);
  document.addEventListener('pointerover', (e) => {
    const dot = e.pointerType === 'mouse' && dotOf(e);
    if (!dot) return;
    clearTimeout(leaveT);
    if (popDot === dot) return;
    clearTimeout(hoverT);
    hoverT = setTimeout(() => { if (!pinned || !pop) open(dot, true); }, 300);
  });
  document.addEventListener('pointerout', (e) => {
    const dot = e.pointerType === 'mouse' && dotOf(e);
    if (!dot || dot.contains(e.relatedTarget)) return;
    clearTimeout(hoverT);
    if (popDot === dot && !pinned) leaveT = setTimeout(close, 250);
  });

  return { show, autoRefresh, isNew, isClient, isQuiet };
})();
