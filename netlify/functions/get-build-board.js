// GET /.netlify/functions/get-build-board
// Admin only. The Build board page (build-board.html, backlog items 149, 163 and 164): every item
// on one track by where it is at (reported, planned, needs the owner's yes, ready to build,
// building, on staging, live), the map of what each one touches, the plans best built together,
// the reports best planned together, the batches, the owner's to-dos and the open pull requests
// with their check. Reads the docs every chat already keeps from GitHub on both branches (main is
// live, staging is the next release), through _shared/github-docs.js, so the board is current the
// moment a PR merges. Writes nothing.
//   ?key=<key>  the page already has the map with that key: leave it out (the refresh every minute).
//   ?file=backlog/149-build-board.md&ref=staging  returns that item's plan as text.

const crypto = require('crypto');
const { requireAdmin } = require('./_shared/require-admin');
const { buildBoard } = require('./_shared/build-board');
const { buildMap } = require('./_shared/build-map');
const { readRepoFile, openPulls } = require('./_shared/github-docs');

const ITEM_FILE = /^(archive\/)?backlog\/\d{3}[a-z]?-[a-z0-9-]+\.md$/;
const json = (statusCode, body) => ({ statusCode, headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

// The docs the board is made from: [ref, file, extra]. An extra that GitHub refuses reads as ''
// and the board loads without it; the backlog files themselves must read.
const SOURCES = [
  ['main', 'docs/IDEAS_BACKLOG.md'], ['staging', 'docs/IDEAS_BACKLOG.md'], ['main', 'docs/BUILT.md'], ['staging', 'docs/BUILT.md'],
  ['main', 'docs/OWNER_TODOS.md'], ['main', 'docs/BATCHES.md'],
  ['main', 'docs/MAP.json', true], ['staging', 'docs/MAP.json', true], ['main', 'docs/TOUCHES.json', true], ['staging', 'docs/TOUCHES.json', true],
  ['main', 'docs/PAGE_WORDS.json', true], ['staging', 'docs/PAGE_WORDS.json', true], ['main', 'BUGS_AND_UPDATES.md', true],
];

// The last board worked out, kept while this function stays warm: when no doc changed (the usual
// minute) it is answered again as it is.
let last = null;
function boardFrom(texts) {
  if (last && last.texts.every((t, i) => t === texts[i])) return last.board;
  const [mainIndex, stagingIndex, mainBuilt, stagingBuilt, todos, batches, mainMap, stagingMap, touchesMain, touchesStaging, mainWords, stagingWords, reports] = texts;
  const board = buildBoard({ mainIndex, stagingIndex, mainBuilt, stagingBuilt, todos, batches });
  // The wiring of the next release (staging), since items on staging touch files main does not have yet.
  const mapText = stagingMap || mainMap;
  const mapped = buildMap(board, { map: mapText, touchesMain, touchesStaging, reports, words: mainWords || stagingWords });
  last = { texts, board: { key: crypto.createHash('sha1').update(mapText).digest('hex').slice(0, 12), ...mapped, batches: board.batches, todos: board.todos } };
  return last.board;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireAdmin(event);
  if (!auth) return json(403, { ok: false, error: 'Not authorized' });
  try {
    const q = event.queryStringParameters || {};
    if (q.file) {
      if (!ITEM_FILE.test(q.file)) return json(400, { ok: false, error: 'Not a backlog item' });
      const text = await readRepoFile(q.ref === 'staging' ? 'staging' : 'main', `docs/${q.file}`);
      return text ? json(200, { ok: true, text }) : json(404, { ok: false, error: 'That item has moved. Refresh the board.' });
    }
    const [pulls, ...texts] = await Promise.all([
      openPulls(),
      ...SOURCES.map(([ref, file, extra]) => (extra ? readRepoFile(ref, file).catch((err) => { console.error('get-build-board:', err.message); return ''; }) : readRepoFile(ref, file))),
    ]);
    const { map, ...board } = boardFrom(texts);
    return json(200, { ok: true, live: !!process.env.GITHUB_TOKEN, ...board, ...(q.key !== board.key && { map }), pulls });
  } catch (err) {
    console.error('get-build-board failed:', err.message);
    return json(502, { ok: false, error: 'Could not read the backlog from GitHub. Try again in a minute.' });
  }
};
