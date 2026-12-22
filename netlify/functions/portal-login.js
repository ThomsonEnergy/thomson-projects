// POST /.netlify/functions/portal-login   (public: the password or the email code is the check)
// The client portal's login (backlog item 74). Body { action, email, password, code, request, device }:
//   password    email and password. Right: the device's token (30 days, portal_sessions holds its
//               hash) and mustChange when the password is the temporary one. The answer never says
//               whether the email exists.
//   send        emails a 6 digit code to an email that is on a client record (the client's own
//               email, a ticked contact, or a job contact): the forgot-password path and the way in
//               before a welcome email. The answer is the same whether or not the email is known,
//               with a request id: the code only works with the request it was sent for, so only on
//               the device that asked. A staff email is told to use the app.
//   verify      checks the code for that request (CODE_MINUTES, 5 tries then it is dead), logs the
//               device in and asks for a new password (mustChange).
// How many passwords and codes are allowed: _shared/portal-tries.js.
//   set_password a logged-in device sets the password (PASSWORD_MIN characters).
//   logout      ends this device's session; logout_all ends every session for the email.
// An address with a * in it is turned away before anything is looked up or stored.
// Writes portal_logins, portal_sessions, portal_accounts, portal_events, clients.portal_last_login_at
// and activity_log.

const { getAdminClient } = require('./_shared/require-admin');
const S = require('./_shared/portal-session');
const { ipOf, networkOf } = require('./_shared/client-ip');
const { countTry, forgetTry, gotIn } = require('./_shared/portal-tries');
const { sendPortalCode } = require('./_shared/portal-mail');

const MAX_ATTEMPTS = 5; // guesses at one code
const TYPE_EMAIL = 'Please type your email address.';
const SAME_ANSWER = 'If that email is on a client record, a code is on its way.';
const CODE_RUN_OUT = 'That code has run out. Ask for a new one.';
const TOO_MANY_TRIES = 'Too many wrong tries. Ask for a new code.';
const WRONG_PASSWORD = 'That email and password do not match. Try again, or choose "Email me a code instead".';

// an unknown email is checked against this, so the answer takes as long either way
const NO_ACCOUNT_HASH = S.noPasswordHash();

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch { return S.json(400, { ok: false, error: 'Bad request' }); }
  const action = String(body.action || '');
  const email = S.normEmail(body.email);
  const device = String(body.device || '').slice(0, 200);
  if (email.includes('*')) return S.json(400, { ok: false, error: TYPE_EMAIL });
  const admin = getAdminClient();
  const ip = networkOf(ipOf(event));
  try {
    if (action === 'password') return await password(admin, ip, email, String(body.password || ''), device);
    if (action === 'send') return await send(admin, ip, email);
    if (action === 'verify') return await verify(admin, ip, email, String(body.code || ''), String(body.request || ''), device);
    if (action === 'set_password') return await setPassword(event, String(body.password || ''));
    if (action === 'logout' || action === 'logout_all') return await logout(event, admin, action === 'logout_all');
    return S.json(400, { ok: false, error: 'Unknown action' });
  } catch (err) {
    console.error('portal-login failed:', err);
    return S.json(500, { ok: false, error: 'Something went wrong. Please try again.' });
  }
};

