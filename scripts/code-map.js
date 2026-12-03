// Writes docs/MAP.md, the map of how the code is wired, so a chat searches one file
// instead of digging through folders: what each page loads and calls, what each script
// and function is for (its header comment), and which files touch each table and RPC.
// Run by npm run check (fails when docs/MAP.md is out of date) and by npm run docs
// (node scripts/code-map.js --write rewrites it).
//
// It leaves out anything that changes with every edit (sizes, line numbers, ?v= numbers)
// so the map only changes when the wiring does. "Writes" to a table are worked out from
// the call that follows .from('table') (insert, update, upsert, delete), which is a
// strong hint, not a proof. Reads public/, netlify/ and netlify.toml; writes docs/MAP.md.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');
const fnDir = path.join(root, 'netlify', 'functions');
const mapFile = path.join(root, 'docs', 'MAP.md');
const write = require.main === module && process.argv.includes('--write');
const BIG_INLINE = 100 * 1024; // pages with more inline code than this get their landmarks listed
const BIG_SCRIPT = 150 * 1024; // scripts bigger than this get their functions listed

const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); // the laptop checks files out with Windows line ends
const uniq = (a) => [...new Set(a)];
const code = (a) => a.map((x) => `\`${x}\``).join(', ');

function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'vendor' || e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, ext, out);
    else if (e.name.endsWith(ext)) out.push(full);
  }
  return out.sort();
}

