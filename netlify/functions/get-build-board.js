// GET /.netlify/functions/get-build-board
// Admin only. The Build board page (build-board.html, backlog items 149, 163 and 164): every item
// on one track by where it is at (reported, planned, needs the owner's yes, ready to build,
// building, on staging, live), the map of what each one touches, the plans best built together,
// the reports best planned together, the batches, the owner's to-dos and the open pull requests
// with their check. Reads the docs every chat already keeps, straight from GitHub on both branches
// (main is live, staging is the next release), so the board is current the moment a PR merges.
// Writes nothing.
//   ?key=<key>  the page already has the map with that key: leave it out (the refresh every minute).
//   ?file=backlog/149-build-board.md&ref=staging  returns that item's plan as text.
// Needs GITHUB_TOKEN (production only, docs/ENV_VARS.md). Without it (the staging site) it reads
// the files this deploy was built from instead (netlify.toml included_files), so staging shows
// staging's own board, with no pull requests.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const fetch = require('node-fetch');
const { requireAdmin } = require('./_shared/require-admin');
const { buildBoard, parsePulls } = require('./_shared/build-board');
const { buildMap } = require('./_shared/build-map');

const REPO = 'ThomsonEnergy/thomson-projects';
const ITEM_FILE = /^(archive\/)?backlog\/\d{3}[a-z]?-[a-z0-9-]+\.md$/;
const json = (statusCode, body) => ({ statusCode, headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const github = (token, accept) => ({ Authorization: `Bearer ${token}`, Accept: accept, 'User-Agent': 'teops-build-board' });

// Kept while this function stays warm: each file's last copy and its ETag, so the refresh every
// minute costs GitHub a "not changed" (free) instead of the whole file.
const seen = new Map();

// One repo file as text ('docs/BATCHES.md', 'BUGS_AND_UPDATES.md'), '' when that branch does not have it.
async function readFile(ref, file) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    const local = [path.join(__dirname, '..', '..', file), path.join(process.cwd(), file)].find((f) => fs.existsSync(f));
    return local ? fs.readFileSync(local, 'utf8') : '';
  }
  const key = `${ref}:${file}`;
  const last = seen.get(key);
  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${file}?ref=${ref}`, {
    headers: { ...github(token, 'application/vnd.github.raw+json'), ...(last && { 'If-None-Match': last.etag }) },
  });
  if (res.status === 304 && last) return last.text;
  if (res.status === 404) return '';
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${file} on ${ref}`);
  const text = await res.text();
  if (res.headers.get('etag')) seen.set(key, { etag: res.headers.get('etag'), text });
  return text;
}

// The "check" run on a pull request's latest commit: green, red, running, or none.
// A pass is kept (it never changes for that commit); a failure is asked again, since it can be re-run.
const checks = new Map();
async function checkOf(token, sha) {
  if (!sha) return 'none';
  if (checks.has(sha)) return checks.get(sha);
  const res = await fetch(`https://api.github.com/repos/${REPO}/commits/${sha}/check-runs?check_name=check&per_page=10`, {
    headers: github(token, 'application/vnd.github+json'),
  });
  if (!res.ok) return 'none';
  const runs = (await res.json()).check_runs || [];
  if (!runs.length) return 'none';
  if (runs.some((r) => r.status !== 'completed')) return 'running';
  const last = runs.sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at)))[0];
  const state = last.conclusion === 'success' ? 'green' : ['neutral', 'skipped', 'cancelled'].includes(last.conclusion) ? 'none' : 'red';
  if (checks.size > 300) checks.clear();
  if (state === 'green') checks.set(sha, state);
  return state;
}

// Open pull requests with their check, so each person sees what the other's chats have pushed
// before it merges. An extra, never the board itself: no token or a refusal gives an empty list.
async function readPulls() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return [];
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/pulls?state=open&per_page=50`, { headers: github(token, 'application/vnd.github+json') });
    if (!res.ok) { console.error('get-build-board: open pull requests answered', res.status); return []; }
    const pulls = parsePulls(await res.json());
    const states = await Promise.all(pulls.map((p) => (p.draft ? 'none' : checkOf(token, p.sha).catch(() => 'none'))));
    return pulls.map(({ sha, ...p }, i) => ({ ...p, check: states[i] }));
  } catch (err) { console.error('get-build-board: open pull requests failed:', err.message); return []; }
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireAdmin(event);
  if (!auth) return json(403, { ok: false, error: 'Not authorized' });
  try {
    const q = event.queryStringParameters || {};
    if (q.file) {
      if (!ITEM_FILE.test(q.file)) return json(400, { ok: false, error: 'Not a backlog item' });
      const text = await readFile(q.ref === 'staging' ? 'staging' : 'main', `docs/${q.file}`);
      return text ? json(200, { ok: true, text }) : json(404, { ok: false, error: 'That item has moved. Refresh the board.' });
    }
    const doc = (ref, name) => readFile(ref, `docs/${name}`);
    // The map, the touches, the word rules and the reports are extras: if GitHub refuses one, the board still loads without it.
    const extra = (ref, file) => readFile(ref, file).catch((err) => { console.error('get-build-board:', err.message); return ''; });
    const [mainIndex, stagingIndex, mainBuilt, stagingBuilt, todos, batches, mainMap, stagingMap, touchesMain, touchesStaging, mainWords, stagingWords, reports, pulls] = await Promise.all([
      doc('main', 'IDEAS_BACKLOG.md'), doc('staging', 'IDEAS_BACKLOG.md'), doc('main', 'BUILT.md'), doc('staging', 'BUILT.md'),
      doc('main', 'OWNER_TODOS.md'), doc('main', 'BATCHES.md'), extra('main', 'docs/MAP.json'), extra('staging', 'docs/MAP.json'),
      extra('main', 'docs/TOUCHES.json'), extra('staging', 'docs/TOUCHES.json'), extra('main', 'docs/PAGE_WORDS.json'), extra('staging', 'docs/PAGE_WORDS.json'),
      extra('main', 'BUGS_AND_UPDATES.md'), readPulls(),
    ]);
    const board = buildBoard({ mainIndex, stagingIndex, mainBuilt, stagingBuilt, todos, batches });
    // The wiring of the next release (staging), since items on staging touch files main does not have yet.
    const mapText = stagingMap || mainMap;
    const key = crypto.createHash('sha1').update(mapText).digest('hex').slice(0, 12);
    const { map, ...rest } = buildMap(board, { map: mapText, touchesMain, touchesStaging, reports, words: mainWords || stagingWords });
    return json(200, {
      ok: true, live: !!process.env.GITHUB_TOKEN, key, ...(q.key !== key && { map }),
      ...rest, batches: board.batches, todos: board.todos, pulls,
    });
  } catch (err) {
    console.error('get-build-board failed:', err.message);
    return json(502, { ok: false, error: 'Could not read the backlog from GitHub. Try again in a minute.' });
  }
};
