// The portal's own emails (backlog item 74) and the referral emails (item 74b): plain sends from
// sales@ through Gmail, the same connection every client email uses, but not recorded on a job or
// in the Inbox (they are noise there). Every email here ends with the Privacy line (PRIVACY_URL,
// item 157); the promotional ones also carry an Unsubscribe line and a List-Unsubscribe header
// (Spam Act 2003) and are not sent to a client marked no_marketing_at.
//
//   sendPortalCode(admin, { to, code }) -> { ok } or throws
//   sendPortalWelcome(admin, { to, password, name }) -> { ok } or throws
//   portalLine(admin, email) -> the 'see it in your portal' line for a client email, or ''
//   sendReferralLink(admin, { to, name, link, how, noMarketingAt, marketingToken })
//       -> { ok }, or { ok: true, skipped: 'no_marketing' } when the client said no to offers (or has
//          no marketing_token to unsubscribe with), or throws
//   sendRewardEarned(admin, { to, name, amount, person, invoice, referralToken, noMarketingAt, marketingToken })
//       -> { ok } or throws. A transaction notice, so it always goes; the "know someone else" pitch and
//          its Unsubscribe line only when the client may be sent offers.
//   sendReferredNotice(admin, { to, name, referrer, type }) -> { ok } or throws. The Privacy Act notice to
//       a person a client referred (referrals.js): who gave us their details and how to say no.
// Reads mailboxes and company_settings; writes nothing.

const { gmailRequest, GMAIL_MAILBOX } = require('./google-client');
const { sharedMailbox } = require('./mailboxes');
const { buildMimeMessage } = require('./build-mime-message');
const { plainTextToHtml } = require('./build-email-signature');
const { CODE_MINUTES } = require('./portal-session');
const { saidNoMarketing } = require('./no-marketing');
const { publicBaseUrl, unsubscribeUrl, PRIVACY_URL } = require('./site-url');

async function companyAndMailbox(admin) {
  const [mailbox, { data: company }] = await Promise.all([
    sharedMailbox(admin),
    admin.from('company_settings').select('company_name, phone').eq('id', 1).maybeSingle(),
  ]);
  if (!mailbox) throw new Error('sales@ is not connected.');
  return { mailbox, name: company?.company_name || 'Thomson Energy', phone: company?.phone || '' };
}

// The foot of every email here: the sign off, then (offers only) the Unsubscribe line, then Privacy.
const PRIVACY_LINE = `Privacy: ${PRIVACY_URL}`;
function foot({ name, phone }, marketingToken) {
  return [
    name + (phone ? `, ${phone}` : ''),
    '',
    ...(marketingToken ? [`Unsubscribe: ${unsubscribeUrl(marketingToken)}`] : []),
    PRIVACY_LINE,
  ];
}
// May this client be sent offers? Only with no "no marketing" mark and a token to unsubscribe with.
// An offer may go only to a client with an unsubscribe link who has not said no, on this client
// record or on another one with the same address.
const mayMarket = async (admin, to, noMarketingAt, marketingToken) => !noMarketingAt && !!marketingToken && !(await saidNoMarketing(admin, to));

async function sendPlain(mailbox, mail) {
  await gmailRequest('messages/send', { method: 'POST', body: { raw: buildMimeMessage({ ...mail, bodyHtml: plainTextToHtml(mail.bodyText) }) } }, mailbox);
  return { ok: true };
}

async function sendPortalCode(admin, { to, code }) {
  const { mailbox, name, phone } = await companyAndMailbox(admin);
  const bodyText = [
    `Your ${name} login code is:`,
    '',
    code,
    '',
    `It works for ${CODE_MINUTES} minutes. If you did not ask for it, you can ignore this email.`,
    '',
    ...foot({ name, phone }),
  ].join('\n');
  return sendPlain(mailbox, { fromName: name, fromAddress: GMAIL_MAILBOX, to, subject: `${code} is your ${name} login code`, bodyText });
}

async function sendPortalWelcome(admin, { to, password, name: toName }) {
  const { mailbox, name, phone } = await companyAndMailbox(admin);
  const url = `${publicBaseUrl()}/portal.html`;
  const bodyText = [
    `Hi${toName ? ` ${toName}` : ''},`,
    '',
    `You can now see your quotes, jobs, bookings, photos and invoices with ${name} online.`,
    '',
    `Log in: ${url}`,
    `Email: ${to}`,
    `Temporary password: ${password}`,
    '',
    'It will ask you to choose your own password the first time. If you ever forget it, choose "Email me a code instead" on the login page.',
    '',
    ...foot({ name, phone }),
  ].join('\n');
  return sendPlain(mailbox, { fromName: name, fromAddress: GMAIL_MAILBOX, to, subject: `Your ${name} login`, bodyText });
}

// The line client emails end with when the person can log in to the portal (item 74 PR 2): booking,
// plan and message emails from the app. '' for anyone who cannot (no account is made by it). Never a
// token in the link: the portal asks them to log in.
async function portalLine(admin, email) {
  const S = require('./portal-session');
  try {
    const scope = await S.portalScope(admin, S.normEmail(email), { staffCheck: false });
    if (!scope.canLogIn) return ''; // staff never get client emails from these paths, so no staff lookup here
  } catch (e) { return ''; }
  return `\n\nSee your jobs, bookings, photos and invoices any time in your portal: ${publicBaseUrl()}/portal.html`;
}

