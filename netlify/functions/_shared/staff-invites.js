// New hire join links (backlog item 131): the rules shared by create-staff-invite (admin side) and
// join-lookup / join-claim (the public page a new hire opens).
//
// A link is /join.html?t=<code>. Only the SHA-256 of the code is stored (staff_invites.token_hash),
// so the table never holds something that can be used as a link. A link is open while it is not
// used, not cancelled and not past expires_at (24 hours from when it was made).
// Reads and writes: staff_invites. Takes plain inputs and returns plain results, no HTTP in here.

const crypto = require('crypto');

const LINK_HOURS = 24;
const VALID_ROLES = ['admin', 'finance', 'sales', 'staff'];
const VALID_TYPES = ['full_time', 'part_time', 'casual'];
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function newToken() { return crypto.randomBytes(32).toString('base64url'); }
function hashToken(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }
function expiryFromNow(now = Date.now()) { return new Date(now + LINK_HOURS * 3600000).toISOString(); }

function text(v, max) { const s = String(v == null ? '' : v).trim().slice(0, max); return s || null; }
function rate(v) {
  if (v === '' || v == null) return null;
  const n = Math.round(Number(v) * 100) / 100;
  return Number.isFinite(n) && n > 0 && n < 1000 ? n : NaN;
}

// Checks what the admin typed. Returns { ok: true, row } ready to insert, or { ok: false, error }.
function cleanInviteInput(body) {
  const b = body || {};
  const fullName = text(b.full_name, 120);
  if (!fullName) return { ok: false, error: 'Type their name.' };
  const email = text(b.email, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'That email does not look right.' };
  const role = b.role || 'staff';
  if (!VALID_ROLES.includes(role)) return { ok: false, error: 'Pick a role.' };
  const type = b.employment_type || 'casual';
  if (!VALID_TYPES.includes(type)) return { ok: false, error: 'Pick full-time, part-time or casual.' };
  const start = text(b.employment_start_date, 10);
  if (!start || !DATE_RE.test(start) || Number.isNaN(Date.parse(start))) return { ok: false, error: 'Pick their start date.' };
  const rates = { ordinary_rate: rate(b.ordinary_rate), rate_1_5x: rate(b.rate_1_5x), rate_2x: rate(b.rate_2x), rate_2_5x: rate(b.rate_2_5x) };
  if (Object.values(rates).some(Number.isNaN)) return { ok: false, error: 'A pay rate is not a sensible dollar amount.' };
  if (!rates.ordinary_rate) return { ok: false, error: 'Type their hourly rate.' };
  const contractBody = text(b.contract_body, 200000);
  const answers = b.contract_answers && typeof b.contract_answers === 'object' && !Array.isArray(b.contract_answers) ? b.contract_answers : {};
  return {
    ok: true,
    row: {
      full_name: fullName, mobile_number: text(b.mobile_number, 40), email: email ? email.toLowerCase() : null,
      role, job_title: text(b.job_title, 120), employment_type: type, employment_start_date: start,
      ...rates,
      contract_body: contractBody, contract_answers: answers,
      contract_ready: !!contractBody && b.contract_ready === true,
    },
  };
}

// Why a link cannot be used, in words the new hire can read, or null when it is open.
function closedReason(invite, now = Date.now()) {
  if (!invite) return 'This link is not valid. Ask the office for a new one.';
  if (invite.used_at) return 'This link has already been used. Log in with the email and password you set.';
  if (invite.cancelled_at) return 'This link has been cancelled. Ask the office for a new one.';
  if (new Date(invite.expires_at).getTime() <= now) return 'This link has run out (links last 24 hours). Ask the office for a new one.';
  return null;
}

// Finds the invite a link's code belongs to. { ok: true, invite } or { ok: false, status, error, used }.
async function findOpenInvite(admin, token) {
  if (!TOKEN_RE.test(String(token || ''))) return { ok: false, status: 404, error: closedReason(null) };
  const { data: invite, error } = await admin.from('staff_invites').select('*').eq('token_hash', hashToken(token)).maybeSingle();
  if (error) return { ok: false, status: 500, error: 'Could not check the link. Try again in a minute.' };
  const why = closedReason(invite);
  if (why) return { ok: false, status: invite ? 410 : 404, error: why };
  return { ok: true, invite };
}

module.exports = { newToken, hashToken, expiryFromNow, cleanInviteInput, findOpenInvite };
