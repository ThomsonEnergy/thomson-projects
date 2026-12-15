// The shared rules for a quote's options (backlog item 133): what an option costs the client, which
// options the client sees and which carries the Recommended mark, which brand pros and cons belong
// to them, the text the AI is given, and how its answer is tidied before a person sees it.
//
// Who calls it: js/quote-options.js (the strip on a quote), js/quote-option-advice.js (the review
// panel, for which points to list and whether the reasons still match the options) and
// netlify/functions/suggest-quote-option.js (the AI call). Pure functions: no page, no database.
// agents/evals/quote-option-pick/run.js runs its checks.

const PICK_SYSTEM_KINDS = ['battery', 'inverter', 'gateway'];
const PICK_MAX_QUESTIONS = 4;
const pickLow = (s) => String(s || '').trim().toLowerCase();
const pickOneLine = (s) => String(s || '').replace(/\s*\u2014\s*/g, ', ').replace(/\s+/g, ' ').trim();

// What the client pays for an option: its stages inc GST less the credits, worked out the way the
// proposal (proposalOptionSummary) and the database (quote_client_total) do. The quote's own STC
// total wins; a quote that keeps its STCs on its stages uses their sum. A company's credits carry
// GST. null: the option has no price yet, so the client is not shown it.
// option: { stc_total, bstc_total, cost_centres: [{ quoted_amount, stc_total, variation_entry_id }] }.
function optionPrice(option, company) {
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const stages = ((option && option.cost_centres) || []).filter(c => !c.variation_entry_id);
  const exGst = stages.reduce((s, c) => s + (Number(c.quoted_amount) || 0), 0);
  if (!(exGst > 0)) return null;
  const withGst = (n) => (company ? r2(n * 1.1) : n);
  const stc = Number(option.stc_total) > 0 ? Number(option.stc_total) : stages.reduce((s, c) => s + (Number(c.stc_total) || 0), 0);
  return Math.max(0, r2(exGst + r2(exGst * 0.10) - withGst(stc) - withGst(Number(option.bstc_total) || 0)));
}

// An option's parts as one line of text (brand, part number and quantity of each, in order, exactly
// as stored). The database builds the same text (quote_parts_key).
const pickPartsKey = (o) => (Array.isArray(o.system_products) ? o.system_products : [])
  .map(x => [(x && x.brand) || '', (x && x.part_number) || '', x && x.qty != null ? x.qty : ''].join('|')).join(';');

// Is this option on the client's proposal? The main quote always. An alternative only once it has
// been put there (option_ready_at: set when it is made on a quote not yet sent, and by "Put it on
// the proposal" on a quote the client already has, so a half-changed one never shows), has a price,
// and is no longer a plain copy of the main quote (it starts as one: same stage total, parts and
// battery size). The database has the same rule (quote_option_on_proposal), which is what the
// proposal itself obeys. ready: false leaves the first test out (would it show once put there?).
// Both need: id, status, option_ready_at, battery_kwh, system_products, cost_centres: [{ quoted_amount }].
function optionOnProposal(option, main, { ready = true } = {}) {
  if (!option || !main) return false;
  if (option.id === main.id) return true;
  const stages = (o) => (o.cost_centres || []);
  const total = (o) => stages(o).reduce((s, c) => s + (Number(c.quoted_amount) || 0), 0);
  if (option.status === 'declined' || (ready && !option.option_ready_at) || !stages(option).some(c => Number(c.quoted_amount) > 0)) return false;
  return Math.round(total(option) * 100) !== Math.round(total(main) * 100) || pickPartsKey(option) !== pickPartsKey(main)
    || (Number(option.battery_kwh) || 0) !== (Number(main.battery_kwh) || 0);
}

// The options the client sees, of a quote's rows (the main quote and its alternatives), and which
// of them carries the Recommended mark (the main quote unless the marked one is still shown).
const optionsShown = (rows, main) => (rows || []).filter(r => r.status !== 'declined' && optionOnProposal(r, main));
const optionMarked = (shown, main) => (main && shown.some(r => r.id === main.recommended_option_id) ? main.recommended_option_id : main ? main.id : null);

