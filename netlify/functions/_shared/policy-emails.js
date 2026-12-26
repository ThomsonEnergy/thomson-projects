// Emails each staff member the required policies they have not signed yet (item 157 part G), so a
// policy reaches people who are not opening TEops: a surveillance notice's 14 days run from the day
// each person gets it. One email a person, from sales@, with the full text of every policy waiting
// on them and a button to sign in TEops. Nobody presses anything: loading or publishing a required
// policy in Settings > Onboarding, or making a new login, is what puts someone on the list.
//
// sendPolicyEmails(admin, { send, budgetMs }) -> { sent, failed, noEmail, left }
//   Called by sweep-policy-emails.js every 5 minutes. send and budgetMs are for tests.
//
// Reads profiles, onboarding_documents, onboarding_document_signatures and the logins' emails.
// Writes policy_emails (who was sent which version, to what address, and when: the record of the
// day the notice was given) and, through send-recorded-email.js, the email's own rows.
// A required policy here is the same thing the login screen will not let anyone put off
// (policy-update.html): required, not the contract, not a consent form.

const { allAuthUsers } = require('./auth-users');
const { sharedMailbox } = require('./mailboxes');
const { GMAIL_MAILBOX } = require('./google-client');
const { signatureForAgent } = require('./build-email-signature');
const { sendRecordedEmail } = require('./send-recorded-email');
const { publicBaseUrl } = require('./site-url');

const FROM_NAME = 'Thomson Energy';
// A scheduled function gets 30 seconds. Stop starting new emails well before that: the rest go on
// the next run, and no email is ever cut off half way.
const BUDGET_MS = 18000;
const must = ({ data, error }) => { if (error) throw error; return data || []; };

function policyEmail({ fullName, docs, link }) {
  const first = String(fullName || '').trim().split(/\s+/)[0];
  const one = docs.length === 1;
  const subject = one ? `Please read and sign: ${docs[0].title}` : `Please read and sign: ${docs.length} Thomson Energy policies`;
  const bodyText = [
    first ? `Hi ${first},` : 'Hi,',
    '',
    `${one ? 'There is a policy' : `There are ${docs.length} policies`} for you to read and sign in TEops. The full text is in this email, so you have it today.`,
    '',
    `TEops will ask you to sign ${one ? 'it' : 'them'} the next time you open it. Signing shows you have received and read ${one ? 'it' : 'them'}.`,
    '',
    `[[button: Read and sign in TEops | ${link}]]`,
    '',
    'Any questions, reply to this email.',
    ...docs.flatMap((d) => ['', '----------------------------------------', '', String(d.body || '').trim() || d.title]),
  ].join('\n');
  return { subject, bodyText };
}

// Who is waiting on what: active staff x required policies, less what they have signed in its
// current version, less what they have already been emailed in that version.
async function waitingByPerson(admin) {
  const docs = must(await admin.from('onboarding_documents').select('id, title, body, version, sort_order')
    .eq('is_contract', false).eq('is_required', true).is('consent_type', null).order('sort_order'));
  if (!docs.length) return [];
  const ids = docs.map((d) => d.id);
  const [people, signed, emailed] = await Promise.all([
    admin.from('profiles').select('id, full_name').eq('active', true).then(must),
    admin.from('onboarding_document_signatures').select('profile_id, document_id, document_version').in('document_id', ids).limit(10000).then(must),
    admin.from('policy_emails').select('profile_id, document_id, document_version').in('document_id', ids).limit(10000).then(must),
  ]);
  const done = new Set();
  const key = (profileId, d) => `${profileId}|${d.id}`;
  const current = (rows) => rows.forEach((r) => {
    const d = docs.find((x) => x.id === r.document_id);
    if (d && (r.document_version || 1) >= (d.version || 1)) done.add(key(r.profile_id, d));
  });
  current(signed);
  current(emailed);
  return people
    .map((p) => ({ profile: p, docs: docs.filter((d) => !done.has(key(p.id, d))) }))
    .filter((w) => w.docs.length);
}

async function realSend(admin, { to, subject, bodyText }) {
  const [mailbox, signature] = await Promise.all([
    sharedMailbox(admin),
    signatureForAgent(admin, { name: 'Thomson Energy Australia Pty Ltd', jobTitle: '', email: GMAIL_MAILBOX, credentials: 'Sent to you by TEops' }),
  ]);
  if (!mailbox) throw new Error('sales@ is not connected.');
  return sendRecordedEmail(admin, {
    mailbox, fromName: FROM_NAME, fromAddress: GMAIL_MAILBOX, senderId: null, signature,
    to, subject, bodyText, attachments: [], thread: null, lastMessage: null, tagProjectId: null, tagKind: 'other',
  });
}

async function sendPolicyEmails(admin, { send = realSend, budgetMs = BUDGET_MS } = {}) {
  const started = Date.now();
  const out = { sent: [], failed: [], noEmail: [], left: 0 };
  const waiting = await waitingByPerson(admin);
  if (!waiting.length) return out;

  const emails = new Map((await allAuthUsers(admin)).map((u) => [u.id, (u.email || '').trim()]));
  const link = `${publicBaseUrl()}/policy-update.html`;
  for (const [i, w] of waiting.entries()) {
    if (Date.now() - started > budgetMs) { out.left = waiting.length - i; break; }
    const to = emails.get(w.profile.id);
    const name = w.profile.full_name || 'a staff member';
    if (!to) { out.noEmail.push(name); continue; }

    // The record goes in first: its unique rule means two runs can never both email one person.
    // If Gmail then refuses the email the record comes out again, so the next run tries again.
    const rows = w.docs.map((d) => ({ document_id: d.id, document_version: d.version || 1, profile_id: w.profile.id, sent_to: to }));
    const claim = await admin.from('policy_emails').insert(rows).select('id');
    if (claim.error) {
      if (claim.error.code !== '23505') out.failed.push(`${name}: ${claim.error.message}`);
      continue;
    }
    try {
      await send(admin, { to, ...policyEmail({ fullName: w.profile.full_name, docs: w.docs, link }) });
      out.sent.push(`${name} (${w.docs.length})`);
    } catch (err) {
      await admin.from('policy_emails').delete().in('id', claim.data.map((r) => r.id));
      out.failed.push(`${name}: ${err.message || err}`);
    }
  }
  return out;
}

module.exports = { sendPolicyEmails };
