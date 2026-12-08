// POST /.netlify/functions/join-lookup   (public, the private link is the check)
//   { token }  ->  { ok: true, first_name, start_date, email }
// What the join page (join.html, backlog item 131) shows a new hire before they set a password.
// Gives away only their own first name, start date and the email the office typed (if any): never
// pay rates, and nothing about anyone else. A used, cancelled or expired link says so.
// Reads: staff_invites.

const { getAdminClient } = require('./_shared/require-admin');
const { findOpenInvite } = require('./_shared/staff-invites');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { ok: false, error: 'Bad request.' }); }
  const found = await findOpenInvite(getAdminClient(), body.token);
  if (!found.ok) return json(found.status, { ok: false, error: found.error });
  const i = found.invite;
  return json(200, { ok: true, first_name: i.full_name.split(/\s+/)[0], start_date: i.employment_start_date, email: i.email || '' });
};
