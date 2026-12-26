// Before you leave (backlog item 217): the gear the AI finds on a job's checklists.
//   readPacks(admin, projectIds, getKey)  looks at the open lines of On site checklist and Saved for next
//       visit on these jobs. A line is read once, and again only when its words change. Returns
//       { rows, unread, unreadJobs }: rows are job_pack_reads for the lines open now, unread is how many could not be
//       read (no key, no answer) and unreadJobs the jobs they are on, so nobody calls a list empty when it
//       was not looked at. Never throws for the AI, only for the database.
//   packsIn(apiKey, lines)  the question itself: [{ words, under }] in, [{ things, whole }] out, in order.
// Used by netlify/functions/job-pack.js, remind-before-leaving.js and agents/evals/job-pack/.
// Writes job_pack_reads through job_pack_save. Prompt: agents/prompts/job-pack.js.

const { titleOf, gearLines } = require('../../../public/js/task-core.js');
const { safeSlice } = require('./claude-json');
const { askClaude } = require('./job-task-sort');
const { JOB_PACK_PROMPT } = require('../../../agents/prompts/job-pack.js');

const LINES = 40; // in one question
const LINE_CHARS = 300;
const THING_CHARS = 120;
const MAX_THINGS = 12;

const PACK_SCHEMA = {
  type: 'object',
  properties: {
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: { n: { type: 'integer' }, things: { type: 'array', items: { type: 'string' } }, whole: { type: 'boolean' } },
        required: ['n', 'things', 'whole'],
        additionalProperties: false,
      },
    },
  },
  required: ['lines'],
  additionalProperties: false,
};

const packPrompt = (lines) => JOB_PACK_PROMPT.replace('{{lines}}', () => JSON.stringify(lines.map((l, i) => ({
  n: i + 1, line: safeSlice(String(l.words || ''), LINE_CHARS), ...(l.under ? { under: safeSlice(l.under, 120) } : {}),
}))));

// To hold an answer up against its line
const tokens = (s) => String(s).toLowerCase().match(/[a-z0-9]+/g) || [];
// The same word, or its spelling put right ("sillicone"): one letter out, two in a long word. Never a size.
function near(a, b) {
  if (a === b) return true;
  const most = Math.min(a.length, b.length) >= 8 ? 2 : 1;
  if (Math.min(a.length, b.length) < 5 || /\d/.test(a + b) || Math.abs(a.length - b.length) > most) return false;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length] <= most;
}
// One answer a line, in order. A line left out of the answer is null: not read, never "nothing to pack".
// A thing with a word that is not on its line was made up, and is dropped.
function cleanPacks(raw, lines) {
  const answers = raw && Array.isArray(raw.lines) ? raw.lines : [];
  return lines.map((l, i) => {
    const a = answers.find((x) => x && x.n === i + 1);
    if (!a || !Array.isArray(a.things)) return null;
    const said = tokens(l.words), seen = new Set();
    const things = a.things.filter((t) => typeof t === 'string').map((t) => {
      const s = safeSlice(t.replace(/\s*\u2014\s*/g, ', ').replace(/\s+/g, ' ').trim(), THING_CHARS);
      return s.charAt(0).toUpperCase() + s.slice(1);
    }).filter((t) => {
      const words = tokens(t), key = words.join(' ');
      if (!words.length || seen.has(key) || !words.every((w) => said.some((x) => near(w, x)))) return false;
      seen.add(key);
      return true;
    }).slice(0, MAX_THINGS);
    return { things, whole: things.length > 0 && a.whole === true };
  });
}
const packsIn = async (apiKey, lines) => cleanPacks(await askClaude(apiKey, PACK_SCHEMA, packPrompt(lines)), lines);

async function readPacks(admin, projectIds, getKey) {
  const read = async (query) => { const { data, error } = await query; if (error) throw error; return data || []; };
  const tasks = await read(admin.from('job_tasks').select('id, project_id, parent_task_id, description, task_type, for_next_visit, source_task_id, completed, sort_order, created_at')
    .in('project_id', projectIds).eq('completed', false));
  const lines = gearLines(tasks).map((t) => {
    const parent = tasks.find((p) => p.id === t.parent_task_id);
    return { id: t.id, project_id: t.project_id, description: t.description, words: titleOf(t), under: parent ? titleOf(parent) : '' };
  });
  const ids = new Map(lines.map((l) => [l.id, l]));
  const saved = async () => (await read(admin.from('job_pack_reads').select('task_id, project_id, words, things, whole, packed_by, packed_at, profiles(full_name)').in('project_id', projectIds)))
    .filter((r) => ids.has(r.task_id) && ids.get(r.task_id).description === r.words);
  const inOrder = (rows) => rows.sort((a, b) => lines.findIndex((l) => l.id === a.task_id) - lines.findIndex((l) => l.id === b.task_id));
  let rows = inOrder(await saved());
  const known = new Set(rows.map((r) => r.task_id));
  const left = lines.filter((l) => !known.has(l.id));
  if (!left.length) return { rows, unread: 0, unreadJobs: [] };

  const batches = [];
  for (let i = 0; i < left.length; i += LINES) batches.push(left.slice(i, i + LINES));
  let key = null;
  try { key = await getKey(); } catch (err) { console.error('job-pack:', err.message); }
  if (key) {
    await Promise.all(batches.map(async (batch) => {
      try {
        const found = await packsIn(key, batch);
        const { error } = await admin.rpc('job_pack_save', { p_rows: batch.flatMap((l, i) => (found[i] ? [{ task_id: l.id, words: l.description, ...found[i] }] : [])) });
        if (error) throw error;
      } catch (err) { console.error('job-pack:', err.message); }
    }));
    rows = inOrder(await saved());
  }
  const missed = lines.filter((l) => !rows.some((r) => r.task_id === l.id));
  return { rows, unread: missed.length, unreadJobs: [...new Set(missed.map((l) => l.project_id))] };
}

module.exports = { readPacks, packsIn, packPrompt, cleanPacks };
