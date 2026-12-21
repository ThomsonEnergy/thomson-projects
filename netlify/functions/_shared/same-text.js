// Compares two secrets or signatures without giving away, by how long the answer takes, how much
// of a guess was right. Used by the webhooks (Xero, Airwallex, Formbay). Writes nothing.
const crypto = require('crypto');

function sameText(a, b) {
  const x = Buffer.from(String(a == null ? '' : a));
  const y = Buffer.from(String(b == null ? '' : b));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = { sameText };
