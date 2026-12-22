// Is the person calling a Netlify function a real, active staff member, and what is their role?
// The one staff check behind requireActiveUser, requireAdmin, requirePricingRole and
// requireFinanceRole (each its own file, with its own role rule), plus the Supabase clients it needs.
// Reads the login (Supabase auth) and profiles. Writes nothing.
//
//   checkCaller(event, { name, roles })   { supabaseAdmin, user, role }, or null: answer 401/403 and stop.
//                                         roles: leave out for any active staff member
//                                         beforeSetUp: true lets an Admin or Finance login that
//                                         has not set up two-step login yet through (record-login
//                                         only, so that sign-in is on record)
//   claimsOf(token)                       what the login token says (session_id, aal), or {}; only
//                                         after the auth server has checked the token
//   refusedAnswer(event, offlineWords)    after a null, the answer in words a person can act on:
//                                         { statusCode, error }. offlineWords: what did not happen, and
//                                         what to press
//
// Each read gets up to 3 tries: the next one starts when a try fails (no connection or a server error)
// or has said nothing for 3 seconds. A slow try is left running beside it and the first answer wins, so
// a slow database still lets staff in. On 16 Dec 2026 one told an active Admin they were "Not
// authorized" (item 178). A real no (bad token, no profile, inactive, wrong role) is final at once, and
// no answer 3 seconds after the last try started is still a no.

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
const NEXT_TRY_MS = 3000;
const PAUSE_MS = 250;

function getAdminClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, SERVER_CLIENT_OPTS);
}

// A client built with the service-role key can unreliably throw
// "Auth session missing!" when calling auth.getUser(token): it's a known
// supabase-js quirk. Verifying the JWT works reliably from an anon-keyed
// client instead, since all this call does is check the token's signature
// against the auth server. signal: an AbortSignal that drops its requests.
function getAuthCheckClient(signal) {
  const global = signal ? { fetch: (url, opts) => fetch(url, { ...opts, signal }) } : {};
  return createClient(process.env.SUPABASE_URL, SUPABASE_ANON_KEY, { ...SERVER_CLIENT_OPTS, global });
}

// A client that runs as the person calling (their JWT), so a database function sees auth.uid() and
// applies its own role rules. For a server step that must act as the caller, not as the service role.
function getUserClient(token) {
  return createClient(process.env.SUPABASE_URL, SUPABASE_ANON_KEY, { ...SERVER_CLIENT_OPTS, global: { headers: { Authorization: `Bearer ${token}` } } });
}

// Runs read(signal) until the server answers: { data }, or { status, message } for a no or for no answer.
function untilAnswered(read) {
  return new Promise((resolve) => {
    const stop = new AbortController();
    let started = 0;
    let running = 0;
    let timer;
    let last = { status: 0, message: 'no answer' };
    const finish = (res) => {
      clearTimeout(timer);
      if (stop.signal.aborted) return;
      resolve(res);
      stop.abort(); // drops any slower try
    };
    const giveUp = () => finish({ ...last, message: `${last.message} (${started} tries)` });
    const tryOnce = async () => {
      started++;
      running++;
      timer = setTimeout(started < TRIES ? tryOnce : giveUp, NEXT_TRY_MS);
      const mine = started;
      let res;
      try { res = await read(stop.signal); } catch (err) { res = { error: err }; }
      running--;
      if (stop.signal.aborted) return;
      if (!res.error) { finish({ data: res.data }); return; }
      last = { status: res.status || res.error.status || 0, message: String(res.error.message || res.error).slice(0, 200) };
      if (last.status && last.status < 500) finish(last);
      else if (mine === started && started < TRIES) { clearTimeout(timer); timer = setTimeout(tryOnce, PAUSE_MS); }
      else if (started === TRIES && !running) giveUp();
    };
    tryOnce();
  });
}

// why the last check on this request said no: offline | signed_out | code_needed | set_up_needed |
// inactive | role
const refusals = new WeakMap();

function claimsOf(token) {
  try { return JSON.parse(Buffer.from(String(token).split('.')[1], 'base64url').toString('utf8')) || {}; } catch (e) { return {}; }
}

// Two-step login (backlog item 15, part 3), the same rules as the database gate (login_state(),
// migration 20270215000000): someone with a code set up counts only once they have typed it this
// session (the token's level is aal2), and Admin and Finance set one up first once two-step login
// is in use on the project.
const SET_UP_ROLES = ['admin', 'finance'];
function codeStepDone(user, token) {
  if (!(user.factors || []).some((f) => f.status === 'verified')) return true;
  return claimsOf(token).aal === 'aal2';
}

async function checkCaller(event, { name, roles, beforeSetUp }) {
  const refuse = (reason, detail) => {
    refusals.set(event, reason);
    console.error(`${name}: refused (${reason})`, detail);
    return null;
  };
  const token = (event.headers.authorization || event.headers.Authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return refuse('signed_out', 'no bearer token');

  const supabaseAdmin = getAdminClient();

  const login = await untilAnswered((signal) => getAuthCheckClient(signal).auth.getUser(token));
  const user = login.data && login.data.user;
  if (!user || !user.id) {
    // 400, 401, 403 and 404 are the auth server saying no to this token; anything else (429 too) is not a no
    const saidNo = !login.message || [400, 401, 403, 404].includes(login.status);
    return refuse(saidNo ? 'signed_out' : 'offline', `login check: ${login.message || 'no user returned'}`);
  }
  if (!codeStepDone(user, token)) return refuse('code_needed', `${user.id}: two-step code not typed this session`);

  // retry(false): untilAnswered does the trying again, not the library as well
  const found = await untilAnswered((signal) => supabaseAdmin
    .from('profiles')
    .select('role, active')
    .eq('id', user.id)
    .maybeSingle()
    .retry(false)
    .abortSignal(signal));
  if (found.message) return refuse('offline', `profile read for ${user.id}: ${found.message}`);
  const profile = found.data;
  if (!profile || !profile.active) return refuse('inactive', `${user.id}: ${profile ? 'marked inactive' : 'no profile'}`);
  if (roles && !roles.includes(profile.role)) return refuse('role', `${user.id} has role ${profile.role}`);
  if (!beforeSetUp && SET_UP_ROLES.includes(profile.role) && claimsOf(token).aal !== 'aal2') {
    const inUse = await untilAnswered((signal) => supabaseAdmin.rpc('two_step_in_use').retry(false).abortSignal(signal));
    if (inUse.message) return refuse('offline', `two-step check for ${user.id}: ${inUse.message}`);
    if (inUse.data === true) return refuse('set_up_needed', `${user.id}: ${profile.role} with no two-step code yet`);
  }

  refusals.delete(event);
  return { supabaseAdmin, user, role: profile.role };
}

function refusedAnswer(event, offlineWords) {
  switch (refusals.get(event)) {
    case 'offline': return { statusCode: 503, error: `TEops lost its connection for a moment. ${offlineWords}` };
    case 'signed_out': return { statusCode: 403, error: "You've been signed out. Log in again." };
    case 'code_needed': return { statusCode: 403, error: 'Type your two-step code to carry on: log in again.' };
    case 'set_up_needed': return { statusCode: 403, error: 'Set up two-step login to carry on: log in again.' };
    case 'inactive': return { statusCode: 403, error: 'Your login is not active. Ask Admin.' };
    default: return { statusCode: 403, error: 'Not authorized' };
  }
}

module.exports = { getAdminClient, getAuthCheckClient, getUserClient, checkCaller, claimsOf, refusedAnswer };
