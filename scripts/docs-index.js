// Keeps the read-every-time docs short, run by npm run check (and on its own:
// node scripts/docs-index.js). With --write (npm run docs) it fixes what it can.
//
//   1. docs/IDEAS_BACKLOG.md is an index written from docs/backlog/<number>-<name>.md,
//      one file per open item. Each item file starts "# <number>. <title>" and has a
//      "**Status:** ..." line; the Touches column is read from the item's own
//      "Touches:" lines. Check fails when the index is out of date, a title or status
//      is too long, or two open items share a number.
//      Each open item also has a "**Stage:** <word>" line, one of the fixed words in
//      netlify/functions/_shared/build-board.js, which the Build board page groups by.
//      --write adds a missing one (guessed from the Status line); check fails on a
//      missing or unknown word. docs/BUILT.md is the same kind of index for the built
//      items in docs/archive/backlog/, for the board's Live column.
//      An item that is "building" or "on staging" also names whose chat is building it,
//      "**By:** <first name>" under the Stage line (CLAUDE.md, "Two people build"); check
//      fails without it, and the board shows the name on the card.
//      An item at Stage "ready to build" (the plan has its yes) must be a whole plan: a
//      file on a Touches line, a Done means list, and Kind, Size and Best model lines.
//      docs/BATCHES.md is written from those items: the ones that share a page, script or
//      function are one batch, built by one chat (backlog item 163; the rules for what
//      joins a batch are in build-board.js).
//      docs/TOUCHES.json holds every item's full Touches list as written (folders kept, so
//      the Build board's map can tell _shared/x.js from js/x.js), its Size line, and the
//      Updates and ideas reports it names (a "record 1a2b3c4d" id, or a title quoted on its
//      Status line), so the board knows which reports already have a plan or a build (item 164).
//   2. docs/PROJECT_SPEC.md is an index written from docs/spec/*.md the same way.
//   3. docs/DECISIONS.md holds one short line per decision. Check fails on a line over
//      LINE_MAX characters or a file over DECISIONS_MAX bytes; --write moves the oldest
//      days into docs/archive/DECISIONS_<yyyy-mm>.md until it is back under DECISIONS_KEEP.
//      A log or archive with a heading it cannot read as a day is reported and never
//      rewritten, so nothing under it can be lost.
//      New lines are written at the top as "- 17 Dec 2026: ..."; --write files them under
//      their day heading first, so they roll with the rest.
//      Check fails a top line with no day. A line repeated within a day is kept once, so
//      a merge clash in the log or an archive is settled by keeping both sides.
//
// Why: these three files are read at the start of most chats (CLAUDE.md, "Docs"). On
// 3 Dec 2026 they had grown to 800 KB between them. Reads and writes docs/ only.
const fs = require('fs');
const path = require('path');

const { STAGES, guessStage, BIG_SHARED, makeBatches, batchTable, sizeHours, namesModel } = require('../netlify/functions/_shared/build-board');

const root = path.join(__dirname, '..');
const docs = path.join(root, 'docs');
const write = require.main === module && process.argv.includes('--write');

const INDEX_MAX = 20 * 1024;      // each index file
const DECISIONS_MAX = 20 * 1024;  // docs/DECISIONS.md
const DECISIONS_KEEP = 14 * 1024; // what --write rolls it back to
const LINE_MAX = 300;             // one decision line
const TITLE_MAX = 80;
const STATUS_MAX = 160;
const TOUCHES_FILE = path.join(docs, 'TOUCHES.json');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const problems = [];
const problem = (file, msg) => problems.push(`${file}: ${msg}`);
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); // the laptop checks files out with Windows line ends
const list = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : []);

// Writes a file that changed (npm run docs), or reports it as out of date (npm run check).
function writeIfChanged(file, next) {
  if (fs.existsSync(file) && read(file) === next) return;
  if (write) fs.writeFileSync(file, next);
  else problem(path.relative(root, file), 'out of date: run npm run docs and commit the result');
}

