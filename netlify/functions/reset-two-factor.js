// POST { id }: Settings > Users & Roles > Reset two-step login (backlog item 15, part 3). Admin only.
// For a lost or changed phone: removes every two-step code the person has and ends every session of
// theirs in one go (reset_two_step(), migration 20270215000000), so a phone still signed in is shut
// out too. They log in again and set up a new code. Not on your own login: another admin does it,
// so one stolen session cannot take the code off its own account. The person and every admin are
// told, and Logs gets a line.
// Writes: auth.mfa_factors, auth.sessions (through reset_two_step), activity_log, notifications.

const { requireAdmin } = require('./_shared/require-admin');
const { refusedAnswer } = require('./_shared/check-caller');
const { nameOf, tellAdmins } = require('./_shared/sign-ins');

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });
  const auth = await requireAdmin(event);
  if (!auth) {
    const { statusCode, error } = refusedAnswer(event, 'Nothing was reset. Try again.');
    return json(statusCode, { ok: false, error });
  }
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { ok: false, error: 'Bad request.' }); }
  const id = String(body.id || '');
  if (!UUID.test(id)) return json(400, { ok: false, error: 'Pick a person first.' });
  if (id === auth.user.id) return json(400, { ok: false, error: 'Another admin has to reset your own two-step login.' });

  const admin = auth.supabaseAdmin;
  // all or nothing in the database: a failure here changed nothing
  const { data: removed, error } = await admin.rpc('reset_two_step', { p_user: id });
  if (error) {
    console.error('reset-two-factor:', error.message);
    return json(500, { ok: false, error: 'Two-step login could not be reset. Nothing was changed. Try again.' });
  }
  try {
    const [name, by] = await Promise.all([nameOf(admin, id), nameOf(admin, auth.user.id, auth.user.email)]);
    await admin.from('activity_log').insert({ entity_type: 'login', entity_id: id, action: 'two_step_reset', description: `Reset two-step login for ${name}: signed out everywhere, sets up a new code at the next log in`, changed_by: auth.user.id });
    await tellAdmins(admin, {
      title: `Two-step login reset: ${name}`,
      body: `${by} reset it. ${name} is signed out everywhere and sets up a new code at the next log in.`,
      dedupe: `two_step_reset:${id}:${Date.now()}`,
      alsoTell: id,
    });
  } catch (err) {
    console.error('reset-two-factor: reset done, telling people failed:', err.message);
  }
  return json(200, { ok: true, removed: removed || 0 });
};
