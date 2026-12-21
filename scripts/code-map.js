// Writes docs/MAP.md, the map of how the code is wired, so a chat searches one file
// instead of digging through folders: what each page loads and calls, what each script
// and function is for (its header comment), and which files touch each table and RPC.
// Run by npm run check (fails when docs/MAP.md is out of date) and by npm run docs
// (node scripts/code-map.js --write rewrites it).
//
// It leaves out anything that changes with every edit (sizes, line numbers, ?v= numbers)
// so the map only changes when the wiring does. Two things are worked out from the code's
// shape and are strong hints, not proof: "writes" to a table (the call that follows
// .from('table'): insert, update, upsert, delete), and a browser file calling a function
// (its /.netlify/functions/ address, or its name in quotes, which is how the pages' own
// helpers are given it). Reads public/, netlify/ and netlify.toml; writes docs/MAP.md.
//
// It also writes the same wiring as data, docs/MAP.json, for the Build board's map (backlog
// item 164): every page, script, function, shared file, table, RPC and stylesheet with what it
// is for, and the links between them (l loads, c calls, u uses shared code, r reads, w writes).
// One node or link a line, by name, so a new file changes a few lines and not every index.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');
const fnDir = path.join(root, 'netlify', 'functions');
const mapFile = path.join(root, 'docs', 'MAP.md');
const jsonFile = path.join(root, 'docs', 'MAP.json');
const write = require.main === module && process.argv.includes('--write');
const BIG_INLINE = 100 * 1024; // pages with more inline code than this get their landmarks listed
const BIG_SCRIPT = 150 * 1024; // scripts bigger than this get their functions listed

const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); // the laptop checks files out with Windows line ends
const uniq = (a) => [...new Set(a)];
const code = (a) => a.map((x) => `\`${x}\``).join(', ');
const slashed = (f) => path.relative(root, f).split(path.sep).join('/');

// Every file under dir with this ending, in the same order on every machine.
function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'vendor' || e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, ext, out);
    else if (e.name.endsWith(ext)) out.push(full);
  }
  return out.sort((a, b) => (slashed(a) < slashed(b) ? -1 : 1));
}

