// GET /.netlify/functions/get-build-board
// Admin only. The Build board page (build-board.html, backlog items 149 and 163): what is waiting
// on the owner, ready to build (in batches), building or on staging, planned, and live. Reads the
// docs every chat already keeps, straight from GitHub on both branches (main is live, staging is
// the next release), so the board is current the moment a PR merges, with no copy to go stale.
// Also lists the open pull requests (who has what pushed and not merged). Writes nothing.
//   ?file=backlog/149-build-board.md&ref=staging  returns that item's plan as text.
// Needs GITHUB_TOKEN (production only, docs/ENV_VARS.md). Without it (the staging site) it reads
// the docs this deploy was built from instead, so staging shows staging's own board.

const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const { requireAdmin } = require('./_shared/require-admin');
const { buildBoard, parsePulls } = require('./_shared/build-board');

const REPO = 'ThomsonEnergy/thomson-projects';
const ITEM_FILE = /^(archive\/)?backlog\/\d{3}[a-z]?-[a-z0-9-]+\.md$/;
const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });

// One docs file as text, '' when that branch does not have it.
async function readDoc(ref, file) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    const local = [path.join(__dirname, '..', '..', 'docs', file), path.join(process.cwd(), 'docs', file)].find((f) => fs.existsSync(f));
    return local ? fs.readFileSync(local, 'utf8') : '';
  }
  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/docs/${file}?ref=${ref}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json', 'User-Agent': 'teops-build-board' },
  });
  if (res.status === 404) return '';
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for docs/${file} on ${ref}`);
  return res.text();
}

// Open pull requests, so each person sees what the other's chats have pushed before it merges.
// An extra, never the board itself: no token (the staging site) or a refusal gives an empty list.
async function readPulls() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return [];
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/pulls?state=open&per_page=50`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'teops-build-board' },
    });
    if (!res.ok) { console.error('get-build-board: open pull requests answered', res.status); return []; }
    return parsePulls(await res.json());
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
      const text = await readDoc(q.ref === 'staging' ? 'staging' : 'main', q.file);
      return text ? json(200, { ok: true, text }) : json(404, { ok: false, error: 'That item has moved. Refresh the board.' });
    }
    const [mainIndex, stagingIndex, mainBuilt, stagingBuilt, todos, batches, pulls] = await Promise.all([
      readDoc('main', 'IDEAS_BACKLOG.md'), readDoc('staging', 'IDEAS_BACKLOG.md'),
      readDoc('main', 'BUILT.md'), readDoc('staging', 'BUILT.md'), readDoc('main', 'OWNER_TODOS.md'), readDoc('main', 'BATCHES.md'), readPulls(),
    ]);
    return json(200, { ok: true, live: !!process.env.GITHUB_TOKEN, pulls, ...buildBoard({ mainIndex, stagingIndex, mainBuilt, stagingBuilt, todos, batches }) });
  } catch (err) {
    console.error('get-build-board failed:', err.message);
    return json(502, { ok: false, error: 'Could not read the backlog from GitHub. Try again in a minute.' });
  }
};
