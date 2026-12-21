// POST /.netlify/functions/portal-email-pick
// Body: { email_id, project_id }. The answer to a row under "Pick the job" on the DNSP page (item
// 116): a network or BCNSW eCert email that fitted no job, or more than one. project_id is the job
// it belongs to, or null for "not one of our jobs". The filing itself is _shared/portal-email-intake.js
// (the approval PDF into Documents, the CCEW onto the job). Pricing roles, the people who see the page.
// Called by dnsp.html.

const { requirePricingRole } = require('./_shared/require-pricing-role');
const { pickPortalJob } = require('./_shared/portal-email-intake');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requirePricingRole(event);
  if (!auth) return json(403, { ok: false, error: 'Not authorized' });
  try {
    const { email_id: emailId, project_id: projectId } = JSON.parse(event.body || '{}');
    if (!UUID.test(emailId || '') || (projectId && !UUID.test(projectId))) return json(400, { ok: false, error: 'email_id is required' });
    const r = await pickPortalJob(auth.supabaseAdmin, { emailId, projectId: projectId || null });
    return json(r.ok ? 200 : 400, r);
  } catch (err) {
    console.error('portal-email-pick failed:', err.message);
    return json(400, { ok: false, error: err.message });
  }
};
