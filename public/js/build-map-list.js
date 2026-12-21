// Build board list, cards, search and phone switch (backlog item 164). build-map.js calls
// buildMapPanels(M) once, with M the map's shared state (the dots, the data, the chosen dot, the
// helpers $, clamp and cut, and select, fitAll, flyToStop, inStages). This file owns everything in
// HTML: the six groups and the one line rows on the left, the card about the chosen dot, the plan
// reader (openModal), Copy, search and the List and Map switch on a phone. The pill and the card's
// grow are the shared moves in motion.js. Every text from the board data goes through escapeHtml().
// Reads only (plans through M.loadPlan); writes nothing.
function buildMapPanels(M) {
  'use strict';
  const esc = escapeHtml;
  const { $, cut, dots, out, inn, fileItems, fileReports, STAGES, BIG, phone } = M;
  const card = $('bm-card');

  // The six groups are the track's stops, with Building and On staging as one.
  const TITLES = { reported: 'Reported, no plan yet', planned: 'Planned and ideas', building: 'Building and on staging' };
  const GROUPS = [];
  for (const s of M.STOPS) {
    if (s.key === 'staging') { GROUPS[GROUPS.length - 1].stages.push(...s.stages); continue; }
    GROUPS.push({ key: s.key === 'building' ? 'progress' : s.key, title: TITLES[s.key] || s.title, stages: s.stages.slice() });
  }
  const shown = (stages) => stages.filter((s) => s !== 'others'); // waiting on others looks like an idea
  // The six steps a build passes, left to right, and what happens next at each.
  const STEP = { idea: 0, others: 0, planned: 0, you: 1, ready: 2, building: 3, staging: 4, live: 5 };
  const STEP_NAMES = ['Planned', 'Your yes', 'Ready', 'Building', 'Staging', 'Live'];
  const NEXT = {
    idea: 'An idea so far. Next: someone asks a chat to plan it.',
    planned: 'Planned. Nothing is needed from you yet.',
    others: 'Held up by someone outside the business. The line below says who.',
    you: 'Next: your yes, or an answer to its question.',
    ready: 'It has its yes. Next: a new chat builds its batch.',
    building: 'A chat is building it now.',
    staging: 'Built and on the test site. Next: it goes live at the next release.',
    live: 'Done. It is live.',
  };
  const CHECK = { green: 'check green', red: 'check red', running: 'check running' };
  const KINDS = { page: 'Page', script: 'Script', fn: 'Function', shared: 'Shared function code', table: 'Table', style: 'Stylesheet', new: 'New file in a plan' };
  const SHAPE = { page: 'page', script: 'script', fn: 'fn', shared: 'fn', table: 'table', style: 'script', new: 'new' };
  const stageDot = (s) => `<span class="bm-sd${STAGES[s].hollow ? ' hollow' : ''}" style="--c:var(${STAGES[s].css})"></span>`;
  const repDot = (rp) => `<span class="bm-sd${rp.kind === 'bug' ? '' : ' hollow'}" style="--c:var(--s-reported)"></span>`;
  const shapeOf = (d) => `<span class="bm-shape ${SHAPE[d.k] || 'script'}"></span>`;
  // One dot's icon, name and kind, the same in chips, search results and card headers.
  const iconOf = (d) => (d.kind === 'item' ? stageDot(d.it.s) : d.kind === 'report' ? repDot(d.rp) : shapeOf(d));
  const nameOf = (d, n) => (d.kind === 'item' ? `${d.it.n} ${n ? cut(d.it.t, n) : d.it.t}` : n && d.kind === 'report' ? cut(d.name, n) : d.name);
  const kindOf = (d) => (d.kind === 'item' ? STAGES[d.it.s].label : d.kind === 'report' ? 'Report' : KINDS[d.k] || 'File');
  const groupOf = (s) => (GROUPS.find((g) => g.stages.includes(s)) || {}).key;
  // Words for an error: the server's own (marked plain), no signal, else the fallback; never a script's raw message.
  const sayError = (err, fallback) => { console.error('build board:', err); return err && err.plain ? err.message : isNetworkError(err) ? friendlyError(err) : fallback; };
  const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list.join(''));

  // ---- The card: plain words about the chosen dot ----
  const top = (icon, text) => `<div class="bm-card-top">${icon}<span>${text}</span><button type="button" class="bm-x" data-close aria-label="Close">×</button></div>`;
  function chips(list, max) {
    max = max || 10;
    const html = list.slice(0, max).map((i) => {
      const d = dots[i], by = d.kind === 'item' && d.it.by ? `<span class="bm-tag">${esc(d.it.by)}</span>` : '';
      return `<button type="button" class="bm-chip" data-go="${i}">${iconOf(d)}<span class="t">${esc(nameOf(d, d.kind === 'item' ? 30 : 34))}</span>${by}</button>`;
    });
    if (list.length > max) html.push(`<span class="bm-chip more">+${list.length - max} more</span>`);
    return `<div class="bm-chips">${html.join('')}</div>`;
  }
  const block = (title, list, max) => (list.length ? `<div class="bm-lab">${title}</div>${chips(list, max)}` : '');
  const openFirst = (a, b) => (dots[a].it.s === 'live' ? 1 : 0) - (dots[b].it.s === 'live' ? 1 : 0) || parseInt(dots[b].it.n, 10) - parseInt(dots[a].it.n, 10);
  const pullsOf = (it) => M.D.pulls.filter((p) => p.items.includes(it.n));
  const tick = (check) => `<span class="bm-tick ${CHECK[check] ? check : ''}" aria-hidden="true"></span>`;

  function steps(it) {
    const at = STEP[it.s], colour = `var(${STAGES[it.s].css})`;
    const pr = pullsOf(it).map((p) => `${tick(p.check)} PR ${esc(p.num)} is open${p.draft ? ' (draft)' : ''}${CHECK[p.check] ? `, ${CHECK[p.check]}` : ''}.`).join(' ');
    const who = it.s === 'building' && it.by ? `${esc(it.by)}'s chat is building it now.` : NEXT[it.s];
    return `<div class="bm-steps" style="--c:${colour}" role="img" aria-label="Step ${at + 1} of 6: ${STEP_NAMES[at]}">${STEP_NAMES.map((name, n) => `<span class="bm-step${n < at ? ' done' : n === at ? ' now' : ''}"><i></i><em>${name}</em></span>`).join('')}</div>
      <p class="bm-next">${who}${pr ? ` ${pr}` : ''}</p>`;
  }
  // A batch, in the same words on the card and in the list.
  const batchName = (b) => (b.items.length > 1 ? `Batch ${esc(b.id)}` : 'On its own');
  function batchNotes(b) {
    const hold = b.hold.map((h) => `${esc(h.num)}${h.by ? ` (${esc(h.by)})` : ''}${h.file ? ` on ${esc(h.file)}` : ''}`);
    const join = b.join.map((n) => esc(n));
    return (hold.length ? `<p class="bm-note bm-hold">Hold, being built now: ${hold.join(', ')}. It can start once that is on the test site.</p>` : '')
      + (join.length ? `<p class="bm-note">Could join: item${join.length > 1 ? 's' : ''} ${and(join)}, same files, still waiting on your yes.</p>` : '');
  }
  const canBuild = (b) => !b.hold.length && b.line;
  function itemCard(i) {
    const it = dots[i].it, files = it.f;
    const pages = files.filter((f) => dots[f].k === 'page'), rest = files.filter((f) => dots[f].k !== 'page');
    const own = dots[i].own;
    const tables = [...new Set(own.flatMap((f) => out[f].filter((e) => dots[e.o].k === 'table').map((e) => e.o)))];
    const mates = [...new Set(own.flatMap((f) => fileItems[f]))].filter((j) => j !== i && dots[j].it.s !== 'live').sort(openFirst);
    const batch = it.batch != null ? M.D.batches[it.batch] : null;
    const set = it.set != null ? M.D.sets[it.set] : null;
    const setKind = set && set.f != null ? KINDS[dots[set.f].k].toLowerCase() : 'file';
    const facts = batch ? [batch.items.length > 1 ? `${batch.items.length} plans` : '', batch.hours, batch.model].filter(Boolean).join(', ') : '';
    return `${top(stageDot(it.s), `Item ${esc(it.n)} · ${STAGES[it.s].label}${it.by ? ` · ${esc(it.by)}` : ''}`)}
      <h2>${esc(it.t)}</h2>
      ${steps(it)}
      ${it.st ? `<p class="bm-say">${esc(it.st)}</p>` : ''}
      ${it.from.length ? `<p class="bm-say">From reports: ${it.from.map((t) => `"${esc(t)}"`).join(', ')}.</p>` : ''}
      ${batch ? `<p><b>${batchName(batch)}</b>${facts ? `: ${esc(facts)}.` : ''}</p>${batchNotes(batch)}` : ''}
      ${set ? `<div class="bm-lab">Best built with (same ${esc(setKind)}, ${esc(set.name)})</div>${chips(set.dots.filter((j) => j !== i), 6)}<p class="bm-say">Say yes to the set and it builds as one batch${set.hours ? `, ${esc(set.hours)}` : ''}.</p>` : ''}
      ${files.length ? '' : '<p class="bm-say">Its plan names no files, so no strings join it yet.</p>'}
      ${block('Lives in', pages, 8)}
      ${block('Also changes', rest, 10)}
      ${block('Tables behind those files', tables, 8)}
      ${block('Other plans on the same files', mates, 8)}
      <div class="bm-actions">${it.file ? `<button type="button" class="btn-sm" data-plan="${i}">Read the plan</button>` : ''}${batch && canBuild(batch) ? `<button type="button" class="secondary btn-sm" data-copy="${esc(batch.line)}">Copy build line</button>` : ''}${set ? `<button type="button" class="secondary btn-sm" data-copy="${esc(set.line)}">Copy yes for the set</button>` : ''}</div>`;
  }
  function reportCard(i) {
    const rp = dots[i].rp, g = M.D.rgroups[rp.g], mates = g.apart ? [] : g.dots.filter((j) => j !== i), line = rp.line || g.line;
    const plans = g.f != null && !BIG.has(dots[g.f].id) ? fileItems[g.f].filter((j) => dots[j].it.s !== 'live').sort(openFirst) : [];
    const next = mates.length ? `Next: one chat plans it with the ${mates.length === 1 ? 'other report' : `${mates.length} other reports`} about ${esc(g.name)}.` : 'Next: a chat plans it.';
    const how = g.f == null ? 'It names no page, so it waits in its own pile until a chat reads it.' : rp.page ? `Typed as "${esc(rp.page)}". Those words sorted it to ${esc(g.name)}.` : `No page was typed. The words in its title sorted it to ${esc(g.name)}.`;
    return `${top(repDot(rp), `${rp.kind === 'bug' ? 'Bug' : 'Idea'} · reported ${esc(rp.when)} · no plan yet`)}
      <h2>${esc(rp.t)}</h2>
      <p class="bm-next">${next}</p>
      <p class="bm-say">${how}</p>
      ${rp.text ? `<div class="bm-lab">What they typed</div><div class="bm-typed">${esc(rp.text)}</div>` : ''}
      ${block('Plan together', mates, 8)}
      ${g.f != null ? block('Lives in', [g.f], 2) : ''}
      ${block('Plans and builds already on that page', plans, 6)}
      <div class="bm-actions">${line ? `<button type="button" class="secondary btn-sm" data-copy="${esc(line)}">Copy plan line</button>` : ''}</div>`;
  }
  function fileCard(i) {
    const d = dots[i];
    const outBy = (t) => out[i].filter((e) => e.t === t).map((e) => e.o), inBy = (t) => inn[i].filter((e) => e.t === t).map((e) => e.o);
    const tables = out[i].filter((e) => dots[e.o].k === 'table');
    const facts = d.k === 'table'
      ? [[inBy('w').length, 'write it'], [inBy('r').length, 'only read it']]
      : [[outBy('l').length, 'scripts loaded'], [outBy('c').length, 'functions called'], [tables.length, 'tables used'], [inBy('l').length + inBy('c').length + inBy('u').length, 'files use it']];
    const say = d.k === 'new' ? 'A file a plan will add. It does not exist yet.' : d.k === 'table' ? 'A table in the database.' : d.d;
    // Plans name code files, never tables, so a table lists the open plans on the files that write it
    // (not the four big shared files, which write nearly every table and are in nearly every plan).
    const items = (d.k === 'table' ? [...new Set(inBy('w').filter((f) => !BIG.has(dots[f].id)).flatMap((f) => fileItems[f]))].filter((j) => dots[j].it.s !== 'live') : fileItems[i].slice()).sort(openFirst);
    const itemsTitle = d.k === 'table' ? 'Plans on the files that write it' : !items.length || items.some((j) => dots[j].it.s !== 'live') ? 'Plans and builds that touch it' : 'Built items that touched it';
    return `${top(shapeOf(d), kindOf(d))}
      <h2>${esc(d.name)}</h2>
      ${say ? `<p class="bm-say">${esc(say)}</p>` : ''}
      <div class="bm-facts">${facts.filter(([n]) => n).map(([n, w]) => `<span><b>${n}</b> ${w}</span>`).join('')}</div>
      ${items.length ? block(itemsTitle, items, items.length) : `<div class="bm-lab">${itemsTitle}</div><p class="bm-say">None right now.</p>`}
      ${block('Reports about it, no plan yet', fileReports[i], 8)}
      ${block('Loads', outBy('l'), 8)}${block('Calls', outBy('c'), 8)}${block('Shares code from', outBy('u'), 8)}
      ${block('Writes to', outBy('w'), 9)}${block('Reads', outBy('r'), 9)}
      ${block('Loaded by', inBy('l'), 8)}${block('Called by', inBy('c'), 8)}${block('Used by', inBy('u'), 8)}
      ${block('Written by', inBy('w'), 9)}${block('Read by', inBy('r'), 9)}`;
  }
  // The card grows from the dot that was tapped (from: screen point). A refresh redraws it in place, same scroll.
  function renderCard(from, quiet) {
    const i = M.sel.i, keep = quiet ? card.scrollTop : 0;
    card.innerHTML = i < M.F ? fileCard(i) : i < M.R0 ? itemCard(i) : reportCard(i);
    card.hidden = false;
    card.scrollTop = keep;
    if (!quiet) growFrom(card, from && from.x, from && from.y);
  }
  card.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) return M.select(Number(go.dataset.go), {});
    if (e.target.closest('[data-close]')) return M.select(null);
    const plan = e.target.closest('[data-plan]');
    if (plan) return openPlan(Number(plan.dataset.plan));
    const copy = e.target.closest('[data-copy]');
    if (copy) copyLine(copy.dataset.copy);
  });

  // ---- The plan, read properly: headings, bullets, bold (escaped first) ----
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  function fmt(md) {
    const html = [];
    let para = [], table = [];
    const flushP = () => { if (para.length) { html.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
    const flushT = () => {
      if (!table.length) return;
      html.push(`<div class="tbl"><table>${table.map((row, n) => `<tr>${row.map((c) => `<${n ? 'td' : 'th'}>${inline(c)}</${n ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table></div>`);
      table = [];
    };
    for (const raw of String(md).split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (/^\s*\|/.test(line)) { flushP(); if (!/^\s*\|[\s:|-]+$/.test(line)) table.push(line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())); continue; }
      flushT();
      if (!line.trim()) { flushP(); continue; }
      const h = line.match(/^#{1,4} (.*)$/);
      if (h) { flushP(); html.push(`<h3>${inline(h[1])}</h3>`); continue; }
      const li = line.match(/^(\s*)([-*]|\d+\.) (.*)$/);
      if (li) { flushP(); html.push(`<div class="li d${Math.min(3, Math.floor(li[1].length / 2))}"><span class="m">${/\d/.test(li[2]) ? esc(li[2]) : '•'}</span><span>${inline(li[3])}</span></div>`); continue; }
      para.push(line.trim());
    }
    flushP(); flushT();
    return html.join('');
  }
  // The shared modal (openModal); returns the body, so a plan still loading can be filled in later.
  function showPlan(title, html) {
    const box = openModal(`<div class="bm-plan-head"><h2>${esc(title)}</h2><button type="button" class="secondary btn-sm" data-close>Close</button></div><div class="bm-md">${html}</div>`, { maxWidth: 820, closeOnBackdrop: true });
    box.querySelector('[data-close]').addEventListener('click', () => box.remove());
    return box.querySelector('.bm-md');
  }
  const planCache = new Map();
  async function openPlan(i) {
    const it = dots[i].it, key = `${it.ref}:${it.file}`;
    const body = showPlan(`${it.n}. ${it.t}`, '<p class="bm-say">Reading the plan...</p>');
    try {
      if (!planCache.has(key)) planCache.set(key, await M.loadPlan(it.file, it.ref));
      body.innerHTML = fmt(String(planCache.get(key)).replace(/^# .*\n+/, ''));
    } catch (err) {
      body.innerHTML = `<p class="bm-say">${esc(sayError(err, 'Could not read the plan. Try again.'))}</p>`;
    }
  }
  async function copyLine(line) {
    try { await navigator.clipboard.writeText(line); showToast('Copied. Paste it into a chat.'); }
    catch (err) { prompt('Copy this line into a chat:', line); }
  }

  // ---- The list: six groups, one line per item, in the board's order ----
  function renderGroups() {
    const host = $('bm-groups');
    host.querySelectorAll('.bm-group').forEach((b) => b.remove());
    host.insertAdjacentHTML('beforeend', GROUPS.map((g) => `<button type="button" class="bm-group${g.key === M.group ? ' on' : ''}" data-group="${g.key}"><span class="bm-dots">${shown(g.stages).map(stageDot).join('')}</span><span>${g.title}</span><span class="n">${M.inStages(g.stages).length}</span></button>`).join(''));
    $('bm-legend').innerHTML = shown(M.STOPS.flatMap((s) => s.stages)).map((s) => `<span>${stageDot(s)}${s === 'reported' ? 'Report' : STAGES[s].label}</span>`).join('')
      + [['page', 'Page'], ['script', 'Script'], ['fn', 'Function'], ['table', 'Table'], ['new', 'New file']].map(([c, w]) => `<span><span class="bm-shape ${c}"></span>${w}</span>`).join('');
  }
  // On a phone the groups are one row that scrolls sideways: keep the chosen one in sight.
  function showTab() {
    const el = document.querySelector('.bm-group.on'), host = $('bm-groups');
    if (el && phone.matches) host.scrollLeft = el.offsetLeft - (host.clientWidth - el.offsetWidth) / 2;
  }
  function setGroup(key) {
    const was = GROUPS.findIndex((g) => g.key === M.group), now = GROUPS.findIndex((g) => g.key === key);
    if (now < 0) return;
    M.group = key; M.groupStages = new Set(GROUPS[now].stages);
    document.querySelectorAll('.bm-group').forEach((b) => b.classList.toggle('on', b.dataset.group === key));
    showTab();
    movePill($('bm-pill'), $('bm-groups'), document.querySelector(`.bm-group[data-group="${key}"]`), was, now);
    renderList();
    M.regroup();
  }
  const row = (i) => {
    const it = dots[i].it, odd = it.s === 'idea' || it.s === 'others';
    return `<button type="button" class="bm-row" data-go="${i}"><b>${esc(it.n)}</b><span class="t">${esc(it.t)}</span>${odd ? `<span class="bm-tag">${STAGES[it.s].label.toLowerCase()}</span>` : ''}${it.by ? `<span class="bm-by">${esc(it.by)}</span>` : ''}</button>`;
  };
  const repRow = (i, tag) => `<button type="button" class="bm-row" data-go="${i}">${repDot(dots[i].rp)}<span class="t">${esc(dots[i].rp.t)}</span><span class="bm-tag">${esc(tag)}</span></button>`;
  const copyBtn = (line, words) => `<button type="button" class="secondary btn-sm" data-copy="${esc(line)}">${words}</button>`;
  function renderList(keepScroll) {
    const D = M.D, of = (...stages) => M.inStages(stages);
    const sub = (title, n) => `<div class="bm-sub">${title} (${n})</div>`;
    let html = '';
    if (M.group === 'reported') {
      const many = D.rgroups.filter((g) => !g.apart && g.dots.length > 1);
      const one = D.rgroups.filter((g) => g.apart || g.dots.length === 1).flatMap((g) => g.dots.map((i) => [i, g.name]));
      html = sub('Plan together', many.length) + many.map((g) => `<div class="bm-batch rep"><div class="bm-batch-head"><b>${esc(g.name)}</b><span class="bm-by">${g.dots.length} reports</span>${g.line ? copyBtn(g.line, 'Copy') : ''}</div>${g.dots.map((i) => repRow(i, dots[i].rp.kind === 'bug' ? 'bug' : 'idea')).join('')}</div>`).join('')
        + sub('One report each', one.length) + one.map(([i, name]) => repRow(i, name)).join('');
    } else if (M.group === 'you') {
      const inSet = new Set(D.sets.flatMap((s) => s.dots)), alone = of('you').filter((i) => !inSet.has(i));
      html = sub('Best built together', D.sets.length) + D.sets.map((s) => `<div class="bm-batch set"><div class="bm-batch-head"><b>${esc(s.name)}</b><span class="bm-by">${s.dots.length} plans</span>${s.hours ? `<span class="bm-by">${esc(s.hours)}</span>` : ''}${copyBtn(s.line, 'Copy yes')}</div>${s.dots.map(row).join('')}</div>`).join('')
        + sub('On their own', alone.length) + alone.map(row).join('')
        + sub('Your to-dos', D.todos.length) + D.todos.map((t, n) => `<button type="button" class="bm-row" data-todo="${n}"><span class="t">${esc(t.title)}</span></button>`).join('');
    } else if (M.group === 'ready') {
      html = D.batches.filter((b) => b.dots.length).map((b) => `<div class="bm-batch"><div class="bm-batch-head"><b>${batchName(b)}</b>${[b.hours, b.model].filter(Boolean).map((c) => `<span class="bm-by">${esc(c)}</span>`).join('')}${canBuild(b) ? copyBtn(b.line, 'Copy') : ''}</div>
        ${batchNotes(b)}${b.dots.map(row).join('')}</div>`).join('');
      if (!html) html = '<p class="bm-note">Nothing is ready to build. A plan lands here when it gets its yes.</p>';
    } else if (M.group === 'progress') {
      const b = of('building'), s = of('staging');
      html = sub('Building', b.length) + b.map(row).join('') + sub('On staging', s.length) + s.map(row).join('') + sub('Open pull requests', D.pulls.length)
        + D.pulls.map((p, n) => { const i = p.items.length ? M.numAt.get(p.items[0]) : null; return `<button type="button" class="bm-row" ${i != null ? `data-go="${i}"` : `data-pull="${n}"`}>${tick(p.check)}<b>PR ${esc(p.num)}</b><span class="t">${esc(p.title)}</span>${p.by ? `<span class="bm-by">${esc(p.by)}</span>` : ''}</button>`; }).join('');
    } else {
      html = of(...GROUPS.find((g) => g.key === M.group).stages).map(row).join('');
    }
    const list = $('bm-list'), was = list.scrollTop;
    list.classList.toggle('still', !!keepScroll);
    list.innerHTML = html;
    list.classList.add('te-reveal');
    list.scrollTop = keepScroll ? was : 0;
    markRows();
  }
  function markRows() {
    document.querySelectorAll('#bm-list .bm-row').forEach((r) => r.classList.toggle('on', !!M.sel && r.dataset.go != null && Number(r.dataset.go) === M.sel.i));
  }
  $('bm-groups').addEventListener('click', (e) => { const g = e.target.closest('[data-group]'); if (g) { M.select(null); setGroup(g.dataset.group); M.fitAll(true); } });
  $('bm-list').addEventListener('click', (e) => {
    const copy = e.target.closest('[data-copy]');
    if (copy) return copyLine(copy.dataset.copy);
    const todo = e.target.closest('[data-todo]');
    if (todo) { const t = M.D.todos[Number(todo.dataset.todo)]; return showPlan(t.title, fmt(t.text || t.title)); }
    const pull = e.target.closest('[data-pull]');
    if (pull) { const p = M.D.pulls[Number(pull.dataset.pull)]; return showPlan(`PR ${p.num}. ${p.title}`, fmt(p.text || 'No description.')); }
    const go = e.target.closest('[data-go]');
    if (go) goTo(Number(go.dataset.go));
  });
  function goTo(i) {
    if (phone.matches) setView('map');
    M.select(i, {});
  }

  // ---- Phone: the list or the map, one at a time ----
  function setView(v) {
    const was = document.body.dataset.view;
    document.body.dataset.view = v;
    document.querySelectorAll('#bm-switch button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
    movePill($('bm-switch-pill'), $('bm-switch'), document.querySelector(`#bm-switch button[data-view="${v}"]`), was === 'list' ? 0 : 1, v === 'list' ? 0 : 1);
    if (v === 'map') M.resize();
  }
  $('bm-switch').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
  $('bm-fit').addEventListener('click', () => { M.select(null); M.fitAll(true); });

  // ---- Search: flies to the match ----
  const box = $('bm-search'), input = $('bm-q'), results = $('bm-results');
  let found = [], cursor = 0;
  function search(q) {
    q = q.trim().toLowerCase();
    if (!q) { results.hidden = true; found = []; return; }
    const scored = [];
    dots.forEach((d, i) => {
      const text = nameOf(d).toLowerCase(), at = text.indexOf(q);
      if (at < 0) return;
      let s = at === 0 ? 0 : 20 + at;
      if (d.kind === 'item') s += d.it.n === q ? -50 : d.it.s === 'live' ? 6 : 0; else s += d.k === 'page' ? 2 : d.k === 'table' ? 3 : d.kind === 'report' ? 4 : 5;
      if (text === q) s -= 30;
      scored.push({ i, s: s + text.length / 200 });
    });
    found = scored.sort((a, b) => a.s - b.s).slice(0, 8).map((x) => x.i);
    cursor = 0;
    results.innerHTML = found.length
      ? found.map((i, n) => `<button type="button" class="bm-result${n ? '' : ' on'}" data-go="${i}">${iconOf(dots[i])}<span class="t">${esc(nameOf(dots[i]))}</span><span class="k">${kindOf(dots[i])}</span></button>`).join('')
      : '<p class="bm-note">Nothing by that name.</p>';
    results.hidden = false;
  }
  function choose(i) {
    results.hidden = true; input.value = ''; input.blur(); box.classList.remove('open');
    goTo(i);
  }
  $('bm-search-btn').addEventListener('click', () => { box.classList.add('open'); input.focus(); });
  input.addEventListener('input', () => search(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { results.hidden = true; input.blur(); box.classList.remove('open'); return; }
    if (!found.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cursor = (cursor + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length;
      results.querySelectorAll('.bm-result').forEach((r, n) => r.classList.toggle('on', n === cursor));
    } else if (e.key === 'Enter') { e.preventDefault(); choose(found[cursor]); }
  });
  results.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the field focused while a result is tapped
  results.addEventListener('click', (e) => { const go = e.target.closest('[data-go]'); if (go) choose(Number(go.dataset.go)); });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) { results.hidden = true; if (!input.value) box.classList.remove('open'); } }, 180));

  // The first load is in: place the pills where they belong.
  function start() {
    showTab();
    movePill($('bm-pill'), $('bm-groups'), document.querySelector('.bm-group.on'), 0, 0);
    movePill($('bm-switch-pill'), $('bm-switch'), document.querySelector('#bm-switch button.on'), 0, 0);
  }
  function failed(err) {
    $('bm-list').innerHTML = `<p class="bm-note">${esc(sayError(err, 'Could not load the board. Try again.'))}</p>`;
    $('bm-skel').textContent = 'Could not load the map.';
  }

  return { renderCard, renderGroups, renderList, setGroup, groupOf, markRows, start, failed };
}
