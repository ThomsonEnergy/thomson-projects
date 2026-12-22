// Runs Postie's cases (cases.json) through the real code (_shared/email-agent.js) and prints pass
// or fail per case: filing (chooseLabels), and follow ups to an email nobody answered (writeDraft).
//
//   ANTHROPIC_API_KEY=... node agents/evals/postie/run.js
//
// The key is the one in the api_keys table (Settings > Integrations); copy it into the
// environment for the run, never into the repo. Also checks the code's own evidence
// check (evidenceFound) with no API call, so that part runs anywhere.
const path = require('path');
const { chooseLabels, evidenceFound, mentionsLabel, labelRuleFor, draftTarget, draftTranscript, writeDraft } = require(path.join(__dirname, '..', '..', '..', 'netlify', 'functions', '_shared', 'email-agent.js'));
const { withoutSignOff } = require(path.join(__dirname, '..', '..', '..', 'netlify', 'functions', '_shared', 'build-email-signature.js'));

const { checkChase } = require('./check-chase.js');

const cases = require('./cases.json');
let failed = 0, ran = 0;
const say = (ok, id, detail) => { ran++; if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${id}${detail ? `  ${detail}` : ''}`); };

// 1. Code-only checks: the evidence rule and the pre-filter.
say(evidenceFound('GC Wind Services', 'Subject: ... ats GC Wind Services Pty Ltd ...'), 'evidence: exact words found');
say(!evidenceFound('GC Wind Services', 'Subject: Case Conference Summary - Mr Someone'), 'evidence: words not in the email are refused');
say(!evidenceFound('ats', 'Subject: ats GC Wind'), 'evidence: a three-letter word alone is not evidence');
say(mentionsLabel(cases.labels, 'Subject: GCW dispute, next steps'), 'pre-filter: every word of a label name in the thread');
say(!mentionsLabel(cases.labels, 'Subject: solar quote for 12 Smith St, panel clean photo'), 'pre-filter: one common word from a label name is not enough');

// Drafts and typed replies: a sign off at the end is dropped on sending, the signature adds it.
say(withoutSignOff('Hi Bob,\n\nYes, Tuesday works.\n\nKind regards,', 'Jasper Thomson') === 'Hi Bob,\n\nYes, Tuesday works.', 'sign off: "Kind regards," on its own is dropped');
say(withoutSignOff('Yes, Tuesday works.\n\nKind regards,\nJasper\n', 'Jasper Thomson') === 'Yes, Tuesday works.', 'sign off: with the first name under it is dropped');
say(withoutSignOff('Yes, Tuesday works.\nCheers\nJasper Thomson', 'Jasper Thomson') === 'Yes, Tuesday works.', 'sign off: "Cheers" with the full name is dropped');
say(withoutSignOff('Thanks for your patience.', 'Jasper Thomson') === 'Thanks for your patience.', 'sign off: a real last line stays');
say(withoutSignOff('Kind regards,', 'Jasper Thomson') === 'Kind regards,', 'sign off: a body that is only a sign off is left alone');
say(withoutSignOff('Hi Bob,\n\nYes.\n\nKind regards,\nJasper\n\n[[button: Pick a time | https://x.y/z]]', 'Jasper Thomson') === 'Hi Bob,\n\nYes.\n\n[[button: Pick a time | https://x.y/z]]', 'sign off: dropped and a button line after it kept');
say(withoutSignOff('Hi Bob,\n\nThanks', 'Jasper Thomson') === 'Hi Bob,\n\nThanks', 'sign off: a one word answer "Thanks" stays');
say(withoutSignOff('All sorted.\n\nThanks\nJasper', 'Jasper Thomson') === 'All sorted.', 'sign off: "Thanks" with the name under it is dropped');
say(withoutSignOff('All sorted.\n\nKind regards, Jasper', 'Jasper Thomson') === 'All sorted.', 'sign off: name on the same line is dropped');
say(withoutSignOff('All sorted.\r\n\r\n*Kind regards,*\r\nJasper Thomson\r\nThomson Energy', 'Jasper Thomson') === 'All sorted.', 'sign off: bold, with the name and company under it, is dropped');

// Label rules a person taught (item 81): by address first, then domain; null label means no label.
const RULES = [{ sender: 'eden@oceanbluepr.com.au', label_id: 'L1' }, { sender: 'simpro.com', label_id: null }];
say(labelRuleFor(RULES, 'Eden <Eden@OceanBluePR.com.au>')?.label_id === 'L1', 'label rule: the address matches, any case');
say(labelRuleFor(RULES, 'Support <help@simpro.com>')?.label_id === null, 'label rule: the domain matches with no label');
say(labelRuleFor(RULES, 'Someone <a@b.com>') === null, 'label rule: no rule, Postie decides');

// Who a draft goes to (item 177): we wrote last, the people our own email went to; they did, them.
const OWN = 'sales@thomsonenergy.com.au';
for (const c of cases.chases) {
  const t = draftTarget(c.messages, { ownAddress: OWN });
  say(t && t.chase && t.to === c.expect.to && t.cc === c.expect.cc, `chase goes to our own last email's To and Cc: ${c.id}`);
}
const JAMES = cases.chases.find((c) => c.id === 'chase-after-a-conversation').messages;
const reply = draftTarget(JAMES.slice(0, 1), { ownAddress: OWN });
say(reply && !reply.chase && reply.to === 'james@example.com', 'draft: they wrote last, so a reply to them');
const elsewhere = draftTarget(JAMES.slice(0, 1), { answered: { subject: 'Booking' }, ownAddress: OWN });
say(elsewhere && elsewhere.chase && elsewhere.to === 'james@example.com', 'draft: we answered in another email, so a chase to them');
say(draftTarget([{ ...JAMES[1], to_addresses: [OWN] }], { ownAddress: OWN }) === null, 'draft: an email only to ourselves has nobody to chase');
// a forward to a workmate or supplier: still to the client, and the model never sees it
const fwd = (to, at = '2026-12-03T01:00:00Z') => ({ direction: 'outbound', from_address: OWN, sent_at: at, subject: 'Fwd: Granny flat electrical', body_text: 'PRIVATE slow payer, get the deposit first', to_addresses: [to], cc_addresses: [] });
for (const [who, to] of [['a workmate', 'guy@thomsonenergy.com.au'], ['a supplier', 'rep@supplier.example.com']]) {
  const after = draftTarget([...JAMES, fwd(to)], { ownAddress: OWN });
  say(after.chase && after.to === 'james@example.com' && !/PRIVATE/.test(draftTranscript(after.emails)), `chase: forwarded to ${who} since, to the client without the forward`);
  const only = draftTarget([JAMES[0], fwd(to)], { ownAddress: OWN });
  say(!only.chase && only.to === 'james@example.com' && !/PRIVATE/.test(draftTranscript(only.emails)), `draft: only ever forwarded to ${who}, so an answer to the client`);
}
const price = { direction: 'inbound', from_address: 'rep@supplier.example.com', to_addresses: [OWN], cc_addresses: [], sent_at: '2026-12-01T05:00:00Z', body_text: 'PRIVATE cost is $60' };
say(!/PRIVATE/.test(draftTranscript(draftTarget([JAMES[0], price, JAMES[1]], { ownAddress: OWN }).emails)), "chase: a supplier's price in the same conversation is not shown to the model");
say(draftTarget([JAMES[0], price, JAMES[1], fwd('rep@supplier.example.com')], { ownAddress: OWN }).to === 'james@example.com', 'chase: forwarded to a supplier who has written, still to the client');
const kate = { ...JAMES[1], sent_at: '2026-12-05T01:00:00Z', to_addresses: ['kate@example.com'] };
say(draftTarget([...JAMES, kate], { ownAddress: OWN }).to === 'kate@example.com', 'chase: our last email went to someone new, so to them');
const again = { ...JAMES[0], sent_at: '2026-12-06T01:00:00Z' };
say(!/PRIVATE/.test(draftTranscript(draftTarget([...JAMES, fwd('guy@thomsonenergy.com.au'), again], { answered: { subject: 'Booking' }, ownAddress: OWN }).emails)), 'chase: answered in another email, a private forward here is not shown to the model');

