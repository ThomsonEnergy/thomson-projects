// The site report sorter (backlog item 151): turns what an electrician said or typed at clock-out
// into the three parts of the Site report: work done, parts used (matched to Stock where it is
// clearly the same item) and what is left to do, plus up to three questions for what is missing.
// Used by netlify/functions/site-report-read.js and the eval set in agents/evals/site-report/.
// Reads nothing and writes nothing itself: the caller passes the Stock list and saves nothing either
// (the person checks the result, then the page saves it through the site_report_save function).
// Prompt: agents/prompts/site-report-sort.js.

const fetch = require('node-fetch');
const { quickJson, claudeText, safeSlice } = require('./claude-json');
const { SITE_REPORT_SORT_PROMPT } = require('../../../agents/prompts/site-report-sort.js');

const SAID_CHARS = 6000;
const STOCK_ITEMS = 800;
const SOURCES = ['van', 'warehouse', 'bought', 'unknown'];

const SORT_SCHEMA = {
  type: 'object',
  properties: {
    work_done: { type: 'string' },
    used: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          stock_code: { type: 'string' },
          quantity: { type: 'number' },
          unit: { type: 'string' },
          source: { type: 'string', enum: SOURCES },
        },
        required: ['name', 'stock_code', 'quantity', 'unit', 'source'],
        additionalProperties: false,
      },
    },
    left_to_do: { type: 'array', items: { type: 'string' } },
    ask: { type: 'array', items: { type: 'string' } },
  },
  required: ['work_done', 'used', 'left_to_do', 'ask'],
  additionalProperties: false,
};

// materials: [{ id, name }]. The AI sees a code (M1, M2...) and never an id.
function sortPrompt({ job, said, materials }) {
  const list = (materials || []).slice(0, STOCK_ITEMS);
  return SITE_REPORT_SORT_PROMPT
    .replace('{{job}}', job || '(not given)')
    .replace('{{stock}}', list.map((m, i) => `M${i + 1} | ${String(m.name || '').replace(/\s+/g, ' ').trim()}`).join('\n') || '(empty)')
    .replace('{{said}}', safeSlice(String(said || '').trim(), SAID_CHARS));
}

const tidy = (s) => String(s || '').replace(/\s*\u2014\s*/g, ', ').replace(/[ \t]+/g, ' ').trim();

// What the page gets: every code turned back into a Stock id, anything odd dropped.
function cleanSort(raw, materials) {
  const list = (materials || []).slice(0, STOCK_ITEMS);
  const used = (Array.isArray(raw && raw.used) ? raw.used : []).map((u) => {
    const idx = /^M(\d+)$/.test(String(u.stock_code || '').trim()) ? Number(String(u.stock_code).trim().slice(1)) - 1 : -1;
    const mat = idx >= 0 ? list[idx] : null;
    const quantity = Number(u.quantity) > 0 ? Math.round(Number(u.quantity) * 100) / 100 : 0;
    return {
      name: mat ? mat.name : tidy(u.name).slice(0, 120),
      material_id: mat ? mat.id : null,
      quantity,
      unit: u.unit === 'm' ? 'm' : '',
      source: SOURCES.includes(u.source) ? u.source : 'unknown',
    };
  }).filter((u) => u.name).slice(0, 40);
  const lines = (a, n) => (Array.isArray(a) ? a : []).map(tidy).filter(Boolean).slice(0, n);
  return { work_done: tidy(raw && raw.work_done), used, left_to_do: lines(raw && raw.left_to_do, 12), ask: lines(raw && raw.ask, 3) };
}

async function sortSiteReport(apiKey, { job, said, materials }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: quickJson({
      model: 'claude-sonnet-5-5',
      output_config: { format: { type: 'json_schema', schema: SORT_SCHEMA } },
      messages: [{ role: 'user', content: sortPrompt({ job, said, materials }) }],
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Anthropic API error: ${res.status} ${errText.slice(0, 300)}`);
  }
  return cleanSort(JSON.parse(claudeText(await res.json())), materials);
}

module.exports = { sortSiteReport, sortPrompt, cleanSort };