// Replaces the text between <!-- name:start --> and <!-- name:end --> in a file.
function fillMarkers(file, name, body, max = INDEX_MAX) {
  const rel = path.relative(root, file);
  const text = read(file);
  const re = new RegExp(`(<!-- ${name}:start[^>]*-->\\n)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!re.test(text)) { problem(rel, `the <!-- ${name}:start --> and <!-- ${name}:end --> markers are missing`); return; }
  const next = text.replace(re, (m, a, b) => `${a}${body}\n${b}`);
  writeIfChanged(file, next);
  const size = Buffer.byteLength(next);
  if (size > max) problem(rel, `${Math.round(size / 1024)} KB, over the ${max / 1024} KB limit: shorten the titles and statuses, or move finished items to the archive`);
}

// ---- 1. Backlog ----
// The lines every plan ends with (CLAUDE.md, "Every plan ends with the same footer"). Some plans
// write them as one paragraph, so each one stops where the next begins.
const FOOTER = ['Touches', 'Overlaps', 'Kind', 'Size', 'Test on staging', 'Simpler', 'Best model', 'Done means'];
const NEXT_FOOTER = new RegExp(`\\s\\**(?:${FOOTER.join('|')})\\b[^:\`\\n]{0,40}:`);
const untilNextFooter = (s) => s.split(NEXT_FOOTER)[0];

// Every file named on an item's Touches lines, as written ("netlify/functions/_shared/x.js",
// "js/y.js", "z.html"), in the order they appear.
function touchedPaths(text) {
  const paths = [];
  for (const line of text.split('\n')) {
    const at = line.search(/(?<!`)Touches\b[^:`]{0,40}:/); // a `Touches:` quoted in backticks is prose about the line, not the line
    if (at < 0) continue;
    for (const m of untilNextFooter(line.slice(at)).matchAll(/`([^`\s*]+\.(?:html|js|css|sql|json|toml|yml|sh|md))`/g)) {
      if (!paths.includes(m[1])) paths.push(m[1]);
    }
  }
  return paths;
}

// The same files by name only, the big shared ones first (the index cell and the batches).
function touchedFiles(paths) {
  const names = [...new Set(paths.map((p) => p.split('/').pop()))];
  return [...BIG_SHARED.filter((n) => names.includes(n)), ...names.filter((n) => !BIG_SHARED.includes(n))];
}

// The Updates and ideas reports a plan names: "record 1a2b3c4d" anywhere (the first 8 characters
// of the report's id, CLAUDE.md asks every plan written from a report to say it), or a list
// ("records 84b73783, df7f115b and b02c3e40"), and any phrase quoted on its Status line ("from
// Cooper's idea "photo zoom""), lower case, which the Build board matches against report titles.
// Quotes elsewhere in a plan are mostly screen words, not reports.
function namedReports(text, status) {
  const lists = [...text.matchAll(/records?(?: ids?)?[\s:*]*([0-9a-f]{8}(?:[\s,*]+(?:and[\s*]+)?[0-9a-f]{8}\b)*)/gi)];
  const ids = lists.flatMap((m) => m[1].match(/[0-9a-f]{8}/gi)).map((id) => id.toLowerCase());
  const quoted = [...String(status || '').matchAll(/["\u201c]([^"\u201c\u201d\n]{4,60})["\u201d]/g)].map((m) => m[1].trim().toLowerCase());
  return [...new Set([...ids, ...quoted])];
}

// The index's Touches cell: the first 4, the item file lists them all.
function touchesCell(files) {
  if (!files.length) return 'not listed';
  const shown = files.slice(0, 4).map((n) => `\`${n}\``).join(', ');
  return files.length > 4 ? `${shown} +${files.length - 4} more` : shown;
}

// What a plan's footer line says: footerLine(text, 'Size') reads "Size: about 2 hours, one PR",
// "- Size: ..." and "**Size:** ..." alike, at the start of a line or inside a one-paragraph
// footer. '' when the plan has none (a `Size:` quoted in backticks is prose about the line).
const footerLine = (text, name) => untilNextFooter((text.match(new RegExp(`(?:^|[^\`\\w])${name}\\**:\\**[ \\t]*(.+)$`, 'm')) || [])[1] || '').trim();

function backlogItems(dir, strict) {
  const items = [];
  for (const f of list(dir)) {
    const rel = path.relative(root, path.join(dir, f));
    const name = f.match(/^(\d{3})([a-z]?)-[a-z0-9-]+\.md$/);
    if (!name) { problem(rel, 'name it <three digit number>-<short-name>.md, for example 074-client-portal.md'); continue; }
    let text = read(path.join(dir, f));
    const head = text.match(/^# (\d+[a-z]?)\. (.+)(\n|$)/);
    const num = `${parseInt(name[1], 10)}${name[2]}`;
    if (!head || head[1] !== num) { problem(rel, `the first line must be "# ${num}. <title>"`); continue; }
    const status = (text.match(/^\*\*Status:\*\* (.+)$/m) || [])[1];
    if (strict) {
      if (head[2].length > TITLE_MAX) problem(rel, `title is ${head[2].length} characters, ${TITLE_MAX} at most`);
      if (!status) problem(rel, 'needs a "**Status:** ..." line under the title');
      else if (status.length > STATUS_MAX) problem(rel, `Status line is ${status.length} characters, ${STATUS_MAX} at most (the detail goes in the body)`);
    }
    let stage = (text.match(/^\*\*Stage:\*\* (.+)$/m) || [])[1];
    if (strict && status && !stage) {
      stage = guessStage(status);
      if (write) {
        // A blank line between the two, so a chat changing the Status and one changing the Stage never clash.
        text = text.replace(/^(\*\*Status:\*\* .+)$/m, `$1\n\n**Stage:** ${stage}`);
        fs.writeFileSync(path.join(dir, f), text);
      } else problem(rel, `needs a "**Stage:** ..." line: run npm run docs (it adds "${stage}" from the Status line), then check the word`);
    } else if (strict && stage && !STAGES[stage]) problem(rel, `Stage "${stage}" is not one of: ${Object.keys(STAGES).join(', ')}`);
    const by = ((text.match(/^\*\*By:\*\* (.+)$/m) || [])[1] || '').trim();
    if (strict && !by && (stage === 'building' || stage === 'on staging')) problem(rel, `needs a "**By:** <first name>" line under the Stage line: whose chat is building it (CLAUDE.md, "Two people build")`);
    const paths = touchedPaths(text);
    const files = strict ? touchedFiles(paths) : [];
    const size = footerLine(text, 'Size');
    const model = footerLine(text, 'Best model');
    if (strict && stage === 'ready to build') {
      // A ready plan is built by a new chat that has only this file, so the file must be the whole plan.
      const kind = footerLine(text, 'Kind');
      const missing = [
        !files.length && 'a file on a "Touches:" line',
        !/^[^A-Za-z\n`]*Done means/m.test(text) && 'a "Done means" list',
        !kind && 'a "Kind:" line',
        !sizeHours(size) && 'a "Size:" line in hours ("Size: about 2 hours, one PR")',
        !namesModel(model) && 'a "Best model:" line that names Fable, Opus, Sonnet or Haiku',
      ].filter(Boolean);
      if (/^\W*bug fix/i.test(kind)) problem(rel, 'is "ready to build" but its Kind is a bug fix: a bug fix skips the pile, the chat that got the yes builds it straight into main');
      if (missing.length) problem(rel, `is "ready to build" but the plan is missing ${missing.join(', ')}: a new chat builds it from this file alone, so finish the plan or move the Stage back to "waiting on you"`);
    }
    items.push({ f, num, n: parseInt(num, 10), title: head[2], status: status || '', stage: stage || '', by, files, paths, size, model, names: namedReports(text, status) });
  }
  return items;
}

const open = backlogItems(path.join(docs, 'backlog'), true);
const built = backlogItems(path.join(docs, 'archive', 'backlog'), false);
{
  const byNum = new Map();
  for (const it of open) byNum.set(it.num, [...(byNum.get(it.num) || []), it.f]);
  for (const [num, files] of byNum) if (files.length > 1) problem('docs/backlog', `two open items are numbered ${num} (${files.join(', ')}): give the newer one the next free number`);
  for (const it of open) {
    const twin = built.find((b) => b.num === it.num);
    if (twin) problem(`docs/backlog/${it.f}`, `number ${it.num} is already a built item (docs/archive/backlog/${twin.f}): take the next free number, or if this is that item shipping, move the file instead of copying it`);
  }
  const next = Math.max(0, ...open.map((i) => i.n), ...built.map((i) => i.n)) + 1;
  const cell = (s) => s.replace(/\|/g, '\\|');
  const rows = open.sort((a, b) => a.n - b.n || a.num.localeCompare(b.num))
    .map((i) => `| ${i.num} | [${cell(i.title)}](backlog/${i.f}) | ${i.stage} | ${cell(i.by)} | ${cell(i.status)} | ${touchesCell(i.files)} |`);
  const body = [`${open.length} open items. Next free item number: **${next}**.`, '', '| # | Item | Stage | By | Status | Touches |', '|---|------|-------|----|--------|---------|', ...rows].join('\n');
  fillMarkers(path.join(docs, 'IDEAS_BACKLOG.md'), 'index', body);
  fillMarkers(path.join(docs, 'BATCHES.md'), 'batches', batchTable(makeBatches(open)));
  const short = (s) => (s.length > STATUS_MAX ? `${s.slice(0, STATUS_MAX - 3)}...` : s);
  const builtRows = built.sort((a, b) => b.n - a.n || b.num.localeCompare(a.num))
    .map((i) => `| ${i.num} | [${cell(i.title)}](archive/backlog/${i.f}) | ${cell(i.by)} | ${cell(short(i.status))} |`);
  fillMarkers(path.join(docs, 'BUILT.md'), 'index', [`${built.length} built items, newest number first.`, '', '| # | Item | By | Status |', '|---|------|----|--------|', ...builtRows].join('\n'), Infinity);

  // docs/TOUCHES.json for the Build board's map: one item a line, so two branches seldom clash
  // (on a clash take either side and run npm run docs).
  const entry = (i) => `${JSON.stringify(i.num)}: ${JSON.stringify({ files: i.paths, ...(i.size && { size: i.size }), ...(i.names.length && { reports: i.names }) })}`;
  const all = [...open, ...built].sort((a, b) => a.n - b.n || a.num.localeCompare(b.num));
  writeIfChanged(TOUCHES_FILE, `{\n${all.map(entry).join(',\n')}\n}\n`);
}

// ---- 2. Spec ----
{
  const dir = path.join(docs, 'spec');
  const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  const entries = [];
  for (const f of list(dir)) {
    const head = read(path.join(dir, f)).match(/^# (.+)\n/);
    if (!head) { problem(`docs/spec/${f}`, 'the first line must be "# <title>"'); continue; }
    entries.push({ f, title: head[1] });
  }
  const line = (e) => `- [${e.title}](spec/${e.f})`;
  const group = (test) => entries.filter((e) => test(e.f)).sort((a, b) => natural(a.f, b.f)).map(line);
  const isA = (f) => /^A\d/.test(f);
  const isPart = (f) => f.startsWith('part-');
  const body = [
    '### Start here', '', ...group((f) => f === 'overview.md'), '',
    '### Part A: built and live', '', ...group(isA), '',
    '### Parts 0 and B to M: priorities and what is still missing', '', ...group(isPart), '',
    '### Other', '', ...group((f) => !isA(f) && !isPart(f) && f !== 'overview.md'),
  ].join('\n');
  fillMarkers(path.join(docs, 'PROJECT_SPEC.md'), 'index', body);
}

// ---- 3. Decisions ----
// A file is a header (everything before the first "## " line) and one block per day,
// newest first. A "## " line that is not a day ("## 3 Dec 2026") makes the file unreadable
// here: it is reported, and --write leaves the file exactly as it is.
// A line repeated within a day is kept once, so a merge clash in the log or an archive is
// settled by keeping both sides (two chats can roll different days; taking one side of the
// archive would lose the days only the other side rolled).
function parseDays(text, rel) {
  const lines = text.replace(/\n+$/, '').split('\n');
  const first = lines.findIndex((l) => l.startsWith('## '));
  const header = (first < 0 ? lines : lines.slice(0, first)).join('\n').replace(/\n+$/, '');
  const days = [];
  let day = null;
  let ok = true;
  for (const l of first < 0 ? [] : lines.slice(first)) {
    if (l.startsWith('## ')) {
      const h = l.trimEnd().match(/^## (\d{1,2}) ([A-Z][a-z]{2})[a-z]* (\d{4})$/);
      if (!h || !MONTHS.includes(h[2])) { ok = false; problem(rel, `"${l.trim()}" is not a day heading: write it as "## 3 Dec 2026" (npm run docs will not touch this file until it is)`); continue; }
      const key = `${h[3]}-${String(MONTHS.indexOf(h[2]) + 1).padStart(2, '0')}-${h[1].padStart(2, '0')}`;
      day = days.find((d) => d.key === key);
      if (!day) { day = { key, heading: `## ${parseInt(h[1], 10)} ${h[2]} ${h[3]}`, lines: [] }; days.push(day); }
      continue;
    }
    if (day && l.trim() && !day.lines.includes(l)) day.lines.push(l);
  }
  days.sort((a, b) => (a.key < b.key ? 1 : -1));
  return { header, days, ok };
}
const renderDays = ({ header, days }) => `${header}\n\n${days.map((d) => `${d.heading}\n\n${d.lines.join('\n')}`).join('\n\n')}\n`;

{
  const file = path.join(docs, 'DECISIONS.md');
  const rel = 'docs/DECISIONS.md';
  const text = read(file);
  const log = parseDays(text, rel);
  // A "- " line above the first heading with no day at its start can never be filed or rolled.
  for (const l of log.header.split('\n')) {
    const m = l.match(/^- (\d{1,2}) ([A-Z][a-z]{2})[a-z]* (\d{4})\b/);
    if (l.startsWith('- ') && !(m && MONTHS.includes(m[2]))) problem(rel, `"${l.slice(0, 60)}..." has no day: start it "- 21 Dec 2026 (Jasper): ..." so npm run docs can file it under its day and roll it`);
  }
  // Chats add each new line at the very top as "- 17 Dec 2026: ..." or "- 17 Dec 2026 (Cooper): ...",
  // above the first day heading, where nothing below could roll it. --write files those lines under
  // their own day (newest first, the whole line kept), so every line can roll.
  if (write && log.ok) {
    const kept = [];
    const filed = new Map();
    for (const l of log.header.split('\n')) {
      const m = l.match(/^- (\d{1,2}) ([A-Z][a-z]{2})[a-z]* (\d{4})\b/);
      if (!m || !MONTHS.includes(m[2])) { kept.push(l); continue; }
      const key = `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      if (!filed.has(key)) filed.set(key, { key, heading: `## ${parseInt(m[1], 10)} ${m[2]} ${m[3]}`, lines: [] });
      filed.get(key).lines.push(l);
    }
    if (filed.size) {
      log.header = kept.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '');
      for (const day of filed.values()) {
        const there = log.days.find((d) => d.key === day.key);
        if (there) there.lines.unshift(...day.lines);
        else log.days.push(day);
      }
      log.days.sort((x, y) => (x.key < y.key ? 1 : -1));
    }
  }
  if (write && log.ok) {
    // Oldest days go first; if one very busy day is still too big, its oldest lines (the bottom ones) go too.
    const moved = new Map();
    const over = () => Buffer.byteLength(renderDays(log)) > DECISIONS_KEEP;
    const move = (day) => moved.set(day.key.slice(0, 7), [...(moved.get(day.key.slice(0, 7)) || []), day]);
    while (log.days.length > 1 && over()) move(log.days.pop());
    if (over() && log.days.length) {
      const last = log.days[0];
      const tail = { key: last.key, heading: last.heading, lines: [] };
      while (last.lines.length > 1 && over()) tail.lines.unshift(last.lines.pop());
      if (tail.lines.length) move(tail);
    }
    // Read every archive the days are going to before writing anything.
    const archives = [...moved.keys()].map((month) => {
      const archive = path.join(docs, 'archive', `DECISIONS_${month}.md`);
      const [y, m] = month.split('-');
      const old = fs.existsSync(archive)
        ? parseDays(read(archive), path.relative(root, archive))
        : { ok: true, header: `# Decisions and progress log, ${MONTH_NAMES[parseInt(m, 10) - 1]} ${y}\n\nRolled out of \`docs/DECISIONS.md\` by \`npm run docs\`. Same format, newest first. Only read when the history matters. On a merge clash keep both sides, never one: \`npm run docs\` drops the repeats.`, days: [] };
      return { month, archive, old };
    });
    if (archives.every((a) => a.old.ok)) {
      for (const { month, archive, old } of archives) {
        for (const day of moved.get(month)) {
          const there = old.days.find((d) => d.key === day.key);
          // Lines rolling now are newer than the ones already there for that day, so they go on top.
          if (there) there.lines.unshift(...day.lines.filter((l) => !there.lines.includes(l)));
          else old.days.push(day);
        }
        old.days.sort((a, b) => (a.key < b.key ? 1 : -1));
        fs.writeFileSync(archive, renderDays(old));
        console.log(`docs: rolled ${moved.get(month).length} day(s) of decisions into ${path.relative(root, archive)}`);
      }
      const next = renderDays(log);
      if (next !== text) fs.writeFileSync(file, next);
    }
  }
  const now = write ? read(file) : text;
  const size = Buffer.byteLength(now);
  if (size > DECISIONS_MAX) problem(rel, `${Math.round(size / 1024)} KB, over the ${DECISIONS_MAX / 1024} KB limit: run npm run docs (it moves the oldest days to docs/archive/) and commit the result`);
  now.split('\n').forEach((l, i) => {
    if (l.length > LINE_MAX) problem(rel, `line ${i + 1} is ${l.length} characters, ${LINE_MAX} at most: say what changed and where the detail is, and put the detail in the item or spec file`);
  });
}

for (const p of problems) console.error(`DOCS ${p}`);
if (require.main === module) {
  console.log(`docs: ${open.length} open items, ${built.length} built, ${problems.length} problem(s)${write ? ', indexes written' : ''}`);
  process.exit(problems.length ? 1 : 0);
}
module.exports = { problems };