// 2. The model, over the cases.
(async () => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.log(`skip  ${cases.cases.length + cases.chases.length} model cases: set ANTHROPIC_API_KEY to run them`);
    process.exit(failed ? 1 : 0);
  }
  const codeRan = ran, codeFailed = failed;
  const items = cases.cases.map((c) => ({
    id: c.id,
    text: `Subject: ${c.input.subject}\nFROM ${c.input.from} (2026-10-20):\n${c.input.body_gist}`,
    conversation: !!c.input.conversation,
  }));
  const usage = { input_tokens: 0, output_tokens: 0 };
  const picks = await chooseLabels(apiKey, { who: 'the shared sales@thomsonenergy.com.au inbox', labels: cases.labels, items }, usage);
  for (const c of cases.cases) {
    const p = picks[c.id] || { label: '', sure: false, verified: false, new_label: '' };
    const applied = p.label && p.sure && p.verified ? [p.label] : [];
    const want = c.expect.labels || [];
    const newOk = c.expect.new_label_prefix !== undefined
      ? (p.new_label || '').toLowerCase().startsWith(c.expect.new_label_prefix.toLowerCase()) && p.sure && p.verified
      : (c.expect.new_label === undefined || (p.new_label || '') === c.expect.new_label);
    const ok = JSON.stringify(applied) === JSON.stringify(want) && newOk;
    say(ok, c.id, `applied ${JSON.stringify(applied)} (model said "${p.label}", sure ${p.sure}, evidence "${p.evidence}" ${p.verified ? 'found' : 'not found'}${p.new_label ? `, new label "${p.new_label}"` : ''}), wanted ${JSON.stringify(want)}`);
  }
  await Promise.all(cases.chases.map(async (c) => {
    const transcript = draftTranscript(draftTarget(c.messages, { ownAddress: OWN }).emails);
    const body = await writeDraft(apiKey, { writer: 'the Thomson Energy office team (sales@)', subject: c.subject, transcript, chase: true, onRequest: true }, usage);
    const wrong = checkChase(body || '', { transcript, ...c.expect });
    say(!wrong.length, c.id, `${wrong.join('; ')}\n${body}\n`);
  }));
  console.log(`${codeRan} code checks, ${codeFailed} failed; ${cases.cases.length + cases.chases.length} model cases, ${failed - codeFailed} failed, ${usage.input_tokens + usage.output_tokens} tokens`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('run failed:', e.message); process.exit(2); });