// The referral link email (item 74b): sent when a client's lead reward is turned on, and from "Send
// link" on the Clients page. The link only ever sends us a job in their name. It is an offer, so a
// client who unsubscribed is not sent it (the link still shows in their portal).
async function sendReferralLink(admin, { to, name: toName, link, how, noMarketingAt, marketingToken }) {
  if (!(await mayMarket(admin, to, noMarketingAt, marketingToken))) return { ok: true, skipped: 'no_marketing' };
  const { mailbox, name, phone } = await companyAndMailbox(admin);
  const first = String(toName || '').trim().split(/\s+/)[0] || 'there';
  const bodyText = [
    `Hi ${first},`,
    '',
    `Here is your own link for sending jobs to ${name}:`,
    '',
    link,
    '',
    `Use it for your own work, or pass on a friend, a neighbour or a business contact who needs solar, a battery, a switchboard upgrade or a fault fixed. When we win a job you sent us, you get ${how}.`,
    '',
    'Save it to your phone\'s home screen so it is always there, or forward it to your team. It takes under a minute: no login needed.',
    '',
    ...foot({ name, phone }, marketingToken),
  ].join('\n');
  return sendPlain(mailbox, { fromName: name, fromAddress: GMAIL_MAILBOX, to, subject: `Your ${name} referral link`, bodyText, listUnsubscribe: unsubscribeUrl(marketingToken) });
}

// A lead reward is theirs (item 74b part 2): the referred job's deposit is paid. Says what for and where
// the credit went: off an invoice they have now (its number and new balance), or waiting for their next one.
// A transaction notice, so it always goes; the "know someone else" pitch only to a client who may be sent offers.
async function sendRewardEarned(admin, { to, name: toName, amount, person, invoice, referralToken, noMarketingAt, marketingToken }) {
  const { mailbox, name, phone } = await companyAndMailbox(admin);
  const pitch = !!referralToken && await mayMarket(admin, to, noMarketingAt, marketingToken);
  const first = String(toName || '').trim().split(/\s+/)[0] || 'there';
  const dollars = (n) => `$${Number(n || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const base = publicBaseUrl();
  const bodyText = [
    `Hi ${first},`,
    '',
    `Thanks for sending us ${person ? String(person).trim() : 'that job'}. We won it, so you have earned a ${dollars(amount)} credit with ${name}.`,
    '',
    invoice
      ? `It has come off invoice ${invoice.number}, which now has ${dollars(invoice.balance)} to pay: ${base}/invoice.html?token=${invoice.token}`
      : 'It comes off your next invoice with us by itself. There is nothing you need to do.',
    '',
    `You can see your referrals and credits any time in your portal: ${base}/portal.html`,
    ...(pitch ? ['', `Know someone else who needs solar, a battery or an electrician? Your link: ${base}/refer.html?r=${referralToken}`] : []),
    '',
    ...foot({ name, phone }, pitch ? marketingToken : null),
  ].join('\n');
  return sendPlain(mailbox, { fromName: name, fromAddress: GMAIL_MAILBOX, to, subject: `You have earned a ${dollars(amount)} credit with ${name}`, bodyText, listUnsubscribe: pitch ? unsubscribeUrl(marketingToken) : undefined });
}

// The Privacy Act notice to a person a client referred (item 157 part C): who gave us their details,
// that we will be in touch, and how to say no. Not an offer, so no Unsubscribe line: a reply removes them.
const TYPE_WORDS = {
  'Solar': 'solar', 'Battery': 'a battery', 'Switchboard upgrade': 'a switchboard upgrade', 'Fault find': 'an electrical fault',
  'Renovation': 'the electrical work on a renovation', 'Service work': 'electrical service work', 'Other': 'electrical work',
};
async function sendReferredNotice(admin, { to, name: toName, referrer, type }) {
  const { mailbox, name, phone } = await companyAndMailbox(admin);
  // the friend's name was typed by whoever holds the referral link: only a plain name goes in the greeting
  const word = String(toName || '').trim().split(/\s+/)[0] || '';
  const first = /^[\p{L}][\p{L}'’-]{0,29}$/u.test(word) ? word : 'there';
  const referrerFull = String(referrer || '').trim() || 'One of our customers';
  const referrerFirst = referrerFull.split(/\s+/)[0];
  const bodyText = [
    `Hi ${first},`,
    '',
    `${referrerFull} gave us your name and contact details and thought we could help with ${TYPE_WORDS[type] || String(type || 'electrical work').toLowerCase()}. One of our team will be in touch soon.`,
    '',
    'If you would rather we did not contact you, just reply to this email and we will remove your details.',
    '',
    `How we look after your details: ${PRIVACY_URL}`,
    '',
    name + (phone ? `, ${phone}` : ''),
  ].join('\n');
  return sendPlain(mailbox, { fromName: name, fromAddress: GMAIL_MAILBOX, to, subject: `${referrerFirst} asked us to get in touch`, bodyText });
}

module.exports = { sendPortalCode, sendPortalWelcome, portalLine, sendReferralLink, sendRewardEarned, sendReferredNotice };
