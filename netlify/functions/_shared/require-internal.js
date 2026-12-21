// Server-to-server calls between this site's own functions (a sync starting a background
// worker, the PDF warmer, the chat sweep, the invoice PDF refresh after a payment) carry the
// header x-internal-secret.
//
// The secret is INTERNAL_FUNCTION_SECRET when that is set on the site (docs/ENV_VARS.md). When it
// is not, both ends work the same value out from the server's own database key, which only the
// functions hold, so the check is never off and nothing has to be set by hand.
//
//   requireInternal(event)   true only when the request carries the secret.
//   internalHeaders()        the header a caller adds to its fetch() to a background function.

const crypto = require('crypto');
const { sameText } = require('./same-text');

function internalSecret() {
  const set = process.env.INTERNAL_FUNCTION_SECRET || '';
  if (set) return set;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return key ? crypto.createHmac('sha256', key).update('teops-internal-function-secret').digest('hex') : '';
}

function requireInternal(event) {
  const secret = internalSecret();
  if (!secret) {
    console.error('requireInternal: no INTERNAL_FUNCTION_SECRET and no database key to work one out from, call refused');
    return false;
  }
  const headers = (event && event.headers) || {};
  return sameText(headers['x-internal-secret'] || headers['X-Internal-Secret'] || '', secret);
}

function internalHeaders() {
  return { 'x-internal-secret': internalSecret() };
}

module.exports = { requireInternal, internalHeaders };
