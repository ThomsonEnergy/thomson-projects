// Is the person calling a Netlify function a real, active staff member, and what is their role?
// The one staff check behind requireActiveUser, requireAdmin, requirePricingRole and
// requireFinanceRole (each its own file, with its own role rule), plus the Supabase clients it needs.
// Reads the login (Supabase auth) and profiles. Writes nothing.
//
//   checkCaller(event, { name, roles })   { supabaseAdmin, user, role }, or null: answer 401/403 and stop.
//                                         roles: leave out for any active staff member
//   refusedAnswer(event, offlineWords)    after a null, the answer in words a person can act on:
//                                         { statusCode, error }. offlineWords: what did not happen, and
//                                         what to press
//
// Each read gets 3 seconds and up to 3 tries, trying again only when the database did not answer (or
// answered with a server error): on 16 Dec 2026 a slow database told an active Admin they were "Not
// authorized" (item 178). A real no (bad token, no profile, inactive, wrong role) is final at once, and
// no answer after the last try is still a no.

require('./polyfill-websocket');
const { createClient } = require('@supabase/supabase-js');

// Safe to hardcode: this is the same public anon key already embedded in
// the browser at /js/supabase-client.js. RLS is what actually protects
// data, not secrecy of this key.
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InppYWtwa2xuemtiYmpqbnFna216Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODcwOTg2OTIsImV4cCI6MjEwMjY3NDY5Mn0.xuEorSGdx9rI_ySM6V4MOxoQLOTD1OCWdrSXKMKnFAE';

// Server-side clients must disable the browser-oriented session handling
// (autoRefreshToken/persistSession), which supabase-js assumes by default.
// Without this, calls like auth.getUser(token) can throw a misleading
// "Auth session missing!" error even when a valid token is passed in.
const SERVER_CLIENT_OPTS = {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
};

const TRIES = 3;
const TRY_MS = 3000;
const PAUSE_MS = 250;

function getAdminClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, SERVER_CLIENT_OPTS);
}

// A client built with the service-role key can unreliably throw
// "Auth session missing!" when calling auth.getUser(token): it's a known
// supabase-js quirk. Verifying the JWT works reliably from an anon-keyed
// client instead, since all this call does is check the token's signature
// against the auth server. timeoutMs: give up on a request after this long.
function getAuthCheckClient(timeoutMs) {
  const global = timeoutMs ? { fetch: (url, opts) => fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) }) } : {};
  return createClient(process.env.SUPABASE_URL, SUPABASE_ANON_KEY, { ...SERVER_CLIENT_OPTS, global });
}

// A client that runs as the person calling (their JWT), so a database function sees auth.uid() and
// applies its own role rules. For a server step that must act as the caller, not as the service role.
function getUserClient(token) {
  return createClient(process.env.SUPABASE_URL, SUPABASE_ANON_KEY, { ...SERVER_CLIENT_OPTS, global: { headers: { Authorization: `Bearer ${token}` } } });
}

// Runs read() until the server answers. No status at all means no usable answer came back.
async function untilAnswered(read) {
  for (let n = 1; ; n++) {
    let res;
    try { res = await read(); } catch (err) { res = { error: err }; }
    if (!res.error) return { data: res.data };
    const status = res.status || res.error.status || 0;
    const message = String(res.error.message || res.error).slice(0, 200);
    if (status && status < 500) return { status, message };
    if (n === TRIES) return { status, message: `${message} (${TRIES} tries)` };
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
}

// why the last check on this request said no: offline | signed_out | inactive | role
const refusals = new WeakMap();

async function checkCaller(event, { name, roles }) {
  const refuse = (reason, detail) => {
    refusals.set(event, reason);
    console.error(`${name}: refused (${reason})`, detail);
    return null;
  };
  const token = (event.headers.authorization || event.headers.Authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return refuse('signed_out', 'no bearer token');

  const supabaseAdmin = getAdminClient();
  const authClient = getAuthCheckClient(TRY_MS);

  const login = await untilAnswered(() => authClient.auth.getUser(token));
  const user = login.data && login.data.user;
  if (!user || !user.id) {
    // 400, 401, 403 and 404 are the auth server saying no to this token; anything else (429 too) is not a no
    const saidNo = !login.message || [400, 401, 403, 404].includes(login.status);
    return refuse(saidNo ? 'signed_out' : 'offline', `login check: ${login.message || 'no user returned'}`);
  }

  // retry(false): the library's own slower tries would use up the 3 seconds
  const found = await untilAnswered(() => supabaseAdmin
    .from('profiles')
    .select('role, active')
    .eq('id', user.id)
    .maybeSingle()
    .retry(false)
    .abortSignal(AbortSignal.timeout(TRY_MS)));
  if (found.message) return refuse('offline', `profile read for ${user.id}: ${found.message}`);
  const profile = found.data;
  if (!profile || !profile.active) return refuse('inactive', `${user.id}: ${profile ? 'marked inactive' : 'no profile'}`);
  if (roles && !roles.includes(profile.role)) return refuse('role', `${user.id} has role ${profile.role}`);

  refusals.delete(event);
  return { supabaseAdmin, user, role: profile.role };
}

function refusedAnswer(event, offlineWords) {
  switch (refusals.get(event)) {
    case 'offline': return { statusCode: 503, error: `TEops lost its connection for a moment. ${offlineWords}` };
    case 'signed_out': return { statusCode: 403, error: "You've been signed out. Log in again." };
    case 'inactive': return { statusCode: 403, error: 'Your login is not active. Ask Admin.' };
    default: return { statusCode: 403, error: 'Not authorized' };
  }
}

module.exports = { getAdminClient, getAuthCheckClient, getUserClient, checkCaller, refusedAnswer };
