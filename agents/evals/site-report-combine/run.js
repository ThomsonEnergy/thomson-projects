// Runs the site report combiner's checks (backlog item 169).
//
//   node agents/evals/site-report-combine/run.js                        the code's own rules, no API call
//   ANTHROPIC_API_KEY=... node agents/evals/site-report-combine/run.js  and the model over cases.json
//
// The key is the one in the api_keys table (Settings > API Keys); copy it into the environment for
// the run, never into the repo. The cases are made up (no real client is in this folder).
const path = require('path');
const root = path.join(__dirname, '..', '..', '..');
const { combineSiteReports, combinePrompt, cleanCombine, settledNotes } = require(path.join(root, 'netlify', 'functions', '_shared', 'site-report-combine.js'));
const set = require('./cases.json');

let failed = 0;
const say = (ok, id, detail) => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${id}${detail ? `  ${detail}` : ''}`); };
const asReports = (c) => c.reports.map((r, i) => ({
  id: `r${i + 1}`, staff_id: `s-${r.who}`, who: r.who, work_done: r.work_done, left_to_do: r.left_to_do || null,
  used: r.used.map(([quantity, name, place]) => ({ quantity, name, place, source: 'vehicle' })),
}));
const code = (reports, id, line) => `R${reports.findIndex((r) => r.id === id) + 1}L${line + 1}`;

// 1. Code-only checks.
const two = asReports(set.cases[0]);
const prompt = combinePrompt({ job: 'J9002 Test job', day: '2026-12-22', reports: two });
say(/R1 by Sam/.test(prompt) && /R2L2 \| 2 \| RCBO 20A/.test(prompt) && !/\br1\b|s-Sam/.test(prompt), 'prompt: reports and lines go by code, no id is shown to the AI');
say(prompt.includes('J9002 Test job') && prompt.includes('2026-12-22') && !/\{\{/.test(prompt), 'prompt: the job and the day are filled in');
say(!prompt.includes('\u2014'), 'prompt: no em dashes');
const cleaned = cleanCombine({
  work_done: 'Ran the 6mm \u2014 fitted RCBOs', left_to_do: [' Fit cover ', ''],
  doubles: [
    { drop: 'R1L1', keep: 'R2L1', sure: true, why: 'same 20 m' },
    { drop: 'R1L1', keep: 'R2L2', sure: true, why: 'dropped twice' },
    { drop: 'R2L1', keep: 'R1L1', sure: true, why: 'keeps a dropped line' },
    { drop: 'R2L2', keep: 'R2L1', sure: true, why: 'same person' },
    { drop: 'R9L1', keep: 'R1L1', sure: true, why: 'no such line' },
    { drop: 'R2L2', keep: 'R1L7', sure: 'yes', why: 'no such line' },
  ],
}, two);
say(cleaned.doubles.length === 1 && cleaned.doubles[0].drop_report === 'r1' && cleaned.doubles[0].drop_line === 0 && cleaned.doubles[0].keep_report === 'r2' && cleaned.doubles[0].keep_line === 0,
  'clean: a code becomes the report id and line; a line dropped twice, a dropped line kept, the same person and unknown codes are left out');
say(cleaned.work_done === 'Ran the 6mm, fitted RCBOs' && cleaned.left_to_do.length === 1, 'clean: em dashes out, blank lines out');
say(cleanCombine({ doubles: [{ drop: 'R1L1', keep: 'R2L1', sure: 'true', why: '' }] }, two).doubles[0].sure === false, 'clean: sure is only ever a real true');
const noted = combinePrompt({ job: 'J', day: 'd', reports: settledNotes(two, [{ drop_report_id: 'r1', drop_line: 0, keep_report_id: 'r2', keep_line: 0, status: 'once' }]) });
say(/R1L1 \| 20 \| .* \| ALREADY NOT COUNTED \(the same parts as R2L1\)/.test(noted) && !/R2L1 \|.*ALREADY/.test(noted), 'prompt: a line an earlier read counted once says so, by code');
say(cleanCombine(null, two).doubles.length === 0 && cleanCombine({}, two).work_done === '', 'clean: an empty answer changes nothing');

// 2. The model over the cases.
(async () => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { console.log('(no ANTHROPIC_API_KEY: model cases skipped)'); process.exit(failed ? 1 : 0); }
  for (const c of set.cases) {
    const reports = asReports(c);
    let r;
    try { r = await combineSiteReports(key, { job: 'J9002 Test job', day: '2026-12-22', reports }); }
    catch (err) { say(false, c.id, err.message); continue; }
    const found = r.doubles.map((d) => ({ drop: code(reports, d.drop_report, d.drop_line), keep: code(reports, d.keep_report, d.keep_line), sure: d.sure }));
    const problems = [];
    if (c.no_doubles && found.length) problems.push(`found ${found.map((d) => d.drop + '=' + d.keep).join(', ')}, wanted none`);
    (c.doubles || []).forEach((w) => {
      const hit = found.find((d) => (d.drop === w.drop && d.keep === w.keep) || (w.either && d.drop === w.keep && d.keep === w.drop));
      if (!hit) problems.push(`missed ${w.drop}=${w.keep}`);
      else if (hit.sure !== w.sure) problems.push(`${w.drop}=${w.keep} sure ${hit.sure}, wanted ${w.sure}`);
    });
    if (c.doubles && found.length !== c.doubles.length) problems.push(`${found.length} doubles, wanted ${c.doubles.length}`);
    (c.work_once || []).forEach((w) => { const n = r.work_done.toLowerCase().split(w.toLowerCase()).length - 1; if (n !== 1) problems.push(`work done says "${w}" ${n} times`); });
    say(!problems.length, c.id, problems.join('; '));
  }
  process.exit(failed ? 1 : 0);
})();