// Every password tried is a portal_logins row with no code, written before it is checked; a right
// one takes its row out again.
async function password(admin, ip, email, pw, device) {
  if (!email || !pw) return S.json(400, { ok: false, error: 'Type your email and password.' });
  const now = new Date().toISOString();
  const { id, over } = await countTry(admin, { kind: 'password', email, ip, row: { attempts: 1, expires_at: now, used_at: now } });
  if (over) return S.json(429, { ok: false, error: over === 'email' ? 'Too many wrong tries. Choose "Email me a code instead" to get back in.' : 'Too many tries. Please wait an hour, or call us.' });
  const { data: account, error: accountErr } = await admin.from('portal_accounts').select('id, password_hash, must_change, temp_expires_at').eq('email', email).maybeSingle();
  if (accountErr) { await forgetTry(admin, id); throw accountErr; } // a database fault is never counted as a wrong password
  const ok = S.verifyPassword(pw, account ? account.password_hash : NO_ACCOUNT_HASH) && !!account;
  if (!ok) return S.json(400, { ok: false, error: WRONG_PASSWORD });
  await forgetTry(admin, id);
  // An emailed temporary password works for a week; after that the email code is the way in.
  if (account.must_change && account.temp_expires_at && new Date(account.temp_expires_at) < new Date()) {
    return S.json(400, { ok: false, error: 'That temporary password has run out. Choose "Email me a code instead" to get in.' });
  }
  const scope = await S.portalScope(admin, email, { staffCheck: false });
  if (!scope.canLogIn) return S.json(403, { ok: false, error: 'This email is not on a client record any more. Call us if that is wrong.' });
  const [session] = await Promise.all([openSession(admin, scope, device, 'login_password'), gotIn(admin, { email, ip })]);
  return S.json(200, { ok: true, ...session, mustChange: !!account.must_change });
}

async function send(admin, ip, email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return S.json(400, { ok: false, error: TYPE_EMAIL });
  // the same row whoever asks: a code that is never sent is one nobody can type
  const code = S.newCode();
  const { id, over } = await countTry(admin, { kind: 'code', email, ip, row: { code_hash: S.codeHash(email, code), expires_at: new Date(Date.now() + S.CODE_MINUTES * 60 * 1000).toISOString() } });
  if (over) return S.json(429, { ok: false, error: 'Too many codes asked for. Please try again later, or call us.' });
  const scope = await S.portalScope(admin, email);
  if (scope.staffUser) {
    await admin.from('portal_logins').update({ used_at: new Date().toISOString() }).eq('id', id);
    return S.json(200, { ok: true, staff: true, message: 'That is a staff login. Use the app instead.' });
  }
  if (scope.canLogIn) {
    try {
      await sendPortalCode(admin, { to: email, code });
    } catch (e) {
      console.error('portal-login: the code email did not send', e.message);
      return S.json(502, { ok: false, error: 'We could not send the email just now. Please try again in a minute, or call us.' });
    }
  }
  return S.json(200, { ok: true, message: SAME_ANSWER, minutes: S.CODE_MINUTES, request: id });
}

async function verify(admin, ip, email, codeIn, request, device) {
  const code = codeIn.replace(/\D/g, '');
  if (!email || code.length !== 6) return S.json(400, { ok: false, error: 'Type the 6 digit code from the email.' });
  if (!/^[0-9a-f-]{36}$/i.test(request)) return S.json(400, { ok: false, error: 'This page is out of date. Refresh it, then ask for a new code.' });
  const { data: login } = await admin.from('portal_logins').select('id, code_hash, attempts, expires_at').eq('id', request).eq('email', email).not('code_hash', 'is', null).is('used_at', null).maybeSingle();
  if (!login || new Date(login.expires_at).getTime() < Date.now()) return S.json(400, { ok: false, error: CODE_RUN_OUT });
  // the guess is counted before it is checked, and only one guess can take each count
  const attempts = login.attempts + 1;
  const last = attempts >= MAX_ATTEMPTS;
  const { data: counted, error: countErr } = await admin.from('portal_logins').update({ attempts, ...(last ? { used_at: new Date().toISOString() } : {}) }).eq('id', login.id).eq('attempts', login.attempts).is('used_at', null).select('id');
  if (countErr) throw countErr;
  if (!counted.length) return S.json(400, { ok: false, error: 'That did not go through. Please try again.' });
  if (login.code_hash !== S.codeHash(email, code)) {
    return S.json(400, { ok: false, error: last ? TOO_MANY_TRIES : 'That code is not right. Check the email and try again.' });
  }
  // send already refused a staff email, so no Auth lookup here
  const scope = await S.portalScope(admin, email, { staffCheck: false });
  if (!scope.canLogIn) return S.json(403, { ok: false, error: 'This email is not on a client record any more. Call us if that is wrong.' });
  // A code login always ends in choosing a password: the account is made if it is their first time,
  // and an account they already have is only marked must_change (their old password keeps working
  // until the new one is saved, so a code login left half way locks nobody out). The code got them
  // in, so their wrong password tries no longer count.
  const [, , { error: accountErr }] = await Promise.all([
    admin.from('portal_logins').update({ used_at: new Date().toISOString() }).eq('email', email).not('code_hash', 'is', null).is('used_at', null), // this code and any other still live
    gotIn(admin, { email, ip }),
    admin.from('portal_accounts').upsert({ email, password_hash: S.noPasswordHash(), must_change: true, updated_at: new Date().toISOString() }, { onConflict: 'email', ignoreDuplicates: true }),
  ]);
  if (accountErr) throw accountErr;
  await admin.from('portal_accounts').update({ must_change: true, updated_at: new Date().toISOString() }).eq('email', email);
  return S.json(200, { ok: true, ...(await openSession(admin, scope, device, 'login_code')), mustChange: true });
}

