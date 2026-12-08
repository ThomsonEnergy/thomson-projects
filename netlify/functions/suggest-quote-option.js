// POST { projectId, answers?: [{ ask, answer }] }   (pricing roles: Admin, Finance, Sales)
//
// The option pick (backlog item 133 part 3): drafts which option on a quote's proposal suits this
// job and why. It reads the quote and its alternatives (name, parts picked, battery size, price
// after credits), what the quote knows about the job (step 1 answers, the bill reading, sizes,
// notes) and the CHECKED brand pros and cons for the brands on those options (Settings > Brand
// pros and cons), plus anything staff answered to its earlier questions. It returns
// { ok, draft: { recommended_id, why, points_on, questions }, warning } for a person to review in
// the panel on the quote (js/quote-option-advice.js).
//
// Read only: it saves nothing. The page saves projects.option_advice, and the client's proposal
// shows the reasons only once a person has put them there (get_quote_options). Reports to the ops
// manager as "quote-option-pick". Prompt: agents/prompts/quote-option-pick.js; the rules for
// which points apply and how the answer is tidied: public/js/quote-option-pick.js.

const fetch = require('node-fetch');
const { requirePricingRole } = require('./_shared/require-pricing-role');
const { getIntegrationKey } = require('./_shared/get-integration-key');
const { quickJson, claudeText, safeSlice } = require('./_shared/claude-json');
const { runAgent } = require('./_shared/agent-log');
const { QUOTE_OPTION_PICK_PROMPT } = require('../../agents/prompts/quote-option-pick.js');
const { optionPrice, optionOnProposal, optionBrands, pointsForOptions, pickPromptParts, cleanPick } = require('../../public/js/quote-option-pick.js');
const { BRAND_POINT_TAGS, systemKwh } = require('../../public/js/product-sheets.js');
const { TEMPLATE_INFO, templateAnswersText } = require('../../public/js/template-questions.js');
const { billMetrics, existingSolarKw } = require('../../public/js/solar-roi.js');

const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOTES_CHARS = 1500;
const ANSWERS_CHARS = 4000;
const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-AU');
const listOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] || '');

