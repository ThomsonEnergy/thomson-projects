// Runs the site report sorter's checks (backlog item 151).
//
//   node agents/evals/site-report/run.js                        the code's own rules, no API call
//   ANTHROPIC_API_KEY=... node agents/evals/site-report/run.js  and the model over cases.json
//
// The key is the one in the api_keys table (Settings > API Keys); copy it into the environment for
// the run, never into the repo. The cases are made up (no real client is in this folder).
const path = require('path');
const root = path.join(__dirname, '..', '..', '..');
const { sortSiteReport, sortPrompt, cleanSort } = require(path.join(root, 'netlify', 'functions', '_shared', 'site-report-sort.js'));
const set = require('./cases.json');

let failed = 0;
const say = (ok, id, detail) => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${id}${detail ? `  ${detail}` : ''}`); };
const has = (text, word) => String(text || '').toLowerCase().includes(String(word).toLowerCase());

// 1. Code-only checks.
const prompt = sortPrompt({ job: 'J9002 Test job', said: 'Replaced a GPO', materials: set.stock });
say(/M1 \| RCBO 20A/.test(prompt) && /M9 \| Cable ties/.test(prompt) && !/rcbo20|gpo2/.test(prompt), 'prompt: Stock goes by code, no id is shown to the AI');
say(prompt.includes('Replaced a GPO') && prompt.includes('J9002 Test job') && !/\{\{/.test(prompt), 'prompt: the job and what was said are filled in');
say(!prompt.includes('\u2014'), 'prompt: no em dashes');
const cleaned = cleanSort({
  work_done: 'Did the thing \u2014 tested', left_to_do: [' Fit cover ', ''], ask: ['a', 'b', 'c', 'd'],
  used: [
    { name: 'gpo', stock_code: 'M7', quantity: 2, unit: '', source: 'van' },
    { name: 'mystery part', stock_code: 'M99', quantity: -4, unit: 'x', source: 'the moon' },
    { name: '', stock_code: '', quantity: 1, unit: '', source: 'van' },
  ],
}, set.stock);
say(cleaned.used.length === 2 && cleaned.used[0].material_id === 'gpo2' && cleaned.used[0].name === 'Double GPO 10A Clipsal', 'clean: a code becomes the Stock id and the Stock name');
say(cleaned.used[1].material_id === null && cleaned.used[1].quantity === 0 && cleaned.used[1].source === 'unknown' && cleaned.used[1].unit === '', 'clean: an unknown code, a bad number, unit or place are dropped, never guessed');
say(cleaned.work_done === 'Did the thing, tested' && cleaned.left_to_do.length === 1 && cleaned.ask.length === 3, 'clean: em dashes out, blank lines out, three questions at most');
say(cleanSort(null, set.stock).used.length === 0 && cleanSort({}, set.stock).work_done === '', 'clean: an empty answer is an empty report');

// 2. The model over the cases.
(async () => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { console.log('(no ANTHROPIC_API_KEY: model cases skipped)'); process.exit(failed ? 1 : 0); }
  for (const c of set.cases) {
    let r;
    try { r = await sortSiteReport(key, { job: 'J9002 Test job', said: c.said, materials: set.stock }); }
    catch (err) { say(false, c.id, err.message); continue; }
    const ids = r.used.map((u) => u.material_id).filter(Boolean);
    const problems = [];
    (c.used_names || []).forEach((n) => { if (!r.used.some((u) => has(u.name, n))) problems.push(`missing part "${n}"`); });
    (c.stock || []).forEach((id) => { if (!ids.includes(id)) problems.push(`not matched to ${id}`); });
    (c.not_stock || []).forEach((id) => { if (ids.includes(id)) problems.push(`wrongly matched to ${id}`); });
    (c.bought || []).forEach((n) => { if (!r.used.some((u) => has(u.name, n) && u.source === 'bought')) problems.push(`"${n}" not marked bought`); });
    if (c.used_count != null && r.used.length !== c.used_count) problems.push(`${r.used.length} parts, wanted ${c.used_count}`);
    if (c.left != null && r.left_to_do.length < c.left) problems.push('left to do missing');
    if (c.no_ask && r.ask.length) problems.push(`asked: ${r.ask.join(' / ')}`);
    if (c.ask_about && !r.ask.some((a) => c.ask_about.some((w) => has(a, w)))) problems.push('did not ask for what is missing');
    (c.work_must || []).forEach((w) => { if (!has(r.work_done, w)) problems.push(`work done lacks "${w}"`); });
    (c.work_must_not || []).forEach((w) => { if (has(r.work_done, w)) problems.push(`work done has "${w}"`); });
    say(!problems.length, c.id, problems.join('; '));
  }
  process.exit(failed ? 1 : 0);
})();