// The first sentence of a file's header comment (the first comment block in its first 40
// lines), past any "POST /..." route line and "Body: {...}" lines, ending with a full stop
// or "..." when cut short.
function describe(text) {
  const lines = text.split('\n').slice(0, 40).map((l) => l.trim());
  const isComment = (t) => t.startsWith('//') || /^(\/\*|\*)/.test(t);
  let i = lines.findIndex(isComment);
  if (i < 0) return 'No header comment.';
  const block = [];
  for (; i < lines.length && isComment(lines[i]); i++) block.push(lines[i].replace(/^\/\/+\s?/, '').replace(/^\/?\*+\/?\s?/, '').replace(/\*\/\s*$/, '').trim());
  let k = 0;
  const blank = () => { while (k < block.length && !block[k]) k++; };
  blank();
  if (/^(POST|GET|PUT|PATCH|DELETE)\b/.test(block[k] || '')) k++;
  blank();
  while (/^(Body|Query|Params?|Returns?|Response|Headers?)\b[^:]{0,20}:/.test(block[k] || '')) {
    let depth = 0;
    do {
      for (const c of block[k]) depth += '({['.includes(c) ? 1 : ')}]'.includes(c) ? -1 : 0;
      k++;
    } while (depth > 0 && k < block.length && block[k]);
    blank();
  }
  const para = [];
  for (; k < block.length && block[k]; k++) para.push(block[k]);
  let s = para.join(' ').replace(/\s+/g, ' ').replace(/[|`*]/g, '').trim();
  if (!s) return 'No header comment.';
  const stop = s.search(/\.(\s|$)/);
  if (stop > 20) s = s.slice(0, stop);
  s = s.replace(/[.:,;\s]+$/, '');
  return s.length > 150 ? `${s.slice(0, 150).replace(/\s+\S*$/, '').replace(/[.:,;(\s]+$/, '')} ...` : `${s}.`;
}

// Tables, RPCs, storage buckets and Netlify functions a piece of code names.
function uses(text) {
  const tables = new Map(); // name -> writes?
  for (const m of text.matchAll(/(storage\s*)?\.from\(\s*['"`]([A-Za-z0-9_-]+)['"`]\s*\)/g)) {
    if (m[1]) continue;
    const next = (text.slice(m.index + m[0].length, m.index + m[0].length + 200).match(/\.(select|insert|update|upsert|delete)\(/) || [])[1];
    tables.set(m[2], tables.get(m[2]) || (next && next !== 'select'));
  }
  return {
    tables,
    rpcs: uniq([...text.matchAll(/\.rpc\(\s*['"`]([A-Za-z0-9_]+)['"`]/g)].map((m) => m[1])),
    calls: uniq([...text.matchAll(/\.netlify\/functions\/([A-Za-z0-9_-]+)/g), ...text.matchAll(/\bcallFn\(\s*['"`]([A-Za-z0-9_-]+)['"`]/g)].map((m) => m[1])),
  };
}

const tableIndex = new Map(); // table -> { writers: Set, readers: Set }
const rpcIndex = new Map();   // rpc -> Set of files
function record(label, u) {
  for (const [t, writes] of u.tables) {
    if (!tableIndex.has(t)) tableIndex.set(t, { writers: new Set(), readers: new Set() });
    tableIndex.get(t)[writes ? 'writers' : 'readers'].add(label);
  }
  for (const r of u.rpcs) rpcIndex.set(r, (rpcIndex.get(r) || new Set()).add(label));
}

const out = [];
out.push('# Code map', '',
  'Written by `npm run docs` (`scripts/code-map.js`) from the code. Never edit it by hand; `npm run check` fails when it is out of date.', '',
  '**Search this file, do not read it top to bottom.** Look up a page, script, function, table or RPC by name: `grep -n "stock_moves" docs/MAP.md`. Each script and function carries the first sentence of its own header comment, so this is also the place to check whether something already exists before writing it.', '',
  'Sections: Pages, Browser scripts, Netlify functions, Shared function code, Tables, RPCs. In Tables, "writes" is worked out from the call after `.from(...)` (insert, update, upsert, delete): a strong hint, not a proof. Database functions that write a table are not shown; search `supabase/migrations/` for those.', '');

// ---- Pages ----
const scriptFiles = walk(path.join(pub, 'js'), '.js');
const scriptName = (f) => path.relative(path.join(pub, 'js'), f).split(path.sep).join('/');
const scriptNames = scriptFiles.map(scriptName);
const loadedBy = new Map(scriptNames.map((n) => [n, new Set()]));
const jsRefs = (text) => uniq([...text.matchAll(/\/js\/([A-Za-z0-9_/-]+\.js)/g)].map((m) => m[1])).filter((n) => loadedBy.has(n));

out.push('## Pages (`public/*.html`)', '');
for (const f of walk(pub, '.html').filter((p) => path.dirname(p) === pub)) {
  const name = path.basename(f);
  const html = read(f);
  const title = ((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim();
  const tags = uniq([...html.matchAll(/<script[^>]*\ssrc="\/js\/([^"?#]+)/g)].map((m) => m[1])).filter((n) => loadedBy.has(n));
  const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
  const later = jsRefs(inline).filter((n) => !tags.includes(n));
  for (const n of [...tags, ...later]) loadedBy.get(n).add(name);
  const u = uses(inline);
  record(name, u);
  out.push(`### ${name}${title ? `: ${title}` : ''}`, '');
  if (tags.length) out.push(`- Loads: ${code(tags)}`);
  if (later.length) out.push(`- Loads when needed: ${code(later)}`);
  if (u.calls.length) out.push(`- Calls functions: ${code(u.calls.sort())}`);
  if (Buffer.byteLength(inline) > BIG_INLINE) {
    const marks = uniq([...inline.matchAll(/^\s*\/\/ ?(?:-{8,}|={8,}) ?(.+?) ?(?:-{4,}|={4,})\s*$/gm)].map((m) => m[1].replace(/\s*\(.*$/, '').trim()).filter(Boolean));
    if (marks.length) out.push(`- Landmarks in its inline code, in order (search the page for the words): ${marks.join(' · ')}`);
  }
  out.push('');
}

// ---- Browser scripts ----
const scripts = scriptFiles.map((f) => ({ name: scriptName(f), text: read(f) }));
for (const s of scripts) for (const n of jsRefs(s.text)) if (n !== s.name) loadedBy.get(n).add(s.name);
const sw = path.join(pub, 'sw.js');
if (fs.existsSync(sw)) for (const n of jsRefs(read(sw))) loadedBy.get(n).add('sw.js');

out.push('## Browser scripts (`public/js/`)', '');
for (const s of scripts) {
  const u = uses(s.text);
  record(`js/${s.name}`, u);
  const by = [...loadedBy.get(s.name)].sort();
  const where = by.length > 8 ? `${by.length} pages and scripts` : by.length ? by.join(', ') : 'nothing found';
  const bits = [`**${s.name}**: ${describe(s.text)}`, `Loaded by: ${where}.`];
  if (u.calls.length) bits.push(`Calls: ${code(u.calls.sort())}.`);
  out.push(`- ${bits.join(' ')}`);
  if (Buffer.byteLength(s.text) > BIG_SCRIPT) {
    const fns = uniq([...s.text.matchAll(/^(?:async\s+)?function\s+([A-Za-z0-9_$]+)/gm), ...s.text.matchAll(/^(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?(?:\(|function)/gm)].map((m) => m[1]));
    out.push(`  - Its top-level functions, in order: ${fns.join(', ')}`);
  }
}
out.push('');

// ---- Netlify functions ----
const toml = fs.existsSync(path.join(root, 'netlify.toml')) ? read(path.join(root, 'netlify.toml')) : '';
const schedules = new Map([...toml.matchAll(/^\[functions\.["']?([A-Za-z0-9_-]+)["']?\]\s*\n(?:[^\[]*?\n)?\s*schedule\s*=\s*"([^"]+)"/gm)].map((m) => [m[1], m[2]]));
const sharedDir = path.join(fnDir, '_shared');
const sharedUsedBy = new Map(walk(sharedDir, '.js').map((f) => [path.basename(f, '.js'), new Set()]));
const sharedRefs = (text, prefix) => uniq([...text.matchAll(new RegExp(`require\\(\\s*['"]${prefix}([A-Za-z0-9_-]+)(?:\\.js)?['"]\\s*\\)`, 'g'))].map((m) => m[1])).filter((n) => sharedUsedBy.has(n));

out.push('## Netlify functions (`netlify/functions/`)', '',
  'In square brackets: the caller checks the file names (none listed means it is public by design, a webhook, or scheduled: check before trusting it). In round brackets: its schedule from `netlify.toml`.', '');
for (const f of walk(fnDir, '.js').filter((p) => path.dirname(p) === fnDir)) {
  const name = path.basename(f, '.js');
  const text = read(f);
  const u = uses(text);
  record(`fn ${name}`, u);
  const shared = sharedRefs(text, '\\./_shared/');
  for (const n of shared) sharedUsedBy.get(n).add(name);
  const guards = uniq(text.match(/\brequire[A-Z][A-Za-z]+\b/g) || []).sort();
  const when = schedules.get(name) || (text.match(/schedule:\s*['"]([^'"]+)['"]/) || [])[1];
  const bits = [`**${name}**${guards.length ? ` [${guards.join(', ')}]` : ''}${when ? ` (${when})` : ''}: ${describe(text)}`];
  if (shared.length) bits.push(`Shared: ${shared.sort().join(', ')}.`);
  out.push(`- ${bits.join(' ')}`);
}
out.push('');

// ---- Shared function code ----
const shared = walk(sharedDir, '.js').map((f) => ({ name: path.basename(f, '.js'), text: read(f) }));
for (const s of shared) for (const n of sharedRefs(s.text, '\\./')) if (n !== s.name) sharedUsedBy.get(n).add(`_shared/${s.name}`);
out.push('## Shared function code (`netlify/functions/_shared/`)', '');
for (const s of shared) {
  record(`_shared/${s.name}`, uses(s.text));
  const by = [...sharedUsedBy.get(s.name)].sort();
  const where = by.length > 6 ? `${by.length} files` : by.length ? by.join(', ') : 'nothing found';
  out.push(`- **${s.name}**: ${describe(s.text)} Used by: ${where}.`);
}
out.push('');

// ---- Tables and RPCs ----
out.push('## Tables', '', '`fn x` is `netlify/functions/x.js`, `_shared/x` is under it, `js/x.js` is `public/js/x.js`, a bare `x.html` is that page\'s own inline code.', '');
for (const t of [...tableIndex.keys()].sort()) {
  const { writers, readers } = tableIndex.get(t);
  const onlyRead = [...readers].filter((r) => !writers.has(r)).sort();
  const bits = [];
  if (writers.size) bits.push(`writes: ${[...writers].sort().join(', ')}`);
  if (onlyRead.length) bits.push(`reads: ${onlyRead.join(', ')}`);
  out.push(`- **${t}**: ${bits.join('; ')}`);
}
out.push('', '## RPCs (database functions called from code)', '');
for (const r of [...rpcIndex.keys()].sort()) out.push(`- **${r}**: ${[...rpcIndex.get(r)].sort().join(', ')}`);
out.push('');

const next = out.join('\n');
const stale = !fs.existsSync(mapFile) || read(mapFile) !== next;
if (write && stale) fs.writeFileSync(mapFile, next);
if (!write && stale) console.error('MAP docs/MAP.md is out of date: run npm run docs and commit the result');
if (require.main === module) {
  console.log(`code-map: ${tableIndex.size} tables, ${rpcIndex.size} RPCs${write ? (stale ? ', docs/MAP.md written' : ', docs/MAP.md already current') : ''}`);
  process.exit(!write && stale ? 1 : 0);
}
module.exports = { stale: !write && stale };
