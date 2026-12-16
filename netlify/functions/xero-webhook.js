// POST /.netlify/functions/xero-webhook
// Configured in the Xero Developer Portal against this URL, subscribed to
// the "Invoices" topic. No auth header from Xero - instead every request
// is signed with the Webhook Key (Settings > API Keys), verified below.
//
// Xero requires a 200 response within 5 seconds, including for the
// one-time "intent to receive" validation it sends when you first save
// the webhook - that validation is just an empty payload with a valid
// signature, handled the same way as a real event below.

const crypto = require('crypto');
const { getAdminClient } = require('./_shared/require-admin');
const { getIntegrationKey } = require('./_shared/get-integration-key');
const { xeroRequest } = require('./_shared/xero-client');
const { afterInvoicePaid } = require('./_shared/invoice-paid');
const { moneyText } = require('./_shared/invoice-events');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : (event.body || '');

  let webhookKey;
  try {
    webhookKey = await getIntegrationKey('xero_webhook_key');
  } catch (err) {
    console.error('No Xero webhook key configured:', err.message);
    return { statusCode: 401, body: '' };
  }

  const signature = event.headers['x-xero-signature'] || event.headers['X-Xero-Signature'];
  const expected = crypto.createHmac('sha256', webhookKey).update(rawBody, 'utf8').digest('base64');
  if (signature !== expected) {
    // Wrong signature - could be a forged request, or the validation
    // handshake before the key was saved correctly. Either way, don't
    // process it, but still respond quickly.
    return { statusCode: 401, body: '' };
  }

  // Acknowledge immediately conceptually - everything below is fast
  // (one Xero lookup + one Supabase update per event), well inside the
  // 5 second budget, so it's safe to finish processing before returning.
  try {
    const payload = JSON.parse(rawBody || '{}');
    const events = payload.events || [];
    const supabaseAdmin = getAdminClient();

    for (const evt of events) {
      if (evt.eventCategory !== 'INVOICE') continue;

      const { data: invoiceRow } = await supabaseAdmin
        .from('invoices')
        .select('id, paid_at')
        .eq('xero_invoice_id', evt.resourceId)
        .maybeSingle();
      if (!invoiceRow) continue; // not one of ours, or not pushed to Xero (yet)

      const invoiceDetail = await xeroRequest('accounting', `Invoices/${evt.resourceId}`);
      const xeroInvoice = invoiceDetail.Invoices?.[0];
      if (!xeroInvoice) continue;

      // Paid = Xero says PAID and money was actually received (AmountPaid > 0).
      // A credit note fully allocated against an invoice zeroes AmountDue and
      // can leave it PAID with nothing received, which must not be recorded
      // here as paid_at (bug review M12).
      const isPaid = xeroInvoice.Status === 'PAID' && Number(xeroInvoice.AmountPaid || 0) > 0;
      const justPaid = isPaid && !invoiceRow.paid_at;

      await supabaseAdmin.from('invoices').update({ xero_invoice_status: xeroInvoice.Status }).eq('id', invoiceRow.id);

      if (justPaid) {
        // Paid in Xero by hand: what was still owing here is recorded as paid there (backlog item 1,
        // nothing to post back), which marks the invoice paid. An invoice with nothing left owing
        // (credits took the rest) is just marked paid.
        const { data: owing } = await supabaseAdmin.rpc('invoice_amount_owing', { p_invoice_id: invoiceRow.id });
        const { data: recorded, error: payErr } = Number(owing) > 0.004
          ? await supabaseAdmin.rpc('invoice_payment_record', { p_invoice: invoiceRow.id, p_amount: Number(owing), p_source: 'xero', p_paid_on: new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }), p_xero_payment_id: 'by hand' })
          : { data: null, error: null };
        if (payErr || !recorded?.just_paid) {
          if (payErr) console.error('Xero webhook: payment not recorded, marking the invoice paid:', payErr.message);
          await supabaseAdmin.from('invoices').update({ paid_at: new Date().toISOString() }).eq('id', invoiceRow.id).is('paid_at', null);
        }
        // the history line, the PDF with its PAID stamp (short wait: Xero wants its answer within
        // 5 seconds) and the job moved on: a deposit paid takes it off Quote Approved
        await afterInvoicePaid(supabaseAdmin, invoiceRow.id, { actorLabel: 'Xero', detail: `Paid in Xero (${moneyText(xeroInvoice.AmountPaid)} received)`, pdfWaitMs: 1200 });
      }
    }
  } catch (err) {
    // Log but still return 200 - Xero will retry on non-2xx, and a
    // processing bug on our end shouldn't cause repeated redelivery storms.
    console.error('Error processing Xero webhook event:', err.message);
  }

  return { statusCode: 200, body: '' };
};
