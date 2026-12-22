// Sends an email through Gmail and records it in TEops (email_threads, emails, email_job_links),
// so it shows in the Inbox and on the job's Emails tab. The one send-and-record path: send-gmail.js
// (a person pressing Send) and the booking emails (schedule-client.js, pick-time.js) all use it.
//
// sendRecordedEmail(admin, opts) with the pieces already resolved:
//   mailbox (mailboxes row), fromName, fromAddress, senderId (profiles id or null), signature
//   ({ text, html }), to (comma separated string), cc, subject, bodyText (may hold
//   [[button: Label | url]] lines), attachments (from send-gmail's loadAttachments, or []),
//   thread (email_threads row to reply in, or null), lastMessage (emails row for In-Reply-To, or
//   null), tagProjectId, tagKind ('client' by default).
// Returns { thread, threadId, emailId, gmailMessageId, subject }. It throws only when Gmail did not take
// the email. Once Gmail has, the person must never see an error, or they send it twice (item 178): the
// saving is tried again, and if the database is still down the answer has saving: true, emailId null and
// maybe no thread. The Gmail sync then files it within about 5 minutes (gmail-sync.js).
//
// linkSentToJob, claimFor, startedByUs, answerOpenThreads: the pieces the sync does that with.
// afterSend(what, run) runs a step that follows a send: a failure is logged, never thrown.
//
// sendAsUser(admin, { userId, to, cc, subject, bodyText, tagProjectId, tagKind }) is the short form
// for a new email from sales@ in a staff member's name with their signature.

const { gmailRequest, gmailUploadSend, GMAIL_MAILBOX } = require('./google-client');
const { sharedMailbox } = require('./mailboxes');
const { buildMimeMessage, buildRfc822 } = require('./build-mime-message');
const { signatureForUser, plainTextToHtml, plainTextWithoutButtons, withoutSignOff } = require('./build-email-signature');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = ['materials_quote', 'client', 'supplier', 'other'];
const splitAddresses = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

async function sendRecordedEmail(admin, opts) {
  const { mailbox, fromName, fromAddress, senderId, signature, to, cc, subject, bodyText, thread: threadIn, lastMessage, tagProjectId, tagKind } = opts;
  const attachments = opts.attachments || [];
  if (!mailbox || !to || !subject || !bodyText) throw new Error('to, subject and bodyText are required');
  // a sign off at the end of the reply goes: the signature adds "Kind regards," and the name
  const body = withoutSignOff(bodyText, fromName);
  const fullBody = `${plainTextWithoutButtons(body)}\n\n${signature.text}`;
  const fullHtml = `${plainTextToHtml(body)}${signature.html}`;
  let thread = threadIn || null;
  const projectId = tagProjectId && UUID.test(tagProjectId) ? tagProjectId : null;
  const kind = KINDS.includes(tagKind) ? tagKind : 'client';
  const finalSubject = thread && !/^re:/i.test(subject) ? `Re: ${subject}` : subject;
  const mail = {
    fromName, fromAddress, to, cc, subject: finalSubject, bodyText: fullBody, bodyHtml: fullHtml,
    inReplyTo: lastMessage?.message_id_header || undefined,
    references: lastMessage?.message_id_header || undefined,
    sentRef: { projectId, kind, senderId },
  };

  let sent;
  if (attachments.length) {
    // the upload endpoint takes big messages; the ordinary one does not
    sent = await gmailUploadSend(buildRfc822({ ...mail, attachments }), thread ? thread.gmail_thread_id : undefined, mailbox);
  } else {
    const sendBody = { raw: buildMimeMessage(mail) };
    if (thread) sendBody.threadId = thread.gmail_thread_id;
    sent = await gmailRequest('messages/send', { method: 'POST', body: sendBody }, mailbox);
  }

  // From here the email has gone: nothing below may throw.
  // Keep the Message-ID Gmail gave this email, so the next reply in the thread can point at it
  // (In-Reply-To / References) and stays threaded for the client. Best effort.
  const meta = await afterSend('read the Message-ID', () => gmailRequest(`messages/${sent.id}?format=metadata&metadataHeaders=Message-ID`, {}, mailbox));
  const sentMessageId = ((meta && meta.payload && meta.payload.headers) || []).find((h) => /^message-id$/i.test(h.name))?.value || null;

  const at = new Date().toISOString();
  let emailId = null;
  // The email's own row goes last: the Gmail sync leaves an email alone once it has a row, so a row must
  // mean the job and the sender are saved too.
  const saved = await saveSteps([
    async (signal) => { if (!thread) thread = await threadForSent(admin, { mailbox, gmailThreadId: sent.threadId, subject: finalSubject, at, signal }); },
    (signal) => linkSentToJob(admin, { threadId: thread.id, projectId, kind, senderId, signal }),
    async (signal) => must(await admin.from('email_threads').update({
      last_message_at: at, last_direction: 'outbound', is_read: true, ...(threadIn ? {} : startedByUs(at)), ...claimFor(thread, senderId, at),
    }).eq('id', thread.id).abortSignal(signal)),
    async (signal) => {
      const row = must(await admin.from('emails').upsert({
        thread_id: thread.id,
        gmail_message_id: sent.id,
        message_id_header: sentMessageId,
        direction: 'outbound',
        from_address: `${fromName} <${fromAddress}>`,
        to_addresses: splitAddresses(to),
        cc_addresses: splitAddresses(cc),
        subject: finalSubject,
        body_text: fullBody,
        body_html: fullHtml,
        // our own sent mail keeps where each file lives in storage, so it can be opened later
        attachments: attachments.map((a) => ({ part_id: null, name: a.filename, mime: a.mime, size: a.content.length, cid: null, inline: false, storage: a.storage })),
        sent_at: at,
        created_by: senderId || null,
      }, { onConflict: 'thread_id,gmail_message_id' }).select('id').abortSignal(signal).single());
      emailId = row.id;
    },
  ]);
  const out = { thread, threadId: thread ? thread.id : null, emailId, gmailMessageId: sent.id, subject: finalSubject };
  if (!saved) return { ...out, saving: true };

  // an email to a person answers their other open Priority conversations too (item 80)
  await afterSend('mark other conversations answered', () => answerOpenThreads(admin, { mailbox, threadId: thread.id, recipients: [...splitAddresses(to), ...splitAddresses(cc)], senderId, emailId, at }));
  return out;
}

