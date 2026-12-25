// Syntax check for everything that ships: every JS file, every inline
// <script> block in the HTML pages, and every SQL migration, plus the policy
// pairs, the gear words (scripts/gear-words-check.js), the dead code check (scripts/deadcode.js), the page weight budgets
// (scripts/page-budgets.js), the docs kept short (scripts/docs-index.js) and the
// code map kept current (scripts/code-map.js). Run with: npm run check
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
let failures = 0;
let checked = 0;

function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, ext, out);
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out;
}

function fail(file, err) {
  failures++;
  console.error(`FAIL ${path.relative(root, file)}: ${err.message.split('\n')[0]}`);
}

// Compiles without running. Wrapped in an async function so top-level
// return/await are allowed; ES module import/export lines are blanked first
// (same line count, so error positions stay right).
function checkJs(code, file, isModule) {
  checked++;
  if (isModule) code = code.replace(/^\s*(import\s[^\n]*|export\s+\{[^\n]*)$/gm, '').replace(/^(\s*)export\s+(default\s+)?/gm, '$1');
  try { new vm.Script(`(async function(){\n${code}\n})`, { filename: file }); }
  catch (err) { fail(file, err); }
}

// 1. JS files (functions are CommonJS, browser files are classic scripts).
for (const file of [...walk(path.join(root, 'netlify'), '.js'), ...walk(path.join(root, 'public', 'js'), '.js'), ...walk(path.join(root, 'scripts'), '.js'), ...walk(path.join(root, 'agents'), '.js')]) {
  if (file.includes(`${path.sep}vendor${path.sep}`)) continue;
  const code = fs.readFileSync(file, 'utf8');
  const isModule = /^\s*(import|export)\s/m.test(code);
  checkJs(code, file, isModule);
}

// 2. Inline <script> blocks in HTML (skips src= scripts and JSON blocks).
for (const file of walk(path.join(root, 'public'), '.html')) {
  const html = fs.readFileSync(file, 'utf8');
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  let m;
  let n = 0;
  while ((m = re.exec(html))) {
    const attrs = m[1] || '';
    n++;
    if (/\bsrc\s*=/.test(attrs) || !m[2].trim()) continue;
    if (/type\s*=\s*["']?(application\/(ld\+)?json|text\/template)/i.test(attrs)) continue;
    const isModule = /type\s*=\s*["']?module/i.test(attrs);
    checkJs(m[2], `${file}#script${n}`, isModule);
  }
}

(async () => {
// 3. SQL migrations (real Postgres parser, installed by scripts/cloud-setup.sh).
let pg;
try { pg = require('libpg-query'); if (pg.loadModule) await pg.loadModule(); } catch (e) { pg = null; }
const sqlFiles = walk(path.join(root, 'supabase', 'migrations'), '.sql');
if (!pg) {
  console.warn('SKIP SQL: run scripts/cloud-setup.sh first (installs libpg-query)');
} else {
  for (const file of sqlFiles) {
    checked++;
    try { pg.parseSync(fs.readFileSync(file, 'utf8')); } catch (err) { fail(file, err); }
  }
}

// 4. Every create policy needs a drop policy if exists right before it.
for (const file of sqlFiles) {
  const sql = fs.readFileSync(file, 'utf8').toLowerCase();
  const creates = sql.match(/create\s+policy\s+("[^"]+"|\S+)\s+on\s+(\S+)/g) || [];
  for (const c of creates) {
    const [, name, table] = c.match(/create\s+policy\s+("[^"]+"|\S+)\s+on\s+(\S+)/);
    const drop = new RegExp(`drop\\s+policy\\s+if\\s+exists\\s+${name.replace(/[.*+?^${}()|[\]\\"]/g, '\\$&')}\\s+on\\s+${table.replace(/[.*+?^${}()|[\]\\"]/g, '\\$&')}`);
    if (!drop.test(sql)) fail(file, new Error(`create policy ${name} on ${table} has no matching drop policy if exists`));
  }
}

// 4b. Tables read column by column (profiles, cost_centres: select is granted per column) need a
// select grant for every column added from 11 Dec 2026's migration on, or logged-in pages get
// "permission denied for table profiles" (it happened with profiles.on_tools, 18 Nov 2026). A
// column staff must never read says so on the add line with "-- no grant".
{
  const COLUMN_GRANT_TABLES = ['profiles', 'cost_centres'];
  const allSql = sqlFiles.map((f) => fs.readFileSync(f, 'utf8').toLowerCase()).join('\n');
  for (const file of sqlFiles) {
    if (path.basename(file) < '20261211000000') continue;
    const lines = fs.readFileSync(file, 'utf8').toLowerCase().split('\n');
    let table = null;
    for (const line of lines) {
      const alter = line.match(/alter\s+table\s+(?:only\s+)?(?:public\.)?(\w+)/);
      if (alter) table = alter[1];
      const add = line.match(/add\s+column\s+(?:if\s+not\s+exists\s+)?(\w+)/);
      if (!add || !COLUMN_GRANT_TABLES.includes(table) || /--\s*no grant/.test(line)) continue;
      const col = add[1];
      const granted = new RegExp(`grant\\s+select\\s*\\([^)]*\\b${col}\\b[^)]*\\)\\s*on\\s+(?:table\\s+)?public\\.${table}\\b`).test(allSql);
      if (!granted) fail(file, new Error(`${table}.${col} is added but never granted: add grant select (${col}) on public.${table} to authenticated (or mark the line "-- no grant")`));
      if (/;\s*$/.test(line)) table = null;
    }
  }
}

// 4c. A second foreign key from one table to another makes every embed between them ambiguous
// ("more than one relationship was found for 'projects' and 'clients'", 18 Nov 2026). From
// 12 Dec 2026's migration on, a new "references public.X" on a table that already points at X fails
// unless the line says "-- second link ok" (and every embed between them then names its key).
{
  const allSql = sqlFiles.map((f) => fs.readFileSync(f, 'utf8').toLowerCase()).join('\n');
  const linksBefore = (table, target, uptoFile) => {
    const earlier = sqlFiles.filter((f) => path.basename(f) < path.basename(uptoFile)).map((f) => fs.readFileSync(f, 'utf8').toLowerCase()).join('\n');
    const fk = new RegExp(`(?:alter\\s+table\\s+(?:only\\s+)?public\\.${table}\\b[^;]*references\\s+public\\.${target}\\b)|(?:create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?public\\.${table}\\s*\\([^;]*references\\s+public\\.${target}\\b)`);
    return fk.test(earlier);
  };
  void allSql;
  for (const file of sqlFiles) {
    if (path.basename(file) < '20261212000000') continue;
    let table = null;
    for (const line of fs.readFileSync(file, 'utf8').toLowerCase().split('\n')) {
      const t = line.match(/(?:alter|create)\s+table\s+(?:only\s+|if\s+not\s+exists\s+)?(?:public\.)?(\w+)/);
      if (t) table = t[1];
      const ref = line.match(/references\s+(?:public\.)?(\w+)/);
      if (!ref || !table || /--\s*second link ok/.test(line)) continue;
      if (linksBefore(table, ref[1], file)) fail(file, new Error(`${table} already has a foreign key to ${ref[1]}: a second one breaks every embed between them (mark the line "-- second link ok" only if every embed names its key)`));
    }
  }
}

// 4d. The gear words (item 202) against real part names: 6 mm 2C+E is never taken for 6 mm 4C+E.
checked++;
{
  const run = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'gear-words-check.js')], { encoding: 'utf8' });
  if (run.status) { failures++; console.error(run.stderr.trim()); } else console.log(run.stdout.trim());
}

// 5. Dead code (new findings only, see scripts/deadcode-baseline.json) and page weight
// budgets (scripts/page-budgets.json). Both print their own lines.
const dead = require('./deadcode');
failures += dead.fresh.length;
const budgets = require('./page-budgets');
failures += budgets.over.length;

// 6. The read-every-time docs stay short and their indexes current (scripts/docs-index.js),
// and docs/MAP.md matches the code (scripts/code-map.js). npm run docs fixes both.
const docsIndex = require('./docs-index');
failures += docsIndex.problems.length;
const codeMap = require('./code-map');
failures += codeMap.stale ? 1 : 0;

console.log(`${checked} checked, ${failures} failed`);
process.exit(failures ? 1 : 0);
})();
