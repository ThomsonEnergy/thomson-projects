// The Build board's map (backlog item 164): every item on one track by where it is at, joined to
// the pages, scripts, functions and tables it touches, plus the automatic groups:
//   sets     plans waiting on the owner's yes that are best built together (they share a page)
//   rgroups  Updates and ideas reports with no plan yet, grouped by the page their words name
// Pure: the board (build-board.js buildBoard), docs/MAP.json, docs/TOUCHES.json (main and
// staging), BUGS_AND_UPDATES.md and docs/PAGE_WORDS.json in, plain objects out. No network.
// Called by get-build-board.js.

const { BIG_SHARED, sizeHours, lastDate } = require('./build-board');

// The board's stage words as the map's stop keys.
const STAGE_KEY = { 'waiting on you': 'you', 'ready to build': 'ready', building: 'building', 'on staging': 'staging', planned: 'planned', 'waiting on others': 'others', idea: 'idea', live: 'live' };
const RANK = { page: 3, script: 2, fn: 1, shared: 1, style: 0, new: 0 }; // which shared file names a set
const NOT_CODE = /\.(sql|md|json|toml|ya?ml|sh|txt)$/; // on a Touches line, but not a dot on the map
const isBig = (id) => BIG_SHARED.includes(id.split('/').pop());
const byNumberUp = (a, b) => parseInt(a, 10) - parseInt(b, 10) || String(a).localeCompare(String(b));
const andList = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

// docs/MAP.json as { nodes: [[id, kind, name, about]], links: [[from, to, type]] }; empty when unreadable.
function parseMap(text) {
  try {
    const map = JSON.parse(text);
    return { nodes: Array.isArray(map.nodes) ? map.nodes : [], links: Array.isArray(map.links) ? map.links : [] };
  } catch (err) { return { nodes: [], links: [] }; }
}

// A JSON doc as an object, {} when missing or broken (the board still shows the rest).
function parseJson(text) {
  try { return JSON.parse(text) || {}; } catch (err) { return {}; }
}

// The map's node ids by every name a Touches line may use for them.
function nodeIndex(nodes) {
  const ids = new Map(nodes.map((n) => [n[0], n[1]]));
  const byName = new Map();
  for (const [id, kind] of nodes) {
    const name = kind === 'page' ? id : kind === 'script' || kind === 'style' ? id.split('/').pop()
      : kind === 'fn' ? `${id.slice(3)}.js` : kind === 'shared' ? `${id.split('/').pop()}.js` : null;
    if (name) byName.set(name, [...(byName.get(name) || []), id]);
  }
  return { ids, byName };
}

