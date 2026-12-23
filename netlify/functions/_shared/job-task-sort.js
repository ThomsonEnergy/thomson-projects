// The Add task helper (backlog item 201). Two small questions to the AI:
//   sortJobTask(apiKey, { said, list })  what a person said or typed on the Add task screen, sorted into
//                                        { task, subtasks: [{ text, list }], bring: [text] }. There is
//                                        either a task (with any gear as 'leaving' subtasks) or a bring
//                                        list, never both.
//   isGear(apiKey, text)                 is one typed line a thing to bring, not work? true or false.
// Used by netlify/functions/sort-job-task.js and the eval set in agents/evals/sort-job-task/.
// Reads nothing and writes nothing itself. Prompts: agents/prompts/sort-job-task.js.

const fetch = require('node-fetch');
const { quickJson, claudeText, safeSlice } = require('./claude-json');
const { JOB_TASK_SORT_PROMPT, JOB_TASK_GEAR_PROMPT } = require('../../../agents/prompts/sort-job-task.js');

const SAID_CHARS = 6000; // three minutes of talking, the same as the site report
const TASK_CHARS = 300;
const LINE_CHARS = 200;
const MAX_LINES = 30;
const LIST_NAMES = { leaving: 'Before you leave', onsite: 'On site checklist', other: 'Other tasks (office, handover)' };

const SORT_SCHEMA = {
  type: 'object',
  properties: {
    task: { type: 'string' },
    subtasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: { text: { type: 'string' }, list: { type: 'string', enum: ['leaving', 'onsite'] } },
        required: ['text', 'list'],
        additionalProperties: false,
      },
    },
    bring: { type: 'array', items: { type: 'string' } },
  },
  required: ['task', 'subtasks', 'bring'],
  additionalProperties: false,
};
const GEAR_SCHEMA = {
  type: 'object',
  properties: { bring: { type: 'boolean' } },
  required: ['bring'],
  additionalProperties: false,
};

// The person's words, cut to size, unable to close the quotes they sit in. Put in with a function so a
// "$&" in them is only text.
const fill = (prompt, name, words, max) => prompt.replace(`{{${name}}}`, () => safeSlice(String(words || '').trim(), max).replace(/"{3,}/g, '"'));

const sortPrompt = ({ said, list }) => fill(JOB_TASK_SORT_PROMPT.replace('{{list}}', LIST_NAMES[list] || LIST_NAMES.other), 'said', said, SAID_CHARS);
const gearPrompt = (text) => fill(JOB_TASK_GEAR_PROMPT, 'text', text, TASK_CHARS);

// One line: spaces tidied, no em dash, first letter a capital, cut to size. Anything but text is ''.
function tidy(s, max) {
  const line = safeSlice((typeof s === 'string' ? s : '').replace(/\s*\u2014\s*/g, ', ').replace(/\s+/g, ' ').trim(), max).trim();
  return line.charAt(0).toUpperCase() + line.slice(1);
}

// What the page gets: blank, repeated and odd lines dropped, and never both a task and a bring list.
function cleanSort(raw) {
  const answer = raw || {};
  const seen = new Set();
  const lines = (a, toLine) => (Array.isArray(a) ? a : []).map(toLine).filter((l) => {
    const key = l.text.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  let task = tidy(answer.task, TASK_CHARS);
  let subtasks = lines(answer.subtasks, (s) => ({ text: tidy(s && s.text, LINE_CHARS), list: s && s.list === 'leaving' ? 'leaving' : 'onsite' }));
  const bring = lines(answer.bring, (b) => ({ text: tidy(b, LINE_CHARS), list: 'leaving' }));
  if (!task) {
    // Steps with no task over them: the first one is the task, so no work is lost.
    const step = subtasks.find((s) => s.list === 'onsite');
    if (step) { task = step.text; subtasks = subtasks.filter((s) => s !== step); }
  }
  const all = [...subtasks, ...bring].slice(0, MAX_LINES);
  return task ? { task, subtasks: all, bring: [] } : { task: '', subtasks: [], bring: all.map((l) => l.text) };
}

// Only a clear yes is a yes: a wrong one nags the person.
const cleanGear = (raw) => !!raw && raw.bring === true;

async function askClaude(apiKey, schema, prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: quickJson({
      model: 'claude-sonnet-5-5',
      output_config: { format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Anthropic API error: ${res.status} ${errText.slice(0, 300)}`);
  }
  return JSON.parse(claudeText(await res.json()));
}

const sortJobTask = async (apiKey, { said, list }) => cleanSort(await askClaude(apiKey, SORT_SCHEMA, sortPrompt({ said, list })));
const isGear = async (apiKey, text) => cleanGear(await askClaude(apiKey, GEAR_SCHEMA, gearPrompt(text)));

module.exports = { sortJobTask, isGear, sortPrompt, gearPrompt, cleanSort, cleanGear };
