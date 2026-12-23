// The job card on a phone as slim tiles (item 193): the page's own cards go into closed tiles, so the
// job is about one screen instead of six. Phones only, up to 900 px; a laptop never fetches this file.
// A card says which tile it belongs in with data-in="<key>" (project.html, js/project-money.js); a new
// card with no data-in shows open under the tiles. Every card keeps its ids and buttons: only where it
// sits changes, and turning a tablet to the laptop layout puts them all back.
//   jobTiles.draw({ project, m, office })   after each draw of the job (null: Edit stages, no tiles).
//                                           m: jobMoney() of js/project-money.js. office: a pricing role
//                                           A quote still being built gets its steps as tiles too (js/quote-tiles.js)
//   jobTiles.undo()                         back to plain cards
//   jobTiles.reveal(el)                     opens the tile el is in, before a jump to it
// The closed lines are written from what the page has already read (nothing is fetched here) and again
// whenever a tile's content changes. A read that failed says so, never "none".
// Who calls it: js/job-quick-bar.js, which fetches it on a phone, for project.html. Needs js/tiles.js and js/quote-tiles.js.
(function () {
  const byId = (id) => document.getElementById(id);
  const all = (sel) => [...document.querySelectorAll(sel)];
  const set = makeTiles({ name: 'job', anchor: 'data-id' });
  const ORDER = [ // key, title, title for the crew ('' when the crew does not get it)
    ['attention', 'Needs attention', ''],
    ['job', 'The job', 'The job'],
    ['tasks', 'Tasks', 'Tasks'],
    ['people', 'Key people', 'Key people'],
    ['reports', 'Site reports', 'Site reports'],
    ['ccew', 'CCEW and equipment', 'CCEW and equipment'],
    ['costs', 'Costs and labour', 'Labour'],
    ['linked', 'Other jobs, meetings, warranty', 'Other jobs and meetings'],
    ['settings', 'Job settings', ''],
  ];
  const FAILED = '<span class="ht-bad">Could not load. Reload the page.</span>';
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
    const list = byId('job-tasks-list');
    const tasks = ((list && list._jt && list._jt.tasks) || []).filter((t) => !t.completed);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const now = tasks.filter((t) => !t.for_next_visit);
    return {
      today, now, next: tasks.length - now.length,
      overdue: now.filter((t) => t.due_date && t.due_date < today),
      required: now.filter((t) => t.required_before_scheduling),
    };
  }
  const ccewMissing = (p) => !!p.job_number && !p.ccew_file_path && !p.ccew_not_required_reason;
  function attention() {
    const { project, m } = view;
    const items = [];
    const add = (text, key, at = '') => items.push({ text, key, at }); // at: what to go to, a selector or for a task its id
    if (ccewMissing(project)) add('No CCEW uploaded yet', 'ccew', '#ccew-upload-btn');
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
    if (m.overBudget) add(`Labour is ${m.budgetPercent - 100}% over the budget`, 'costs');
    return items;
  }
  function drawAttention() {
    const items = attention();
    const tile = set.tiles.attention;
    tile.hidden = !items.length;
    const html = items.map((i) => `<button type="button" class="jt-fix" data-key="${i.key}" data-at="${escapeHtml(i.at)}">${i.text}</button>`).join('');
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
    const el = (at && (kind === 'tasks' ? showJobTask(at) : document.querySelector(at))) || set.tiles[kind];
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
    job() {
      const { project } = view;
      const answers = Object.keys(project.template_answers || {}).length ? 'Pre-quote answers' : 'No notes or scope of works yet';
      if (project.warranty_original) return { line: `Warranty job for ${escapeHtml(projectRef(project.warranty_original))}` };
      const summary = firstLine(project.installer_summary), notes = firstLine(project.notes);
      return { note: summary && notes ? 'has notes' : '', line: escapeHtml(summary || notes || answers) };
    },
    tasks() {
      const list = byId('job-tasks-list');
      if (!list._jt) return failed('tasks') || list.querySelector('.error-box') ? { line: FAILED } : undefined;
      const { today, now, next, overdue, required } = openTasks();
      const later = next ? `${next} for the next visit` : '';
      if (!now.length) return { line: later || 'No open tasks' };
      const top = now.slice().sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || Number(b.starred) - Number(a.starred))[0];
      const day = top.due_date && new Date(`${top.due_date}T12:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
      const when = !day ? '' : top.due_date < today ? `, overdue since ${day}` : top.due_date === today ? ', due today' : `, due ${day}`;
      return { count: now.length, late: !!(overdue.length || required.length), note: later, line: escapeHtml(top.description) + when };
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
      if (!day) return { line: 'None yet' };
      const said = day.children[1] ? firstLine(day.children[1].textContent) : '';
      return { line: escapeHtml(`${day.children[0].textContent.trim()}${said ? `: ${said}` : ''}`) };
    },
    ccew() {
      const { project, office } = view;
      const said = [];
      if (project.job_number) {
        said.push(ccewMissing(project) ? 'CCEW missing' : project.ccew_file_path ? 'CCEW uploaded' : 'No CCEW needed');
        const card = byId('assets-card');
        if (card.querySelector('.load-error')) said.push('equipment could not be read');
        else if (card.firstElementChild) { const n = card.querySelectorAll('.job-asset-edit').length; said.push(n ? `${plural(n, 'item')} of equipment` : 'no equipment recorded'); }
        if (byId('hd-nmi') && !project.nmi) said.push('no NMI');
      } else if (textOf('#plan-schedule-totals')) said.push('Electrical schedule');
      const missing = ccewMissing(project) && !office; // the office has it under Needs attention
      return said.length ? { count: missing ? 1 : 0, late: true, line: said.join(', ') } : null;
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
    if (!view || !set.isPhone()) return;
    Object.keys(set.tiles).forEach((key) => {
      if (key === 'attention') { drawAttention(); return; }
      const parts = LINES[key]();
      set.tiles[key].hidden = parts === null;
      if (parts) set.fill(key, parts);
    });
  }
  let queued = false;
  const changes = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(writeLines); } });

  // ---------- drawing them ----------
  // The button on a closed tile presses the card's own, which is out of sight in a tile (css/job-tiles.css)
  function sideButton(key, label, press) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'secondary';
    b.textContent = label;
    b.addEventListener('click', () => { const own = byId(press); if (own) own.click(); });
    set.tiles[key].querySelector('.ht-side').append(b);
  }
  // How tall the quick buttons are now (a photo going up adds a line): an open tile's head sits under them
  const bar = new ResizeObserver((rows) => document.documentElement.style.setProperty('--jqb-h', `${Math.round(rows[0].target.offsetHeight)}px`));

  function draw(next) {
    changes.disconnect();
    set.undo();
    quoteTiles.draw(next && byId('panel-quote') ? next.project : null);
    view = next;
    const panel = byId('panel-summary');
    if (!view || !set.isPhone() || !panel) return;
    const spare = document.createElement('i'); // where the next tile goes
    const make = (key, title, cards) => {
      set.gather(key, title, cards, spare);
      changes.observe(set.tiles[key].querySelector('.ht-body'), { childList: true, subtree: true, characterData: true });
    };
    byId('job-tabs').before(spare);
    if (document.querySelector('.job-money')) make('money', 'Money', [document.querySelector('.job-money')]);

    const top = byId('booking-notes-banner');
    if (top) top.after(spare); else panel.prepend(spare);
    ORDER.forEach(([key, office, crew]) => {
      const title = view.office ? office : crew;
      const place = (el) => Number(el.dataset.at || 0); // out of page order: the warranty scope first, the pre-quote answers last
      const cards = all(`[data-in="${key}"]`).sort((a, b) => place(a) - place(b));
      if (title && (cards.length || (key === 'attention' && view.project.job_number))) make(key, title, cards);
    });
    byId('job-activity-log').closest('.job-activity-sidebar').prepend(spare);
    make('activity', 'Activity log', [byId('job-activity-log').closest('.card')]);
    spare.remove();

    if (set.tiles.attention) {
      set.tiles.attention.querySelector('.ht-body').addEventListener('click', goFix);
      changes.observe(byId('summary-po-line'), { childList: true });
    }
    if (set.tiles.tasks) sideButton('tasks', '+ Add', 'add-task-btn');
    if (set.tiles.reports) sideButton('reports', '+ Report', 'site-report-add');
    bar.disconnect();
    if (byId('job-quick-bar')) bar.observe(byId('job-quick-bar'));
    writeLines();
    if (first) set.back(); else set.again();
    first = false;
  }

  window.jobTiles = {
    draw,
    undo() { changes.disconnect(); set.undo(); quoteTiles.undo(); },
    reveal(el) { set.reveal(el); quoteTiles.reveal(el); },
  };
})();
