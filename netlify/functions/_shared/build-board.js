// The Build board (backlog items 149 and 163): turns the docs every chat already keeps (the
// backlog index, the built list, the owner to-dos, the batches) into the five columns on
// build-board.html. Pure text in, plain objects out: no network, no database, no files.
// Called by get-build-board.js (the page) and scripts/docs-index.js (the Stage words, the guess,
// and the batches it writes to docs/BATCHES.md).
// parsePulls does the same for GitHub's open pull requests (the board's "Open pull requests" card).
// build-map.js (backlog item 164) uses BIG_SHARED, CODE_FILE, sizeHours, hoursSpan, andList and
// byNumberUp for the map's sets.

// The one word each open item carries on its "**Stage:** ..." line, and the column it lands in.
const STAGES = {
  'waiting on you': 'you',      // needs the owner's yes, an answer, or something only the owner can do
  'ready to build': 'ready',    // the plan has its yes: it waits in the pile for a new chat to build its batch
  building: 'progress',         // a chat is building it on a branch
  'on staging': 'progress',     // built, on the test site, goes live at the next release
  planned: 'planned',           // planned, nothing needed from the owner yet
  'waiting on others': 'planned', // held up by an outside party (Apple, an adviser, a supplier)
  idea: 'planned',              // written down, not planned
};

// How far along each Stage is, for when main and staging disagree ("waiting on others" and "idea" are not on it).
const TRACK = ['planned', 'waiting on you', 'ready to build', 'building', 'on staging'];

