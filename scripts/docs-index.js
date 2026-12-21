// Keeps the read-every-time docs short, run by npm run check (and on its own:
// node scripts/docs-index.js). With --write (npm run docs) it fixes what it can.
//
//   1. docs/IDEAS_BACKLOG.md is an index written from docs/backlog/<number>-<name>.md,
//      one file per open item. Each item file starts "# <number>. <title>" and has a
//      "**Status:** ..." line; the Touches column is read from the item's own
//      "Touches:" lines (the first TOUCHES_SHOWN files, the item file lists them all).
//      Check fails when the index is out of date, a title or status is too long, or two
//      open items share a number.
//      Each open item also has a "**Stage:** <word>" line, one of the fixed words in
//      netlify/functions/_shared/build-board.js, which the Build board page groups by.
//      --write adds a missing one (guessed from the Status line); check fails on a
//      missing or unknown word. docs/BUILT.md is the same kind of index for the built
//      items in docs/archive/backlog/, for the board's Live column.
//   2. docs/PROJECT_SPEC.md is an index written from docs/spec/*.md the same way.
//   3. docs/DECISIONS.md holds one short line per decision, each starting with its day
//      ("- 21 Dec 2026 (Jasper): ..."). Check fails on a line over LINE_MAX characters, a
//      decision line with no day, or a file over DECISIONS_MAX bytes. Once the file is over
//      DECISIONS_ROLL, --write moves the oldest days into docs/archive/DECISIONS_<yyyy-mm>.md
//      until it is back under DECISIONS_KEEP. A log or archive with a heading it cannot
//      read as a day is reported and never rewritten, so nothing under it can be lost.
//
// Why: these three files are read at the start of most chats (CLAUDE.md, "Docs"). On
// 3 Dec 2026 they had grown to 800 KB between them. Reads and writes docs/ only.
const fs = require('fs');
const path = require('path');

const { STAGES, guessStage } = require('../netlify/functions/_shared/build-board');

const root = path.join(__dirname, '..');
const docs = path.join(root, 'docs');
const write = require.main === module && process.argv.includes('--write');

const INDEX_MAX = 20 * 1024;      // each index file
const DECISIONS_MAX = 20 * 1024;  // docs/DECISIONS.md: check fails over this
const DECISIONS_ROLL = 18 * 1024; // --write rolls the oldest days out once it is over this
const DECISIONS_KEEP = 14 * 1024; // and takes it back to this
const LINE_MAX = 300;             // one decision line
const TITLE_MAX = 80;
const STATUS_MAX = 160;
const SHARED_FIRST = ['project.html', 'supabase-client.js', 'settings.html', 'style.css'];
const TOUCHES_SHOWN = 4;           // files in the index's Touches column; the item file lists them all
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const problems = [];
const problem = (file, msg) => problems.push(`${file}: ${msg}`);
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); // the laptop checks files out with Windows line ends
const list = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : []);