// What a file is for, from its header comment (the first comment block in its first 40
// lines): past the "POST /..." route and "Body: {...}" payload lines, one sentence, or two
// when the first only says who may call it or when it runs. Ends with a full stop, or
// "..." when cut short.
const ACCESS = /^(Any active|Admin|Finance|Pricing[- ]roles?|Public\b|Background\b|Scheduled\b|Every \d|Runs every|Not a staff|Configured in)/;
function describe(text) {
  const src = text.split('\n').slice(0, 40);
  const isComment = (t) => t.startsWith('//') || /^(\/\*|\*)/.test(t);
  let i = src.findIndex((l) => isComment(l.trim()));
  if (i < 0) return 'No header comment.';
  const block = [];
  for (; i < src.length && isComment(src[i].trim()); i++) {
    const body = src[i].trim().replace(/^\/\/+/, '').replace(/^\/?\*+\/?/, '').replace(/\*\/\s*$/, '');
    block.push({ indent: body.match(/^\s*/)[0].length, t: body.trim() });
  }
  const depthOf = (s) => { let d = 0; for (const c of s) d += '({['.includes(c) ? 1 : ')}]'.includes(c) ? -1 : 0; return d; };
  const payload = (b) => b.t && (b.indent >= 3 || /^(or\s+)?[{[(']/.test(b.t));
  const out = [];
  let k = 0;
  const blank = () => { while (k < block.length && !block[k].t) k++; };
  blank();
  // Route lines: drop the route and its payload, keep any prose that follows on the line.
  while (k < block.length && /^(POST|GET|PUT|PATCH|DELETE)\b/.test(block[k].t)) {
    let line = block[k].t.replace(/^(POST|GET|PUT|PATCH|DELETE)\b(\s+\/\S+)?/, '');
    k++;
    while (depthOf(line) > 0 && k < block.length && block[k].t) { line += ` ${block[k].t}`; k++; }
    let prev;
    do {
      prev = line;
      line = line.trim().replace(/^(OR|or)\b/, '').trim().replace(/^\?\S+/, '').trim();
      if (/^[({[]/.test(line)) {
        let d = 0;
        let j = 0;
        for (; j < line.length; j++) { d += '({['.includes(line[j]) ? 1 : ')}]'.includes(line[j]) ? -1 : 0; if (d === 0) break; }
        line = line.slice(j + 1);
      }
    } while (line !== prev);
    line = line.replace(/^[\s.:,;-]+/, '');
    if (line) out.push(line);
    while (k < block.length && payload(block[k])) k++;
    if (!out.length) blank();
  }
  while (!out.length && /^(Body|Query|Params?|Returns?|Response|Headers?)\b[^:]{0,20}:/.test((block[k] || {}).t || '')) {
    let depth = 0;
    do { depth += depthOf(block[k].t); k++; } while (depth > 0 && k < block.length && block[k].t);
    while (k < block.length && payload(block[k])) k++;
    blank();
  }
  for (; k < block.length && block[k].t; k++) out.push(block[k].t);
  let s = out.join(' ').replace(/\s+/g, ' ').replace(/[|`*]/g, '').trim();
  if (!s) return 'No header comment.';
  const ends = [...s.matchAll(/\.(\s|$)/g)].map((m) => m.index).filter((p) => !/\b(e\.g|i\.e|etc|vs)$/.test(s.slice(0, p)));
  let stop = ends.find((p) => p >= 60 && !(ACCESS.test(s) && p === ends[0]));
  if (stop === undefined) stop = ends.length ? ends[ends.length - 1] : -1;
  if (stop > 20) s = s.slice(0, stop);
  s = s.replace(/[.:,;\s]+$/, '');
  return s.length > 150 ? `${s.slice(0, 150).replace(/\s+\S*$/, '').replace(/[.:,;(\s]+$/, '')} ...` : `${s}.`;
}

const fnFiles = walk(fnDir, '.js').filter((p) => path.dirname(p) === fnDir);
const fnNames = new Set(fnFiles.map((f) => path.basename(f, '.js')));
const calledBy = new Map([...fnNames].map((n) => [n, new Set()]));

// Tables, RPCs and Netlify functions a piece of code names. In browser code a function's
// name in quotes counts as a call (the pages' helpers take the bare name); in server code
// only the full address does, because agent names there match function names.
function uses(text, label, { browser, self } = {}) {
  const tables = new Map(); // name -> writes?
  for (const m of text.matchAll(/(storage\s*)?\.from\(\s*['"`]([A-Za-z0-9_-]+)['"`]\s*\)/g)) {
    if (m[1]) continue;
    const next = (text.slice(m.index + m[0].length, m.index + m[0].length + 200).match(/\.(select|insert|update|upsert|delete)\(/) || [])[1];
    tables.set(m[2], tables.get(m[2]) || (next && next !== 'select'));
  }
  const rpcs = uniq([...text.matchAll(/\.rpc\(\s*['"`]([A-Za-z0-9_]+)['"`]/g)].map((m) => m[1]));
  const named = [...text.matchAll(/\.netlify\/functions\/([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
  if (browser) named.push(...[...text.matchAll(/(?<!getElementById\(\s?)['"`]([a-z0-9]+(?:-[a-z0-9]+)+)(?:\?[^'"`\s]*)?['"`]/g)].map((m) => m[1]));
  const calls = uniq(named).filter((n) => fnNames.has(n) && n !== self).sort();
  for (const [t, writes] of tables) {
    if (!tableIndex.has(t)) tableIndex.set(t, { writers: new Set(), readers: new Set() });
    tableIndex.get(t)[writes ? 'writers' : 'readers'].add(label);
  }
  for (const r of rpcs) rpcIndex.set(r, (rpcIndex.get(r) || new Set()).add(label));
  for (const c of calls) calledBy.get(c).add(label);
  return { calls };
}

const tableIndex = new Map(); // table -> { writers: Set, readers: Set }
const rpcIndex = new Map();   // rpc -> Set of files

// ---- Read everything first, so every "used by" below is complete ----
const scriptFiles = walk(path.join(pub, 'js'), '.js');
const scriptName = (f) => path.relative(path.join(pub, 'js'), f).split(path.sep).join('/');
const loadedBy = new Map(scriptFiles.map((f) => [scriptName(f), new Set()]));
// A script named in quotes ('/js/x.js' in a page or script, 'public/js/x' in a server require).
const jsRefs = (text) => uniq([
  ...[...text.matchAll(/['"`]\/js\/([A-Za-z0-9_/-]+\.js)/g)].map((m) => m[1]),
  ...[...text.matchAll(/public\/js\/([A-Za-z0-9_/-]+?)(?:\.js)?['"`]/g)].map((m) => `${m[1]}.js`),
]).filter((n) => loadedBy.has(n));

const pages = walk(pub, '.html').filter((p) => path.dirname(p) === pub).map((f) => {
  const name = path.basename(f);
  const html = read(f);
  const tags = uniq([...html.matchAll(/<script[^>]*\ssrc="\/js\/([^"?#]+)/g)].map((m) => m[1])).filter((n) => loadedBy.has(n));
  const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
  const later = jsRefs(inline).filter((n) => !tags.includes(n));
  for (const n of [...tags, ...later]) loadedBy.get(n).add(name);
  return { name, title: ((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim(), tags, later, inline, ...uses(inline, name, { browser: true }) };
});

const scripts = scriptFiles.map((f) => {
  const name = scriptName(f);
  const text = read(f);
  for (const n of jsRefs(text)) if (n !== name) loadedBy.get(n).add(name);
  return { name, text, ...uses(text, `js/${name}`, { browser: true }) };
});
const sw = path.join(pub, 'sw.js');
if (fs.existsSync(sw)) for (const n of jsRefs(read(sw))) loadedBy.get(n).add('sw.js');

const sharedDir = path.join(fnDir, '_shared');
const sharedFiles = walk(sharedDir, '.js');
const sharedUsedBy = new Map(sharedFiles.map((f) => [path.basename(f, '.js'), new Set()]));
const sharedRefs = (text, prefix) => uniq([...text.matchAll(new RegExp(`require\\(\\s*['"]${prefix}([A-Za-z0-9_-]+)(?:\\.js)?['"]\\s*\\)`, 'g'))].map((m) => m[1])).filter((n) => sharedUsedBy.has(n));

// netlify.toml, a line at a time: the [functions.<name>] block a schedule line sits in.
const schedules = new Map();
{
  const toml = fs.existsSync(path.join(root, 'netlify.toml')) ? read(path.join(root, 'netlify.toml')) : '';
  let section = null;
  for (const raw of toml.split('\n')) {
    const line = raw.trim();
    const head = line.match(/^\[+([^\]]+)\]+/);
    if (head) { section = (head[1].trim().match(/^functions\.["']?([A-Za-z0-9_-]+)["']?$/) || [])[1] || null; continue; }
    const when = line.match(/^schedule\s*=\s*["']([^"']+)["']/);
    if (when && section) schedules.set(section, when[1]);
  }
}

const functions = fnFiles.map((f) => {
  const name = path.basename(f, '.js');
  const text = read(f);
  const shared = sharedRefs(text, '\\./_shared/').sort();
  for (const n of shared) sharedUsedBy.get(n).add(name);
  for (const n of jsRefs(text)) loadedBy.get(n).add(`fn ${name}`);
  return {
    name, text, shared,
    guards: uniq(text.match(/\brequire[A-Z][A-Za-z]+\b/g) || []).sort(),
    when: schedules.get(name) || (text.match(/schedule:\s*['"]([^'"]+)['"]/) || [])[1],
    ...uses(text, `fn ${name}`, { self: name }),
  };
});

const shared = sharedFiles.map((f) => {
  const name = path.basename(f, '.js');
  const text = read(f);
  for (const n of sharedRefs(text, '\\./')) if (n !== name) sharedUsedBy.get(n).add(`_shared/${name}`);
  for (const n of jsRefs(text)) loadedBy.get(n).add(`_shared/${name}`);
  return { name, text, ...uses(text, `_shared/${name}`) };
});

// ---- Write it out ----
const few = (set, max, many) => { const a = [...set].sort(); return a.length > max ? `${a.length} ${many}` : a.length ? a.join(', ') : 'nothing found'; };
const out = [];
out.push('# Code map', '',
  'Written by `npm run docs` (`scripts/code-map.js`) from the code. Never edit it by hand; `npm run check` fails when it is out of date. If a merge clashes in this file, take either side and run `npm run docs`.', '',
  '**Search this file, do not read it top to bottom.** Look up a page, script, function, table or RPC by name: `grep -n "purchase_orders" docs/MAP.md`. Each script and function carries what its own header comment says it is for, so this is also the place to check whether something already exists before writing it. A description that reads badly is fixed in the file\'s header comment.', '',
  'Sections: Pages, Browser scripts, Netlify functions, Shared function code, Tables, RPCs. Names: `fn x` is `netlify/functions/x.js`, `_shared/x` is under it, `js/x.js` is `public/js/x.js`, a bare `x.html` is that page\'s own inline code.', '',
  'Two things are worked out from the shape of the code and are strong hints, not proof: "writes" in Tables (the call after `.from(...)`: insert, update, upsert, delete) and a page or browser script calling a function (its address, or its name in quotes). A table whose name is held in a variable is not seen, and database functions that write a table are not shown: search `supabase/migrations/` for those.', '');

out.push('## Pages (`public/*.html`)', '');
for (const p of pages) {
  out.push(`### ${p.name}${p.title ? `: ${p.title}` : ''}`, '');
  if (p.tags.length) out.push(`- Loads: ${code(p.tags)}`);
  if (p.later.length) out.push(`- Loads when needed: ${code(p.later)}`);
  if (p.calls.length) out.push(`- Calls functions: ${code(p.calls)}`);
  if (Buffer.byteLength(p.inline) > BIG_INLINE) {
    const marks = uniq([...p.inline.matchAll(/^\s*\/\/ ?(?:-{8,}|={8,}) ?(.+?) ?(?:-{4,}|={4,})\s*$/gm)].map((m) => m[1].replace(/\s*\(.*$/, '').trim()).filter(Boolean));
    if (marks.length) out.push(`- Landmarks in its inline code, in order (search the page for the words): ${marks.join(' · ')}`);
  }
  out.push('');
}

out.push('## Browser scripts (`public/js/`)', '');
for (const s of scripts) {
  const bits = [`**${s.name}**: ${describe(s.text)}`, `Loaded by: ${few(loadedBy.get(s.name), 8, 'pages, scripts and functions')}.`];
  if (s.calls.length) bits.push(`Calls: ${code(s.calls)}.`);
  out.push(`- ${bits.join(' ')}`);
  if (Buffer.byteLength(s.text) > BIG_SCRIPT) {
    const fns = uniq([...s.text.matchAll(/^(?:async\s+)?function\s+([A-Za-z0-9_$]+)/gm), ...s.text.matchAll(/^(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?(?:\(|function)/gm)].map((m) => m[1]));
    out.push('  - Its top-level functions, in order (one a line, so two branches adding one each do not clash):', ...fns.map((n) => `    - ${n}`));
  }
}
out.push('');

out.push('## Netlify functions (`netlify/functions/`)', '',
  'In square brackets: the caller checks the file names (none means it is public by design, a webhook or a scheduled job: check before trusting it). In round brackets: its schedule from `netlify.toml`. "Called by: nothing found" is normal for a webhook, a scheduled job or a link in an email.', '');
for (const f of functions) {
  const bits = [`**${f.name}**${f.guards.length ? ` [${f.guards.join(', ')}]` : ''}${f.when ? ` (${f.when})` : ''}: ${describe(f.text)}`, `Called by: ${few(calledBy.get(f.name), 8, 'files')}.`];
  if (f.calls.length) bits.push(`Calls: ${code(f.calls)}.`);
  if (f.shared.length) bits.push(`Shared: ${f.shared.join(', ')}.`);
  out.push(`- ${bits.join(' ')}`);
}
out.push('');

out.push('## Shared function code (`netlify/functions/_shared/`)', '');
for (const s of shared) {
  const bits = [`**${s.name}**: ${describe(s.text)}`, `Used by: ${few(sharedUsedBy.get(s.name), 6, 'files')}.`];
  if (s.calls.length) bits.push(`Calls: ${code(s.calls)}.`);
  out.push(`- ${bits.join(' ')}`);
}
out.push('');

out.push('## Tables', '');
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

// ---- The same wiring as data: docs/MAP.json ----
// nodes: [id, kind, name, what it is for]. Ids: "x.html", "js/x.js", "fn x", "_shared/x", "t:x" (table),
// "rpc:x", "css/x.css". links: [from id, to id, l|c|u|r|w].
const nodes = [];
const links = [];
const seen = new Set();
const link = (a, b, t) => { const k = `${a}>${b}`; if (a !== b && !seen.has(k)) { seen.add(k); links.push([a, b, t]); } };
const tidyTitle = (t) => t.replace(/\s+-\s+(TEops|Thomson Energy)$/, '');
for (const p of pages) nodes.push([p.name, 'page', p.name, tidyTitle(p.title)]);
for (const s of scripts) nodes.push([`js/${s.name}`, 'script', s.name, describe(s.text)]);
for (const f of functions) nodes.push([`fn ${f.name}`, 'fn', f.name, describe(f.text)]);
for (const s of shared) nodes.push([`_shared/${s.name}`, 'shared', `_shared/${s.name}`, describe(s.text)]);
for (const t of [...tableIndex.keys()].sort()) nodes.push([`t:${t}`, 'table', t, '']);
for (const r of [...rpcIndex.keys()].sort()) nodes.push([`rpc:${r}`, 'rpc', r, '']);
for (const c of walk(path.join(pub, 'css'), '.css')) nodes.push([`css/${path.basename(c)}`, 'style', path.basename(c), describe(read(c))]);
// A label in the indexes above ("x.html", "js/x.js", "fn x", "_shared/x") is already a node id.
for (const p of pages) { for (const n of [...p.tags, ...p.later]) link(p.name, `js/${n}`, 'l'); for (const c of p.calls) link(p.name, `fn ${c}`, 'c'); }
for (const [n, by] of loadedBy) for (const who of by) if (/\.js$/.test(who) && !who.startsWith('fn ') && !who.startsWith('_shared/') && who !== 'sw.js') link(`js/${who}`, `js/${n}`, 'l');
for (const s of scripts) for (const c of s.calls) link(`js/${s.name}`, `fn ${c}`, 'c');
for (const f of functions) { for (const c of f.calls) link(`fn ${f.name}`, `fn ${c}`, 'c'); for (const n of f.shared) link(`fn ${f.name}`, `_shared/${n}`, 'u'); }
for (const [n, by] of sharedUsedBy) for (const who of by) if (who.startsWith('_shared/')) link(who, `_shared/${n}`, 'u');
for (const s of shared) for (const c of s.calls) link(`_shared/${s.name}`, `fn ${c}`, 'c');
for (const [t, { writers, readers }] of [...tableIndex].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  for (const w of [...writers].sort()) link(w, `t:${t}`, 'w');
  for (const r of [...readers].sort()) if (!writers.has(r)) link(r, `t:${t}`, 'r');
}
for (const [r, by] of [...rpcIndex].sort((a, b) => (a[0] < b[0] ? -1 : 1))) for (const who of [...by].sort()) link(who, `rpc:${r}`, 'c');
const ids = new Set(nodes.map((n) => n[0]));
const json = `{\n"nodes": [\n${nodes.map((n) => JSON.stringify(n)).join(',\n')}\n],\n"links": [\n${links.filter(([a, b]) => ids.has(a) && ids.has(b)).map((l) => JSON.stringify(l)).join(',\n')}\n]\n}\n`;

const next = out.join('\n');
const stale = !fs.existsSync(mapFile) || read(mapFile) !== next;
const staleJson = !fs.existsSync(jsonFile) || read(jsonFile) !== json;
if (write && stale) fs.writeFileSync(mapFile, next);
if (write && staleJson) fs.writeFileSync(jsonFile, json);
if (!write && stale) console.error('MAP docs/MAP.md is out of date: run npm run docs and commit the result');
if (!write && staleJson) console.error('MAP docs/MAP.json is out of date: run npm run docs and commit the result');
if (require.main === module) {
  console.log(`code-map: ${tableIndex.size} tables, ${rpcIndex.size} RPCs${write ? (stale || staleJson ? ', docs/MAP.md and MAP.json written' : ', docs/MAP.md and MAP.json already current') : ''}`);
  process.exit(!write && (stale || staleJson) ? 1 : 0);
}
module.exports = { stale: !write && (stale || staleJson) };
