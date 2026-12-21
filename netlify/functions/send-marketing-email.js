// POST /.netlify/functions/send-marketing-email   (any active staff member; backlog item 157 part B)
// The one way to email a client an offer (Spam Act 2003): it only goes to a known client who has not
// said no, and always carries an Unsubscribe link (the public unsubscribe.html, clients.marketing_token)
// in the body and as a List-Unsubscribe header, plus the Privacy link.
//
// Body: { client_id?, to?, subject, bodyText }
//   client_id: the client. Without it, the client whose email matches `to` (any case).
//   to:        one address; defaults to the client's email.
// Answers (HTTP 200):
//   { ok: true, sent: true, threadId, emailId }
//   { ok: true, skipped: 'no_marketing' }  the client, or any client with that email, unsubscribed
//   { ok: true, skipped: 'no_client' }     no client found, so there is no unsubscribe to offer: not sent
// Sends from sales@ in the sender's name with their signature, recorded in the Inbox like any staff
// send (send-recorded-email.js sendAsUser). Reads clients; writes email_threads and emails.

const { requireActiveUser } = require('./_shared/require-active-user');
const { sendAsUser, UUID } = require('./_shared/send-recorded-email');
const { unsubscribeUrl, PRIVACY_URL } = require('./_shared/site-url');
const { saidNoMarketing, likeSafe } = require('./_shared/no-marketing');

const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });
const ONE_EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const COLS = 'id, email, no_marketing_at, marketing_token';

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return json(403, { ok: false, error: 'Not authorized' });
  const { supabaseAdmin: admin, user } = auth;

  try {
    const { client_id: clientId, to: toIn, subject, bodyText } = JSON.parse(event.body || '{}');
    if (!subject || !bodyText) return json(400, { ok: false, error: 'subject and bodyText are required' });
    if (clientId && !UUID.test(clientId)) return json(400, { ok: false, error: 'Which client?' });
    const toGiven = String(toIn || '').trim();
    if (toGiven && !ONE_EMAIL.test(toGiven)) return json(400, { ok: false, error: 'Send an offer to one email address at a time.' });

    let client = null;
    if (clientId) {
      ({ data: client } = await admin.from('clients').select(COLS).eq('id', clientId).maybeSingle());
    } else if (toGiven) {
      ({ data: client } = await admin.from('clients').select(COLS).ilike('email', likeSafe(toGiven)).order('created_at', { ascending: true }).limit(1).maybeSingle());
    }
    if (!client || !client.marketing_token) return json(200, { ok: true, skipped: 'no_client' });
    const to = toGiven || String(client.email || '').trim();
    if (!ONE_EMAIL.test(to)) return json(200, { ok: true, skipped: 'no_client' });

    // the client said no, or another client record with the same address did
    if (client.no_marketing_at) return json(200, { ok: true, skipped: 'no_marketing' });
    if (await saidNoMarketing(admin, to)) return json(200, { ok: true, skipped: 'no_marketing' });

    const link = unsubscribeUrl(client.marketing_token);
    const footed = [
      String(bodyText).replace(/\s+$/, ''),
      '',
      'You are getting this because you are a Thomson Energy customer.',
      `Unsubscribe: ${link}`,
      `Privacy: ${PRIVACY_URL}`,
    ].join('\n');
    const sent = await sendAsUser(admin, { userId: user.id, to, subject: String(subject), bodyText: footed, listUnsubscribe: link });
    return json(200, { ok: true, sent: true, threadId: sent.thread.id, emailId: sent.emailId });
  } catch (err) {
    console.error('send-marketing-email failed:', err.message);
    return json(500, { ok: false, error: /not connected/.test(err.message) ? 'sales@ is not connected, so the email could not go.' : err.message });
  }
};
