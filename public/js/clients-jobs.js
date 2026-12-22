// Every job on the client card (item 179, spec A47): the Jobs tile at the top of the open client on
// the Clients page, the counts on the client list and finding a client by J or Q number. Called by
// clients.html. Reads projects and the jobs_list_facts RPC (coming bookings); writes nothing.
//   readClientJobs()               every job and quote linked to a client, newest first
//   clientJobsIndex(rows)          { of(clientId), counts(clientId), find(text) } over those rows
//   renderClientJobs(el, client, jobs, { hits, siteId })   draws the tile (client null: clears it). hits: ids to open it at;
//                                  siteId: only that site's jobs
//   askSaveFirst({ save, leave })  the "Save changes to this client first?" sheet
// Needs supabase-client.js. js/jobs-columns.js (the stage colours and dates of the Jobs page) comes
// down when the first tile is drawn.

const CJ_FIND_FROM = 9; // the find box shows from this many jobs
const cjRef = (p) => (p.job_number ? `J${p.job_number}` : p.quote_number ? `Q${p.quote_number}` : '');
const cjPlural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function readClientJobs() {
  const PAGE = 1000; // the most the API gives in one answer
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabaseClient.from('projects')
      .select('id, name, job_number, quote_number, pipeline_stage, status, client_id, client_site_id, client_address, source_quote_id, alternative_of, merged_into_project_id, warranty_of_project_id')
      .order('created_at', { ascending: false }).order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

// Each piece of work once: a quote that became a job (or whose option did) shows as the job, a merged
// job as the one it went into, a quote's options as the quote. The numbers left out still find it.
function clientJobsIndex(rows) {
  const byId = new Map(rows.map((p) => [p.id, p]));
  const becameJob = new Map();
  rows.filter((p) => p.source_quote_id).forEach((job) => {
    becameJob.set(job.source_quote_id, job.id);
    const main = (byId.get(job.source_quote_id) || {}).alternative_of;
    if (main) becameJob.set(main, job.id);
  });
  const nextOf = (p) => p.merged_into_project_id || (p.job_number ? null : becameJob.get(p.id) || p.alternative_of);
  function shownAs(p) {
    for (let hops = 0; hops < 10; hops++) {
      const next = byId.get(nextOf(p));
      if (!next) break;
      p = next;
    }
    return p;
  }
  const groupOf = (p) => (p.pipeline_stage === 'archived' || p.pipeline_stage === 'complete' || p.status === 'declined' ? 'finished' : p.job_number ? 'active' : 'quotes');

  const clients = new Map();
  const none = { active: [], quotes: [], finished: [], all: [] };
  const numbers = []; // [ 'j7016', the row it shows as ]
  rows.forEach((p) => {
    const shown = shownAs(p);
    if (shown.client_id && cjRef(p)) numbers.push([cjRef(p).toLowerCase(), shown]);
    if (!p.client_id || shown !== p || nextOf(p)) return;
    if (!clients.has(p.client_id)) clients.set(p.client_id, { active: [], quotes: [], finished: [], all: [] });
    const c = clients.get(p.client_id);
    c[groupOf(p)].push(p);
    c.all.push(p);
  });

  const of = (id) => clients.get(id) || none;
  return {
    of,
    counts(id) {
      const c = of(id);
      return [c.active.length && `${c.active.length} active`, c.quotes.length && cjPlural(c.quotes.length, 'quote'), c.finished.length && `${c.finished.length} finished`].filter(Boolean).join(', ');
    },
    // J7016, q1005 or 7016 -> Map(client id -> Set of job ids). A bare number needs 3 digits.
    find(text) {
      const m = text.trim().toLowerCase().match(/^([jq]?)\s*(\d+)$/);
      const hits = new Map();
      if (!m || (!m[1] && m[2].length < 3)) return hits;
      numbers.forEach(([ref, p]) => {
        if (!(m[1] ? ref : ref.slice(1)).startsWith(m[1] + m[2])) return;
        if (!hits.has(p.client_id)) hits.set(p.client_id, new Set());
        hits.get(p.client_id).add(p.id);
      });
      return hits;
    },
  };
}

function cjStyles() {
  if (document.getElementById('cj-styles')) return;
  const s = document.createElement('style');
  s.id = 'cj-styles';
  s.textContent = `
    .cj-tile { border: 1px solid var(--border); border-radius: var(--radius); padding: 8px 12px; margin-bottom: 14px; }
    .cj-tile summary { min-height: 32px; }
    .cj-count { flex: 1; min-width: 0; font-weight: 400; color: var(--muted); font-size: 13px; }
    .cj-main[open] ~ .cj-row { display: none; }
    .cj-list { max-height: 384px; overflow-y: auto; overscroll-behavior: contain; margin-top: 4px; }
    .cj-list h3 { font-size: 12px; color: var(--muted); margin: 8px 0 2px; font-weight: 600; }
    .cj-list .po-fold summary { font-size: 13px; }
    .cj-row { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 4px 6px; border-radius: 6px; color: var(--text); text-decoration: none; }
    .cj-row:hover { background: var(--surface-2); }
    .cj-row.hit { background: var(--accent-dim); }
    .cj-text { flex: 1; min-width: 0; }
    .cj-row > .badge { white-space: normal; max-width: 45%; text-align: center; border-radius: 8px; }
    .cj-text > div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
    .cj-text > .cj-sub { font-size: 12px; color: var(--muted); }
    .cj-one { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .cj-one .cj-row { flex: 1; min-width: 220px; }
    .cj-find { margin: 6px 0 2px; }
    .cj-site { display: flex; align-items: center; gap: 10px; font-size: 13px; margin-top: 6px; }`;
  document.head.appendChild(s);
}

let cjColumns = null; // one download, however fast clients are opened
const loadJobsColumnsJs = () => (cjColumns = cjColumns || loadJsOnce('/js/jobs-columns.js?v=6', () => typeof jcDate === 'function').catch((err) => { cjColumns = null; throw err; }));

async function renderClientJobs(el, client, jobs, { hits = new Set(), siteId = '' } = {}) {
  const mine = (el._cjDraw = {}); // a later draw (another client opened meanwhile) wins
  cjStyles();
  el.innerHTML = '';
  if (!client) return;
  await loadJobsColumnsJs();
  if (el._cjDraw !== mine) return;

  const newQuote = `<a class="btn secondary btn-sm" href="/new-project.html?client_id=${encodeURIComponent(client.id)}">+ New quote</a>`;
  const booked = new Map(); // job id -> "Booked Tue 5 Jan"
  const row = (p) => `
    <a class="cj-row${hits.has(p.id) ? ' hit' : ''}" href="/project.html?id=${encodeURIComponent(p.id)}">
      <div class="cj-text">
        <div><strong>${cjRef(p)}</strong> ${escapeHtml(p.name || '')}${p.warranty_of_project_id ? ' <span class="badge draft">Warranty</span>' : ''}</div>
        <div class="cj-sub"><span data-booked="${p.id}">${booked.get(p.id) || ''}</span>${escapeHtml(p.client_address || 'No site address')}</div>
      </div>
      <span class="badge ${p.status === 'declined' ? 'declined' : JOB_STAGE_BADGE[p.pipeline_stage] || 'info'}">${p.status === 'declined' ? 'Declined' : escapeHtml(pipelineStageLabel(p.pipeline_stage))}</span>
    </a>`;

  // Coming bookings, for the jobs still going. They are a nicety: the tile is complete without them.
  async function showBookings() {
    if (!jobs.active.length) return;
    const { data, error } = await supabaseClient.rpc('jobs_list_facts', { p_project_ids: jobs.active.map((p) => p.id) });
    if (error) { console.error('client jobs bookings:', error.message); return; }
    if (el._cjDraw !== mine) return;
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    data.filter((f) => f.next_booked).forEach((f) => booked.set(f.project_id, `Booked ${jcDate(f.next_booked, today, { weekday: true }).replace('Today', 'today')} &middot; `));
    el.querySelectorAll('[data-booked]').forEach((s) => { s.innerHTML = booked.get(s.dataset.booked) || ''; });
  }

  if (!jobs.all.length) {
    el.innerHTML = `<div class="cj-tile cj-one"><span class="cj-count">No jobs yet</span>${newQuote}</div>`;
    return;
  }
  if (jobs.all.length === 1) {
    el.innerHTML = `<div class="cj-tile cj-one">${row(jobs.all[0])}${newQuote}</div>`;
    showBookings();
    return;
  }

  const counts = [jobs.active.length && `${jobs.active.length} active`, jobs.quotes.length && cjPlural(jobs.quotes.length, 'quote'), jobs.finished.length && `${jobs.finished.length} finished`].filter(Boolean).join(', ');
  el.innerHTML = `
    <div class="cj-tile">
      <details class="po-fold cj-main"${hits.size || siteId ? ' open' : ''}>
        <summary>Jobs <span class="cj-count">${counts}</span>${newQuote}</summary>
        ${jobs.all.length >= CJ_FIND_FROM ? '<input class="cj-find" type="search" placeholder="Find by number, name or address" aria-label="Find one of this client\'s jobs" />' : ''}
        <div class="cj-site" hidden></div>
        <div class="cj-list"></div>
      </details>
      ${row(jobs.active[0] || jobs.quotes[0] || jobs.finished[0])}
    </div>`;
  const list = el.querySelector('.cj-list');
  const find = el.querySelector('.cj-find');
  const siteLine = el.querySelector('.cj-site');

  function draw() {
    const q = find ? find.value.trim().toLowerCase() : '';
    const site = (client.client_sites || []).find((s) => s.id === siteId);
    siteLine.hidden = !siteId;
    if (siteId) siteLine.innerHTML = `<span>Only jobs at ${escapeHtml(site ? site.label || site.address : 'this site')}</span><button type="button" class="secondary btn-sm">Show all</button>`;
    if (q || siteId) {
      const found = jobs.all.filter((p) => (!siteId || p.client_site_id === siteId) && (!q || `${cjRef(p)} ${p.name || ''} ${p.client_address || ''}`.toLowerCase().includes(q)));
      list.innerHTML = found.map(row).join('') || '<p class="subtitle">None of this client\'s jobs match.</p>';
      return;
    }
    const part = (title, rows) => (rows.length ? `<h3>${title}</h3>${rows.map(row).join('')}` : '');
    const openFinished = jobs.finished.length === jobs.all.length || jobs.finished.some((p) => hits.has(p.id));
    list.innerHTML = part('Active', jobs.active) + part('Quotes', jobs.quotes)
      + (jobs.finished.length ? `<details class="po-fold"${openFinished ? ' open' : ''}><summary>Finished (${jobs.finished.length})</summary>${jobs.finished.map(row).join('')}</details>` : '');
  }
  if (find) find.addEventListener('input', draw);
  siteLine.addEventListener('click', (e) => { if (e.target.closest('button')) { siteId = ''; draw(); } });
  draw();
  const hit = list.querySelector('.hit');
  if (hit) list.scrollTop = hit.offsetTop - list.offsetTop;
  showBookings();
}

// save() resolves true once everything is saved; then, or on Leave without saving, leave() runs.
function askSaveFirst({ save, leave }) {
  const overlay = openModal(`
    <h2 style="margin-bottom:10px;">Save changes to this client first?</h2>
    <div class="te-sheet">
      <button type="button" class="te-sheet-item" data-do="save">Save</button>
      <button type="button" class="te-sheet-item is-danger" data-do="leave">Leave without saving</button>
      <button type="button" class="secondary" data-do="stay">Stay</button>
    </div>`, { maxWidth: 400 });
  overlay.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-do]');
    if (!btn) return;
    if (btn.dataset.do === 'save') {
      overlay.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      btn.textContent = 'Saving...';
      let saved = false;
      try { saved = await save(); } catch (err) { showToast(friendlyError(err), { error: true }); }
      overlay.remove();
      if (saved) leave();
      return;
    }
    overlay.remove();
    if (btn.dataset.do === 'leave') leave();
  });
}
