// Runs the checks of Before you leave, the gear the AI finds on the checklists (backlog item 217).
//
//   node agents/evals/job-pack/run.js                        the code's own rules, no API call
//   ANTHROPIC_API_KEY=... node agents/evals/job-pack/run.js  and the model over cases.json
//
// The key is the one in the api_keys table (Settings > API Keys); copy it into the environment for
// the run, never into the repo. No client name, phone or address goes in cases.json.
const path = require('path');
const { packsIn, packPrompt, cleanPacks } = require(path.join(__dirname, '..', '..', '..', 'netlify', 'functions', '_shared', 'job-pack-read.js'));
const set = require('./cases.json');

let failed = 0;
const say = (ok, id, detail) => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${id}${detail ? `  ${detail}` : ''}`); };
const has = (text, word) => String(text).toLowerCase().includes(String(word).toLowerCase());
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const one = (words, things, whole = true) => cleanPacks({ lines: [{ n: 1, things, whole }] }, [{ words }])[0];

// 1. Code-only checks.
const prompt = packPrompt([{ words: 'Bring "2" $& brackets' }, { words: 'Silicone', under: 'Fix the gutter' }]);
say(prompt.includes('{"n":1,"line":"Bring \\"2\\" $& brackets"}') && prompt.includes('{"n":2,"line":"Silicone","under":"Fix the gutter"}') && !prompt.includes('{{'), 'prompt: the lines are filled in as they are');
say(!prompt.includes('\u2014'), 'prompt: no em dashes');
say(same(one('bring long ladder and shed key', ['long  ladder', 'Long ladder', 'shed key', 7, ' ']), { things: ['Long ladder', 'Shed key'], whole: true }), 'clean: capitals, repeated and odd ones out');
say(same(one('Connect aircon', ['Multimeter', 'aircon tool']), { things: [], whole: false }), 'clean: a thing with words that are not on the line is dropped');
say(same(one('Sillicone and 20A RCBO', ['Silicone', '25A RCBO']), { things: ['Silicone'], whole: true }), 'clean: a spelling put right is kept, another size is not');
say(same(one('Take 5', [], true), { things: [], whole: false }), 'clean: nothing to pack is never whole');
say(same(cleanPacks({ lines: [{ n: 2, things: [], whole: false }] }, [{ words: 'a' }, { words: 'b' }]), [null, { things: [], whole: false }]), 'clean: a line left out of the answer is not read, never empty');
say(same(cleanPacks(null, [{ words: 'a' }]), [null]) && one('a', 'x') === null, 'clean: an odd answer is not read');

// 2. The model over the cases, in one question.
(async () => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { console.log('(no ANTHROPIC_API_KEY: model cases skipped)'); process.exit(failed ? 1 : 0); }
  let extra = 0;
  for (let i = 0; i < set.lines.length; i += 40) {
    const cases = set.lines.slice(i, i + 40);
    let got = [];
    try { got = await packsIn(key, cases.map((c) => ({ words: c.line, under: c.under }))); } catch (err) { say(false, 'model', err.message); }
    cases.forEach((c, n) => {
      const r = got[n];
      if (!r) { say(false, c.line, 'not read'); return; }
      const wrong = r.things.filter((t) => !c.things.some((w) => has(t, w))), missed = c.things.filter((w) => !r.things.some((t) => has(t, w)));
      extra += wrong.length;
      const problems = [...wrong.map((t) => `extra "${t}"`), ...missed.map((w) => `missed "${w}"`)];
      if (c.whole !== undefined && r.whole !== c.whole) problems.push(`whole is ${r.whole}`);
      say(!problems.length, c.line, problems.join('; '));
    });
  }
  console.log(`${extra} wrong extras (these matter most: a wrong thing on the list and the crew stop trusting it)`);
  process.exit(failed ? 1 : 0);
})();