// The options the client sees as one line of text: each one's id, name and parts, in id order.
// The reviewed reasons are stored with it (option_advice.options_key) and get_quote_options builds
// the same line, so reasons written for other options come off the proposal by themselves.
function optionsKey(shown) {
  return [...(shown || [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(o => `${o.id}|${o.option_label || ''}|${pickPartsKey(o)}`).join('~');
}

// The brands an option is built from: its battery, inverter and gateway, and any brand that has
// points and is named in the option's name (an option called "Fox ESS 27 kWh" before its parts
// are picked). Lower case.
function optionBrands(option, brandNames) {
  const out = new Set();
  (Array.isArray(option.system_products) ? option.system_products : []).forEach(p => {
    if (p && PICK_SYSTEM_KINDS.includes(p.kind) && pickLow(p.brand)) out.add(pickLow(p.brand));
  });
  const label = pickLow(option.option_label || option.label);
  (brandNames || []).forEach(b => { if (pickLow(b) && label.includes(pickLow(b))) out.add(pickLow(b)); });
  return out;
}

// The checked points for the brands on these options, in the order the proposal shows them
// (brand, for before against, then the Settings order).
function pointsForOptions(points, options) {
  const names = [...new Set((points || []).map(p => p.brand))];
  const on = new Set();
  (options || []).forEach(o => optionBrands(o, names).forEach(b => on.add(b)));
  return (points || []).filter(p => p.checked && on.has(pickLow(p.brand)))
    .sort((a, b) => pickLow(a.brand).localeCompare(pickLow(b.brand)) || (a.side === b.side ? 0 : a.side === 'pro' ? -1 : 1) || (a.sort_order || 0) - (b.sort_order || 0));
}

// The blocks of text the prompt is filled with. Options go by a letter and points by a code
// (P1, P2), so the AI never has to copy an id. options: [{ label, recommended, system_products,
// battery_kwh, price }], tags: { backup: 'Whole-home backup', ... }, answers: [{ ask, answer }].
function pickPromptParts({ options, points, tags, answers, money }) {
  const optionsText = options.map((o, i) => {
    const parts = (Array.isArray(o.system_products) ? o.system_products : []).filter(p => p && p.name)
      .map(p => `${Number(p.qty) || 1} x ${[p.brand, p.name].filter(Boolean).join(' ')}${p.part_number ? ` (${p.part_number})` : ''}${p.kind === 'battery' && Number(p.usable_kwh) > 0 ? `, ${Number(p.usable_kwh)} kWh usable each` : ''}`);
    return [
      `Option ${String.fromCharCode(65 + i)}: "${pickOneLine(o.label)}"${o.recommended ? ' (the one staff mark as recommended today)' : ''}`,
      `  Parts: ${parts.join('; ') || 'not picked yet'}`,
      Number(o.battery_kwh) > 0 ? `  Battery: ${Number(o.battery_kwh)} kWh usable in total` : '',
      o.price != null ? `  Price after rebates, inc GST: ${money(o.price)}` : '  Price: not set',
    ].filter(Boolean).join('\n');
  }).join('\n\n');
  const pointsText = points.map((p, i) => [
    `P${i + 1}`, p.brand, p.side === 'pro' ? 'for' : 'against',
    `matters when: ${(p.applies_when || []).map(t => `${t} (${(tags || {})[t] || t})`).join(', ') || 'always'}`,
    pickOneLine(p.point),
  ].join(' | ')).join('\n');
  const answersText = (answers || []).filter(a => a && pickOneLine(a.ask) && pickOneLine(a.answer))
    .map(a => `Q: ${pickOneLine(a.ask).slice(0, 200)}\nA: ${pickOneLine(a.answer).slice(0, 300)}`).join('\n');
  return { optionsText, pointsText, answersText };
}

// The prompt with its blanks filled. job: what the quote knows about the job, as plain text.
function pickPrompt(template, { options, points, tags, answers, money, job }) {
  const t = pickPromptParts({ options, points, tags, answers, money });
  return template
    .replace('{{options}}', () => t.optionsText)
    .replace('{{job}}', () => job)
    .replace('{{points}}', () => t.pointsText)
    .replace('{{tags}}', () => Object.entries(tags || {}).map(([k, v]) => `${k} (${v})`).join(', '))
    .replace('{{answers}}', () => t.answersText || '(none)');
}

// The AI's answer, made safe to show a person: the letter becomes the option, the codes become
// point ids (one that is not on the list is dropped), the reason loses any sentence with a dollar
// figure (the proposal shows the prices, and a price can change after the words are written) and
// any em dash, and no more than four questions come back. A letter that is no option falls back
// to the option already marked as recommended.
function cleanPick(raw, { options, points }) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const letter = String(r.recommended || '').trim().toUpperCase().replace(/^OPTION\s+/, '');
  const picked = (letter.length === 1 && options[letter.charCodeAt(0) - 65]) || options.find(o => o.recommended) || options[0] || null;
  const ids = (Array.isArray(r.points) ? r.points : []).map(c => {
    const m = String(c).match(/^\s*P?(\d+)\s*$/i);
    return m ? (points[Number(m[1]) - 1] || {}).id : null;
  }).filter(Boolean);
  const why = pickOneLine(r.why).split(/(?<=[.!?])\s+/).filter(s => !/\$\s?\d/.test(s)).join(' ').slice(0, 900);
  const questions = (Array.isArray(r.questions) ? r.questions : [])
    .map(q => ({ ask: pickOneLine(q && q.ask).slice(0, 200), about: pickLow(q && q.about).slice(0, 30) }))
    .filter(q => q.ask).slice(0, PICK_MAX_QUESTIONS).map((q, i) => ({ id: `q${i + 1}`, ...q }));
  return { recommended_id: picked ? picked.id : null, why, points_on: [...new Set(ids)], questions };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { pickLow, optionPrice, optionOnProposal, optionsShown, optionMarked, optionsKey, optionBrands, pointsForOptions, pickPromptParts, pickPrompt, cleanPick };
}
