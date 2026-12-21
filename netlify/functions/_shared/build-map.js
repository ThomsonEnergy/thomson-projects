// The Build board's map (backlog item 164): every item on one track by where it is at, joined to
// the pages, scripts, functions and tables it touches, plus the automatic groups:
//   sets     plans waiting on the owner's yes that are best built together (they share a page)
//   rgroups  Updates and ideas reports with no plan yet, grouped by the page their words name
// Pure: the board (build-board.js buildBoard), docs/MAP.json, docs/TOUCHES.json (main and
// staging), BUGS_AND_UPDATES.md and docs/PAGE_WORDS.json in, plain objects out. No network.
// Called by get-build-board.js.

const { BIG_SHARED, CODE_FILE, sizeHours, hoursSpan, andList, byNumberUp } = require('./build-board');

// The board's stage words as the map's stop keys.
const STAGE_KEY = { 'waiting on you': 'you', 'ready to build': 'ready', building: 'building', 'on staging': 'staging', planned: 'planned', 'waiting on others': 'others', idea: 'idea', live: 'live' };
const RANK = { page: 3, script: 2, fn: 1, shared: 1, style: 0, new: 0 }; // which shared file names a set
const APP_FOLDER = /^(public|netlify|js|css|_shared)\//; // a Touches path with a folder outside these is not the app (scripts/, src/, agents/)

// A JSON doc as an object, {} when missing or broken (the board still shows the rest).
function parseJson(text) {
  try { return JSON.parse(text) || {}; } catch (err) { return {}; }
}

