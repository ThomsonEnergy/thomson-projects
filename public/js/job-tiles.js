// The job Summary's closed lines (items 193 and 197): one line per thing with what is in it, that opens where
// it is on a tap. On a phone only booking notes, the clocked in card, the crew lists and the Installer summary
// stay open; everything else is a line in one card under them, with Needs attention above. On a laptop
// the last column has them: Needs attention, one line each for the rest, and Latest activity.
// A card says which line it belongs in with data-in="<key>" (project.html, js/project-money.js); a new card
// with no data-in shows open in its column. Every card keeps its ids and buttons: only where it sits changes,
// and turning a tablet round puts them all back.
//   jobTiles.draw({ project, m, office })   after each draw of the job (null: Edit stages, no lines).
//                                           m: jobMoney() of js/project-money.js. office: a pricing role
//                                           A quote still being built gets its steps as tiles on a phone (js/quote-tiles.js)
//   jobTiles.reveal(el)                     opens the line el is in, before a jump to it
// The closed lines are written from what the page has already read (nothing is fetched here) and again
// whenever a card's content changes. A read that failed says so, never "none".
// Who calls it: js/job-quick-bar.js, which fetches it, for project.html. Needs js/tiles.js, js/quote-tiles.js, js/job-ccew.js.
(function () {
  const byId = (id) => document.getElementById(id);
  const all = (sel) => [...document.querySelectorAll(sel)];
  const phone = matchMedia('(max-width: 900px)');
  const set = makeTiles({ name: 'job', anchor: 'data-id', everywhere: true });
  const LINKED = 'Other jobs, meetings, warranty';
  const ROWS = [ // key, title, title for the crew ('' when the crew does not get it), where (the order differs)
    ['job', '', '', 'phone'], // the warranty job's scope, the pre-quote answers: titled by what is in it
    ['sheets', 'Disconnect and reconnect', 'Disconnect and reconnect', 'phone'], // a job off the price list (js/job-type.js)
    ['note', 'Job notes', 'Job notes', 'phone'],
    ['photos', 'Photos today', 'Photos today', 'phone'],
    ['people', 'Key people', 'Key people', 'phone'],
    ['reports', 'Site reports', 'Site reports', 'phone'],
    ['ccew', 'CCEW and equipment', 'CCEW and equipment', 'phone'],
    ['costs', 'Costs and labour', 'Labour'],
    ['ccew', 'CCEW and equipment', 'CCEW and equipment', 'laptop'],
    ['linked', LINKED, 'Other jobs and meetings'],
    ['settings', 'Job settings', ''],
  ];
  const FAILED = '<span class="ht-bad">Could not load. Reload the page.</span>';
  // Job notes: the first two lines with something on them, as they were typed
  const noteLines = (text) => String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join('\n');
  let view = null; // what is drawn now
  let first = true;

  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const dollars = (n) => `$${Math.round(n).toLocaleString('en-AU')}`;
  const failed = (key) => !!set.tiles[key].querySelector('.load-error');
  const textOf = (sel) => { const el = document.querySelector(sel); return el ? el.textContent.trim() : ''; };
  // The first line that says something, without the headings and dashes the AI writes round it
  const firstLine = (text) => String(text || '').split('\n').map((l) => l.replace(/^[\s#*•-]+|\*+/g, '').trim()).find((l) => l && !/:$/.test(l)) || '';

  // ---------- what needs someone, and where it is put right ----------
  function openTasks() {
    const { _jt: store } = byId('job-tasks-list');
    const open = ((store && store.tasks) || []).filter((t) => !t.completed && !t.for_next_visit), today = sydneyDateKey(new Date());
    return { overdue: open.filter((t) => t.due_date && t.due_date < today), required: open.filter((t) => t.required_before_scheduling) };
  }
  function attention() {
    const { project, m } = view;
    const items = [];
    const add = (text, key, at = '') => items.push({ text, key, at }); // at: what to go to, a selector or for a task its id
    if (ccewState(project) === 'missing') add('No CCEW uploaded yet', 'ccew', '#ccew-upload-btn');
    const { required, overdue } = openTasks();
    if (required.length) add(`${plural(required.length, 'task')} required before scheduling`, 'tasks', required[0].id);
    if (overdue.length) add(`${plural(overdue.length, 'task')} overdue`, 'tasks', overdue[0].id);
    const poLine = byId('summary-po-line');
    const pos = poLine && poLine._pos;
    if (pos) {
      const names = (list, one, many) => (list.length === 1 ? `${escapeHtml(list[0].po_number || 'One PO')} ${one}` : `${list.length} purchase orders ${many}`);
      const bills = pos.filter((po) => (po.supplier_bills || []).some(poBillNeedsDecision));
      const due = pos.filter((po) => !po.received && !po.closed_at);
      if (bills.length) add(names(bills, 'has a bill to decide', 'have a bill to decide'), 'tab:pos');
      if (due.length) add(names(due, 'to receive', 'to receive'), 'tab:pos');
    } else if (poLine && poLine.querySelector('.error-box')) add('Purchase orders could not be read', 'tab:pos');
    const checks = all('#site-reports-mount .sr-double.check').length;
    if (checks) add(`${plural(checks, 'possible double up')} on the site reports`, 'reports', '#site-reports-mount .sr-double.check');
    if (m.overBudget && view.office) add(`Labour is ${m.budgetPercent - 100}% over the budget`, 'costs');
    return items;
  }
  function drawAttention() {
    const items = attention();
    const tile = set.tiles.attention;
    tile.hidden = !items.length;
    const html = items.map((i) => `<button type="button" class="jt-fix" data-key="${i.key}" data-at="${escapeHtml(i.at)}" data-do="${i.key === 'ccew' ? 'Add' : 'See'}">${i.text}</button>`).join('');
    const body = tile.querySelector('.ht-body');
    if (body.dataset.html !== html) { body.dataset.html = html; body.innerHTML = html; }
    set.fill('attention', { count: items.length, late: true, line: items.map((i) => i.text).join(', ') });
  }
  function goFix(e) {
    const b = e.target.closest('.jt-fix');
    if (!b) return;
    const [kind, tab] = b.dataset.key.split(':');
    if (tab) { document.querySelector(`#job-tabs .settings-tab[data-panel="${tab}"]`).click(); byId('job-tabs').scrollIntoView({ block: 'nearest' }); return; }
    const { at } = b.dataset;
    const el = (at && (kind === 'tasks' ? showJobTask(at) : document.querySelector(at))) || set.tiles[kind] || byId('site-reports-mount');
    set.reveal(el);
    el.scrollIntoView({ block: el === set.tiles[kind] ? 'start' : 'center', behavior: 'smooth' });
    el.classList.remove('js-flash');
    void el.offsetWidth;
    el.classList.add('js-flash');
  }

  // ---------- the closed lines ----------
  // null: nothing in it, so no tile. undefined: still loading.
  const LINES = {
    money() {
      const { m } = view;
      if (m.quoteFree) {
        const left = textOf('#job-left-to-invoice');
        return { line: `${left === '...' ? '' : `${left === '-' ? 'Left to invoice could not be read' : `${left} left to invoice`}, `}${dollars(m.invoiced)} invoiced` };
      }
      if (!m.isJob) return { line: `${textOf('.job-money .value') || dollars(m.quoted)} quoted, ex GST` };
      return { line: m.quoted > 0 && m.remaining < 0.5 ? `All ${dollars(m.quoted)} invoiced` : `${dollars(m.remaining)} left to invoice of ${dollars(m.quoted)}` };
    },
    job: () => ({ line: view.project.warranty_original ? escapeHtml(`Warranty for ${projectRef(view.project.warranty_original)}`) : 'What was asked before the quote' }),
    sheets() {
      const area = byId('job-service-area');
      if (!area || !area.firstElementChild) return undefined;
      return { line: area.querySelector(':scope > .error-box') ? FAILED : escapeHtml(textOf('#job-service-area > div > div').replace(/\s+/g, ' ')) };
    },
    note: () => ({ line: byId('job-note-card').dataset.unsaved ? '<span class="ht-bad">Not saved yet, open to see why</span>' : escapeHtml(noteLines(view.project.notes)) || '+ Add a job note' }),
    photos() {
      const { photos, error } = window.jobPhotosToday;
      if (error) return { line: FAILED };
      if (!photos) return undefined;
      const pics = photos.filter((p) => !isVideoUrl(p.url)).slice(0, 3);
      return { line: photos.length ? `${photos.length}${pics.map((p) => ` <img class="ht-pic" src="${escapeHtml(supaImageVariant(p.url, 200, 60))}" alt="" decoding="async" />`).join('')}` : 'None yet' };
    },
    people() {
      const card = byId('job-key-people');
      if (failed('people')) return { line: FAILED };
      if (!card.dataset.read) return undefined;
      const names = [...new Set([...card.querySelectorAll('b')].map((b) => b.textContent))];
      return names.length ? { line: escapeHtml(names.join(', ')) } : null;
    },
    reports() {
      if (failed('reports')) return { line: FAILED };
      if (!byId('site-reports-card')) return undefined;
      const day = document.querySelector('#site-reports-card .sr-day');
      const happy = document.querySelector('#site-reports-card .hc') ? '<span style="color:var(--green);">Happy client</span>' : ''; // item 223
      if (!day) return { line: happy || 'None yet' };
      const said = day.children[1] ? firstLine(day.children[1].textContent) : '';
      return { line: `${happy ? `${happy}, ` : ''}${escapeHtml(`${day.children[0].textContent.trim()}${said ? `: ${said}` : ''}`)}` };
    },
    ccew() {
      const { project } = view;
      const said = [];
      if (project.job_number) {
        said.push({ missing: '<span class="ht-warn">CCEW missing</span>', later: 'CCEW due when the job is complete', ticked: 'CCEW completed online', uploaded: 'CCEW uploaded', not_needed: 'No CCEW needed' }[ccewState(project)]);
        const card = byId('assets-card');
        if (card.querySelector('.load-error')) said.push('equipment could not be read');
        else if (card.firstElementChild) { const n = card.querySelectorAll('.job-asset-edit').length; said.push(n ? `${plural(n, 'item')} of equipment` : 'no equipment recorded'); }
        if (byId('hd-nmi') && !project.nmi) said.push('no NMI');
      } else if (textOf('#plan-schedule-totals')) said.push('Electrical schedule');
      return said.length ? { line: said.join(', ') } : null;
    },
    costs() {
      const { project, m, office } = view;
      if (project.labour_unread) return { line: `<span class="ht-bad">The hours could not be read</span>${office && m.isJob && !m.quoteFree ? `, ${m.pctInvoiced}% invoiced` : ''}` };
      const hours = (n) => Number(n.toFixed(1));
      if (office) {
        const used = m.quotedHours > 0 ? `${hours(m.hours)} of ${hours(m.quotedHours)} hrs used` : m.hours > 0 ? `${hours(m.hours)} hrs logged` : '';
        return { line: [m.quoteFree || !m.isJob ? '' : `${m.pctInvoiced}% invoiced`, used].filter(Boolean).join(', ') || 'Nothing logged yet' };
      }
      if (!(m.quotedHours > 0)) return { line: `${hours(m.hours)} hrs logged` };
      const left = m.quotedHours - m.hours;
      return { line: left >= 0 ? `${hours(left)} of ${hours(m.quotedHours)} hrs left` : `${hours(-left)} hrs over the ${hours(m.quotedHours)} quoted` };
    },
    linked() {
      const { project, office } = view;
      if (failed('linked')) return { line: FAILED };
      const n = (count, one, many) => (count ? plural(count, one, many) : `no ${many || one + 's'}`);
      const said = [n(all('#related-jobs-card a.link-quiet').length, 'other job'), n(all('#meetings-card a.link-quiet').length, 'meeting')];
      if (office && project.job_number && !project.warranty_of_project_id) said.push(n((project.warranty_jobs || []).length, 'warranty job'));
      const line = said.join(', ');
      return { line: line[0].toUpperCase() + line.slice(1) };
    },
    settings: () => ({ line: escapeHtml(textOf('#summary-rate-card .badge') || 'Commercial agreement') }),
    activity() {
      const log = byId('job-activity-log');
      if (log.querySelector('.error-box')) return { line: FAILED };
      const entry = log.querySelector('.activity-entry');
      if (entry) return { line: escapeHtml(entry.children[0].textContent.trim()) };
      return /^Loading/.test(log.textContent.trim()) ? undefined : { line: escapeHtml(log.textContent.trim().replace(/Show older.*/, '')) };
    },
  };
  function writeLines() {
    queued = false;
    if (!view) return;
    latestActivity();
    edges.forEach((check) => check());
    Object.keys(set.tiles).forEach((key) => {
      if (key === 'attention') { drawAttention(); return; }
      const parts = LINES[key]();
      set.tiles[key].hidden = parts === null;
      if (parts) set.fill(key, parts);
    });
  }
  // A laptop: the newest few, beside the job. See it all puts the whole log in place of that column.
  function latestActivity() {
    const el = byId('job-latest'), log = byId('job-activity-log');
    if (!el || phone.matches || !log) return;
    const at = (e) => new Date(e.created_at).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const said = log.querySelector('.error-box') ? `<p>${FAILED}</p>`
      : (log._lines || []).slice(0, 4).map(({ text, entry }) => `<div class="jl-row"><span>${escapeHtml(text)}</span><small>${escapeHtml(entry.profiles?.full_name || 'Someone')}<br>${escapeHtml(at(entry))}</small></div>`).join('')
      || `<p class="subtitle">${escapeHtml(log.textContent.trim())}</p>`;
    const html = `<div class="card"><h2>Latest activity</h2>${said}<button type="button" class="tk-link">See it all</button></div>`;
    if (el.dataset.html === html) return;
    el.dataset.html = html;
    el.innerHTML = html;
    el.querySelector('button').addEventListener('click', () => wholeLog(true));
  }
  function wholeLog(on) {
    document.querySelector('.job-tab-layout').classList.toggle('log-open', on);
    if (!on || document.querySelector('.jl-close')) return;
    // beside the title, not in it: the title is written again on every tab
    byId('job-activity-title').insertAdjacentHTML('beforebegin', '<button type="button" class="secondary jl-close">Close</button>');
    document.querySelector('.jl-close').addEventListener('click', () => wholeLog(false));
  }

  let queued = false;
  const changes = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(writeLines); } });

  // ---------- drawing them ----------
  // The button on an open line presses the card's own, which is out of sight in there (css/job-tiles.css)
  function sideButton(key, label, press) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'secondary';
    b.textContent = label;
    b.addEventListener('click', () => { const own = byId(press); if (own) own.click(); });
    set.tiles[key].querySelector('.ht-side').append(b);
  }

  let rows = null; // what the boxes sit in
  let edges = [];
  function clear() {
    changes.disconnect();
    edges = [];
    set.undo();
    if (rows) rows.remove();
    rows = null;
  }
  function draw(next) {
    clear();
    const small = phone.matches;
    quoteTiles.draw(small && next && byId('panel-quote') ? next.project : null);
    view = next;
    const panel = byId('panel-summary'), office = byId('job-office');
    if (!view || !panel || !office) return;
    const spare = document.createElement('i'); // where the next one goes
    const make = (key, title, cards) => {
      set.gather(key, title, cards, spare);
      const body = set.tiles[key].querySelector('.ht-body');
      if (key !== 'note') edges.push(fadeEdge(body)); // a full one scrolls in its own box (css/job-tiles.css)
      changes.observe(body, { childList: true, subtree: true, characterData: true });
    };
    if (small && document.querySelector('.job-money')) {
      byId('job-tabs').before(spare);
      make('money', 'Money', [document.querySelector('.job-money')]);
    }
    office.prepend(spare);
    if (view.project.job_number && (view.office || !small)) make('attention', 'Needs attention', []);
    rows = document.createElement('div');
    rows.className = 'card jt-rows';
    spare.after(rows);
    rows.append(spare);
    ROWS.forEach(([key, title, crew, where]) => {
      if (where && where !== (small ? 'phone' : 'laptop')) return;
      const place = (el) => Number(el.dataset.at || 0); // out of page order
      const cards = all(`[data-in="${key}"]`).sort((a, b) => place(a) - place(b));
      const name = key === 'job' ? (view.project.warranty_original ? 'Original scope' : 'Pre-quote answers') : view.office ? title : crew;
      if (name && cards.length) make(key, name, cards);
    });
    if (small) {
      byId('job-activity-log').closest('.job-activity-sidebar').prepend(spare);
      make('activity', 'Activity log', [byId('job-activity-log').closest('.card')]);
    } else changes.observe(byId('job-activity-log'), { childList: true, subtree: true });
    spare.remove();

    if (set.tiles.attention) {
      set.tiles.attention.querySelector('.ht-body').addEventListener('click', goFix);
      changes.observe(byId('summary-po-line'), { childList: true });
      changes.observe(byId('job-tasks-list'), { childList: true });
      changes.observe(byId('site-reports-mount'), { childList: true, subtree: true });
      changes.observe(byId('ccew-section'), { childList: true });
    }
    if (set.tiles.reports) sideButton('reports', '+ Report', 'site-report-add');
    if (set.tiles.photos) sideButton('photos', '+ Photo', 'job-photo-add');
    writeLines();
    if (first) set.back(); else set.again();
    first = false;
  }

  window.jobTiles = {
    draw,
    reveal(el) { set.reveal(el); quoteTiles.reveal(el); },
  };
})();
