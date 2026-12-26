// The Add task helper (backlog item 201).
//   sortJobTask(apiKey, { said, list })  what a person said or typed on the Add task screen, sorted into
//                                        { task, subtasks: [text], bring: [text] }. There is either a task
//                                        (gear for it is among its subtasks) or a bring list, never both.
//   askClaude(apiKey, schema, prompt)    one question with a structured answer (also _shared/job-pack-read.js)
// Used by netlify/functions/sort-job-task.js and the eval set in agents/evals/sort-job-task/.
// Reads nothing and writes nothing itself. Prompt: agents/prompts/sort-job-task.js.

const fetch = require('node-fetch');
const { quickJson, claudeText, safeSlice } = require('./claude-json');
const { JOB_TASK_SORT_PROMPT } = require('../../../agents/prompts/sort-job-task.js');

const SAID_CHARS = 6000; // three minutes of talking, the same as the site report
const TASK_CHARS = 300;
const LINE_CHARS = 200;
const MAX_LINES = 30;
const LIST_NAMES = { onsite: 'On site checklist', handover: 'Handover paperwork', next: 'Saved for next visit', prejob: 'Office' };

const SORT_SCHEMA = {
  type: 'object',
  properties: {
    task: { type: 'string' },
    subtasks: { type: 'array', items: { type: 'string' } },
    bring: { type: 'array', items: { type: 'string' } },
  },
  required: ['task', 'subtasks', 'bring'],
  additionalProperties: false,
};
// The person's words, cut to size, unable to close the quotes they sit in. Put in with a function so a
// "$&" in them is only text.
const fill = (prompt, name, words, max) => prompt.replace(`{{${name}}}`, () => safeSlice(String(words || '').trim(), max).replace(/"{3,}/g, '"'));

const sortPrompt = ({ said, list }) => fill(JOB_TASK_SORT_PROMPT.replace('{{list}}', LIST_NAMES[list] || LIST_NAMES.prejob), 'said', said, SAID_CHARS);

// One line: spaces tidied, no em dash, first letter a capital, cut to size. Anything but text is ''.
function tidy(s, max) {
  const line = safeSlice((typeof s === 'string' ? s : '').replace(/\s*\u2014\s*/g, ', ').replace(/\s+/g, ' ').trim(), max).trim();
  return line.charAt(0).toUpperCase() + line.slice(1);
}

// What the page gets: blank, repeated and odd lines dropped, and never both a task and a bring list.
function cleanSort(raw) {
  const answer = raw || {};
  const seen = new Set();
  const lines = (a) => (Array.isArray(a) ? a : []).map((l) => tidy(l, LINE_CHARS)).filter((l) => {
    const key = l.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const task = tidy(answer.task, TASK_CHARS);
  const all = [...lines(answer.subtasks), ...lines(answer.bring)].slice(0, MAX_LINES);
  return task ? { task, subtasks: all, bring: [] } : { task: '', subtasks: [], bring: all };
}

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

module.exports = { sortJobTask, askClaude, sortPrompt, cleanSort };
