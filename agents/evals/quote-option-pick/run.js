// Runs the option pick's checks (backlog item 133 part 3).
//
//   node agents/evals/quote-option-pick/run.js                      the code's own rules, no API call
//   ANTHROPIC_API_KEY=... node agents/evals/quote-option-pick/run.js  and the model over cases.json
//
// The key is the one in the api_keys table (Settings > API Keys); copy it into the environment for
// the run, never into the repo. The cases are made up (no real client is in this folder).
const path = require('path');
const root = path.join(__dirname, '..', '..', '..');
const { optionPrice, optionOnProposal, optionsKey, optionBrands, pointsForOptions, pickPromptParts, pickPrompt, cleanPick } = require(path.join(root, 'public', 'js', 'quote-option-pick.js'));
const { BRAND_POINT_TAGS } = require(path.join(root, 'public', 'js', 'product-sheets.js'));
const { quickJson, claudeText } = require(path.join(root, 'netlify', 'functions', '_shared', 'claude-json.js'));
const { extractJson } = require(path.join(root, 'netlify', 'functions', '_shared', 'meeting-ai.js'));
const { QUOTE_OPTION_PICK_PROMPT } = require(path.join(__dirname, '..', '..', 'prompts', 'quote-option-pick.js'));
const set = require('./cases.json');

