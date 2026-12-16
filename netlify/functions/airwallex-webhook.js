// POST /.netlify/functions/airwallex-webhook
// Configured in Airwallex web app > Settings > Developer > Webhooks,
// subscribed to the single event payment_link.paid.
//
// Signature verification confirmed directly from Airwallex's own code
// examples: HMAC-SHA256(secret, x-timestamp + rawBody), hex digest,
// compared against the x-signature header.

const crypto = require('crypto');
const { getAdminClient } = require('./_shared/require-admin');
const { getIntegrationKey } = require('./_shared/get-integration-key');
const { regenerateInvoicePdf } = require('./_shared/regenerate-invoice-pdf');
const { afterInvoicePaid } = require('./_shared/invoice-paid');
const { interestPaidOnline } = require('./_shared/interest-invoice');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : (event.body || '');

  let webhookSecret;
  try {
    webhookSecret = await getIntegrationKey('airwallex_webhook_secret');
  } catch (err) {
    console.error('Airwallex webhook: no secret found in Settings > API Keys. Save one and try again.', err.message);
    return { statusCode: 401, body: '' };
  }

  const timestamp = event.headers['x-timestamp'] || event.headers['X-Timestamp'];
  const signature = event.headers['x-signature'] || event.headers['X-Signature'];

  if (!timestamp || !signature) {
    console.error('Airwallex webhook: missing x-timestamp or x-signature header.');
    return { statusCode: 401, body: '' };
  }

  const expected = crypto.createHmac('sha256', webhookSecret).update(timestamp + rawBody, 'utf8').digest('hex');
  if (signature !== expected) {
    console.error(
      `Airwallex webhook: signature mismatch. Received length ${signature.length}, expected length ${expected.length}. ` +
      `Double-check Settings > API Keys > Airwallex Webhook Secret matches the secret shown when the webhook was created.`
    );
    return { statusCode: 401, body: '' };
  }

  try {
    const payload = JSON.parse(rawBody || '{}');
    // Standard Airwallex webhook envelope: { name, data: { object: {...} } }
    const eventName = payload.name;
    const resource = payload.data?.object;

    if (eventName === 'payment_link.paid' && resource) {
      const supabaseAdmin = getAdminClient();
      const linkId = resource.id;
      const reference = resource.reference; // we set this to our invoice_number at creation

      const query = supabaseAdmin.from('invoices').select('id, paid_at');
      const { data: invoiceRow } = linkId
        ? await query.eq('airwallex_payment_link_id', linkId).maybeSingle()
        : await query.eq('invoice_number', reference).maybeSingle();

      if (invoiceRow && !invoiceRow.paid_at) {
        // What the invoice owed and its interest figures before the payment lands: the link charged
        // what was owing plus the interest to its day (item 68).
        const { data: before } = await supabaseAdmin.from('invoices').select('amount_owing, interest_daily, interest_days, airwallex_link_amount').eq('id', invoiceRow.id).maybeSingle();
        const owing = Number(before?.amount_owing) || 0;
        const paidAmount = Number(resource.amount) || Number(before?.airwallex_link_amount) || owing;
        const cardRef = linkId || `link-${reference}`;
        const paidOn = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
        // The payment is recorded against the invoice (backlog item 1); its card settlement is tied to
        // it when Airwallex pays out. invoice_payment_record marks the invoice paid when nothing is left.
        const { data: recorded, error: payErr } = owing > 0.004
          ? await supabaseAdmin.rpc('invoice_payment_record', { p_invoice: invoiceRow.id, p_amount: Math.min(paidAmount, owing), p_source: 'card', p_paid_on: paidOn, p_card_ref: cardRef })
          : { data: null, error: null };
        if (payErr || !recorded?.just_paid) {
          // the customer has paid: the invoice is marked paid whatever went wrong recording the amount
          if (payErr) console.error(`Airwallex webhook: payment on ${reference} not recorded (${payErr.message}), marking it paid`);
          await supabaseAdmin.from('invoices').update({ paid_at: new Date().toISOString() }).eq('id', invoiceRow.id).is('paid_at', null);
        }
        await afterInvoicePaid(supabaseAdmin, invoiceRow.id, { actorLabel: 'the pay online link', detail: 'Paid by card through the pay online link' });
        // The part above what was owing is the interest: it becomes a paid interest invoice, pushed to
        // Xero when the original is there, with its own share of the card payment. Nothing happens
        // when Charge interest was off.
        const interest = await interestPaidOnline(supabaseAdmin, invoiceRow.id, paidAmount, { owing, daily: before?.interest_daily, days: before?.interest_days });
        if (interest) {
          const { error: intErr } = await supabaseAdmin.rpc('invoice_payment_record', { p_invoice: interest.invoiceId, p_amount: interest.amount, p_source: 'card', p_paid_on: paidOn, p_card_ref: cardRef });
          if (intErr) console.error(`Airwallex webhook: payment on ${interest.invoiceNumber} not recorded: ${intErr.message}`);
          await regenerateInvoicePdf(interest.invoiceId);
        }
      } else if (!invoiceRow) {
        console.error(`Airwallex webhook: payment_link.paid for link ${linkId} (reference ${reference}) didn't match any invoice.`);
      }
    }
  } catch (err) {
    // Log but still return 200 - Airwallex will retry on non-2xx, and a
    // processing bug on our end shouldn't cause repeated redelivery storms.
    console.error('Error processing Airwallex webhook event:', err.message);
  }

  return { statusCode: 200, body: '' };
};