// What the quote knows about the job, as lines of plain text.
function jobFacts(main) {
  const template = main.proposal_template || 'new_build';
  const answers = main.template_answers || {};
  const bill = billMetrics(main.bill_reading);
  const solarKw = template === 'battery' ? 0 : Number(main.stc_system_kw) || 0;
  const existingKw = existingSolarKw(answers);
  return [
    `Proposal type: ${(TEMPLATE_INFO[template] || {}).label || template}`,
    solarKw ? `New solar on this quote: ${solarKw} kW` : (template === 'battery' ? 'No new solar on this quote (battery only)' : ''),
    existingKw ? `Solar already on the roof: ${existingKw} kW` : '',
    bill.dailyKwh ? `Electricity use from their bill: about ${bill.dailyKwh} kWh a day (${bill.annualKwh} kWh a year)` : 'No electricity bill has been read for this quote',
    bill.hasSolarAlready ? 'Their bill shows solar being exported already' : '',
    'Answers on the quote (step 1):',
    safeSlice(templateAnswersText(template, answers) || '(none recorded)', ANSWERS_CHARS),
    main.notes ? `Notes on the quote: ${safeSlice(String(main.notes).replace(/\s+/g, ' ').trim(), NOTES_CHARS)}` : '',
  ].filter(Boolean).join('\n');
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requirePricingRole(event);
  if (!auth) return json(403, { ok: false, error: 'Not authorized' });
  const { supabaseAdmin } = auth;

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { ok: false, error: 'Bad request' }); }
  const { projectId } = body;
  if (!UUID.test(String(projectId || ''))) return json(400, { ok: false, error: 'projectId is required' });
  const staffAnswers = (Array.isArray(body.answers) ? body.answers : []).slice(0, 12);
  // something a person has to fix first (not a failure of the agent): told to them, not logged as a run
  const tell = (error) => ({ quiet: true, response: json(200, { ok: false, error }) });

  return runAgent('quote-option-pick', async () => {
    const { data: asked } = await supabaseAdmin.from('projects').select('id, alternative_of, job_number').eq('id', projectId).maybeSingle();
    if (!asked || asked.job_number) return { quiet: true, response: json(404, { ok: false, error: 'Quote not found' }) };
    const mainId = asked.alternative_of || asked.id;

    const [{ data: rows, error: rowsErr }, { data: allPoints, error: pointsErr }] = await Promise.all([
      supabaseAdmin.from('projects')
        .select('id, quote_number, option_label, status, system_products, battery_kwh, stc_total, bstc_total, stc_system_kw, recommended_option_id, proposal_template, template_answers, bill_reading, notes, client_id, created_at, cost_centres(quoted_amount, stc_total, variation_entry_id)')
        .or(`id.eq.${mainId},alternative_of.eq.${mainId}`).is('job_number', null).order('created_at'),
      supabaseAdmin.from('brand_points').select('id, brand, side, point, applies_when, checked, sort_order').order('sort_order').order('created_at'),
    ]);
    if (rowsErr || pointsErr) throw rowsErr || pointsErr;
    const main = (rows || []).find(r => r.id === mainId);
    if (!main) return { quiet: true, response: json(404, { ok: false, error: 'Quote not found' }) };
    if (rows.some(r => r.status === 'approved')) return tell('The client has already chosen an option on this quote.');

    // The options the client sees: the main quote, and every alternative with a price that is no longer
    // a plain copy of it (optionOnProposal). The price is after credits, as the proposal shows it.
    const { data: client } = main.client_id ? await supabaseAdmin.from('clients').select('client_type').eq('id', main.client_id).maybeSingle() : { data: null };
    const price = (r) => optionPrice(r, !!client && client.client_type === 'company');
    const open = rows.filter(r => r.status !== 'declined' && optionOnProposal(r, main)).sort((a, b) => (b.id === mainId) - (a.id === mainId));
    if (open.length < 2) return tell('Change the alternative first (its battery and its price): the client only sees an option once it differs from the main quote, so there is nothing to choose between yet.');

    const recommendedId = open.some(r => r.id === main.recommended_option_id) ? main.recommended_option_id : mainId;
    const options = open.map((r, i) => ({
      id: r.id,
      label: r.option_label || `Option ${i + 1}`,
      option_label: r.option_label,
      recommended: r.id === recommendedId,
      system_products: r.system_products,
      battery_kwh: Number(r.battery_kwh) || systemKwh(r.system_products) || 0,
      price: price(r),
    }));

    // Only checked points reach the AI (and so the client). Say what to do when there are none.
    const points = pointsForOptions(allPoints || [], options);
    const brandNames = [...new Set((allPoints || []).map(p => p.brand))];
    const display = (low) => brandNames.find(b => b.trim().toLowerCase() === low) || low;
    const brandsOn = [...new Set(options.flatMap(o => [...optionBrands(o, brandNames)]))];
    if (!brandsOn.length) return tell('Pick each option\'s battery on its quote (or put the brand in the option\'s name), so the AI knows which pros and cons apply.');
    if (!points.length) return tell(`No checked pros and cons for ${listOf(brandsOn.map(display))} yet. Tick the ones that are right in Settings (Brand pros and cons), then ask again.`);
    const withPoints = new Set(points.map(p => p.brand.trim().toLowerCase()));
    const without = brandsOn.filter(b => !withPoints.has(b)).map(display);

    const { optionsText, pointsText, answersText } = pickPromptParts({ options, points, tags: BRAND_POINT_TAGS, answers: staffAnswers, money });
    const prompt = QUOTE_OPTION_PICK_PROMPT
      .replace('{{options}}', () => optionsText)
      .replace('{{job}}', () => jobFacts(main))
      .replace('{{points}}', () => pointsText)
      .replace('{{tags}}', () => Object.entries(BRAND_POINT_TAGS).map(([k, v]) => `${k} (${v})`).join(', '))
      .replace('{{answers}}', () => answersText || '(none)');

    const apiKey = await getIntegrationKey('anthropic');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: quickJson({ model: 'claude-sonnet-5-5', messages: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) throw new Error(`Anthropic API error: ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
    const data = await res.json();
    const raw = claudeText(data);
    let parsed;
    try { parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch (_) { throw new Error('The AI answer could not be read. Try again.'); }
    const draft = cleanPick(parsed, { options, points });
    if (!draft.why) throw new Error('The AI gave no reason. Try again.');

    const picked = options.find(o => o.id === draft.recommended_id);
    return {
      summary: `Q${main.quote_number || '?'}: suggested "${picked ? picked.label : '?'}" of ${options.length} options, ${draft.points_on.length} point${draft.points_on.length === 1 ? '' : 's'}, ${draft.questions.length} question${draft.questions.length === 1 ? '' : 's'} (a draft for a person to review)`,
      usage: data.usage,
      response: json(200, {
        ok: true, draft,
        warning: without.length ? `No checked pros and cons for ${listOf(without)}, so this pick only weighs the other brand's. Tick the right ones in Settings for a fairer answer.` : null,
      }),
    };
  });
};