const SAVE_FAILS = 3;     // give up at the third failure, whichever step it was
const SAVE_MS = 5000;     // how long one step may take before it counts as a failure
const SAVE_PAUSE_MS = 500;
const SAVE_TOTAL_MS = 11000; // and for all of them together, so the person gets an answer
const AFTER_MS = 5000;
const must = ({ data, error }) => { if (error) throw error; return data; };

// Runs the steps in order, trying a failed one again. Each is safe to repeat, because one that timed out
// may have been saved after all. True when every step is done.
async function saveSteps(steps) {
  let fails = 0;
  const until = Date.now() + SAVE_TOTAL_MS;
  for (const step of steps) {
    for (;;) {
      try { await step(AbortSignal.timeout(Math.max(1, Math.min(SAVE_MS, until - Date.now())))); break; } catch (err) {
        fails += 1;
        console.error(`send-recorded-email: sent, but not saved yet (failure ${fails})`, String(err.message || err).slice(0, 200));
        if (fails >= SAVE_FAILS || Date.now() + SAVE_PAUSE_MS >= until) return false;
        await new Promise((resolve) => setTimeout(resolve, SAVE_PAUSE_MS));
      }
    }
  }
  return true;
}

// Returns what run() gives, or null when it fails or takes too long.
async function afterSend(what, run) {
  let timer;
  const late = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('took too long')), AFTER_MS); });
  try { return await Promise.race([run(), late]); } catch (err) {
    console.error(`after an email was sent, could not ${what}:`, err.message);
    return null;
  } finally { clearTimeout(timer); }
}

// The conversation a new email started. The Gmail sync, or a try that timed out, may have made it already.
async function threadForSent(admin, { mailbox, gmailThreadId, subject, at, signal }) {
  const { data, error } = await admin.from('email_threads')
    .insert({ gmail_thread_id: gmailThreadId, subject, mailbox_id: mailbox.id, ...startedByUs(at) })
    .select('*').abortSignal(signal).single();
  if (!error) return data;
  if (error.code !== '23505') throw error;
  return must(await admin.from('email_threads').select('*').eq('mailbox_id', mailbox.id).eq('gmail_thread_id', gmailThreadId).abortSignal(signal).single());
}