// Best guess from a free-text Status line, used once when an item has no Stage line yet.
function guessStage(status) {
  const s = String(status || '').toLowerCase();
  if (/building in/.test(s)) return 'building';
  if (/ready to build/.test(s)) return 'ready to build';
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

// Rows of the table between <!-- name:start --> and <!-- name:end -->, each as a function that
// gives a cell by its column heading ('' for a column the table does not have, so an older file still reads).
function tableRows(text, name) {
  const block = (String(text || '').match(new RegExp(`<!-- ${name}:start[^>]*-->\\n([\\s\\S]*?)<!-- ${name}:end -->`)) || [])[1] || '';
  const lines = block.split('\n').filter((l) => l.startsWith('|'));
  if (lines.length < 2) return [];
  const head = cells(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(2).map((line) => {
    const row = cells(line);
    return (col) => (head.includes(col) ? row[head.indexOf(col)] || '' : '');
  });
}

// The items in docs/IDEAS_BACKLOG.md or docs/BUILT.md.
// "by" is whose chat is building the item (the item's "**By:** <first name>" line), '' when it does not say.
function parseIndex(text) {
  const items = [];
  for (const col of tableRows(text, 'index')) {
    const link = col('item').match(/^\[(.+)\]\(([^)]+)\)$/);
    if (!link) continue;
    const status = col('status');
    const stage = col('stage');
    items.push({ num: col('#'), title: link[1], file: link[2], status, by: col('by'), stage: STAGES[stage] ? stage : guessStage(status) });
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

// The items a PR builds, from a title that starts with them: "Item 164: ...", "Items 166 and 167: ..."
// or "Batch 158: items 158 and 164, ..." (/ship). A docs or merge PR that only mentions an item names none.
function pullItems(title) {
  if (!/^\s*(items?|batch)\b/i.test(title)) return [];
  const list = title.match(/\bitems? (\d+[a-z]?(?:(?:,? and |, )\d+[a-z]?)*)/i) || title.match(/^\s*batch (\d+[a-z]?)/i);
  return list ? list[1].match(/\d+[a-z]?/g) : [];
}

// GitHub's list of open pull requests as board rows: work a chat has pushed but not merged yet.
// Whose it is comes from the PR's own "Built for: <first name>" line, else the GitHub login that opened it.
// items are the backlog items it builds, sha the commit its check runs on.
function parsePulls(pulls) {
  return (Array.isArray(pulls) ? pulls : []).map((p) => ({
    num: String(p.number),
    title: String(p.title || ''),
    items: pullItems(String(p.title || '')),
    sha: (p.head && p.head.sha) || '',
    by: ((String(p.body || '').match(/^Built for: *([^\n<.]{1,40})/m) || [])[1] || (p.user && p.user.login) || '').trim(),
    draft: !!p.draft,
    text: String(p.body || '').slice(0, 6000),
  }));
}

// ---- Ready to build: batches (backlog item 163) ----
// A plan with its yes sits at Stage "ready to build". Plans that share a page, script or
// function are one batch, and one new chat builds the whole batch on one branch.
// makeBatches works them out and batchTable writes them (scripts/docs-index.js, into
// docs/BATCHES.md); parseBatches reads that file back for the board and for /new-feature.

// The files most plans name. They never join two plans into one batch, or the whole backlog
// would be one batch; a plan that names nothing else links on them.
const BIG_SHARED = ['project.html', 'supabase-client.js', 'settings.html', 'style.css'];
const LONG_HOURS = 6; // past this a batch is marked long: the build chat takes the first items and leaves the rest
const SHOWN = 6;      // a table cell names this many files or items, then "+3 more"
const MODELS = ['Haiku', 'Sonnet', 'Opus', 'Fable']; // weakest first
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const CODE_FILE = /\.(html|js|css)$/; // a page, script, function or stylesheet: the files that join plans and make dots on the map
const byNumberUp = (a, b) => parseInt(a, 10) - parseInt(b, 10) || String(a).localeCompare(String(b));
const andList = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

// The pages, scripts and functions on a plan's Touches lines that can join it to another plan.
function linkFiles(files) {
  const code = (files || []).filter((f) => CODE_FILE.test(f));
  const own = code.filter((f) => !BIG_SHARED.includes(f));
  return own.length ? own : code;
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

// A plan's "Size:" line as hours of chat build time { lo, hi }: the first figure it gives
// ("about 2 hours", "3 to 6 hours", "two to three hours"), else its size word on the scale in
// CLAUDE.md, else null.
function sizeHours(text) {
  const s = String(text || '').toLowerCase().replace(/\b[a-z]+\b/g, (w) => (NUMBER_WORDS.includes(w) && w !== 'zero' ? String(NUMBER_WORDS.indexOf(w)) : w));
  const m = s.match(/(\d+(?:\.\d+)?)(?:\s*(?:to|-|\u2013)\s*(\d+(?:\.\d+)?))?\s*h(?:ours?|rs?)?\b/);
  if (m) return { lo: Number(m[1]), hi: Number(m[2] || m[1]) };
  if (/very large/.test(s)) return { lo: 10, hi: 20 };
  if (/large/.test(s)) return { lo: 3, hi: 6 };
  if (/medium/.test(s)) return { lo: 1, hi: 2 };
  if (/small|under an hour/.test(s)) return { lo: 1, hi: 1 };
  return null;
}

// Where a plan's "Best model:" line sits in a list of words (MODELS or EFFORTS), -1 when it names
// none: the first of them it uses. Only the words before "because" count, since the reason
// often says "low risk" or "a medium build".
function asked(list, text) {
  const m = String(text || '').split(/\bbecause\b/i)[0].match(new RegExp(`\\b(${list.join('|')})\\b`, 'i'));
  return m ? list.findIndex((w) => w.toLowerCase() === m[1].toLowerCase()) : -1;
}

// The hours of several plans added up ({ lo, hi } each, from sizeHours): "about 3 h", "3 to 6 h", '' for none.
function hoursSpan(sized) {
  const sum = (key) => Math.round(sized.reduce((t, h) => t + h[key], 0) * 10) / 10;
  const lo = sum('lo');
  const hi = sum('hi');
  return { lo, hi, text: !sized.length ? '' : lo === hi ? `about ${lo} h` : `${lo} to ${hi} h` };
}

// True when a "Best model:" line names one of the four models.
const namesModel = (text) => asked(MODELS, text) >= 0;

// items: every open item as { num, stage, by, files, size, model }, where files are the names
// on its Touches lines and size and model are the text of its "Size:" and "Best model:" lines.
// Returns the batches, lowest item number first. A batch is named by its lowest item number.
function makeBatches(items) {
  const ready = items.filter((i) => i.stage === 'ready to build').map((i) => ({ ...i, links: linkFiles(i.files) }));
  // Plans that share a file are one batch, and so are plans joined through another (A with B, B with C).
  const root = new Map(ready.map((i) => [i.num, i.num]));
  const find = (n) => (root.get(n) === n ? n : find(root.get(n)));
  ready.forEach((a, x) => ready.slice(x + 1).forEach((b) => {
    if (a.links.some((f) => b.links.includes(f))) root.set(find(b.num), find(a.num));
  }));
  const groups = new Map();
  for (const i of ready) groups.set(find(i.num), [...(groups.get(find(i.num)) || []), i]);

  return [...groups.values()].map((members) => {
    members.sort((a, b) => byNumberUp(a.num, b.num));
    const links = [...new Set(members.flatMap((i) => i.links))];
    const touching = (other) => linkFiles(other.files).find((f) => links.includes(f));
    const sizes = members.map((i) => sizeHours(i.size));
    const sized = sizes.filter(Boolean);
    const { hi, text: span } = hoursSpan(sized);
    const notSized = sizes.length - sized.length;
    const best = (list) => list[Math.max(-1, ...members.map((i) => asked(list, i.model)))] || ''; // the strongest any plan asks for
    return {
      id: members[0].num,
      items: members.map((i) => i.num),
      shared: links.filter((f) => members.filter((i) => i.links.includes(f)).length > 1).sort(),
      hours: [span, notSized ? `${notSized} not sized` : '', hi > LONG_HOURS ? 'long' : ''].filter(Boolean).join(', '),
      model: [best(MODELS), best(EFFORTS)].filter(Boolean).join(' '),
      // Someone is building on one of these files right now: wait for them, or build it in their chat.
      hold: items.filter((o) => o.stage === 'building' && touching(o)).map((o) => ({ num: o.num, by: o.by || '', file: touching(o) })).sort((a, b) => byNumberUp(a.num, b.num)),
      // A plan still waiting on its yes that names one of these files: say yes to it first and it builds in the same chat.
      join: items.filter((o) => o.stage === 'waiting on you' && touching(o)).map((o) => o.num).sort(byNumberUp),
    };
  }).sort((a, b) => byNumberUp(a.id, b.id));
}

// The batches as the text between the markers in docs/BATCHES.md.
function batchTable(batches) {
  const count = batches.reduce((t, b) => t + b.items.length, 0);
  const tick = (f) => `\`${f}\``;
  const some = (list) => list.slice(0, SHOWN).join(', ') + (list.length > SHOWN ? ` +${list.length - SHOWN} more` : '');
  const rows = batches.map((b) => `| ${[
    b.id,
    b.items.join(', '),
    some(b.shared.map(tick)),
    b.hours,
    b.model,
    b.hold.map((h) => `${h.num}${h.by ? ` (${h.by})` : ''} on ${tick(h.file)}`).join('; '),
    some(b.join),
  ].join(' | ')} |`);
  const head = !batches.length ? 'Nothing is ready to build.'
    : `${count} ${count === 1 ? 'plan' : 'plans'} ready to build, in ${batches.length} ${batches.length === 1 ? 'batch' : 'batches'}.`;
  return [head, '', '| Batch | Items | Shared files | Hours | Model | Hold | Could join |', '|---|---|---|---|---|---|---|', ...rows].join('\n');
}

// docs/BATCHES.md back for the board: the items as a list, Hold as { num, by, file } (the cell
// batchTable writes as "123 (Jasper) on `x.html`; ..."), Could join as item numbers.
function parseBatches(text) {
  return tableRows(text, 'batches').map((col) => ({
    id: col('batch'),
    items: col('items').split(',').map((x) => x.trim()).filter(Boolean),
    hours: col('hours'),
    model: col('model'),
    hold: col('hold').split(';').map((h) => h.replace(/`/g, '').trim().match(/^(\d+[a-z]?)(?: \(([^)]*)\))?(?: on (.+))?$/)).filter(Boolean)
      .map((m) => ({ num: m[1], by: m[2] || '', file: m[3] || '' })),
    join: col('could join').replace(/\+\d+ more/, '').split(',').map((x) => x.trim()).filter((x) => /^\d+[a-z]?$/.test(x)),
  })).filter((b) => b.id && b.items.length);
}

// The line a person pastes into a new chat to build a batch.
const buildLine = (b) => (b.items.length === 1 ? `Build item ${b.items[0]}` : `Build batch ${b.id} (items ${andList(b.items)})`);

// The Ready to build column: each batch docs/BATCHES.md lists, keeping only items that are
// still ready, then any ready item the file does not list yet as a batch of its own.
// stillBuilding: the numbers of the items being built right now. docs/BATCHES.md is main's
// view, where an item stays "building" until the release; the board also reads staging, so a
// Hold on an item that has reached the test site is dropped here (new work starts from staging).
function readyBatches(readyItems, parsed, stillBuilding) {
  const left = new Set(readyItems.map((i) => i.num));
  const out = [];
  for (const b of parsed) {
    const items = b.items.filter((n) => left.has(n));
    if (!items.length) continue;
    items.forEach((n) => left.delete(n));
    out.push({ ...b, id: items[0], items, hold: b.hold.filter((h) => stillBuilding.has(h.num)) });
  }
  for (const num of [...left].sort(byNumberUp)) out.push({ id: num, items: [num], hours: '', model: '', hold: [], join: [] });
  return out.map((b) => ({ ...b, line: buildLine(b) }));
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

// texts: { mainIndex, stagingIndex, mainBuilt, stagingBuilt, todos, batches }, each the file's text ('' when missing).
// main is the live site and staging the next release, so:
//   live        = built on main
//   on staging  = built on staging but not yet on main, or an open item whose Stage says so
//   the rest    = open items by their Stage, staging's copy once a build has reached it and it is further along
//   batches     = the Ready to build column grouped as docs/BATCHES.md on main has it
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
    // Staging's copy wins once a build has reached it and is further along (main keeps a claimed
    // item at "building" until the release, while staging's copy already says "on staging").
    const moved = onStaging && STAGES[onStaging.stage] === 'progress' && TRACK.indexOf(onStaging.stage) > TRACK.indexOf(item.stage);
    open.push(moved ? { ...onStaging, ref: 'staging' } : { ...item, ref: 'main' });
  }
  // Items a feature branch added straight onto staging.
  for (const item of stagingOpen) if (!mainNums.has(item.num) && !liveNums.has(item.num)) open.push({ ...item, ref: 'staging' });

  const columns = { you: [], ready: [], progress: [], planned: [], live: [] };
  for (const item of open) columns[STAGES[item.stage]].push(item);
  for (const item of stagingBuilt) columns.progress.push({ ...item, file: `archive/backlog/${item.file.split('/').pop()}`, stage: 'on staging', ref: 'staging' });
  for (const item of mainBuilt) columns.live.push({ ...item, file: `archive/backlog/${item.file.split('/').pop()}`, stage: 'live', ref: 'main' });
  columns.you.sort(byNumberDown);
  columns.ready.sort((a, b) => byNumberUp(a.num, b.num));
  columns.planned.sort(byNumberDown);
  const progressOrder = (i) => (i.stage === 'on staging' ? 0 : 1);
  columns.progress.sort((a, b) => progressOrder(a) - progressOrder(b) || byNumberDown(a, b));
  columns.live.sort((a, b) => lastDate(b.status) - lastDate(a.status) || byNumberDown(a, b));
  const stillBuilding = new Set(columns.progress.filter((i) => i.stage === 'building').map((i) => i.num));
  return { columns, batches: readyBatches(columns.ready, parseBatches(texts.batches), stillBuilding), todos: parseTodos(texts.todos) };
}

module.exports = { STAGES, guessStage, buildBoard, parsePulls, BIG_SHARED, CODE_FILE, makeBatches, batchTable, sizeHours, hoursSpan, namesModel, andList, byNumberUp };
