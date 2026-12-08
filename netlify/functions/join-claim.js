// POST /.netlify/functions/join-claim   (public, the private link is the check)
//   { token, email, password }  ->  { ok: true }
// A new hire sets their password on the join page (join.html, backlog item 131). This makes their
// login, then their profile (role, start date, type and pay rates the office typed) and contract in
// one database step (staff_invite_finish), which also kills the link. The page then logs them in
// with the email and password they just typed.
//
// All or nothing: the invite is held first so two taps cannot make two logins; if the database step
// fails the new login is removed and the link stays usable. Known gap: if the function is killed
// between making the login and the database step, that email is left with a login and no profile;
// an admin removes it in Supabase (Authentication > Users) and sends a new link.
// Writes: auth users, and through staff_invite_finish: profiles, employee_contracts, staff_invites.

const { getAdminClient } = require('./_shared/require-admin');
const { findOpenInvite } = require('./_shared/staff-invites');

const HOLD_MS = 60000;
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { ok: false, error: 'Bad request.' }); }

  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return json(400, { ok: false, error: 'Type your email address.' });
  if (password.length < 8) return json(400, { ok: false, error: 'Use at least 8 characters for your password.' });
  if (password.length > 72) return json(400, { ok: false, error: 'Use 72 characters or fewer for your password.' });

  const admin = getAdminClient();
  const found = await findOpenInvite(admin, body.token);
  if (!found.ok) return json(found.status, { ok: false, error: found.error });
  const invite = found.invite;

  // Hold the invite for a minute: only one request gets past here at a time.
  const staleHold = new Date(Date.now() - HOLD_MS).toISOString();
  const { data: held, error: holdErr } = await admin.from('staff_invites')
    .update({ claiming_at: new Date().toISOString() })
    .eq('id', invite.id).is('used_at', null).is('cancelled_at', null)
    .or(`claiming_at.is.null,claiming_at.lt.${staleHold}`)
    .select('id').maybeSingle();
  if (holdErr) return json(500, { ok: false, error: 'Could not set up your login. Try again in a minute.' });
  if (!held) return json(409, { ok: false, error: 'Your login is already being set up. Give it a few seconds, then log in.' });
  const release = () => admin.from('staff_invites').update({ claiming_at: null }).eq('id', invite.id).is('used_at', null);

  let userId = null;
  try {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: invite.full_name },
    });
    if (createErr) {
      await release();
      const taken = /already|registered|exists/i.test(createErr.message || '');
      return json(taken ? 409 : 500, { ok: false, error: taken
        ? 'That email already has a TEops login. Use a different email, or ask the office.'
        : 'Could not set up your login. Try again in a minute.' });
    }
    userId = created.user.id;
    const { error: finishErr } = await admin.rpc('staff_invite_finish', { p_invite: invite.id, p_user: userId });
    if (finishErr) throw finishErr;
    return json(200, { ok: true });
  } catch (err) {
    console.error('join-claim:', err.message);
    // The database step may have gone through even though its answer was lost: then the login is
    // theirs and must stay. Only a login whose invite is still unused is removed.
    const { data: now } = await admin.from('staff_invites').select('used_at, profile_id').eq('id', invite.id).maybeSingle();
    if (userId && now && now.used_at && now.profile_id === userId) return json(200, { ok: true });
    if (userId && now && !now.used_at) await admin.auth.admin.deleteUser(userId).catch(() => {});
    await release();
    return json(500, { ok: false, error: 'Could not set up your login. Try again in a minute.' });
  }
};