async function openSession(admin, scope, device, how) {
  const token = S.newToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + S.SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await admin.from('portal_sessions').insert({ token_hash: S.tokenHash(token), email: scope.email, device: device || null, expires_at: expiresAt });
  if (error) throw error;
  const clientIds = scope.clients.map((c) => c.id);
  await Promise.all([
    admin.from('portal_accounts').update({ last_login_at: now.toISOString() }).eq('email', scope.email),
    clientIds.length ? admin.from('clients').update({ portal_last_login_at: now.toISOString() }).in('id', clientIds) : null,
    clientIds.length ? admin.from('activity_log').insert(clientIds.map((id) => ({ entity_type: 'client', entity_id: id, action: 'portal_login', description: `${scope.email} logged in to the client portal` }))) : null,
    S.logPortalEvent(admin, { email: scope.email, clientIds, action: how, detail: device ? device.slice(0, 80) : null }),
  ]);
  return { token, expiresAt };
}

async function setPassword(event, pw) {
  const auth = await S.requirePortalSession(event);
  if (!auth) return S.json(401, { ok: false, error: 'Please log in again.' });
  if (pw.length < S.PASSWORD_MIN) return S.json(400, { ok: false, error: `Use at least ${S.PASSWORD_MIN} characters.` });
  // the part before the @, when it is long enough to mean anything (jo@ would refuse Majorca)
  const local = auth.scope.email.split('@')[0].toLowerCase();
  if (local.length >= 4 && pw.toLowerCase().includes(local)) return S.json(400, { ok: false, error: 'Pick a password that is not part of your email.' });
  const { error } = await auth.admin.from('portal_accounts').upsert({ email: auth.scope.email, password_hash: S.hashPassword(pw), must_change: false, temp_expires_at: null, updated_at: new Date().toISOString() }, { onConflict: 'email' });
  if (error) throw error;
  await auth.log('set_password');
  return S.json(200, { ok: true });
}

// By the token alone (no scope check), so a client who was shut out can still end their sessions.
async function logout(event, admin, everywhere) {
  const token = S.bearer(event);
  if (!token) return S.json(200, { ok: true });
  const { data: session } = await admin.from('portal_sessions').select('id, email').eq('token_hash', S.tokenHash(token)).maybeSingle();
  if (!session) return S.json(200, { ok: true });
  const ended = new Date().toISOString();
  if (everywhere) await admin.from('portal_sessions').update({ ended_at: ended }).eq('email', session.email).is('ended_at', null);
  else await admin.from('portal_sessions').update({ ended_at: ended }).eq('id', session.id);
  await S.logPortalEvent(admin, { email: session.email, action: everywhere ? 'logout_all' : 'logout' }).catch(() => {});
  return S.json(200, { ok: true });
}