// One path from a Touches line to the map's node ids. The folder decides when it is given
// (_shared/x.js, netlify/functions/x.js, js/x.js); a bare name matches every node of that name.
// A file the map does not have yet is "new:<name>" on a plan, nothing on a built item.
function touchedIds(token, index, open) {
  const t = String(token).replace(/^\.?\//, '');
  const base = t.split('/').pop();
  if (NOT_CODE.test(base) || /^(scripts|agents|supabase)\//.test(t)) return []; // the repo's own tools, not the app
  const stem = base.replace(/\.js$/, '');
  const want = base.endsWith('.css') ? `css/${base}` : t.includes('_shared/') ? `_shared/${stem}`
    : t.includes('netlify/functions/') ? `fn ${stem}` : /(^|\/)js\//.test(t) ? `js/${base}` : null;
  const found = want ? (index.ids.has(want) ? [want] : []) : index.byName.get(base) || [];
  return found.length ? found : open ? [`new:${base}`] : [];
}

// BUGS_AND_UPDATES.md: the reports still open or in progress. Split only on the three section
// headings and the "### Bug: " / "### Update idea: " lines sync-bugs-to-repo.js writes, since a
// description is free text a person typed and may hold headings of its own.
function parseReports(text) {
  const blocks = [];
  let state = '';
  for (const line of String(text || '').replace(/\r\n/g, '\n').split('\n')) {
    const section = line.match(/^## (Open|In Progress|Resolved)\s*$/);
    if (section) { state = section[1].toLowerCase(); continue; }
    if (/^### (Bug|Update idea): /.test(line)) { if (state === 'open' || state === 'in progress') blocks.push({ state, lines: [line.slice(4)] }); else blocks.push(null); continue; }
    const last = blocks[blocks.length - 1];
    if (last) last.lines.push(line);
  }
  return blocks.filter(Boolean).map(({ state, lines }) => {
    const block = lines.join('\n');
    const field = (name) => ((block.match(new RegExp(`^- \\*\\*${name}:\\*\\* *(.*)$`, 'm')) || [])[1] || '').trim();
    const body = (block.match(/\n- \*\*(?:What's happening|What they want):\*\* *([\s\S]*?)(?=\n- \*\*|$)/) || [])[1] || '';
    return {
      id: field('Record id').slice(0, 8).toLowerCase(),
      kind: /^bug:/i.test(lines[0]) ? 'bug' : 'idea',
      title: lines[0].replace(/^(bug|update idea):\s*/i, '').trim(),
      page: field('Page/feature'),
      when: (field('Reported').match(/^\d{1,2} \w+ \d{4}/) || [''])[0],
      state,
      text: body.trim().slice(0, 900),
    };
  });
}

// The page a report is about: a docs/PAGE_WORDS.json rule, else a page whose title its words use. The Page/feature line is tried before the title, since it says it more plainly.
function pageFinder(words, nodes) {
  const rules = (Array.isArray(words.rules) ? words.rules : []).map((r) => {
    try { return { re: new RegExp(r.words, 'i'), name: String(r.group), file: String(r.file || '') }; } catch (err) { return null; }
  }).filter(Boolean);
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const vague = ['index.html', 'login.html', 'project.html', 'join.html', 'onboarding.html', 'review.html']; // titles too general to match on ("Job", "Welcome")
  const pages = nodes.filter((n) => n[1] === 'page' && !vague.includes(n[0]) && String(n[3] || '').length >= 4)
    .map((n) => ({ re: new RegExp(`\\b${escape(n[3])}s?\\b`, 'i'), name: n[3], file: n[0] }));
  return (report) => {
    for (const text of [report.page, `${report.page} ${report.title}`]) {
      const hit = text && (rules.find((r) => r.re.test(text)) || pages.find((p) => p.re.test(text)));
      if (hit) return hit;
    }
    return { name: 'No page named', file: '' };
  };
}

// Plans waiting on the owner's yes that are best built together: one set per page (failing that a
// script or function) two or more of them name, the most named first, each plan in one set. The
// four big shared files never make a set. A yes to a whole set becomes one batch (item 163).
function makeSets(items, kindOf) {
  const own = (it) => it.files.filter((f) => !isBig(f));
  const rank = (f) => RANK[kindOf(f)] || 0;
  const sets = [];
  let pool = items.filter((i) => i.stage === 'you');
  for (;;) {
    const count = new Map();
    for (const i of pool) for (const f of own(i)) count.set(f, (count.get(f) || 0) + 1);
    const best = [...count].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1] || rank(b[0]) - rank(a[0]) || a[0].localeCompare(b[0]))[0];
    if (!best) break;
    const members = pool.filter((i) => own(i).includes(best[0])).sort((a, b) => byNumberUp(a.num, b.num));
    const sizes = members.map((i) => sizeHours(i.size)).filter(Boolean);
    const lo = sizes.reduce((t, h) => t + h.lo, 0);
    const hi = sizes.reduce((t, h) => t + h.hi, 0);
    const nums = members.map((i) => i.num);
    sets.push({
      file: best[0],
      items: nums,
      hours: sizes.length === members.length ? (lo === hi ? `about ${lo} h` : `${lo} to ${hi} h`) : '',
      line: `Yes to items ${andList(nums)}`,
    });
    members.forEach((i) => { i.set = sets.length - 1; });
    pool = pool.filter((i) => !members.includes(i));
  }
  return sets;
}

// texts: { map, touchesMain, touchesStaging, reports, words }, each the file's text ('' when missing).
// board: what buildBoard returned. Returns { map, items, sets, reports, rgroups }.
function buildMap(board, texts) {
  const map = parseMap(texts.map);
  const index = nodeIndex(map.nodes);
  const touches = { main: parseJson(texts.touchesMain), staging: parseJson(texts.touchesStaging) };
  const kindOf = (id) => (id.startsWith('new:') ? 'new' : index.ids.get(id) || '');

  // Every item in track order, with the dots it touches.
  const items = [];
  for (const col of ['you', 'ready', 'progress', 'planned', 'live']) {
    for (const it of board.columns[col] || []) {
      const t = (it.ref === 'staging' ? touches.staging[it.num] || touches.main[it.num] : touches.main[it.num] || touches.staging[it.num]) || {};
      const open = !String(it.file).startsWith('archive/');
      const files = [...new Set((t.files || []).flatMap((p) => touchedIds(p, index, open)))];
      items.push({
        num: it.num, title: it.title, stage: STAGE_KEY[it.stage] || 'planned', by: it.by || '', status: it.status || '',
        ref: it.ref, file: it.file, files, size: t.size || '', names: t.reports || [], date: lastDate(it.status), from: [],
      });
    }
  }
  const sets = makeSets(items, kindOf);

  // Reports a plan or a build names are covered: the item card lists them, the Reported stop does not.
  const namedBy = new Map();
  for (const it of items) for (const n of it.names) namedBy.set(n, [...(namedBy.get(n) || []), it]);
  const findPage = pageFinder(parseJson(texts.words), map.nodes);
  const groups = new Map();
  for (const r of parseReports(texts.reports)) {
    const by = [...new Set([...(namedBy.get(r.id) || []), ...(namedBy.get(r.title.toLowerCase()) || [])])];
    if (by.length) { by.forEach((it) => it.from.push(r.title)); continue; }
    const page = findPage(r);
    if (!groups.has(page.name)) groups.set(page.name, { name: page.name, file: page.file, list: [] });
    groups.get(page.name).list.push(r);
  }
  const nameless = (g) => (g.name === 'No page named' ? 1 : 0);
  const ordered = [...groups.values()].sort((a, b) => nameless(a) - nameless(b) || b.list.length - a.list.length || a.name.localeCompare(b.name));
  const reports = [];
  const rgroups = ordered.map((g, gi) => {
    g.list.forEach((r) => reports.push({ ...r, group: gi }));
    const named = g.list.map((r) => `"${r.title}"${r.id ? ` (record ${r.id})` : ''}`);
    const line = g.list.length === 1 ? `Plan this Updates and ideas report: ${named[0]}`
      : g.name === 'No page named' ? `Plan these ${g.list.length} Updates and ideas reports (each on its own): ${named.join(', ')}`
        : `Plan these ${g.list.length} Updates and ideas reports together (${g.name}): ${named.join(', ')}`;
    return { name: g.name, file: index.ids.has(g.file) ? g.file : '', count: g.list.length, line };
  });

  return { map, items: items.map(({ names, ...it }) => it), sets, reports, rgroups };
}

module.exports = { buildMap };
