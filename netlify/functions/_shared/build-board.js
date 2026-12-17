// The Build board (backlog item 149): turns the docs every chat already keeps (the backlog
// index, the built list, the owner to-dos) into the four columns on build-board.html.
// Pure text in, plain objects out: no network, no database, no files.
// Called by get-build-board.js (the page) and scripts/docs-index.js (the Stage words and the guess).
// parsePulls does the same for GitHub's open pull requests (the board's "Open pull requests" card).

// The one word each open item carries on its "**Stage:** ..." line, and the column it lands in.
const STAGES = {
  'waiting on you': 'you',      // needs the owner's yes, an answer, or something only the owner can do
  building: 'progress',         // a chat is building it on a branch
  'on staging': 'progress',     // built, on the test site, goes live at the next release
  planned: 'planned',           // planned, nothing needed from the owner yet
  'waiting on others': 'planned', // held up by an outside party (Apple, an adviser, a supplier)
  idea: 'planned',              // written down, not planned
};

// Best guess from a free-text Status line, used once when an item has no Stage line yet.
function guessStage(status) {
  const s = String(status || '').toLowerCase();
  if (/building in/.test(s)) return 'building';
  if (/on `?staging/.test(s)) return 'on staging';
  if (/waiting on (the )?(owner|yes)|owner's (yes|pick|answers?)|needs (the owner|a yes)/.test(s)) return 'waiting on you';
  if (/waiting on|waiting for|needs |cannot start until/.test(s)) return 'waiting on others';
  if (/^idea|parked|backlogged/.test(s)) return 'idea';
  return 'planned';
}

// One markdown table row into its cells ("\|" is a pipe inside a cell).
function cells(line) {
  return line.replace(/^\|/, '').replace(/\|\s*$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

// Rows of the table between <!-- index:start --> and <!-- index:end --> in docs/IDEAS_BACKLOG.md
// or docs/BUILT.md, keyed by the table's own header so an older index without a Stage or By column still reads.
// "by" is whose chat is building the item (the item's "**By:** <first name>" line), '' when it does not say.
function parseIndex(text) {
  const block = (String(text || '').match(/<!-- index:start[^>]*-->\n([\s\S]*?)<!-- index:end -->/) || [])[1] || '';
  const lines = block.split('\n').filter((l) => l.startsWith('|'));
  if (lines.length < 2) return [];
  const head = cells(lines[0]).map((h) => h.toLowerCase());
  const col = (row, name) => (head.includes(name) ? row[head.indexOf(name)] || '' : '');
  const items = [];
  for (const line of lines.slice(2)) {
    const row = cells(line);
    const link = col(row, 'item').match(/^\[(.+)\]\(([^)]+)\)$/);
    if (!link) continue;
    const status = col(row, 'status');
    const stage = col(row, 'stage');
    items.push({ num: col(row, '#'), title: link[1], file: link[2], status, by: col(row, 'by'), stage: STAGES[stage] ? stage : guessStage(status) });
  }
  return items;
}

// docs/OWNER_TODOS.md: every top-level "- " line that is not struck out, under its "## " heading.
function parseTodos(text) {
  const todos = [];
  let group = '';
  for (const line of String(text || '').split('\n')) {
    if (line.startsWith('## ')) { group = line.slice(3).trim(); continue; }
    if (!line.startsWith('- ') || line.startsWith('- ~~')) continue;
    const body = line.slice(2).trim();
    const split = body.match(/^\*\*(.+?)\*\*\s*(.*)$/) || body.match(/^([^:]{1,80}): (.*)$/) || [null, body, ''];
    todos.push({ group, title: split[1].replace(/[.:]$/, ''), text: split[2] });
  }
  return todos;
}

// GitHub's list of open pull requests as board rows: work a chat has pushed but not merged yet.
// Whose it is comes from the PR's own "Built for: <first name>" line, else the GitHub login that opened it.
function parsePulls(pulls) {
  return (Array.isArray(pulls) ? pulls : []).map((p) => ({
    num: String(p.number),
    title: String(p.title || ''),
    by: ((String(p.body || '').match(/^Built for: *([^\n<.]{1,40})/m) || [])[1] || (p.user && p.user.login) || '').trim(),
    into: (p.base && p.base.ref) || '',
    draft: !!p.draft,
    text: String(p.body || '').slice(0, 6000),
  }));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// The last "16 Dec 2026" in a status as 20261216 (0 when it names no date), to sort Live newest first.
function lastDate(status) {
  let best = 0;
  for (const m of String(status || '').matchAll(/(\d{1,2}) ([A-Z][a-z]{2})[a-z]* (\d{4})/g)) {
    const month = MONTHS.indexOf(m[2].toLowerCase());
    if (month >= 0) best = Math.max(best, Number(m[3]) * 10000 + (month + 1) * 100 + Number(m[1]));
  }
  return best;
}

const byNumberDown = (a, b) => parseInt(b.num, 10) - parseInt(a.num, 10);

// texts: { mainIndex, stagingIndex, mainBuilt, stagingBuilt, todos }, each the file's text ('' when missing).
// main is the live site and staging the next release, so:
//   live        = built on main
//   on staging  = built on staging but not yet on main, or an open item whose Stage says so
//   the rest    = open items by their Stage, staging's copy when it has one (it is the newer build state)
function buildBoard(texts) {
  const mainBuilt = parseIndex(texts.mainBuilt);
  const liveNums = new Set(mainBuilt.map((i) => i.num));
  const stagingBuilt = parseIndex(texts.stagingBuilt).filter((i) => !liveNums.has(i.num));
  const stagedNums = new Set(stagingBuilt.map((i) => i.num));
  const mainOpen = parseIndex(texts.mainIndex);
  const stagingOpen = parseIndex(texts.stagingIndex);
  const stagingByNum = new Map(stagingOpen.map((i) => [i.num, i]));
  const mainNums = new Set(mainOpen.map((i) => i.num));

  const open = [];
  for (const item of mainOpen) {
    if (stagedNums.has(item.num)) continue;
    const onStaging = stagingByNum.get(item.num);
    const moved = onStaging && STAGES[onStaging.stage] === 'progress' && STAGES[item.stage] !== 'progress';
    open.push(moved ? { ...onStaging, ref: 'staging' } : { ...item, ref: 'main' });
  }
  // Items a feature branch added straight onto staging.
  for (const item of stagingOpen) if (!mainNums.has(item.num) && !liveNums.has(item.num)) open.push({ ...item, ref: 'staging' });

  const columns = { you: [], progress: [], planned: [], live: [] };
  for (const item of open) columns[STAGES[item.stage]].push(item);
  for (const item of stagingBuilt) columns.progress.push({ ...item, file: `archive/backlog/${item.file.split('/').pop()}`, stage: 'on staging', ref: 'staging' });
  for (const item of mainBuilt) columns.live.push({ ...item, file: `archive/backlog/${item.file.split('/').pop()}`, stage: 'live', ref: 'main' });
  columns.you.sort(byNumberDown);
  columns.planned.sort(byNumberDown);
  const progressOrder = (i) => (i.stage === 'on staging' ? 0 : 1);
  columns.progress.sort((a, b) => progressOrder(a) - progressOrder(b) || byNumberDown(a, b));
  columns.live.sort((a, b) => lastDate(b.status) - lastDate(a.status) || byNumberDown(a, b));
  return { columns, todos: parseTodos(texts.todos) };
}

module.exports = { STAGES, guessStage, buildBoard, parsePulls };