// Puts a sent email's conversation on its job: when it is sent, and by the Gmail sync for one that could
// not be saved then. signal is optional.
async function linkSentToJob(admin, { threadId, projectId, kind, senderId, signal }) {
  if (!projectId) return;
  // already tagged to that job? leave the existing tag as it is
  const query = admin.from('email_job_links').upsert(
    { thread_id: threadId, project_id: projectId, kind: KINDS.includes(kind) ? kind : 'client', created_by: senderId || null },
    { onConflict: 'thread_id,project_id', ignoreDuplicates: true }
  );
  const { error } = await (signal ? query.abortSignal(signal) : query);
  if (error && error.code !== '23503') throw error; // 23503: the job has since been deleted
}

// sending claims an unclaimed conversation for the sender, so the team sees who has it
const claimFor = (thread, senderId, at) => (!thread.assigned_to && senderId ? { assigned_to: senderId, assigned_by: senderId, assigned_at: at } : {});
// a conversation we started needs no sorting by the email agent
const startedByUs = (at) => ({ is_read: true, section: 'other', section_by: 'person', triaged_at: at });

// Any email to a person answers their open Priority conversations in this inbox, even a new
// email (a booking, a quote) rather than a reply in their own thread. Those conversations get
// answered_at, answered_by and the email that did it, leave Priority ("You emailed them ...,
// waiting on them") and are claimed by the sender when nobody was on them. The Gmail sync
// clears the mark when the person writes back (gmail-sync.js).
const addrOnly = (raw) => { const m = String(raw || '').match(/<([^>]+)>/); return (m ? m[1] : String(raw || '')).trim().toLowerCase(); };
async function answerOpenThreads(admin, { mailbox, threadId, recipients, senderId, emailId, at }) {
  const addrs = [...new Set(recipients.map(addrOnly).filter(Boolean))];
  if (!addrs.length) return;
  const { data: open } = await admin.from('email_threads').select('id, assigned_to')
    .eq('mailbox_id', mailbox.id).eq('section', 'priority').eq('last_direction', 'inbound').eq('is_done', false).is('answered_at', null)
    .neq('id', threadId).limit(300);
  if (!open || !open.length) return;
  const { data: mails } = await admin.from('emails').select('thread_id, from_address')
    .in('thread_id', open.map((t) => t.id)).eq('direction', 'inbound').order('sent_at', { ascending: false }).limit(3000);
  const from = {};
  for (const e of (mails || [])) if (!from[e.thread_id]) from[e.thread_id] = addrOnly(e.from_address);
  const hit = open.filter((t) => addrs.includes(from[t.id]));
  if (!hit.length) return;
  const mark = { answered_at: at, answered_by: senderId || null, answered_email_id: emailId };
  const unclaimed = hit.filter((t) => !t.assigned_to && senderId).map((t) => t.id);
  const claimed = hit.filter((t) => !unclaimed.includes(t.id)).map((t) => t.id);
  if (unclaimed.length) await admin.from('email_threads').update({ ...mark, assigned_to: senderId, assigned_by: senderId, assigned_at: at }).in('id', unclaimed);
  if (claimed.length) await admin.from('email_threads').update(mark).in('id', claimed);
}

// A new email from sales@ in a staff member's name (their signature), recorded on the job.
async function sendAsUser(admin, { userId, to, cc, subject, bodyText, tagProjectId, tagKind }) {
  const [{ data: profile }, mailbox, signature] = await Promise.all([
    admin.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
    sharedMailbox(admin),
    signatureForUser(admin, { id: userId }),
  ]);
  if (!mailbox) throw new Error('sales@ is not connected.');
  return sendRecordedEmail(admin, {
    mailbox, fromName: profile?.full_name || 'Thomson Energy Sales', fromAddress: GMAIL_MAILBOX, senderId: userId, signature,
    to, cc, subject, bodyText, attachments: [], thread: null, lastMessage: null, tagProjectId, tagKind: tagKind || 'client',
  });
}

module.exports = { sendRecordedEmail, sendAsUser, afterSend, linkSentToJob, claimFor, startedByUs, answerOpenThreads, KINDS, UUID };
