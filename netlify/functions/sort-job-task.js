// POST { said, list }   (any active staff login)
//
// The Add task screen's helper (backlog item 201, js/task-panel.js): what was said, sorted into the task,
// its subtasks and things to bring. list is the one the screen is on: 'onsite' | 'handover' | 'prejob' |
// 'next'. Saves nothing: the person checks what comes back and the page saves the task.
// Returns { ok, sorted: { task, subtasks: [text], bring: [text] } }: a task, or things to bring, never both.
// Key: Settings > API Keys (anthropic). Sorting: _shared/job-task-sort.js.

const { requireActiveUser } = require('./_shared/require-active-user');
const { getIntegrationKey } = require('./_shared/get-integration-key');
const { sortJobTask } = require('./_shared/job-task-sort');

const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return json(403, { ok: false, error: 'Not signed in' });

  try {
    const { said, list } = JSON.parse(event.body || '{}');
    if (typeof said !== 'string' || !said.trim()) return json(400, { ok: false, error: 'Say or type the task first.' });
    return json(200, { ok: true, sorted: await sortJobTask(await getIntegrationKey('anthropic'), { said: said.trim(), list }) });
  } catch (err) {
    console.error(err);
    return json(500, { ok: false, error: err.message });
  }
};
