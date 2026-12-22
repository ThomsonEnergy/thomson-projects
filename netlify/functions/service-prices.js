// GET /.netlify/functions/service-prices?token=...
// The price list page (service-prices.html): the disconnect and reconnect price list (item 109) or the
// subcontract install rate card (item 165), whichever the token in the link belongs to. Public by
// design: no login, that token (company_settings.service_prices_token, install_card_token) is the
// check, and all it does is read that list's shown items and words. Writes nothing.

const { getAdminClient } = require('./_shared/require-admin');
const { priceListByToken } = require('./_shared/service-jobs');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method not allowed' };
  try {
    const list = await priceListByToken(getAdminClient(), (event.queryStringParameters || {}).token);
    if (!list) return { statusCode: 404, body: JSON.stringify({ ok: false, error: 'This link is not valid.' }) };
    return { statusCode: 200, headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify({ ok: true, ...list }) };
  } catch (err) {
    console.error('service-prices error:', err.message);
    return { statusCode: 500, body: JSON.stringify({ ok: false, error: 'Something went wrong. Please call us.' }) };
  }
};