// One path from a Touches line to the map's node ids, by the repo path MAP.json gives each node:
// "js/feed.js" is public/js/feed.js, "_shared/x.js" the shared code, a bare "x.js" every file of
// that name. A file the map does not have yet is "new:<name>" on a plan, nothing on a built item.
function touchedIds(token, byName, open) {
  const t = String(token).replace(/^\.?\//, '');
  if (!CODE_FILE.test(t) || (t.includes('/') && !APP_FOLDER.test(t))) return [];
  const base = t.split('/').pop();
  const found = (byName.get(base) || []).filter((n) => n[4] === t || n[4].endsWith(`/${t}`)).map((n) => n[0]);
  return found.length ? found : open ? [`new:${base}`] : [];
}

// BUGS_AND_UPDATES.md: the reports still open or in progress. Split only on the three section
// headings and the "### Bug: " / "### Update idea: " lines sync-bugs-to-repo.js writes, since a
// description is free text a person typed and may hold headings of its own.
function parseReports(text) {
  const blocks = [];
  let open = false;
  for (const line of String(text || '').replace(/\r\n/g, '\n').split('\n')) {
    const section = line.match(/^## (Open|In Progress|Resolved)\s*$/);
    if (section) { open = section[1] !== 'Resolved'; continue; }
    if (/^### (Bug|Update idea): /.test(line)) { blocks.push(open ? [line.slice(4)] : null); continue; }
    const last = blocks[blocks.length - 1];
    if (last) last.push(line);
  }
  return blocks.filter(Boolean).map((lines) => {
    const block = lines.join('\n');
    const field = (name) => ((block.match(new RegExp(`^- \\*\\*${name}:\\*\\* *(.*)$`, 'm')) || [])[1] || '').trim();
    const body = (block.match(/\n- \*\*(?:What's happening|What they want):\*\* *([\s\S]*?)(?=\n- \*\*|$)/) || [])[1] || '';
    return {
      id: field('Record id').slice(0, 8).toLowerCase(),
      kind: /^bug:/i.test(lines[0]) ? 'bug' : 'idea',
      title: lines[0].replace(/^(bug|update idea):\s*/i, '').trim(),
      page: field('Page/feature'),
      when: (field('Reported').match(/^\d{1,2} \w+ \d{4}/) || [''])[0],
      text: body.trim().slice(0, 900),
    };
  });
}

// The page a report is about: a docs/PAGE_WORDS.json rule, else a page whose title its words use
// (not the pages its "skip" list names, whose titles are too general: "Job", "Welcome").
// The Page/feature line is tried before the title, since it says it more plainly.
function pageFinder(words, nodes) {
  const rules = (Array.isArray(words.rules) ? words.rules : []).map((r) => {
    try { return { re: new RegExp(r.words, 'i'), name: String(r.group), file: String(r.file || '') }; } catch (err) { return null; }
  }).filter(Boolean);
  const skip = Array.isArray(words.skip) ? words.skip : [];
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pages = nodes.filter((n) => n[1] === 'page' && !skip.includes(n[0]) && String(n[3] || '').length >= 4)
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
function makeSets(items, kindOf, big) {
  const own = (it) => it.files.filter((f) => !big.has(f));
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
    const nums = members.map((i) => i.num);
    sets.push({ file: best[0], items: nums, hours: sizes.length === members.length ? hoursSpan(sizes).text : '', line: `Yes to items ${andList(nums)}` });
    pool = pool.filter((i) => !members.includes(i));
  }
  return sets;
}

// texts: { map, touchesMain, touchesStaging, reports, words }, each the file's text ('' when missing).
// board: what buildBoard returned. Returns { map, big, items, sets, reports, rgroups }.
function buildMap(board, texts) {
  const raw = parseJson(texts.map);
  const nodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  const kinds = new Map(nodes.map((n) => [n[0], n[1]]));
  const byName = new Map();
  for (const n of nodes) if (n[4]) { const base = n[4].split('/').pop(); byName.set(base, [...(byName.get(base) || []), n]); }
  const big = nodes.filter((n) => n[4] && BIG_SHARED.includes(n[4].split('/').pop())).map((n) => n[0]);
  const touches = { main: parseJson(texts.touchesMain), staging: parseJson(texts.touchesStaging) };
  const kindOf = (id) => (id.startsWith('new:') ? 'new' : kinds.get(id) || '');

  // Every item in the board's order (each column already sorted), with the dots it touches.
  const items = [];
  for (const col of Object.values(board.columns)) {
    for (const it of col) {
      const t = (it.ref === 'staging' ? touches.staging[it.num] || touches.main[it.num] : touches.main[it.num] || touches.staging[it.num]) || {};
      const open = !String(it.file).startsWith('archive/');
      const files = [...new Set((t.files || []).flatMap((p) => touchedIds(p, byName, open)))];
      items.push({
        num: it.num, title: it.title, stage: STAGE_KEY[it.stage] || 'planned', by: it.by || '', status: it.status || '',
        ref: it.ref, file: it.file, files, from: [], size: t.size || '', names: t.reports || [],
      });
    }
  }
  const sets = makeSets(items, kindOf, new Set(big));

  // Reports a plan or a build names are covered: the item card lists them, the Reported stop does not.
  const namedBy = new Map();
  for (const it of items) for (const n of it.names) namedBy.set(n, [...(namedBy.get(n) || []), it]);
  const findPage = pageFinder(parseJson(texts.words), nodes);
  const groups = new Map();
  for (const r of parseReports(texts.reports)) {
    const by = new Set([...(namedBy.get(r.id) || []), ...(namedBy.get(r.title.toLowerCase()) || [])]);
    if (by.size) { by.forEach((it) => it.from.push(r.title)); continue; }
    const page = findPage(r);
    if (!groups.has(page.name)) groups.set(page.name, { name: page.name, file: page.file, list: [] });
    groups.get(page.name).list.push(r);
  }
  const nameless = (g) => (g.name === 'No page named' ? 1 : 0);
  const ordered = [...groups.values()].sort((a, b) => nameless(a) - nameless(b) || b.list.length - a.list.length || a.name.localeCompare(b.name));
  const reports = [];
  // A report with no page is planned on its own, so it carries its own line (apart) and its group none.
  const named = (r) => `"${r.title}"${r.id ? ` (record ${r.id})` : ''}`;
  const one = (r) => `Plan this Updates and ideas report: ${named(r)}`;
  const rgroups = ordered.map((g, gi) => {
    const apart = !!nameless(g);
    g.list.forEach((r) => reports.push({ ...r, group: gi, ...(apart && { line: one(r) }) }));
    const line = apart ? '' : g.list.length === 1 ? one(g.list[0]) : `Plan these ${g.list.length} Updates and ideas reports together (${g.name}): ${g.list.map(named).join(', ')}`;
    return { name: g.name, file: g.file, line };
  });

  return {
    map: { nodes: nodes.map((n) => n.slice(0, 4)), links: Array.isArray(raw.links) ? raw.links : [] }, // the page needs no repo paths
    big,
    items: items.map(({ names, size, ...it }) => it),
    sets, reports, rgroups,
  };
}

module.exports = { buildMap };
