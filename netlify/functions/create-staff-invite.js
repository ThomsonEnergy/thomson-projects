// POST /.netlify/functions/create-staff-invite   (admin only)
// The office side of the new hire join link (backlog item 131, see _shared/staff-invites.js).
//   { full_name, mobile_number?, email?, role?, job_title?, employment_type, employment_start_date,
//     ordinary_rate, rate_1_5x?, rate_2x?, rate_2_5x?, contract_body?, contract_answers?, contract_ready? }
//                                  makes a link. Replies { ok: true, id, token, expires_at }.
//   { action: 'renew', id }        a fresh 24 hour link for an invite that was not used (the old one dies).
//   { action: 'cancel', id }       kills the link.
// The code comes back once, here; only its hash is stored. The page builds the address from it.
// Writes: staff_invites.

const { requireAdmin } = require('./_shared/require-admin');
const { newToken, hashToken, expiryFromNow, cleanInviteInput } = require('./_shared/staff-invites');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireAdmin(event);
  if (!auth) return json(403, { ok: false, error: 'Admin access required' });
  const { supabaseAdmin, user } = auth;

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { ok: false, error: 'Bad request.' }); }

  try {
    if (body.action === 'renew' || body.action === 'cancel') {
      if (!UUID.test(String(body.id || ''))) return json(400, { ok: false, error: 'Bad request.' });
      const token = newToken();
      const change = body.action === 'cancel'
        ? { cancelled_at: new Date().toISOString() }
        : { token_hash: hashToken(token), expires_at: expiryFromNow(), cancelled_at: null, claiming_at: null };
      const { data, error } = await supabaseAdmin.from('staff_invites').update(change)
        .eq('id', body.id).is('used_at', null).select('id, expires_at').maybeSingle();
      if (error) throw error;
      if (!data) return json(409, { ok: false, error: 'That link has already been used.' });
      return json(200, body.action === 'cancel' ? { ok: true } : { ok: true, id: data.id, token, expires_at: data.expires_at });
    }

    const clean = cleanInviteInput(body);
    if (!clean.ok) return json(400, { ok: false, error: clean.error });
    const token = newToken();
    const { data, error } = await supabaseAdmin.from('staff_invites')
      .insert({ ...clean.row, token_hash: hashToken(token), expires_at: expiryFromNow(), created_by: user.id })
      .select('id, expires_at').single();
    if (error) throw error;
    return json(200, { ok: true, id: data.id, token, expires_at: data.expires_at });
  } catch (err) {
    console.error('create-staff-invite:', err.message);
    return json(500, { ok: false, error: 'Could not save the link. Try again.' });
  }
};
