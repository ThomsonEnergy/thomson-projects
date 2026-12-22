// Records staff sign-ins and wrong passwords on the server (backlog item 15). Called by login.html
// straight after a sign-in try, so the address and browser come from the request, not the page.
//
//   { ok: true, device, reset }   with the person's token, once the sign-in is complete (after the
//                                 two-step code, for those who have one): one staff_logins row
//                                 holding the Supabase session id, and the "Signed in" line on the
//                                 Logs page (reset: they came in by a password reset link). A device
//                                 that person has not signed in on before tells them and Admin
//                                 ("New device signed in").
//   { ok: false, email, device }  no token: counts the wrong try. Five in 15 minutes for one staff
//                                 email tells Admin (once a day per person) and adds a red line on
//                                 Logs (once an hour). One address is counted 30 times an hour,
//                                 then ignored.
//
// The page reports these. A sign-in made straight against Supabase never comes here: the 10 minute
// sweep (sweep-sign-ins.js) finds its session by the missing session id and reports it.
//
// Public by design for the wrong-password path (there is no login yet): it only ever adds a row
// and never says whether the email is a staff login.
// Writes: staff_logins, activity_log, notifications (create_notification). Rows are kept 12 months.

const { getAdminClient } = require('./_shared/require-admin');
const { checkCaller, claimsOf } = require('./_shared/check-caller');
const { browserName, nameOf, tellAdmins } = require('./_shared/sign-ins');
const { allAuthUsers } = require('./_shared/auth-users');
const { ipOf } = require('./_shared/client-ip');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const ago = (minutes) => new Date(Date.now() - minutes * 60 * 1000).toISOString();
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) || null;

const WRONG_TRIES = 5;        // wrong passwords for one email ...
const WRONG_MINUTES = 15;     // ... inside this many minutes tell Admin
const PER_IP_HOUR = 30;       // wrong tries counted from one address in an hour

async function signedIn(event, device, reset) {
  // An Admin or Finance login about to set up two-step login is still recorded, so the sweep does
  // not report it. Someone with a code is recorded only once it is typed.
  const auth = await checkCaller(event, { name: 'record-login', beforeSetUp: true });
  if (!auth) return json(401, { ok: false });
  const admin = auth.supabaseAdmin;
  const ip = ipOf(event);
  const userAgent = clean((event.headers || {})['user-agent'], 300);
  const [{ count: before }, { count: onThisDevice }] = await Promise.all([
    admin.from('staff_logins').select('id', { count: 'exact', head: true }).eq('user_id', auth.user.id).eq('ok', true),
    device
      ? admin.from('staff_logins').select('id', { count: 'exact', head: true }).eq('user_id', auth.user.id).eq('ok', true).eq('device', device)
      : Promise.resolve({ count: 0 }),
  ]);
  // The first sign-in ever recorded for a person is not news; after that, a device with no earlier
  // sign-in is.
  const newDevice = (before || 0) > 0 && !(onThisDevice || 0);
  const token = String((event.headers || {}).authorization || (event.headers || {}).Authorization || '').replace(/^Bearer\s+/i, '');
  const sessionId = claimsOf(token).session_id || null;
  const { error } = await admin.from('staff_logins').insert({ user_id: auth.user.id, email: auth.user.email, ok: true, new_device: newDevice, device, ip, user_agent: userAgent, session_id: sessionId });
  if (error) throw error;
  await admin.from('activity_log').insert({ entity_type: 'login', entity_id: auth.user.id, action: 'signed_in', description: `${reset ? 'Reset their password and signed in' : 'Signed in'}${newDevice ? ` on a new device (${browserName(userAgent)})` : ''}`, changed_by: auth.user.id });
  if (newDevice) {
    await tellAdmins(admin, {
      title: `New device signed in: ${await nameOf(admin, auth.user.id, auth.user.email)}`,
      body: `${browserName(userAgent)}. If that was not them, change the password and use Log out everywhere.`,
      dedupe: `login_device:${auth.user.id}:${device}`,
      alsoTell: auth.user.id,
    });
  }
  // housekeeping: sign-in rows are kept 12 months
  await admin.from('staff_logins').delete().lt('created_at', ago(60 * 24 * 365));
  return json(200, { ok: true });
}

async function wrongPassword(event, email, device) {
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(200, { ok: true });
  const admin = getAdminClient();
  const ip = ipOf(event);
  const { count: fromIp } = await admin.from('staff_logins').select('id', { count: 'exact', head: true }).eq('ok', false).eq('ip', ip || '').gte('created_at', ago(60));
  if ((fromIp || 0) >= PER_IP_HOUR) return json(200, { ok: true });
  const { error } = await admin.from('staff_logins').insert({ email, ok: false, device, ip, user_agent: clean((event.headers || {})['user-agent'], 300) });
  if (error) throw error;
  const { count: tries } = await admin.from('staff_logins').select('id', { count: 'exact', head: true }).eq('ok', false).eq('email', email).gte('created_at', ago(WRONG_MINUTES));
  if ((tries || 0) >= WRONG_TRIES) {
    // only a real staff login is worth a notification (a made-up email cannot be used to flood Admin)
    const person = (await allAuthUsers(admin)).find((u) => String(u.email || '').toLowerCase() === email);
    if (person) {
      const name = await nameOf(admin, person.id, email);
      const { count: lineThisHour } = await admin.from('activity_log').select('id', { count: 'exact', head: true }).eq('entity_type', 'login').eq('action', 'failed').eq('entity_id', person.id).gte('created_at', ago(60));
      if (!lineThisHour) await admin.from('activity_log').insert({ entity_type: 'login', entity_id: person.id, action: 'failed', description: `${WRONG_TRIES} wrong passwords in ${WRONG_MINUTES} minutes`, changed_by: person.id });
      await tellAdmins(admin, {
        title: `${WRONG_TRIES} wrong passwords for ${name}`,
        body: `Someone tried ${name}'s login ${WRONG_TRIES} times in ${WRONG_MINUTES} minutes and did not get in. If it was not them, change the password.`,
        dedupe: `login_failed:${person.id}:${new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' })}`,
      });
    }
  }
  return json(200, { ok: true });
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false });
  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { ok: false }); }
  const device = clean(body.device, 64);
  try {
    if (body.ok === true) return await signedIn(event, device, body.reset === true);
    return await wrongPassword(event, clean(String(body.email || '').toLowerCase(), 200), device);
  } catch (err) {
    console.error('record-login:', err.message);
    return json(500, { ok: false });
  }
};
