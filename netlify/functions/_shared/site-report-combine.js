// The site report combiner (backlog item 169): when two or more people write a Site report on the
// same job and day, reads them together and returns one combined report (work done, left to do)
// plus the part lines that are on two people's reports for the same work (double ups), each marked
// sure or not. Used by netlify/functions/site-report-combine-background.js and the eval set in
// agents/evals/site-report-combine/. Prompt: agents/prompts/site-report-combine.js.
//   combineSiteReports(apiKey, { job, day, reports })  the read itself: touches no table.
//   combineDay(supabaseAdmin, apiKey, { projectId, day })  reads the day's reports (site_reports),
//     and when they are not the ones the combined report was written from, hands the answer to the
//     site_report_day_apply database function. That function writes site_report_days and
//     site_report_doubles, counts a sure double up once (stock back, cost off the job) and flags the
//     rest for the office (every one of them while company_settings.site_report_doubles_auto is off).
//     Days before company_settings.site_report_doubles_from are left alone. Returns { combined, once, check }.

const fetch = require('node-fetch');
const { quickJson, claudeText, safeSlice } = require('./claude-json');
const { SITE_REPORT_COMBINE_PROMPT } = require('../../../agents/prompts/site-report-combine.js');

const REPORTS = 12;
const TEXT_CHARS = 3000;

const COMBINE_SCHEMA = {
  type: 'object',
  properties: {
    work_done: { type: 'string' },
    left_to_do: { type: 'array', items: { type: 'string' } },
    doubles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          drop: { type: 'string' },
          keep: { type: 'string' },
          sure: { type: 'boolean' },
          why: { type: 'string' },
        },
        required: ['drop', 'keep', 'sure', 'why'],
        additionalProperties: false,
      },
    },
  },
  required: ['work_done', 'left_to_do', 'doubles'],
  additionalProperties: false,
};

const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const tidy = (s) => String(s || '').replace(/\s*\u2014\s*/g, ', ').replace(/[ \t]+/g, ' ').trim();

// reports: [{ id, staff_id, who, work_done, left_to_do, used: [{ name, quantity, place, source, settled? }] }]
// in the order they were written. The AI sees R1, R2 and R1L1 codes, never an id. settled is a note
// on a line an earlier read already dealt with (see settledNotes).
function combinePrompt({ job, day, reports }) {
  const text = (reports || []).slice(0, REPORTS).map((r, i) => {
    const parts = (r.used || []).map((u, n) => `R${i + 1}L${n + 1} | ${Number(u.quantity) || 0} | ${oneLine(u.name)} | ${oneLine(u.source === 'bought' ? 'bought for this job' : u.place || u.source)}${u.settled ? ` | ${u.settled}` : ''}`);
    return [
      `R${i + 1} by ${oneLine(r.who) || 'someone'}`,
      `Work done: ${safeSlice(String(r.work_done || '').trim(), TEXT_CHARS)}`,
      r.left_to_do ? `Left to do: ${safeSlice(oneLine(String(r.left_to_do).split('\n').join('; ')), TEXT_CHARS)}` : 'Left to do: nothing',
      parts.length ? `Parts:\n${parts.join('\n')}` : 'Parts: none',
    ].join('\n');
  }).join('\n\n');
  return SITE_REPORT_COMBINE_PROMPT
    .replace('{{job}}', job || '(not given)')
    .replace('{{day}}', day || '(not given)')
    .replace('{{reports}}', text || '(none)');
}

// Marks the lines earlier reads already dealt with, so a later read (a third report) builds on them:
// doubles is the day's site_report_doubles rows. Returns the reports with a settled note on those lines.
function settledNotes(reports, doubles) {
  const code = (id, line) => `R${reports.findIndex((r) => r.id === id) + 1}L${line + 1}`;
  const notes = new Map((doubles || []).map((d) => [`${d.drop_report_id}:${d.drop_line}`,
    d.status === 'once' ? `ALREADY NOT COUNTED (the same parts as ${code(d.keep_report_id, d.keep_line)})`
      : d.status === 'both' ? `ALREADY CHECKED (real, not the same parts as ${code(d.keep_report_id, d.keep_line)})`
        : `ALREADY FLAGGED (may be the same parts as ${code(d.keep_report_id, d.keep_line)})`]));
  return reports.map((r) => ({ ...r, used: (r.used || []).map((u, n) => (notes.has(`${r.id}:${n}`) ? { ...u, settled: notes.get(`${r.id}:${n}`) } : u)) }));
}

// "R2L1" -> { report, line } (the report row and its 0-based line), or null when there is no such line.
function lineOf(code, reports) {
  const m = /^R(\d+)L(\d+)$/.exec(String(code || '').trim());
  if (!m) return null;
  const report = (reports || [])[Number(m[1]) - 1];
  const line = Number(m[2]) - 1;
  return report && (report.used || [])[line] ? { report, line } : null;
}

