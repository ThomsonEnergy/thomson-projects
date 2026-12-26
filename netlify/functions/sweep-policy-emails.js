// Scheduled function (see netlify.toml): every 5 minutes. Emails each staff member the required
// policies they have not signed and have not been emailed yet, from sales@ (item 157 part G).
// The how is _shared/policy-emails.js. Writes policy_emails. Runs on the live site only (Netlify
// does not run scheduled functions on the test site), and cannot be called over HTTP.

const { getAdminClient } = require('./_shared/require-admin');
const { runAgent } = require('./_shared/agent-log');
const { sendPolicyEmails } = require('./_shared/policy-emails');

// Reports to the ops manager (_shared/agent-log.js).
exports.handler = () => runAgent('sweep-policy-emails', async () => {
  const r = await sendPolicyEmails(getAdminClient());
  const details = [
    r.sent.length && `Sent to: ${r.sent.join(', ')}`,
    r.failed.length && `Not sent, will try again: ${r.failed.join('; ')}`,
    r.noEmail.length && `No email on file: ${r.noEmail.join(', ')}`,
    r.left && `${r.left} more on the next run`,
  ].filter(Boolean).join('. ');
  // someone with no email on file is said once, with a send: on its own it would be said every 5 minutes
  if (r.failed.length && !r.sent.length) throw new Error(details);
  return {
    quiet: !r.sent.length,
    summary: `${r.sent.length} policy email${r.sent.length === 1 ? '' : 's'} sent to staff`,
    details,
    response: { statusCode: 200, body: JSON.stringify({ ok: true, sent: r.sent.length, failed: r.failed.length, left: r.left }) },
  };
});
