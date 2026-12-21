// POST /.netlify/functions/save-api-keys
// Admin-only. Saves the integration keys typed on Settings > API Keys.
// Body: { keys: { <key_name>: <value>, ... } }. A blank value is skipped
// (blank means "keep what is saved"). Answers { ok, saved: [names] } and
// never sends a value back.
//
// Why a function and not a write from the page: since the security
// lockdown (migration 20261124131544) a browser cannot read key_value,
// and "add, or overwrite if it exists" needs that read. The server
// writes with the service role instead, so the lockdown stays as it is.
//
// Called by: settings.html (Save keys). Writes: api_keys.

const { requireAdmin } = require('./_shared/require-admin');

// The boxes on Settings > API Keys, nothing else: the table also holds
// working values (the Gmail sync lock, Google tokens, push keys) that
// are never typed by a person. A new box on the page is added here too.
const KEY_NAMES = new Set([
  'anthropic', 'assemblyai', 'pylon', 'photoroom',
  'xero_client_id', 'xero_client_secret', 'xero_webhook_key',
  'formbay', 'formbay_username', 'formbay_password', 'formbay_webhook_secret',
  'google_client_id', 'google_client_secret',
  'airwallex_client_id', 'airwallex_api_key', 'airwallex_webhook_secret',
  'abr_guid',
  'apns_key_id', 'apns_team_id', 'apns_private_key',
]);
// A password may start or end with a space; every other key is trimmed.
const KEPT_AS_TYPED = new Set(['formbay_password']);
const MAX_LENGTH = 8000; // the longest real one (Apple's .p8 file) is a few hundred characters

const answer = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const auth = await requireAdmin(event);
  if (!auth) return answer(403, { ok: false, error: 'Admin access required' });
  const { supabaseAdmin, user } = auth;

  let keys;
  try { keys = JSON.parse(event.body || '{}').keys; } catch { keys = null; }
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) {
    return answer(400, { ok: false, error: 'Nothing to save.' });
  }

  const now = new Date().toISOString();
  const rows = [];
  for (const [name, raw] of Object.entries(keys)) {
    if (!KEY_NAMES.has(name)) return answer(400, { ok: false, error: `"${name}" is not a key this page saves.` });
    if (typeof raw !== 'string') return answer(400, { ok: false, error: `The value for ${name} is not text.` });
    const value = KEPT_AS_TYPED.has(name) ? raw : raw.trim();
    if (!value.trim()) continue;
    if (value.length > MAX_LENGTH) return answer(400, { ok: false, error: `The value for ${name} is too long.` });
    rows.push({ key_name: name, key_value: value, updated_by: user.id, updated_at: now });
  }
  if (!rows.length) return answer(400, { ok: false, error: 'Enter at least one key before saving.' });

  const { error } = await supabaseAdmin.from('api_keys').upsert(rows, { onConflict: 'key_name' });
  if (error) {
    console.error('save-api-keys: could not save', rows.map(r => r.key_name).join(', '), ':', error.message);
    return answer(500, { ok: false, error: 'Could not save the keys. Nothing was changed, try again.' });
  }

  return answer(200, { ok: true, saved: rows.map(r => r.key_name) });
};
