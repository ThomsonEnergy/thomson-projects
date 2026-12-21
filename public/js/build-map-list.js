// Build board list, cards, search and phone switch (backlog item 164). build-map.js calls
// buildMapPanels(M) once, with M the map's shared state (the dots, the data, the chosen dot and
// select, fitAll and flyToStop). This file owns everything in HTML: the six groups and the one
// line rows on the left, the card about the chosen dot, the plan reader, Copy, search and the
// List and Map switch on a phone. Every text from the board data goes through escapeHtml().
// Reads only (plans through M.loadPlan); writes nothing.
function buildMapPanels(M) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = escapeHtml;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const { dots, out, inn, fileItems, fileReports, STAGES, BIG, phone } = M;
  const card = $('bm-card'), stage = $('bm-stage');

  const GROUPS = [
    { key: 'reported', title: 'Reported, no plan yet', stages: ['reported'], dots: ['reported'] },
    { key: 'planned', title: 'Planned and ideas', stages: ['planned', 'others', 'idea'], dots: ['planned', 'idea'] },
    { key: 'you', title: 'Needs your yes', stages: ['you'], dots: ['you'] },
    { key: 'ready', title: 'Ready to build', stages: ['ready'], dots: ['ready'] },
    { key: 'progress', title: 'Building and on staging', stages: ['building', 'staging'], dots: ['building', 'staging'] },
    { key: 'live', title: 'Live', stages: ['live'], dots: ['live'] },
  ];
  // The six stops a build passes, left to right, and what happens next at each.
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
  const KINDS = { page: 'Page', script: 'Script', fn: 'Function', shared: 'Shared function code', table: 'Table', style: 'Stylesheet', rpc: 'Database function', new: 'New file in a plan' };
  const SHAPE = { page: 'page', script: 'script', fn: 'fn', shared: 'fn', table: 'table', style: 'script', rpc: 'script', new: 'new' };
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const stageDot = (s) => `<span class="bm-sd${STAGES[s].hollow ? ' hollow' : ''}" style="--c:var(${STAGES[s].css})"></span>`;
  const repDot = (rp) => `<span class="bm-sd${rp.kind === 'bug' ? '' : ' hollow'}" style="--c:var(--s-reported)"></span>`;
  const shapeOf = (d) => `<span class="bm-shape ${SHAPE[d.k] || 'script'}"></span>`;
  const groupOf = (s) => (GROUPS.find((g) => g.stages.includes(s)) || {}).key;

  // ---- The card: plain words about the chosen dot ----
  function chips(list, max) {
    max = max || 10;
    const shown = list.slice(0, max).map((i) => {
      const d = dots[i];
      if (d.kind === 'report') return `<button type="button" class="bm-chip" data-go="${i}">${repDot(d.rp)}<span class="t">${esc(cut(d.rp.t, 34))}</span></button>`;
      if (d.kind === 'item') return `<button type="button" class="bm-chip" data-go="${i}">${stageDot(d.it.s)}<span class="t">${esc(d.it.n)} ${esc(cut(d.it.t, 30))}</span>${d.it.by ? `<span class="bm-tag">${esc(d.it.by)}</span>` : ''}</button>`;
      return `<button type="button" class="bm-chip" data-go="${i}">${shapeOf(d)}<span class="t">${esc(d.name)}</span></button>`;
    });
    if (list.length > max) shown.push(`<span class="bm-chip more">+${list.length - max} more</span>`);
    return `<div class="bm-chips">${shown.join('')}</div>`;
  }
  const block = (title, list, max) => (list.length ? `<div class="bm-lab">${title}</div>${chips(list, max)}` : '');
  const openFirst = (a, b) => (dots[a].it.s === 'live' ? 1 : 0) - (dots[b].it.s === 'live' ? 1 : 0) || parseInt(dots[b].it.n, 10) - parseInt(dots[a].it.n, 10);
  const pullsOf = (it) => M.D.pulls.filter((p) => String(p.item) === it.n);
  const tick = (check) => `<span class="bm-tick ${CHECK[check] ? check : ''}" aria-hidden="true"></span>`;

  function steps(it) {
    const at = STEP[it.s], colour = `var(${STAGES[it.s].css})`;
    const pr = pullsOf(it).map((p) => `${tick(p.check)} PR ${esc(p.num)} is open${p.draft ? ' (draft)' : ''}${CHECK[p.check] ? `, ${CHECK[p.check]}` : ''}.`).join(' ');
    const who = it.s === 'building' && it.by ? `${esc(it.by)}'s chat is building it now.` : NEXT[it.s];
    return `<div class="bm-steps" style="--c:${colour}" role="img" aria-label="Step ${at + 1} of 6: ${STEP_NAMES[at]}">${STEP_NAMES.map((name, n) => `<span class="bm-step${n < at ? ' done' : n === at ? ' now' : ''}"><i></i><em>${name}</em></span>`).join('')}</div>
      <p class="bm-next">${who}${pr ? ` ${pr}` : ''}</p>`;
  }
  function batchText(b) {
    const facts = [b.items.length > 1 ? `${b.items.length} plans` : '', b.hours, b.model].filter(Boolean).join(', ');
    return `<p><b>${b.items.length > 1 ? `Batch ${esc(b.id)}` : 'On its own'}</b>${facts ? `: ${esc(facts)}.` : ''}</p>
      ${b.hold ? `<p class="bm-say bm-hold">Hold, being built now: ${esc(b.hold)}. It can start once that is on the test site.</p>` : ''}
      ${b.join ? `<p class="bm-say">Could join: item ${esc(b.join)} (same files, still waiting on your yes).</p>` : ''}`;
  }
  function itemCard(i) {
    const it = dots[i].it, files = it.f;
    const pages = files.filter((f) => dots[f].k === 'page'), rest = files.filter((f) => dots[f].k !== 'page');
    const own = files.filter((f) => !BIG.has(dots[f].id));
    const tables = [...new Set(own.flatMap((f) => out[f].filter((e) => dots[e.o].k === 'table').map((e) => e.o)))];
    const mates = [...new Set(own.flatMap((f) => fileItems[f]))].filter((j) => j !== i && dots[j].it.s !== 'live').sort(openFirst);
    const batch = it.batch != null ? M.D.batches[it.batch] : null;
    const set = it.set != null ? M.D.sets[it.set] : null;
    const setKind = set && set.f != null ? KINDS[dots[set.f].k].toLowerCase() : 'file';
    return `<div class="bm-card-top">${stageDot(it.s)}<span>Item ${esc(it.n)} · ${STAGES[it.s].label}${it.by ? ` · ${esc(it.by)}` : ''}</span><button type="button" class="bm-x" data-close aria-label="Close">×</button></div>
      <h2>${esc(it.t)}</h2>
      ${steps(it)}
      ${it.st ? `<p class="bm-say">${esc(it.st)}</p>` : ''}
      ${it.from.length ? `<p class="bm-say">From reports: ${it.from.map((t) => `"${esc(t)}"`).join(', ')}.</p>` : ''}
      ${batch ? batchText(batch) : ''}
      ${set ? `<div class="bm-lab">Best built with (same ${esc(setKind)}, ${esc(set.name)})</div>${chips(set.dots.filter((j) => j !== i), 6)}<p class="bm-say">Say yes to the set and it builds as one batch${set.hours ? `, ${esc(set.hours)}` : ''}.</p>` : ''}
      ${files.length ? '' : '<p class="bm-say">Its plan names no files, so no strings join it yet.</p>'}
      ${block('Lives in', pages, 8)}
      ${block('Also changes', rest, 10)}
      ${block('Tables behind those files', tables, 8)}
      ${block('Other plans on the same files', mates, 8)}
      <div class="bm-actions">${it.file ? `<button type="button" class="bm-btn main" data-plan="${i}">Read the plan</button>` : ''}${batch && !batch.hold && batch.line ? `<button type="button" class="bm-btn" data-copy="${esc(batch.line)}">Copy build line</button>` : ''}${set ? `<button type="button" class="bm-btn" data-copy="${esc(set.line)}">Copy yes for the set</button>` : ''}</div>`;
  }
  function reportCard(i) {
    const rp = dots[i].rp, g = M.D.rgroups[rp.g], mates = g.dots.filter((j) => j !== i);
    const plans = g.f != null && !BIG.has(dots[g.f].id) ? fileItems[g.f].filter((j) => dots[j].it.s !== 'live').sort(openFirst) : [];
    const next = mates.length ? `Next: one chat plans it with the ${mates.length === 1 ? 'other report' : `${mates.length} other reports`} about ${esc(g.name)}.` : 'Next: a chat plans it.';
    const how = g.f == null ? 'It names no page, so it waits in its own pile until a chat reads it.' : rp.page ? `Typed as "${esc(rp.page)}". Those words sorted it to ${esc(g.name)}.` : `No page was typed. The words in its title sorted it to ${esc(g.name)}.`;
    return `<div class="bm-card-top">${repDot(rp)}<span>${rp.kind === 'bug' ? 'Bug' : 'Idea'} · reported ${esc(rp.when)} · no plan yet</span><button type="button" class="bm-x" data-close aria-label="Close">×</button></div>
      <h2>${esc(rp.t)}</h2>
      <p class="bm-next">${next}</p>
      <p class="bm-say">${how}</p>
      ${rp.text ? `<div class="bm-lab">What they typed</div><div class="bm-typed">${esc(cut(rp.text, 900))}</div>` : ''}
      ${block('Plan together', mates, 8)}
      ${g.f != null ? block('Lives in', [g.f], 2) : ''}
      ${block('Plans and builds already on that page', plans, 6)}
      <div class="bm-actions">${g.line ? `<button type="button" class="bm-btn main" data-copy="${esc(g.line)}">Copy plan line</button>` : ''}</div>`;
  }
  function fileCard(i) {
    const d = dots[i];
    const outBy = (t) => out[i].filter((e) => e.t === t).map((e) => e.o), inBy = (t) => inn[i].filter((e) => e.t === t).map((e) => e.o);
    const tables = out[i].filter((e) => dots[e.o].k === 'table');
    const facts = d.k === 'table'
      ? [[inBy('w').length, 'write it'], [inBy('r').length, 'only read it']]
      : [[outBy('l').length, 'scripts loaded'], [outBy('c').length, 'functions called'], [tables.length, 'tables used'], [inBy('l').length + inBy('c').length + inBy('u').length, 'files use it']];
    const say = d.k === 'new' ? 'A file a plan will add. It does not exist yet.' : d.k === 'table' ? 'A table in the database.' : d.d;
    const items = fileItems[i].slice().sort(openFirst);
    return `<div class="bm-card-top">${shapeOf(d)}<span>${KINDS[d.k] || 'File'}</span><button type="button" class="bm-x" data-close aria-label="Close">×</button></div>
      <h2>${esc(d.name)}</h2>
      ${say ? `<p class="bm-say">${esc(say)}</p>` : ''}
      <div class="bm-facts">${facts.filter(([n]) => n).map(([n, w]) => `<span><b>${n}</b> ${w}</span>`).join('')}</div>
      ${items.length ? block(items.some((j) => dots[j].it.s !== 'live') ? 'Plans and builds that touch it' : 'Built items that touched it', items, 9) : '<div class="bm-lab">Plans that touch it</div><p class="bm-say">None right now.</p>'}
      ${block('Reports about it, no plan yet', fileReports[i], 8)}
      ${block('Loads', outBy('l'), 8)}${block('Calls', outBy('c'), 8)}${block('Shares code from', outBy('u'), 8)}
      ${block('Writes to', outBy('w'), 9)}${block('Reads', outBy('r'), 9)}
      ${block('Loaded by', inBy('l'), 8)}${block('Called by', inBy('c'), 8)}${block('Used by', inBy('u'), 8)}
      ${block('Written by', inBy('w'), 9)}${block('Read by', inBy('r'), 9)}`;
  }
  // The card grows from the dot that was tapped. A refresh redraws it in place, same scroll.
  function renderCard(from, quiet) {
    const i = M.sel.i, keep = quiet ? card.scrollTop : 0;
    card.innerHTML = i < M.F ? fileCard(i) : i < M.R0 ? itemCard(i) : reportCard(i);
    card.hidden = false;
    card.scrollTop = keep;
    if (quiet) return;
    const r = card.getBoundingClientRect(), s = stage.getBoundingClientRect();
    card.style.transformOrigin = from ? `${clamp(from.x + s.left - r.left, 0, r.width)}px ${clamp(from.y + s.top - r.top, 0, r.height)}px` : 'top right';
    card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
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
  const planBox = $('bm-plan'), planCache = new Map();
  let planFor = '';
  function showPlan(title, html) {
    $('bm-plan-title').textContent = title;
    $('bm-plan-body').innerHTML = html;
    planBox.hidden = false;
    planBox.querySelector('.bm-plan-box').scrollTop = 0;
  }
  async function openPlan(i) {
    const it = dots[i].it, key = `${it.ref}:${it.file}`;
    planFor = key;
    showPlan(`${it.n}. ${it.t}`, '<p class="bm-say">Reading the plan...</p>');
    try {
      if (!planCache.has(key)) planCache.set(key, await M.loadPlan(it.file, it.ref));
      if (planFor === key && !planBox.hidden) $('bm-plan-body').innerHTML = fmt(String(planCache.get(key)).replace(/^# .*\n+/, ''));
    } catch (err) {
      if (planFor === key) $('bm-plan-body').innerHTML = `<p class="bm-say">${esc(friendlyError(err, 'Could not read the plan. Try again.'))}</p>`;
    }
  }
  const closePlan = () => { planBox.hidden = true; planFor = ''; };
  $('bm-plan-close').addEventListener('click', closePlan);
  planBox.addEventListener('click', (e) => { if (e.target === planBox) closePlan(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !planBox.hidden) closePlan(); });
  async function copyLine(line) {
    try { await navigator.clipboard.writeText(line); showToast('Copied. Paste it into a chat.'); }
    catch (err) { prompt('Copy this line into a chat:', line); }
  }

  // ---- The list: six groups, one line per item ----
  function movePill(pill, host, el, was, now) {
    if (!el) return;
    pill.className = `bm-pill ${now >= was ? 'fwd' : 'back'}`;
    const h = host.getBoundingClientRect(), r = el.getBoundingClientRect();
    pill.style.top = `${r.top - h.top + host.scrollTop}px`; pill.style.left = `${r.left - h.left + host.scrollLeft}px`;
    pill.style.bottom = `${h.bottom - r.bottom - host.scrollTop}px`; pill.style.right = `${h.right - r.right - host.scrollLeft}px`;
  }
  const countOf = (g) => dots.filter((d) => g.stages.includes(M.stageOf(d))).length;
  function renderGroups() {
    const host = $('bm-groups');
    host.querySelectorAll('.bm-group').forEach((b) => b.remove());
    host.insertAdjacentHTML('beforeend', GROUPS.map((g) => `<button type="button" class="bm-group${g.key === M.group ? ' on' : ''}" data-group="${g.key}"><span class="bm-dots">${g.dots.map(stageDot).join('')}</span><span>${g.title}</span><span class="n">${countOf(g)}</span></button>`).join(''));
    $('bm-legend').innerHTML = ['reported', 'planned', 'idea', 'you', 'ready', 'building', 'staging', 'live'].map((s) => `<span>${stageDot(s)}${s === 'reported' ? 'Report' : STAGES[s].label}</span>`).join('')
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
    M.redraw();
  }
  const row = (i) => {
    const it = dots[i].it, odd = it.s === 'idea' || it.s === 'others';
    return `<button type="button" class="bm-row" data-go="${i}"><b>${esc(it.n)}</b><span class="t">${esc(it.t)}</span>${odd ? `<span class="bm-tag">${STAGES[it.s].label.toLowerCase()}</span>` : ''}${it.by ? `<span class="bm-by">${esc(it.by)}</span>` : ''}</button>`;
  };
  const repRow = (i, tag) => `<button type="button" class="bm-row" data-go="${i}">${repDot(dots[i].rp)}<span class="t">${esc(dots[i].rp.t)}</span><span class="bm-tag">${esc(tag)}</span></button>`;
  function renderList(keepScroll) {
    const D = M.D;
    const of = (...stages) => dots.map((d, i) => i).filter((i) => stages.includes(M.stageOf(dots[i])));
    const numDown = (a, b) => parseInt(dots[b].it.n, 10) - parseInt(dots[a].it.n, 10);
    const sub = (title, n) => `<div class="bm-sub">${title} (${n})</div>`;
    let html = '';
    if (M.group === 'reported') {
      const many = D.rgroups.filter((g) => g.n > 1), one = D.rgroups.filter((g) => g.n === 1);
      html = sub('Plan together', many.length) + many.map((g) => `<div class="bm-batch rep"><div class="bm-batch-head"><b>${esc(g.name)}</b><span class="bm-by">${g.n} reports</span>${g.line ? `<button type="button" class="bm-btn" data-copy="${esc(g.line)}">Copy</button>` : ''}</div>${g.dots.map((i) => repRow(i, dots[i].rp.kind === 'bug' ? 'bug' : 'idea')).join('')}</div>`).join('')
        + sub('One report each', one.length) + one.map((g) => repRow(g.dots[0], g.name)).join('');
    } else if (M.group === 'you') {
      const inSet = new Set(D.sets.flatMap((s) => s.dots)), alone = of('you').filter((i) => !inSet.has(i)).sort(numDown);
      html = sub('Best built together', D.sets.length) + D.sets.map((s) => `<div class="bm-batch set"><div class="bm-batch-head"><b>${esc(s.name)}</b><span class="bm-by">${s.dots.length} plans</span>${s.hours ? `<span class="bm-by">${esc(s.hours)}</span>` : ''}<button type="button" class="bm-btn" data-copy="${esc(s.line)}">Copy yes</button></div>${s.dots.map(row).join('')}</div>`).join('')
        + sub('On their own', alone.length) + alone.map(row).join('')
        + sub('Your to-dos', D.todos.length) + D.todos.map((t, n) => `<button type="button" class="bm-row" data-todo="${n}"><span class="t">${esc(t.title)}</span></button>`).join('');
    } else if (M.group === 'ready') {
      const inBatch = new Set(D.batches.flatMap((b) => b.dots)), loose = of('ready').filter((i) => !inBatch.has(i)).sort(numDown);
      html = D.batches.filter((b) => b.dots.length).map((b) => `<div class="bm-batch"><div class="bm-batch-head"><b>${b.items.length > 1 ? `Batch ${esc(b.id)}` : 'On its own'}</b>${[b.hours, b.model].filter(Boolean).map((c) => `<span class="bm-by">${esc(c)}</span>`).join('')}${b.hold || !b.line ? '' : `<button type="button" class="bm-btn" data-copy="${esc(b.line)}">Copy</button>`}</div>
        ${b.hold ? `<span class="bm-note hold">Hold, being built now: ${esc(b.hold)}.</span>` : ''}${b.join ? `<span class="bm-note">Could join: item ${esc(b.join)}, same files, still waiting on your yes.</span>` : ''}
        ${b.dots.map(row).join('')}</div>`).join('') + loose.map(row).join('');
      if (!html) html = '<span class="bm-note">Nothing is ready to build. A plan lands here when it gets its yes.</span>';
    } else if (M.group === 'progress') {
      const b = of('building').sort(numDown), s = of('staging').sort(numDown);
      html = sub('Building', b.length) + b.map(row).join('') + sub('On staging', s.length) + s.map(row).join('') + sub('Open pull requests', D.pulls.length)
        + D.pulls.map((p, n) => { const i = p.item ? M.idx(p.item) : -1; return `<button type="button" class="bm-row" ${i >= 0 ? `data-go="${i}"` : `data-pull="${n}"`}>${tick(p.check)}<b>PR ${esc(p.num)}</b><span class="t">${esc(p.title)}</span>${p.by ? `<span class="bm-by">${esc(p.by)}</span>` : ''}</button>`; }).join('');
    } else if (M.group === 'planned') {
      html = of('planned', 'others', 'idea').sort(numDown).map(row).join('');
    } else {
      html = of('live').sort((a, b) => dots[b].it.date - dots[a].it.date || numDown(a, b)).map(row).join('');
    }
    const list = $('bm-list'), top = list.scrollTop;
    list.classList.toggle('still', !!keepScroll);
    list.innerHTML = html;
    list.classList.add('loaded');
    list.scrollTop = keepScroll ? top : 0;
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
  const textOf = (d) => (d.kind === 'item' ? `${d.it.n} ${d.it.t}` : d.name).toLowerCase();
  function search(q) {
    q = q.trim().toLowerCase();
    if (!q) { results.hidden = true; found = []; return; }
    const scored = [];
    dots.forEach((d, i) => {
      const text = textOf(d), at = text.indexOf(q);
      if (at < 0) return;
      let s = at === 0 ? 0 : 20 + at;
      if (d.kind === 'item') s += d.it.n === q ? -50 : d.it.s === 'live' ? 6 : 0; else s += d.k === 'page' ? 2 : d.k === 'table' ? 3 : d.kind === 'report' ? 4 : 5;
      if (text === q) s -= 30;
      scored.push({ i, s: s + text.length / 200 });
    });
    found = scored.sort((a, b) => a.s - b.s).slice(0, 8).map((x) => x.i);
    cursor = 0;
    results.innerHTML = found.length ? found.map((i, n) => {
      const d = dots[i];
      return `<button type="button" class="bm-result${n ? '' : ' on'}" data-go="${i}">${d.kind === 'item' ? stageDot(d.it.s) : d.kind === 'report' ? repDot(d.rp) : shapeOf(d)}<span class="t">${esc(d.kind === 'item' ? `${d.it.n} ${d.it.t}` : d.name)}</span><span class="k">${d.kind === 'item' ? STAGES[d.it.s].label : d.kind === 'report' ? 'Report' : KINDS[d.k] || 'File'}</span></button>`;
    }).join('') : '<span class="bm-note">Nothing by that name.</span>';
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
    $('bm-list').innerHTML = `<span class="bm-note">${esc(friendlyError(err, 'Could not load the board. Try again.'))}</span>`;
    $('bm-skel').textContent = 'Could not load the map.';
  }

  return { renderCard, renderGroups, renderList, setGroup, groupOf, markRows, start, failed };
}
