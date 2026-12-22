// Shared helper for admin-only Netlify functions.
//
// These functions use the Supabase SERVICE ROLE key, which bypasses RLS
// entirely, so unlike normal client-side queries, RLS can't protect us
// here. Every function that touches user accounts MUST call
// requireAdmin() first and stop if it returns null.
// The check itself and the Supabase clients live in _shared/check-caller.js.

const { getAdminClient, getAuthCheckClient, getUserClient, checkCaller } = require('./check-caller');

// Returns { supabaseAdmin, user } for a logged-in, active admin, or null
// (and the caller should respond 401/403).
async function requireAdmin(event) {
  const caller = await checkCaller(event, { name: 'requireAdmin', roles: ['admin'] });
  return caller && { supabaseAdmin: caller.supabaseAdmin, user: caller.user };
}

module.exports = { getAdminClient, getAuthCheckClient, getUserClient, requireAdmin };
