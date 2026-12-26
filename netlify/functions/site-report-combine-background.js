// POST { projectId, day }   (any active staff login)   Background: answers 202 at once.
//
// Item 169, Site report double ups. When two or more Site reports are on a job for one day, reads
// them together and writes the combined report: each job and part once, a sure double up counted
// once (its stock back where it came from, its cost off the job), an unsure one flagged for the
// office. Started by the page after a report is saved (js/site-report.js) and by the job's Site
// reports card when it finds a day not yet combined (js/site-reports-list.js). Does nothing when
// the combined report is already written from the same reports, so it is safe to call again.
// A background function because the read can take longer than a page should wait.
// Key: Settings > API Keys (anthropic). The work: _shared/site-report-combine.js.

const { requireActiveUser } = require('./_shared/require-active-user');
const { getIntegrationKey } = require('./_shared/get-integration-key');
const { combineDay } = require('./_shared/site-report-combine');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return { statusCode: 403, body: '' };
  try {
    const { projectId, day } = JSON.parse(event.body || '{}');
    if (!projectId || !/^\d{4}-\d{2}-\d{2}$/.test(String(day || ''))) return { statusCode: 400, body: '' };
    const result = await combineDay(auth.supabaseAdmin, await getIntegrationKey('anthropic'), { projectId, day });
    console.log('site-report-combine:', projectId, day, JSON.stringify(result));
  } catch (err) {
    console.error('site-report-combine failed:', err.message);
  }
  return { statusCode: 202, body: '' };
};
