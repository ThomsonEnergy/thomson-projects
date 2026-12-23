// Search box in the top bar that looks across the whole database (jobs,
// quotes, clients, leads, suppliers, POs, invoices, stock, staff, vehicles,
// meetings, knowledge, customer equipment). Loaded once by renderMainNav() on any page with the
// top bar. Every query goes through the logged-in user's own Supabase
// session, so RLS still decides what each person can see - a table they
// can't read just comes back empty instead of breaking the rest.
//
// With nothing typed it shows Recent (item 189): the last 5 jobs or quotes this person opened from here,
// kept as ids in profiles.ui_prefs.recent_jobs (their own row, the only thing this file writes).
//
// On a wide screen it's a text box; when the bar runs out of room
// (see fitTopbar() in supabase-client.js) it shrinks to an icon that opens
// the box across the full width of the bar.
(function () {
  if (window.__globalSearchLoaded) return;
  window.__globalSearchLoaded = true;

  const PER_GROUP = 5;
  const JOB_COLUMNS = 'id, name, job_number, quote_number, client_name, client_address, merged_into_project_id';
  const jobRow = (p) => ({ jobId: p.id, title: projectRef(p), sub: [p.client_name, p.client_address].filter(Boolean).join(' · '), href: `/project.html?id=${p.id}` });

  // Strips characters that would break a PostgREST or() filter string
  const clean = (s) => s.replace(/[,()*%\\:"']/g, ' ').replace(/\s+/g, ' ').trim();
  const ilikeOr = (cols, q) => cols.map(c => `${c}.ilike.%${q}%`).join(',');
  const enc = encodeURIComponent;
  // Supabase returns { data: null, error } instead of throwing; throw so
  // runSearch can tell 'failed' from 'nothing found'.
  const must = ({ data, error }) => { if (error) throw error; return data || []; };

  // Each source is one table. run(q, num) returns rows already shaped as
  // { title, sub, href }. num is the bare number when the search looks like
  // a job/quote/PO number (e.g. "7004", "J7004", "Q1005"). pricingOnly
  // groups are left out for Staff, whose Leads and Clients pages are locked.
  const SOURCES = [
    {
      label: 'Jobs & quotes',
      run: async (q, num) => {
        const ors = [ilikeOr(['name', 'client_name', 'client_address'], q)];
        if (num) ors.push(`job_number.eq.${num}`, `quote_number.eq.${num}`, `sm8_job_number.eq.${num}`);
        const data = must(await supabaseClient.from('projects')
          .select(JOB_COLUMNS)
          .is('alternative_of', null) // an alternative (item 133) is reached from its quote, not found on its own
          .or(ors.join(',')).order('created_at', { ascending: false }).limit(PER_GROUP));
        // a merged job's J number opens the job it was merged into (item 47)
        return data.map(p => (!p.merged_into_project_id ? jobRow(p) : {
          ...jobRow(p), jobId: p.merged_into_project_id, title: projectRef(p) + ' (merged)', href: `/project.html?id=${p.merged_into_project_id}&merged_from=${p.id}`,
        }));
      },
    },
    {
      label: 'Clients',
      pricingOnly: true,
      run: async (q) => {
        const data = must(await supabaseClient.from('clients')
          .select('id, name, email, phone, address')
          .or(ilikeOr(['name', 'email', 'phone', 'address'], q)).order('name').limit(PER_GROUP));
        return data.map(c => ({ title: c.name, sub: [c.phone, c.email, c.address].filter(Boolean).join(' · '), href: `/clients.html?id=${enc(c.id)}` }));
      },
    },
    {
      label: 'Leads',
      pricingOnly: true,
      run: async (q) => {
        const data = must(await supabaseClient.from('leads')
          .select('id, name, email, phone, address_formatted, suburb')
          .or(ilikeOr(['name', 'email', 'phone', 'address_formatted', 'suburb'], q))
          .order('created_at', { ascending: false }).limit(PER_GROUP));
        return data.map(l => ({ title: l.name || l.email || l.phone || 'Lead', sub: [l.phone, l.address_formatted || l.suburb].filter(Boolean).join(' · '), href: `/leads.html?id=${enc(l.id)}` }));
      },
    },
    {
      label: 'Suppliers',
      run: async (q) => {
        const data = must(await supabaseClient.from('suppliers')
          .select('id, name, contact_email, contact_phone')
          .or(ilikeOr(['name', 'contact_email'], q)).order('name').limit(PER_GROUP));
        return data.map(s => ({ title: s.name, sub: [s.contact_phone, s.contact_email].filter(Boolean).join(' · '), href: `/supplier-detail.html?id=${s.id}` }));
      },
    },
    {
      label: 'Purchase orders',
      run: async (q) => {
        const data = must(await supabaseClient.from('purchase_orders')
          .select('id, po_number, supplier_name, description')
          .or(ilikeOr(['po_number', 'supplier_name', 'description'], q))
          .order('created_at', { ascending: false }).limit(PER_GROUP));
        return data.map(po => ({ title: `${po.po_number || 'PO'} - ${po.supplier_name || ''}`, sub: po.description || '', href: `/purchase-order.html?id=${enc(po.id)}` }));
      },
    },
    {
      label: 'Invoices',
      run: async (q) => {
        const data = must(await supabaseClient.from('invoices')
          .select('id, invoice_number, description, project_id, cost_centres(project_id), projects(name, job_number, quote_number)')
          .or(ilikeOr(['invoice_number', 'description'], q))
          .order('created_at', { ascending: false }).limit(PER_GROUP));
        return data.map(inv => {
          return { title: inv.invoice_number || 'Invoice', sub: inv.projects ? projectRef(inv.projects) : (inv.description || ''), href: `/invoices.html?id=${enc(inv.id)}` };
        });
      },
    },
    {
      label: 'Stock',
      run: async (q) => {
        const data = must(await supabaseClient.from('materials')
          .select('id, name, category, supplier')
          .or(ilikeOr(['name', 'category', 'supplier'], q)).order('name').limit(PER_GROUP));
        return data.map(m => ({ title: m.name, sub: [m.category, m.supplier].filter(Boolean).join(' · '), href: `/stock.html?q=${enc(m.name || '')}` }));
      },
    },
    {
      label: 'Staff',
      financeOnly: true, // only Admin and Finance can open another person's profile
      run: async (q) => {
        const data = must(await supabaseClient.from('profiles')
          .select('id, full_name').ilike('full_name', `%${q}%`).order('full_name').limit(PER_GROUP));
        return data.map(p => ({ title: p.full_name, sub: '', href: `/staff.html?id=${p.id}` }));
      },
    },
    {
      label: 'Vehicles',
      run: async (q) => {
        const data = must(await supabaseClient.from('fleet_vehicles')
          .select('id, rego, make, model').or(ilikeOr(['rego', 'make', 'model'], q)).limit(PER_GROUP));
        return data.map(v => ({ title: v.rego, sub: [v.make, v.model].filter(Boolean).join(' '), href: `/vehicle-stock.html?id=${v.id}` }));
      },
    },
    {
      label: 'Meetings',
      run: async (q) => {
        const data = must(await supabaseClient.from('meetings')
          .select('id, title, location').or(ilikeOr(['title', 'location'], q))
          .order('created_at', { ascending: false }).limit(PER_GROUP));
        return data.map(m => ({ title: m.title, sub: m.location || '', href: `/meetings.html?id=${m.id}` }));
      },
    },
    {
      label: 'Customer equipment',
      run: async (q) => {
        const data = must(await supabaseClient.from('customer_assets')
          .select('id, name, make, model, client_name, site_address, clients(name)')
          .or(ilikeOr(['name', 'make', 'model', 'serial_numbers', 'client_name', 'site_address'], q))
          .order('created_at', { ascending: false }).limit(PER_GROUP));
        return data.map(a => ({ title: [a.name, [a.make, a.model].filter(Boolean).join(' ')].filter(Boolean).join(' · '), sub: [a.clients?.name || a.client_name, a.site_address].filter(Boolean).join(' · '), href: `/assets.html?id=${enc(a.id)}` }));
      },
    },
    {
      // Job pictures by their tags (the picture tagger, item 73b) or captions: "sigenergy inverter"
      // finds pictures with both; a row opens the job's Site Photos on that search.
      label: 'Pictures',
      run: async (q) => {
        const words = q.toLowerCase().replace(/[{}]/g, ' ').split(' ').filter(Boolean).slice(0, 5);
        if (!words.length) return [];
        let query = supabaseClient.from('project_photos')
          .select('id, url, caption, ai_caption, project_id, projects(name, job_number, quote_number)');
        // one or() a word, so "sigenergy solar panels" needs all three, each in the tags or a caption
        words.forEach(w => { query = query.or(ilikeOr(['tags_text', 'ai_caption', 'caption'], w)); });
        const data = must(await query.order('created_at', { ascending: false }).limit(PER_GROUP));
        return data.filter(p => !isVideoUrl(p.url)).map(p => ({
          title: p.ai_caption || p.caption || 'Picture',
          sub: [p.projects?.job_number ? `J${p.projects.job_number}` : (p.projects?.quote_number ? `Q${p.projects.quote_number}` : ''), p.projects?.name].filter(Boolean).join(' · '),
          href: `/project.html?id=${p.project_id}&tab=photos&photo_q=${enc(q)}`,
          thumb: p.url,
        }));
      },
    },
    {
      label: 'Knowledge',
      run: async (q) => {
        const data = must(await supabaseClient.from('knowledge_entries')
          .select('id, title, category').or(ilikeOr(['title', 'category'], q)).order('title').limit(PER_GROUP));
        return data.map(k => ({ title: k.title, sub: k.category || '', href: `/knowledge.html?q=${enc(k.title || '')}` }));
      },
    },
  ];

  const topbar = document.querySelector('.topbar');
  const right = topbar && topbar.querySelector('.topbar-right');
  if (!right) return;

  const box = document.createElement('div');
  box.className = 'gsearch';
  box.innerHTML = `
    <input type="search" id="gsearch-input" placeholder="Search everything..." autocomplete="off" aria-label="Search everything" />
    <button type="button" class="gsearch-close" id="gsearch-close" title="Close search">&times;</button>
    <button type="button" class="topbar-icon-link gsearch-icon" id="gsearch-icon" title="Search everything (Ctrl+K)">&#128269;</button>`;
  right.insertBefore(box, right.firstChild);

  const panel = document.createElement('div');
  panel.className = 'gsearch-panel';
  panel.id = 'gsearch-panel';
  topbar.appendChild(panel);

  const input = box.querySelector('#gsearch-input');
  let seq = 0, timer = null, activeIndex = -1;

  const openOverlay = () => { topbar.classList.add('gsearch-open'); input.focus(); reopen(); };
  const closeAll = () => { topbar.classList.remove('gsearch-open'); panel.classList.remove('open'); activeIndex = -1; };
  const showPanel = () => panel.classList.add('open');
  const resultLinks = () => Array.from(panel.querySelectorAll('a.gsearch-result'));

  function setActive(i) {
    const links = resultLinks();
    if (!links.length) return;
    activeIndex = (i + links.length) % links.length;
    links.forEach((a, n) => a.classList.toggle('active', n === activeIndex));
    links[activeIndex].scrollIntoView({ block: 'nearest' });
  }
  const rowHtml = (r) => `<a class="gsearch-result" href="${r.href}"${r.jobId ? ` data-job="${r.jobId}"` : ''}${r.thumb ? ' style="display:flex; gap:10px; align-items:center;"' : ''}>${r.thumb ? `<img src="${escapeHtml(supaImageVariant(r.thumb, 96, 60))}" alt="" loading="lazy" style="width:44px; height:44px; object-fit:cover; border-radius:6px; flex:none;" />` : ''}<div><div class="gsearch-title">${escapeHtml(r.title || '')}</div>${r.sub ? `<div class="gsearch-sub">${escapeHtml(r.sub)}</div>` : ''}</div></a>`;

  // ---------- Recent: the last 5 jobs opened from here ----------
  // Opening one leaves the page straight away, so the pick is held on the device (under the person's
  // id) and goes onto their profile when the next page loads.
  const RECENT = 5;
  const session = supabaseClient.auth.getSession().then(({ data }) => (data.session ? data.session.user.id : null), () => null);
  let me = null;
  const heldKey = () => `te-recent-jobs:${me}`;
  const held = () => (me && lsGet(heldKey(), null)) || [];
  const newestFirst = (...lists) => [...new Set(lists.flat())].slice(0, RECENT);
  const readPrefs = async () => must(await supabaseClient.from('profiles').select('ui_prefs').eq('id', me).maybeSingle()).ui_prefs || {};
  function hold(id) { if (me) lsSet(heldKey(), newestFirst([id], held())); }
  async function saveHeld() {
    me = await session;
    const ids = held();
    if (!ids.length) return;
    const prefs = await readPrefs(); // read again, so nothing else kept in ui_prefs is lost
    must(await supabaseClient.from('profiles').update({ ui_prefs: { ...prefs, recent_jobs: newestFirst(ids, prefs.recent_jobs || []) } }).eq('id', me));
    if (String(held()) === String(ids)) lsSet(heldKey(), []); // not if another tab has picked one since
  }
  const saved = saveHeld().catch((err) => console.error('Recent jobs not saved:', err.message));

  async function readRecent() {
    await saved;
    const prefs = me ? await readPrefs() : {};
    const ids = newestFirst(held(), prefs.recent_jobs || []);
    const read = async (list) => (list.length ? must(await supabaseClient.from('projects').select(JOB_COLUMNS).in('id', list)) : []);
    const jobs = await read(ids);
    // merged since: the job it went into
    const into = await read(jobs.map(p => p.merged_into_project_id).filter(Boolean));
    const byId = new Map([...into, ...jobs].map(p => [p.id, p]));
    return [...new Set(ids.map(id => byId.get(id)).map(p => (p && p.merged_into_project_id ? byId.get(p.merged_into_project_id) : p)))].filter(Boolean);
  }
  let reading = null; // a click asks twice (focus, then click): one read does for both
  async function showRecent() {
    const mySeq = ++seq;
    clearTimeout(timer);
    if (!panel.dataset.recent) { panel.dataset.recent = '1'; panel.innerHTML = ''; panel.classList.remove('open'); activeIndex = -1; } // the last search's results
    try {
      const rows = await (reading ||= readRecent().finally(() => { reading = null; }));
      if (mySeq !== seq || input.value.trim()) return;
      activeIndex = -1;
      panel.innerHTML = rows.length ? '<div class="gsearch-group">Recent</div>' + rows.map(p => rowHtml(jobRow(p))).join('') : '';
      panel.classList.toggle('open', rows.length > 0 && document.activeElement === input);
    } catch (err) { /* no signal: no list */ }
  }
  // The box was clicked or opened: what was found last time, or Recent when it is empty
  function reopen() {
    if (!input.value.trim()) showRecent();
    else if (panel.innerHTML && !panel.dataset.recent) showPanel();
  }
  const pick = (e) => { const a = e.target.closest('a[data-job]'); if (a) hold(a.dataset.job); };
  panel.addEventListener('click', pick);
  panel.addEventListener('auxclick', pick); // opened in a new tab

  async function runSearch(raw) {
    const q = clean(raw);
    const mySeq = ++seq;
    if (!raw.trim()) { showRecent(); return; }
    panel.dataset.recent = '';
    if (q.length < 2) { panel.innerHTML = ''; panel.classList.remove('open'); return; }
    const numMatch = q.match(/^[jqJQ]?(\d+)$/);
    const num = numMatch ? numMatch[1] : null;
    panel.innerHTML = '<div class="gsearch-empty">Searching...</div>';
    showPanel();
    let pricing = false, finance = false;
    try { const role = await getMyRole(); pricing = isPricingRole(role); finance = isFinanceRole(role); } catch (e) { /* treat as Staff */ }
    if (mySeq !== seq) return;
    const groups = await Promise.all(SOURCES.filter(s => (pricing || !s.pricingOnly) && (finance || !s.financeOnly)).map(s =>
      s.run(q, num).then(rows => ({ label: s.label, rows }), () => ({ label: s.label, rows: [], failed: true }))));
    if (mySeq !== seq) return; // a newer search has started since
    const filled = groups.filter(g => g.rows.length);
    activeIndex = -1;
    if (!filled.length && groups.every(g => g.failed)) {
      panel.innerHTML = '<div class="gsearch-empty">Search failed, check your signal.</div>';
      return;
    }
    panel.innerHTML = filled.length
      ? filled.map(g => `<div class="gsearch-group">${escapeHtml(g.label)}</div>` + g.rows.map(rowHtml).join('')).join('')
      : `<div class="gsearch-empty">Nothing found for "${escapeHtml(q)}"</div>`;
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => runSearch(input.value), 250);
  });
  input.addEventListener('focus', reopen);
  input.addEventListener('click', () => { if (!panel.classList.contains('open')) reopen(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(activeIndex + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(activeIndex - 1); }
    else if (e.key === 'Enter') {
      const links = resultLinks();
      // Enter opens the first result, but on Recent only one that was picked with the arrows
      const target = links[activeIndex] || (panel.dataset.recent ? null : links[0]);
      if (target) target.click();
    } else if (e.key === 'Escape') { closeAll(); input.blur(); }
  });
  box.querySelector('#gsearch-icon').addEventListener('click', openOverlay);
  box.querySelector('#gsearch-close').addEventListener('click', closeAll);
  document.addEventListener('click', (e) => {
    if (!box.contains(e.target) && !panel.contains(e.target)) closeAll();
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (topbar.classList.contains('search-compact')) openOverlay(); else input.focus();
    }
  });

  // Results for clients, stock, POs and so on link to that page with ?q=,
  // which fills in the page's own search box. Those pages filter on the
  // input event once their data has loaded, so it's re-fired a couple of
  // times rather than each page needing to know about this.
  const PAGE_SEARCH_INPUTS = {
    '/clients.html': 'client-search', '/stock.html': 'stock-search', '/purchase-orders.html': 'po-search',
    '/knowledge.html': 'kb-search', '/projects.html': 'project-search', '/meetings.html': 'mt-search',
    '/assets.html': 'asset-search', '/suppliers.html': 'supplier-search', '/invoices.html': 'invoice-search',
  };
  const prefill = new URLSearchParams(window.location.search).get('q');
  const pageInput = prefill && document.getElementById(PAGE_SEARCH_INPUTS[window.location.pathname]);
  if (pageInput) {
    let touched = false;
    pageInput.addEventListener('keydown', () => { touched = true; }, { once: true });
    pageInput.value = prefill;
    [0, 800, 2000].forEach(ms => setTimeout(() => {
      if (!touched) pageInput.dispatchEvent(new Event('input', { bubbles: true }));
    }, ms));
  }

  if (window.__fitTopbar) window.__fitTopbar();
})();
