// Scheduled function (netlify.toml): every 10 minutes. Backlog item 15, part 3.
//   1. Sign-ins the page did not report. login.html and join.html send every staff sign-in to
//      record-login.js with its Supabase session id. A session with no such record was started
//      straight against Supabase: it gets a record (staff_logins.unreported), a red line on Logs,
//      and the person and every admin are told. A session that got the password right but never
//      the two-step code is reported the same way in its own words, once it is 15 minutes old
//      (time to find the phone).
//   2. Two-step codes set up: the person and every admin are told once, and Logs gets a line, so a
//      code set up by someone else on a stolen password is seen.
// Reads unreported_sign_ins() and new_two_step_set_ups() (migration 20270215000000).
// Writes staff_logins, activity_log, notifications.

const { getAdminClient } = require('./_shared/require-admin');
const { runAgent } = require('./_shared/agent-log');
const { browserName, nameOf, tellAdmins } = require('./_shared/sign-ins');

const LOOK_BACK_MINUTES = 60;    // each run looks this far back, so a missed run is caught by the next
const REPORT_AFTER_MINUTES = 3;  // the page sends its record within seconds of the sign-in
const CODE_GRACE_MINUTES = 15;   // a session stuck at the password is left this long first
const SET_UP_LOOK_BACK_HOURS = 24;

const minutesAgo = (n) => new Date(Date.now() - n * 60 * 1000).toISOString();
const sydneyTime = (iso) => new Date(iso).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' });

async function reportSessions(admin) {
  const { data: sessions, error } = await admin.rpc('unreported_sign_ins', { p_from: minutesAgo(LOOK_BACK_MINUTES), p_to: minutesAgo(REPORT_AFTER_MINUTES) });
  if (error) throw error;
  let reported = 0;
  for (const s of sessions || []) {
    if (s.code_missing && new Date(s.started_at) > new Date(minutesAgo(CODE_GRACE_MINUTES))) continue;
    const { error: insertError } = await admin.from('staff_logins').insert({
      user_id: s.user_id, email: s.email, ok: !s.code_missing, unreported: true, session_id: s.session_id,
      ip: s.ip, user_agent: s.user_agent ? String(s.user_agent).slice(0, 300) : null, created_at: s.started_at,
    });
    if (insertError) throw insertError;
    const name = await nameOf(admin, s.user_id, s.email);
    const where = `${browserName(s.user_agent)}, ${sydneyTime(s.started_at)}`;
    await admin.from('activity_log').insert({
      entity_type: 'login', entity_id: s.user_id, changed_by: s.user_id,
      action: s.code_missing ? 'code_missing' : 'unreported',
      description: s.code_missing ? `Password typed, two-step code never typed (${where})` : `Signed in without the TEops sign-in page (${where})`,
    });
    await tellAdmins(admin, s.code_missing ? {
      title: `Password used without the code: ${name}`,
      body: `Someone typed ${name}'s password (${where}) but not the two-step code, so they did not get in. If it was not them, change the password.`,
      dedupe: `login_code_missing:${s.session_id}`,
      alsoTell: s.user_id,
    } : {
      title: `Sign-in outside TEops: ${name}`,
      body: `${where}. This sign-in did not come through the TEops log in page. If it was not them, change the password and use Log out everywhere.`,
      dedupe: `login_unreported:${s.session_id}`,
      alsoTell: s.user_id,
    });
    reported++;
  }
  return reported;
}

async function reportSetUps(admin) {
  const { data: setUps, error } = await admin.rpc('new_two_step_set_ups', { p_since: minutesAgo(SET_UP_LOOK_BACK_HOURS * 60) });
  if (error) throw error;
  let told = 0;
  for (const f of setUps || []) {
    const { count } = await admin.from('activity_log').select('id', { count: 'exact', head: true })
      .eq('entity_type', 'login').eq('entity_id', f.user_id).eq('action', 'two_step_set_up').gte('created_at', f.set_up_at);
    if (count) continue;
    const name = await nameOf(admin, f.user_id);
    await admin.from('activity_log').insert({ entity_type: 'login', entity_id: f.user_id, changed_by: f.user_id, action: 'two_step_set_up', description: 'Set up two-step login' });
    await tellAdmins(admin, {
      title: `Two-step login set up: ${name}`,
      body: `${name} now types a code from their phone at each log in. If it was not them, use Reset two-step login in Settings > Users & Roles and change the password.`,
      dedupe: `two_step_set:${f.factor_id}`,
      alsoTell: f.user_id,
    });
    told++;
  }
  return told;
}

exports.handler = () => runAgent('sweep-sign-ins', async () => {
  const admin = getAdminClient();
  const reported = await reportSessions(admin);
  const setUps = await reportSetUps(admin);
  const quiet = !reported && !setUps;
  return { quiet, summary: quiet ? 'Nothing new' : `${reported} sign-in${reported === 1 ? '' : 's'} the page did not report, ${setUps} two-step set up${setUps === 1 ? '' : 's'}` };
});