let failed = 0;
const say = (ok, id, detail) => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${id}${detail ? `  ${detail}` : ''}`); };
const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-AU');

// 1. Code-only checks.
const names = [...new Set(set.points.map((p) => p.brand))];
const points = pointsForOptions(set.points, set.options);
say([...optionBrands(set.options[0], names)].join() === 'sigenergy', 'brands: read from the battery, inverter and gateway picked');
say([...optionBrands({ option_label: 'Fox ESS 27 kWh', system_products: [] }, names)].join() === 'fox ess', 'brands: read from the option\'s name when no parts are picked');
say(optionBrands({ option_label: 'Option 2', system_products: [{ kind: 'panel', brand: 'Victron' }] }, names).size === 0, 'brands: a panel\'s brand is not the system\'s brand');
say(points.length === 13 && !points.some((p) => p.id === 'fox-unchecked'), 'points: an unchecked point never reaches the AI');
say(!points.some((p) => p.brand === 'Victron'), 'points: a brand that is not on the options is left out');
say(points[0].brand === 'Fox ESS' && points[0].side === 'pro' && points[points.length - 1].id === 'sig-price', 'points: by brand, for before against, then the Settings order');
say(pointsForOptions(set.points, [{ option_label: 'Option 1', system_products: [] }]).length === 0, 'points: no brand on the options, no points');

// the price after credits, as the proposal and quote_client_total() work it out
const stage = (quoted_amount, stc_total) => ({ quoted_amount, stc_total });
say(optionPrice({ stc_total: 0, bstc_total: 5180, cost_centres: [stage(17000)] }, false) === 13520, 'price: stages inc GST less the credits');
say(optionPrice({ stc_total: 0, bstc_total: 5180, cost_centres: [stage(17000)] }, true) === 13002, 'price: a company\'s credits carry GST');
say(optionPrice({ stc_total: null, bstc_total: 0, cost_centres: [stage(10000, 1500), stage(2000, 500)] }, false) === 11200, 'price: STCs kept on the stages count when the quote has no total of its own');
say(optionPrice({ stc_total: 800, bstc_total: 0, cost_centres: [stage(10000, 1500)] }, false) === 10200, 'price: the quote\'s own STC total wins over the stages');
say(optionPrice({ stc_total: 0, bstc_total: 0, cost_centres: [stage(0)] }, false) === null && optionPrice({}, false) === null, 'price: no price yet is null, never $0');
say(optionPrice({ bstc_total: 0, cost_centres: [stage(10000), { quoted_amount: 900, variation_entry_id: 'v1' }] }, false) === 11000, 'price: a variation is not part of the quote\'s price');

// which options are on the client's proposal (the database's quote_option_on_proposal has the same rule)
const mainQ = { id: 'm', status: 'sent', battery_kwh: 27.12, system_products: [{ brand: 'Sigenergy', part_number: 'SIG-BAT-10', qty: 3, cec_checked_on: '2026-12-01' }], cost_centres: [stage(17000)] };
const copy = (over) => ({ ...mainQ, id: 'a', status: 'draft', option_ready_at: '2026-12-08T00:00:00Z', system_products: [{ brand: 'Sigenergy', part_number: 'SIG-BAT-10', qty: 3, cec_checked_on: '2026-12-08' }], ...over });
say(optionOnProposal(mainQ, mainQ) && !optionOnProposal(copy({}), mainQ), 'shown: a just-made copy of the main quote is not on the proposal');
say(optionOnProposal(copy({ cost_centres: [stage(14000)] }), mainQ) && optionOnProposal(copy({ battery_kwh: 27.9 }), mainQ) && optionOnProposal(copy({ system_products: [{ brand: 'Fox ESS', part_number: 'EQ4800', qty: 6 }] }), mainQ), 'shown: a changed price, battery size or part puts it there');
say(!optionOnProposal(copy({ cost_centres: [stage(0)], battery_kwh: 10 }), mainQ) && !optionOnProposal(copy({ status: 'declined', battery_kwh: 10 }), mainQ), 'shown: never without a price, never once declined');
say(!optionOnProposal(copy({ battery_kwh: 10, option_ready_at: null }), mainQ) && optionOnProposal(copy({ battery_kwh: 10, option_ready_at: null }), mainQ, { ready: false }), 'shown: a changed one made on a sent quote waits until it is put on the proposal');
const fox = copy({ id: 'b', option_label: 'Fox ESS 27 kWh', system_products: [{ brand: 'Fox ESS', part_number: 'EQ4800', qty: 6 }] });
say(optionsKey([fox, mainQ]) === 'b|Fox ESS 27 kWh|Fox ESS|EQ4800|6~m||Sigenergy|SIG-BAT-10|3' && optionsKey([mainQ, fox]) === optionsKey([fox, mainQ]), 'key: each shown option\'s id, name and parts, in id order');
say(optionsKey([mainQ, { ...fox, option_label: 'Fox' }]) !== optionsKey([mainQ, fox]) && optionsKey([mainQ, { ...fox, system_products: [{ brand: 'Fox ESS', part_number: 'EQ4800', qty: 5 }] }]) !== optionsKey([mainQ, fox]) && optionsKey([mainQ]) !== optionsKey([mainQ, fox]), 'key: a new name, a changed part or one option fewer is a different key');

const parts = pickPromptParts({ options: set.options, points, tags: BRAND_POINT_TAGS, answers: [{ ask: 'Generator on site?', answer: 'Yes' }, { ask: 'Blank', answer: ' ' }], money });
say(/^Option A: "Sigenergy 10s-27" \(the one staff mark as recommended today\)/.test(parts.optionsText) && /Option B: "Fox ESS 27 kWh"\n/.test(parts.optionsText), 'prompt: options go by letter, the marked one says so');
say(/3 x Sigenergy SigenStor BAT 10\.0 \(SIG-BAT-10\), 9\.04 kWh usable each/.test(parts.optionsText) && /Price after rebates, inc GST: \$13,520/.test(parts.optionsText), 'prompt: parts, usable kWh and price are given');
say(parts.pointsText.split('\n').length === 13 && /^P1 \| Fox ESS \| for \| matters when: budget \(Tight budget\) \| Lower price/.test(parts.pointsText), 'prompt: points go by code with their brand, side and condition');
say(!/sig-63a|fox-price/.test(parts.pointsText + parts.optionsText), 'prompt: no id is shown to the AI');
say(parts.answersText === 'Q: Generator on site?\nA: Yes', 'prompt: only answered questions are passed on');

const code = (id) => `P${points.findIndex((p) => p.id === id) + 1}`;
const clean = (raw) => cleanPick(raw, { options: set.options, points });
say(clean({ recommended: 'B', why: 'x.', points: [], questions: [] }).recommended_id === 'fox' && clean({ recommended: 'option b', why: 'x.' }).recommended_id === 'fox', 'clean: the letter becomes the option');
say(clean({ recommended: 'Z', why: 'x.' }).recommended_id === 'sig' && clean({ why: 'x.' }).recommended_id === 'sig' && clean(null).recommended_id === 'sig', 'clean: a letter that is no option keeps the one already recommended');
say(clean({ recommended: 'A', why: 'x.', points: [code('sig-63a'), 'P99', 'p' + code('fox-43a').slice(1), code('sig-63a'), 'sig-63a', 7.5] }).points_on.join() === 'sig-63a,fox-43a', 'clean: codes become ids, unknown and repeated ones are dropped');
say(clean({ recommended: 'A', why: 'It suits the house. It is $3,300 dearer. It covers the pump \u2014 and the oven.' }).why === 'It suits the house. It covers the pump, and the oven.', 'clean: no dollar figure and no em dash reaches the screen');
say(clean({ recommended: 'A', why: 'x.', questions: [{ ask: ' Generator? ', about: 'Generator' }, { ask: '' }, null, { ask: 'b' }, { ask: 'c' }, { ask: 'd' }, { ask: 'e' }] }).questions.map((q) => `${q.id}:${q.ask}:${q.about}`).join() === 'q1:Generator?:generator,q2:b:,q3:c:,q4:d:', 'clean: at most four questions, blank ones dropped');
say(clean({ recommended: 'A', why: 'x.', points: 'P1', questions: 'none' }).points_on.length === 0 && clean('junk').why === '', 'clean: a badly shaped answer breaks nothing');
say(!/\u2014/.test(QUOTE_OPTION_PICK_PROMPT) && ['{{options}}', '{{job}}', '{{points}}', '{{tags}}', '{{answers}}'].every((k) => QUOTE_OPTION_PICK_PROMPT.split(k).length === 2), 'prompt: every blank is there once, no em dash');

// 2. The model, over the cases (one call a case, the same request the function sends).
(async () => {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log(`skip  ${set.cases.length} model cases: set ANTHROPIC_API_KEY to run them`);
    process.exit(failed ? 1 : 0);
  }
  const fetch = require(path.join(root, 'node_modules', 'node-fetch'));
  for (const k of set.cases) {
    const prompt = pickPrompt(QUOTE_OPTION_PICK_PROMPT, { options: set.options, points, tags: BRAND_POINT_TAGS, answers: k.answers, money, job: k.job });
    let got, detail = '';
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: quickJson({ model: 'claude-sonnet-5-5', messages: [{ role: 'user', content: prompt }] }),
      });
      if (!res.ok) throw new Error(`API ${res.status} ${(await res.text()).slice(0, 200)}`);
      const raw = claudeText(await res.json());
      got = cleanPick(extractJson(raw), { options: set.options, points });
    } catch (err) { say(false, `model: ${k.id}`, err.message); continue; }
    const asked = got.questions.map((q) => q.about);
    const wrong = [
      got.recommended_id !== k.want ? `picked ${got.recommended_id}, want ${k.want}` : '',
      ...(k.must_points || []).filter((id) => !got.points_on.includes(id)).map((id) => `left out ${id}`),
      ...(k.must_not_points || []).filter((id) => got.points_on.includes(id)).map((id) => `should not tick ${id}`),
      ...(k.must_ask || []).filter((a) => !asked.includes(a)).map((a) => `did not ask about ${a}`),
      ...(k.must_not_ask || []).filter((a) => asked.includes(a)).map((a) => `asked about ${a}`),
      ...(k.why_must_not || []).filter((w) => got.why.toLowerCase().includes(w.toLowerCase())).map((w) => `the reason says "${w}"`),
      /\$\s?\d/.test(got.why) ? 'the reason has a dollar figure' : '',
    ].filter(Boolean);
    detail = wrong.length ? wrong.join('; ') : `${got.recommended_id}, ${got.points_on.length} points, asked: ${asked.join(', ') || 'nothing'}`;
    say(!wrong.length, `model: ${k.id}`, `${detail}\n        ${got.why}`);
  }
  process.exit(failed ? 1 : 0);
})();
