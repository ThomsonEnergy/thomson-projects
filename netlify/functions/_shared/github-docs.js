// Reads this repo on GitHub for the Build board (backlog items 149, 155 and 164): one file on a
// branch, and the open pull requests with their "check" result. Read only. Called by
// get-build-board.js. Needs GITHUB_TOKEN (production only, docs/ENV_VARS.md); without it (the
// staging site) a file comes from the copy this deploy was built from (netlify.toml
// included_files) and there are no pull requests.
// Kept while the function stays warm: each file's last copy and ETag, so the board's refresh every
// minute costs GitHub a "not changed" (free) instead of the whole file, and each passed check.

const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const { parsePulls } = require('./build-board');

const REPO = 'ThomsonEnergy/thomson-projects';
const headers = (accept) => ({ Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: accept, 'User-Agent': 'teops-build-board' });
const seen = new Map();   // "ref:file" -> { etag, text }, or the deploy's own copy by file
const passed = new Set(); // commits whose check passed (a pass never changes; a failure can be re-run)

// One repo file as text ('docs/BATCHES.md', 'BUGS_AND_UPDATES.md'), '' when that branch does not have it.
async function readRepoFile(ref, file) {
  if (!process.env.GITHUB_TOKEN) {
    if (!seen.has(file)) {
      // Up from _shared/ in the repo, up from the function when bundled into one file, or the working folder.
      const local = [path.join(__dirname, '..', '..', '..', file), path.join(__dirname, '..', '..', file), path.join(process.cwd(), file)].find((f) => fs.existsSync(f));
      seen.set(file, { text: local ? fs.readFileSync(local, 'utf8') : '' });
    }
    return seen.get(file).text;
  }
  const key = `${ref}:${file}`;
  const last = seen.get(key);
  // A failed read gives back the last good copy, so one bad minute does not empty the board.
  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${file}?ref=${ref}`, {
    headers: { ...headers('application/vnd.github.raw+json'), ...(last && { 'If-None-Match': last.etag }) },
  }).catch((err) => { if (!last) throw err; return null; });
  if (!res || (res.status === 304 && last)) return last.text;
  if (res.status === 404) return '';
  if (!res.ok) {
    if (last) return last.text;
    throw new Error(`GitHub answered ${res.status} for ${file} on ${ref}`);
  }
  const text = await res.text();
  if (res.headers.get('etag')) seen.set(key, { etag: res.headers.get('etag'), text });
  return text;
}

// The "check" run on a commit: green, red, running, or none.
async function checkOf(sha) {
  if (!sha) return 'none';
  if (passed.has(sha)) return 'green';
  const res = await fetch(`https://api.github.com/repos/${REPO}/commits/${sha}/check-runs?check_name=check&per_page=10`, { headers: headers('application/vnd.github+json') });
  if (!res.ok) return 'none';
  const runs = (await res.json()).check_runs || [];
  if (!runs.length) return 'none';
  if (runs.some((r) => r.status !== 'completed')) return 'running';
  const last = runs.sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at)))[0];
  if (last.conclusion === 'success') { if (passed.size > 300) passed.clear(); passed.add(sha); return 'green'; }
  return ['neutral', 'skipped', 'cancelled'].includes(last.conclusion) ? 'none' : 'red';
}

// Open pull requests with their check, so each person sees what the other's chats have pushed
// before it merges. An extra, never the board itself: no token or a refusal gives an empty list.
async function openPulls() {
  if (!process.env.GITHUB_TOKEN) return [];
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/pulls?state=open&per_page=50`, { headers: headers('application/vnd.github+json') });
    if (!res.ok) { console.error('github-docs: open pull requests answered', res.status); return []; }
    const pulls = parsePulls(await res.json());
    const states = await Promise.all(pulls.map((p) => (p.draft ? 'none' : checkOf(p.sha).catch(() => 'none'))));
    return pulls.map(({ sha, ...p }, i) => ({ ...p, check: states[i] }));
  } catch (err) { console.error('github-docs: open pull requests failed:', err.message); return []; }
}

module.exports = { readRepoFile, openPulls };