// What the database gets: every code turned back into a report id and line, and anything that
// breaks the rules dropped (an unknown code, the same person's own lines, a line dropped twice,
// a dropped line kept elsewhere). The database checks all of this again.
function cleanCombine(raw, reports) {
  const list = (reports || []).slice(0, REPORTS);
  const dropped = new Set(), kept = new Set(), doubles = [];
  for (const d of (Array.isArray(raw && raw.doubles) ? raw.doubles : [])) {
    const drop = lineOf(d.drop, list), keep = lineOf(d.keep, list);
    if (!drop || !keep || drop.report.staff_id === keep.report.staff_id) continue;
    const dropKey = `${drop.report.id}:${drop.line}`, keepKey = `${keep.report.id}:${keep.line}`;
    if (dropped.has(dropKey) || dropped.has(keepKey) || kept.has(dropKey)) continue;
    dropped.add(dropKey); kept.add(keepKey);
    doubles.push({ drop_report: drop.report.id, drop_line: drop.line, keep_report: keep.report.id, keep_line: keep.line, sure: d.sure === true, why: tidy(d.why).slice(0, 300) });
  }
  const lines = (a, n) => (Array.isArray(a) ? a : []).map(tidy).filter(Boolean).slice(0, n);
  return { work_done: tidy(raw && raw.work_done), left_to_do: lines(raw && raw.left_to_do, 20), doubles };
}

async function combineSiteReports(apiKey, { job, day, reports }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: quickJson({
      model: 'claude-opus-5-5',
      max_tokens: 8000, // its thinking counts against this
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: COMBINE_SCHEMA } },
      messages: [{ role: 'user', content: combinePrompt({ job, day, reports }) }],
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Anthropic API error: ${res.status} ${errText.slice(0, 300)}`);
  }
  return cleanCombine(JSON.parse(claudeText(await res.json())), reports);
}

async function combineDay(supabaseAdmin, apiKey, { projectId, day }) {
  // two tries: a report that lands while the first is being read makes that answer stale
  for (let go = 0; go < 2; go++) {
    const [{ data: settings }, { data: project }, { data: reports, error }, { data: dayRow }, { data: doubles }] = await Promise.all([
      supabaseAdmin.from('company_settings').select('site_report_doubles_from').eq('id', 1).maybeSingle(),
      supabaseAdmin.from('projects').select('id, name, job_number, client_address').eq('id', projectId).maybeSingle(),
      supabaseAdmin.from('site_reports').select('id, staff_id, work_done, left_to_do, used, profiles(full_name)')
        .eq('project_id', projectId).eq('report_date', day).order('created_at'),
      supabaseAdmin.from('site_report_days').select('report_ids').eq('project_id', projectId).eq('report_date', day).maybeSingle(),
      supabaseAdmin.from('site_report_doubles').select('keep_report_id, keep_line, drop_report_id, drop_line, status, site_report_days!inner(project_id, report_date)')
        .eq('site_report_days.project_id', projectId).eq('site_report_days.report_date', day),
    ]);
    if (error) throw error;
    if (!project) throw new Error('Job not found');
    // days from before this started are left as they are (the database refuses them too)
    if (!settings || !settings.site_report_doubles_from || day < settings.site_report_doubles_from) return { combined: false };
    const ids = (reports || []).map((r) => r.id).sort();
    const had = ((dayRow && dayRow.report_ids) || []).slice().sort();
    if (ids.join() === had.join() || (ids.length < 2 && !had.length)) return { combined: false };
    // one report left (the other was deleted): nothing to read, the database takes the combined one away
    const answer = ids.length < 2 ? { work_done: '', left_to_do: [], doubles: [] } : await combineSiteReports(apiKey, {
      job: `${project.job_number ? `J${project.job_number} ` : ''}${project.name || ''}${project.client_address ? `, ${project.client_address}` : ''}`,
      day,
      reports: settledNotes(reports.map((r) => ({ ...r, who: r.profiles && r.profiles.full_name })), doubles),
    });
    const { data: applied, error: applyError } = await supabaseAdmin.rpc('site_report_day_apply', {
      p_project_id: projectId, p_report_date: day, p_report_ids: ids,
      p_work_done: answer.work_done, p_left_to_do: answer.left_to_do, p_doubles: answer.doubles,
    });
    if (applyError) throw applyError;
    if (!applied.stale) return { combined: !!applied.combined, once: applied.once || 0, check: applied.check || 0 };
  }
  return { combined: false };
}

module.exports = { combineSiteReports, combinePrompt, cleanCombine, settledNotes, combineDay };
