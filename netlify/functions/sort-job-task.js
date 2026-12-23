// POST { action, ... }   (any active staff login)
//
// The Add task screen's helper (backlog item 201, js/task-panel.js). Saves nothing: the person checks
// what comes back and the page saves the task.
//   { action: 'sort', said, list }   what was said or typed, sorted into the task, its subtasks and
//       things to bring. list is the one the screen is on: 'leaving' | 'onsite' | 'other'.
//       Returns { ok, sorted: { task, subtasks: [{ text, list: 'leaving' | 'onsite' }], bring: [text] } }.
//   { action: 'gear', text }         is this line, typed on the On site list, a thing to bring and not
//       work? Returns { ok, bring: true | false }.
// Key: Settings > API Keys (anthropic). Sorting: _shared/job-task-sort.js.

const { requireActiveUser } = require('./_shared/require-active-user');
const { getIntegrationKey } = require('./_shared/get-integration-key');
const { sortJobTask, isGear } = require('./_shared/job-task-sort');

const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });
const words = (s) => (typeof s === 'string' ? s.trim() : '');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return json(403, { ok: false, error: 'Not signed in' });

  try {
    const { action, said, list, text } = JSON.parse(event.body || '{}');

    if (action === 'sort') {
      if (!words(said)) return json(400, { ok: false, error: 'Say or type the task first.' });
      return json(200, { ok: true, sorted: await sortJobTask(await getIntegrationKey('anthropic'), { said: words(said), list }) });
    }

    if (action === 'gear') {
      if (!words(text)) return json(400, { ok: false, error: 'Type the task first.' });
      return json(200, { ok: true, bring: await isGear(await getIntegrationKey('anthropic'), words(text)) });
    }

    return json(400, { ok: false, error: 'Unknown action' });
  } catch (err) {
    console.error(err);
    return json(500, { ok: false, error: err.message });
  }
};