// Replaces the text between <!-- name:start --> and <!-- name:end --> in a file.
function fillMarkers(file, name, body, max = INDEX_MAX) {
  const rel = path.relative(root, file);
  const text = read(file);
  const re = new RegExp(`(<!-- ${name}:start[^>]*-->\\n)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!re.test(text)) { problem(rel, `the <!-- ${name}:start --> and <!-- ${name}:end --> markers are missing`); return; }
  const next = text.replace(re, (m, a, b) => `${a}${body}\n${b}`);
  if (next !== text) {
    if (write) fs.writeFileSync(file, next);
    else problem(rel, 'out of date: run npm run docs and commit the result');
  }
  const size = Buffer.byteLength(next);
  if (size > max) problem(rel, `${Math.round(size / 1024)} KB, over the ${max / 1024} KB limit: shorten the titles and statuses, or move finished items to the archive`);
}

// ---- 1. Backlog ----
function touches(text) {
  const names = [];
  for (const line of text.split('\n')) {
    const at = line.search(/(?<!`)Touches\b[^:`]{0,40}:/); // not a quoted `Touches:` in prose
    if (at < 0) continue;
    for (const m of line.slice(at).matchAll(/`([^`\s*]+\.(?:html|js|css|sql|json|toml|yml|sh|md))`/g)) {
      const base = m[1].split('/').pop();
      if (!names.includes(base)) names.push(base);
    }
  }
  const ordered = [...SHARED_FIRST.filter((n) => names.includes(n)), ...names.filter((n) => !SHARED_FIRST.includes(n))];
  if (!ordered.length) return 'not listed';
  const shown = ordered.slice(0, TOUCHES_SHOWN).map((n) => `\`${n}\``).join(', ');
  return ordered.length > TOUCHES_SHOWN ? `${shown} +${ordered.length - TOUCHES_SHOWN} more` : shown;
}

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
    items.push({ f, num, n: parseInt(num, 10), title: head[2], status: status || '', stage: stage || '', touches: strict ? touches(text) : '' });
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
    .map((i) => `| ${i.num} | [${cell(i.title)}](backlog/${i.f}) | ${i.stage} | ${cell(i.status)} | ${i.touches} |`);
  const body = [`${open.length} open items. Next free item number: **${next}**.`, '', '| # | Item | Stage | Status | Touches |', '|---|------|-------|--------|---------|', ...rows].join('\n');
  fillMarkers(path.join(docs, 'IDEAS_BACKLOG.md'), 'index', body);
  const short = (s) => (s.length > STATUS_MAX ? `${s.slice(0, STATUS_MAX - 3)}...` : s);
  const builtRows = built.sort((a, b) => b.n - a.n || b.num.localeCompare(a.num))
    .map((i) => `| ${i.num} | [${cell(i.title)}](archive/backlog/${i.f}) | ${cell(short(i.status))} |`);
  fillMarkers(path.join(docs, 'BUILT.md'), 'index', [`${built.length} built items, newest number first.`, '', '| # | Item | Status |', '|---|------|--------|', ...builtRows].join('\n'), Infinity);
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
// The live log is a header, then one line per decision, newest first. A line carries its
// own day ("- 21 Dec 2026 (Jasper): ...", how chats write them); a line without one takes
// the "## 3 Dec 2026" heading it sits under (the older layout, and every archive).
// A roll takes whole days out, oldest first, and leaves every other line where it stood.
// A "## " line that is not a day makes a file unreadable here: it is reported, and
// --write leaves that file exactly as it is.
const DAY_HEADING = /^## (\d{1,2}) ([A-Z][a-z]{2})[a-z]* (\d{4})$/;
const DAY_ON_LINE = /^- (\d{1,2}) ([A-Z][a-z]{2})[a-z]* (\d{4})\b/;
// A match of either pattern as "2026-12-03", null when the month is not one.
const dayKey = (m) => (m && MONTHS.includes(m[2]) ? `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null);
const dayHeading = (key) => `## ${parseInt(key.slice(8), 10)} ${MONTHS[parseInt(key.slice(5, 7), 10) - 1]} ${key.slice(0, 4)}`;
const notADay = (rel, l) => problem(rel, `"${l.trim()}" is not a day heading: write it as "## 3 Dec 2026" (npm run docs will not touch this file until it is)`);

// An archive: a header (everything before the first "## " line) and one block per day.
// A line repeated within a day is kept once, so a merge clash here is settled by keeping
// both sides (two chats can roll different days; taking one side would lose lines).
function parseDays(text, rel) {
  const lines = text.replace(/\n+$/, '').split('\n');
  const first = lines.findIndex((l) => l.startsWith('## '));
  const header = (first < 0 ? lines : lines.slice(0, first)).join('\n').replace(/\n+$/, '');
  const days = [];
  let day = null;
  let ok = true;
  for (const l of first < 0 ? [] : lines.slice(first)) {
    if (l.startsWith('## ')) {
      const key = dayKey(l.trimEnd().match(DAY_HEADING));
      if (!key) { ok = false; notADay(rel, l); continue; }
      day = days.find((d) => d.key === key);
      if (!day) { day = { key, heading: dayHeading(key), lines: [] }; days.push(day); }
      continue;
    }
    if (day && l.trim() && !day.lines.includes(l)) day.lines.push(l);
  }
  days.sort((a, b) => (a.key < b.key ? 1 : -1));
  return { header, days, ok };
}
const renderDays = ({ header, days }) => `${header}\n\n${days.map((d) => `${d.heading}\n\n${d.lines.join('\n')}`).join('\n\n')}\n`;

// The live log as rows: { l } for every line, plus key (its day) on a decision line (a
// "- " line) and heading on a "## " line. Header, notes and blank lines have neither and
// never roll, wherever they sit.
// needsHeading marks a line that gets its day from the heading above it.
function parseLog(text, rel) {
  const rows = [];
  let under = null;
  let ok = true;
  for (const l of text.replace(/\n+$/, '').split('\n')) {
    if (l.startsWith('## ')) {
      under = dayKey(l.trimEnd().match(DAY_HEADING));
      if (!under) { ok = false; notADay(rel, l); }
      rows.push({ l, heading: true });
      continue;
    }
    const own = dayKey(l.match(DAY_ON_LINE));
    const key = own || (l.startsWith('- ') ? under : null);
    if (!key && l.startsWith('- ')) problem(rel, `"${l.slice(0, 60)}..." has no date: start it "- 21 Dec 2026 (Jasper): ..." so it can roll into the archive with its day`);
    rows.push(key ? { l, key, needsHeading: !own } : { l });
  }
  return { rows, ok };
}

// The rows a roll left, as text: a heading no line needs any more goes too, and the gap
// closes to one blank line.
function renderLog(rows) {
  const out = [];
  rows.forEach((r, i) => {
    if (r.gone) return;
    if (r.heading) {
      const next = rows.findIndex((x, j) => j > i && x.heading);
      if (!rows.slice(i + 1, next < 0 ? rows.length : next).some((x) => x.needsHeading && !x.gone)) return;
    }
    if (!r.l.trim() && out.length && !out[out.length - 1].trim()) return;
    out.push(r.l);
  });
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return `${out.join('\n')}\n`;
}

{
  const file = path.join(docs, 'DECISIONS.md');
  const rel = 'docs/DECISIONS.md';
  const text = read(file);
  const log = parseLog(text, rel);
  if (write && log.ok && Buffer.byteLength(text) > DECISIONS_ROLL) {
    const over = () => Buffer.byteLength(renderLog(log.rows)) > DECISIONS_KEEP;
    const left = (key) => log.rows.filter((r) => r.key && r.key === key && !r.gone);
    const days = [...new Set(log.rows.filter((r) => r.key).map((r) => r.key))].sort();
    // Oldest days go first; if one very busy day is still too big, its oldest lines (the bottom ones) go too.
    while (days.length > 1 && over()) for (const r of left(days.shift())) r.gone = true;
    for (const last = left(days[0]); last.length > 1 && over();) last.pop().gone = true;
    // What went: one block per day, lines in the order they stood, under the month it belongs to.
    const moved = new Map();
    for (const r of log.rows.filter((x) => x.gone)) {
      const month = r.key.slice(0, 7);
      if (!moved.has(month)) moved.set(month, []);
      let day = moved.get(month).find((d) => d.key === r.key);
      if (!day) { day = { key: r.key, heading: dayHeading(r.key), lines: [] }; moved.get(month).push(day); }
      day.lines.push(r.l);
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
    if (moved.size && archives.every((a) => a.old.ok)) {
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
      fs.writeFileSync(file, renderLog(log.rows));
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
