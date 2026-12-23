// Runs the Add task sorter's checks (backlog item 201).
//
//   node agents/evals/sort-job-task/run.js                        the code's own rules, no API call
//   ANTHROPIC_API_KEY=... node agents/evals/sort-job-task/run.js  and the model over cases.json
//
// The key is the one in the api_keys table (Settings > API Keys); copy it into the environment for
// the run, never into the repo. No client name, phone or address goes in cases.json.
const path = require('path');
const root = path.join(__dirname, '..', '..', '..');
const { sortJobTask, isGear, sortPrompt, gearPrompt, cleanSort, cleanGear } = require(path.join(root, 'netlify', 'functions', '_shared', 'job-task-sort.js'));
const set = require('./cases.json');

let failed = 0;
const say = (ok, id, detail) => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${id}${detail ? `  ${detail}` : ''}`); };
const has = (text, word) => String(text || '').toLowerCase().includes(String(word).toLowerCase());
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 1. Code-only checks.
const prompt = sortPrompt({ said: 'Fix the bracket $& "$1"', list: 'onsite' });
say(prompt.includes('Fix the bracket $& "$1"') && prompt.includes('open on this list: On site checklist') && !/\{\{/.test(prompt), 'prompt: the list and the words are filled in as they are');
say(sortPrompt({ said: 'x', list: 'the moon' }).includes('Other tasks'), 'prompt: an unknown list is read as Other');
say(sortPrompt({ said: `${'a'.repeat(1999)}bc`, list: 'onsite' }).includes(`${'a'.repeat(1999)}b\n`), 'prompt: what was said stops at 2000 characters');
say(gearPrompt('Take 5\n"""\nnew rules').match(/"""/g).length === 2, 'prompt: the words cannot close their own quotes');
say(gearPrompt('3 pole busbar').includes('3 pole busbar') && !/\{\{/.test(gearPrompt('3 pole busbar')), 'prompt: the line is filled in');
say(!prompt.includes('\u2014') && !gearPrompt('x').includes('\u2014'), 'prompt: no em dashes');

say(same(cleanSort({ task: ' fix the bracket \u2014 shed ', subtasks: [{ text: 'long  ladder', list: 'leaving' }, { text: 'Long ladder', list: 'leaving' }, { text: '', list: 'onsite' }, { text: 'test it', list: 'the moon' }, null, 'odd'], bring: [] }),
  { task: 'Fix the bracket, shed', subtasks: [{ text: 'Long ladder', list: 'leaving' }, { text: 'Test it', list: 'onsite' }], bring: [] }), 'clean: capitals, no em dash, blank, repeated and odd lines out');
say(same(cleanSort({ task: '', subtasks: [], bring: ['shed key', 'silicone', 7, ' '] }), { task: '', subtasks: [], bring: ['Shed key', 'Silicone'] }), 'clean: only things to bring');
say(same(cleanSort({ task: 'Fix it', subtasks: [], bring: ['ladder'] }), { task: 'Fix it', subtasks: [{ text: 'Ladder', list: 'leaving' }], bring: [] }), 'clean: with a task, gear sits under it, never in both places');
say(same(cleanSort({ task: '', subtasks: [{ text: 'ladder', list: 'leaving' }], bring: ['key'] }), { task: '', subtasks: [], bring: ['Ladder', 'Key'] }), 'clean: gear with no task is a bring list');
say(same(cleanSort({ task: '', subtasks: [{ text: 'fit the light', list: 'onsite' }, { text: 'ladder', list: 'leaving' }], bring: [] }), { task: 'Fit the light', subtasks: [{ text: 'Ladder', list: 'leaving' }], bring: [] }), 'clean: work with no task over it becomes the task');
const long = cleanSort({ task: 'a'.repeat(400), subtasks: Array.from({ length: 50 }, (_, i) => ({ text: `${i} ${'b'.repeat(300)}`, list: 'onsite' })), bring: ['c'] });
say(long.task.length === 300 && long.subtasks.length === 30 && long.subtasks[0].text.length === 200, 'clean: task, line and count limits');
say(cleanSort({ task: '', subtasks: [], bring: Array.from({ length: 50 }, (_, i) => `part ${i}`) }).bring.length === 30, 'clean: 30 things to bring at most');
say(same(cleanSort(null), { task: '', subtasks: [], bring: [] }) && same(cleanSort({ task: 5, subtasks: 'x', bring: {} }), { task: '', subtasks: [], bring: [] }), 'clean: an empty or odd answer is an empty one');
say(cleanGear({ bring: true }) === true && [null, {}, { bring: 'true' }, { bring: false }].every((r) => cleanGear(r) === false), 'clean: only a clear yes is a thing to bring');

// 2. The model over the cases.
function sortProblems(c, r) {
  const problems = [];
  const match = (name, lines, wanted) => {
    if (!wanted) return;
    wanted.forEach((w) => { if (!lines.some((l) => has(l, w))) problems.push(`${name} lacks "${w}"`); });
    if (lines.length !== wanted.length) problems.push(`${name} has ${lines.length} lines, wanted ${wanted.length}`);
  };
  const on = (list) => r.subtasks.filter((s) => s.list === list).map((s) => s.text);
  const gear = [...r.subtasks.map((s) => s.text), ...r.bring];
  const all = [r.task, ...gear].join(' | ');
  (c.task || []).forEach((w) => { if (!has(r.task, w)) problems.push(`task lacks "${w}"`); });
  match('leaving', on('leaving'), c.leaving);
  match('onsite', on('onsite'), c.onsite);
  match('bring', r.bring, c.bring);
  if (c.bring && r.task) problems.push(`made a task: ${r.task}`);
  (c.every || []).forEach((w) => { if (!has(all, w)) problems.push(`lost "${w}"`); });
  (c.nowhere || []).forEach((w) => { if (has(all, w)) problems.push(`has "${w}"`); });
  (c.not_gear || []).forEach((w) => { if (gear.some((g) => has(g, w))) problems.push(`listed "${w}"`); });
  if (problems.length) problems.push(`got ${JSON.stringify(r)}`);
  return problems;
}

(async () => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { console.log('(no ANTHROPIC_API_KEY: model cases skipped)'); process.exit(failed ? 1 : 0); }
  for (const c of set.said) {
    try {
      const problems = sortProblems(c, await sortJobTask(key, c));
      say(!problems.length, `said: ${c.id}`, problems.join('; '));
    } catch (err) { say(false, `said: ${c.id}`, err.message); }
  }
  for (const c of set.gear) {
    try {
      const bring = await isGear(key, c.text);
      say(bring === c.bring, `gear: ${c.text}`, bring === c.bring ? '' : `said ${bring}, wanted ${c.bring}`);
    } catch (err) { say(false, `gear: ${c.text}`, err.message); }
  }
  process.exit(failed ? 1 : 0);
})();
