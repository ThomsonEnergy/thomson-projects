// POST { projectIds: [id] }   (any active staff login)
//
// Reads the checklist lines of these jobs that the AI has not seen yet, for Before you leave on the job,
// Home and My Day (backlog item 217, js/job-pack.js). The page asks only when it finds such a line.
// Returns { ok, rows, unread }: rows are job_pack_reads, unread is how many lines could not be read.
// Key: Settings > API Keys (anthropic). How: _shared/job-pack-read.js.

const { requireActiveUser } = require('./_shared/require-active-user');
const { getIntegrationKey } = require('./_shared/get-integration-key');
const { readPacks } = require('./_shared/job-pack-read');

const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });
const MAX_JOBS = 12; // a person's bookings today and tomorrow

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return json(403, { ok: false, error: 'Not signed in' });
  try {
    const { projectIds } = JSON.parse(event.body || '{}');
    const ids = [...new Set(Array.isArray(projectIds) ? projectIds : [])].filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, MAX_JOBS);
    if (!ids.length) return json(400, { ok: false, error: 'Which job?' });
    const { rows, unread } = await readPacks(auth.supabaseAdmin, ids, () => getIntegrationKey('anthropic'));
    return json(200, { ok: true, rows, unread });
  } catch (err) {
    console.error(err);
    return json(500, { ok: false, error: 'Could not check the lists for gear' });
  }
};
