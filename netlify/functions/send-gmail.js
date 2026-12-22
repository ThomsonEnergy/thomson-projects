// POST /.netlify/functions/send-gmail
// Body: { to, cc, subject, bodyText, replyToThreadId?, attachments?, tagProjectId?, tagKind?, mailboxId?, draftId?,
//         invoiceEvent? }
//   invoiceEvent: { invoiceId, kind: 'emailed' | 'reminder' } records the send in the invoice's history
//                 (invoice_events, item 61) once Gmail has taken it, so the Invoices page shows it as sent
//   mailboxId: send a new email from your own inbox (My inbox) instead of sales@
//   draftId:   the draft this came from: marked sent, and removed from Gmail's drafts
//   attachments: [{ bucket: 'email-attachments' | 'project-documents' | 'site-photos' (job photos only), path, name }]
//                (files are uploaded to storage by the browser first - never sent through
//                 here - and attached from there; up to 10 files, 20 MB in total)
//   tagProjectId: also tag the conversation to that job (kind: materials_quote | client | supplier | other)
// Any active staff member. Sends as sales@thomsonenergy.com.au (or, for a reply in
// your own My inbox or with your own mailboxId, as your own address), with the
// sending user's own name in the From display name and their saved
// signature appended to the body - so the client sees a real person's
// name even though the address is always sales@, matching what Jasper
// asked for. Sends via the Gmail API (not SMTP) specifically so the sent
// message shows up correctly threaded in the real Gmail Sent folder too,
// not just in this app.

const { requireActiveUser } = require('./_shared/require-active-user');
const { refusedAnswer } = require('./_shared/check-caller');
const { PRICING_ROLES } = require('./_shared/require-pricing-role');
const { FINANCE_ROLES } = require('./_shared/require-finance-role');
const { GMAIL_MAILBOX } = require('./_shared/google-client');
const { sharedMailbox, mailboxById, canUseMailbox, deleteGmailDraft } = require('./_shared/mailboxes');
const { signatureForUser } = require('./_shared/build-email-signature');
const { sendRecordedEmail, afterSend } = require('./_shared/send-recorded-email');
const { logInvoiceEvent } = require('./_shared/invoice-events');
const { startPushWhenEmailed } = require('./_shared/push-invoice-to-xero');

const ALLOWED_BUCKETS = ['email-attachments', 'project-documents', 'site-photos'];
const MAX_FILES = 10;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const MIME_BY_EXT = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip: 'application/zip', dwg: 'application/acad', mp4: 'video/mp4' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// site-photos is a public bucket that also holds other things (markups, proposal pictures): only
// paths that are a job's site photo (a project_photos row) are sent. Every row's url was made by
// getPublicUrl, so the same call gives the exact url to look for. First among the jobs named in the
// paths (<job id>/..., uses the project_id index); then any job, because a merged job's photos keep
// their old folder (merge_jobs).
async function checkJobPhotos(supabaseAdmin, paths) {
  if (!paths.length) return;
  const urlOf = {};
  for (const p of paths) {
    try { urlOf[p] = supabaseAdmin.storage.from('site-photos').getPublicUrl(p).data.publicUrl; } catch (e) { throw new Error('One of the attachments is not valid.'); }
  }
  const found = new Set();
  const look = async (urls, jobIds) => {
    let query = supabaseAdmin.from('project_photos').select('url').in('url', urls);
    if (jobIds) query = query.in('project_id', jobIds);
    const { data, error } = await query;
    if (error) throw new Error('Could not check the photos: ' + error.message);
    (data || []).forEach(r => found.add(r.url));
  };
  const jobIds = [...new Set(paths.map(p => p.split('/')[0]))].filter(id => UUID.test(id));
  if (jobIds.length) await look(Object.values(urlOf), jobIds);
  const rest = paths.filter(p => !found.has(urlOf[p]));
  if (rest.length) await look(rest.map(p => urlOf[p]), null);
  const missing = paths.find(p => !found.has(urlOf[p]));
  if (missing) throw new Error(`A photo (${missing.split('/').pop()}) is not on a job any more. Take it off and add it again.`);
}

// Files in project-documents that are not job files: a person's signed HR documents are theirs
// (and Admin's and Finance's), and bills, statements and price lists are for the pricing roles.
// Everything else in the bucket (job documents, quotes, forms) any staff member may attach.
function mayAttach(a, auth) {
  if (a.bucket !== 'project-documents') return true;
  const path = a.path.replace(/^\/+/, '');
  if (path.startsWith('signed-documents/')) return path.startsWith(`signed-documents/${auth.user.id}/`) || FINANCE_ROLES.includes(auth.role);
  if (/^(bills|statements|price-lists|credentials|client-documents\/statements)\//.test(path)) return PRICING_ROLES.includes(auth.role);
  return true;
}

async function loadAttachments(supabaseAdmin, list, auth) {
  if (!Array.isArray(list) || !list.length) return [];
  if (list.length > MAX_FILES) throw new Error(`Attach up to ${MAX_FILES} files.`);
  for (const a of list) {
    if (!a || !ALLOWED_BUCKETS.includes(a.bucket) || typeof a.path !== 'string' || !a.path || a.path.includes('..')) throw new Error('One of the attachments is not valid.');
    if (!mayAttach(a, auth)) throw new Error('One of the attachments is not yours to send. Ask Admin or Finance.');
  }
  await checkJobPhotos(supabaseAdmin, list.filter(a => a.bucket === 'site-photos').map(a => a.path));
  // one at a time, stopping as soon as the total is over (no point holding big files we cannot send)
  const out = []; let total = 0;
  for (const a of list) {
    const { data, error } = await supabaseAdmin.storage.from(a.bucket).download(a.path);
    if (error || !data) throw new Error(`Could not read the attachment "${a.name || a.path}": ${error ? error.message : 'not found'}`);
    const content = Buffer.from(await data.arrayBuffer());
    total += content.length;
    if (total > MAX_TOTAL_BYTES) throw new Error('The attachments add up to more than 20 MB. Send them in more than one email.');
    const name = String(a.name || a.path.split('/').pop() || 'file').replace(/[\r\n\\/]/g, '_').slice(0, 150);
    const ext = (name.split('.').pop() || '').toLowerCase();
    out.push({ filename: name, mime: MIME_BY_EXT[ext] || data.type || 'application/octet-stream', content, storage: { bucket: a.bucket, path: a.path } });
  }
  return out;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const auth = await requireActiveUser(event);
  if (!auth) {
    // no "press Send again": the campaign on assets.html shows this too, and its Send emails everyone again
    const { statusCode, error } = refusedAnswer(event, 'This email was not sent.');
    return { statusCode, body: JSON.stringify({ ok: false, error }) };
  }

  try {
    const { to, cc, subject, bodyText, replyToThreadId, attachments: attachmentRefs, tagProjectId, tagKind, mailboxId, draftId, invoiceEvent } = JSON.parse(event.body || '{}');
    if (!to || !subject || !bodyText) {
      return { statusCode: 400, body: JSON.stringify({ ok: false, error: 'to, subject and bodyText are required' }) };
    }

    const { supabaseAdmin, user } = auth;
    const { data: profile } = await supabaseAdmin.from('profiles').select('full_name').eq('id', user.id).single();
    const shared = await sharedMailbox(supabaseAdmin);
    const attachments = await loadAttachments(supabaseAdmin, attachmentRefs, auth);

    let thread = null;
    let lastMessage = null;
    let mailbox = shared;
    if (replyToThreadId) {
      const { data: t } = await supabaseAdmin.from('email_threads').select('*').eq('id', replyToThreadId).maybeSingle();
      thread = t;
      if (thread && thread.mailbox_id !== shared.id) {
        const own = await mailboxById(supabaseAdmin, thread.mailbox_id);
        if (canUseMailbox(own, user.id)) {
          mailbox = own;
        } else {
          // someone's own conversation, seen on a job: the reply goes from sales@ as a new email
          const { count } = await supabaseAdmin.from('email_job_links').select('id', { count: 'exact', head: true }).eq('thread_id', thread.id);
          if (!count) return { statusCode: 403, body: JSON.stringify({ ok: false, error: 'Conversation not found' }) };
          thread = null;
        }
      }
      if (thread) {
        const { data: last } = await supabaseAdmin
          .from('emails').select('*').eq('thread_id', thread.id).not('message_id_header', 'is', null).order('sent_at', { ascending: false }).limit(1).maybeSingle();
        lastMessage = last;
      }
    }

    if (!replyToThreadId && mailboxId) {
      const own = await mailboxById(supabaseAdmin, mailboxId);
      if (!canUseMailbox(own, user.id) || !own.connected_at) return { statusCode: 403, body: JSON.stringify({ ok: false, error: 'That inbox is not connected.' }) };
      mailbox = own;
    }
    const personal = mailbox.kind === 'personal';
    const fromAddress = personal ? mailbox.address : GMAIL_MAILBOX;
    const signature = await signatureForUser(supabaseAdmin, user, { email: personal ? mailbox.address : undefined });
    // a reply whose thread we could not use above still gets "Re:" (it continues the same conversation for the client)
    const subjectOut = replyToThreadId && !thread && !/^re:/i.test(subject) ? `Re: ${subject}` : subject;
    const sentRec = await sendRecordedEmail(supabaseAdmin, {
      mailbox, fromName: profile?.full_name || 'Thomson Energy Sales', fromAddress, senderId: user.id, signature,
      to, cc, subject: subjectOut, bodyText, attachments, thread, lastMessage, tagProjectId, tagKind,
    });
    // it has gone: nothing below may turn into an error, or they send it twice (item 178)
    const threadId = sentRec.threadId;
    const nowIso = new Date().toISOString();

    const after = []; // side by side, so a hanging database is waited for once
    // the same rule as the table's own insert policy: pricing roles only (an unknown invoice id fails the
    // foreign key and is logged, nothing else)
    if (invoiceEvent && PRICING_ROLES.includes(auth.role) && UUID.test(invoiceEvent.invoiceId || '') && ['emailed', 'reminder'].includes(invoiceEvent.kind)) {
      after.push(afterSend('note it in the invoice history', () => logInvoiceEvent(supabaseAdmin, { invoiceId: invoiceEvent.invoiceId, kind: invoiceEvent.kind, actorId: user.id, emailThreadId: threadId, detail: `To ${String(to).slice(0, 200)}` })));
      // emailed to the client: it goes to Xero by itself when it is not there yet (owner, 20 Nov 2026).
      // Started in the background, so this send never waits on Xero or fails because of it.
      after.push(afterSend('start the push to Xero', () => startPushWhenEmailed(invoiceEvent.invoiceId)));
    }
    if (draftId && UUID.test(draftId)) {
      after.push(afterSend('clear its draft', async () => {
        const { data: draft, error } = await supabaseAdmin.from('email_drafts').select('*').eq('id', draftId).eq('mailbox_id', mailbox.id).maybeSingle();
        if (error) throw error;
        if (!draft) return;
        await supabaseAdmin.from('email_drafts').update({ status: 'sent', thread_id: draft.thread_id || threadId, updated_at: nowIso }).eq('id', draft.id);
        await deleteGmailDraft(mailbox, draft);
      }));
    }
    await Promise.all(after);

    return { statusCode: 200, body: JSON.stringify({ ok: true, threadId, emailId: sentRec.emailId, saving: sentRec.saving || undefined }) };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: JSON.stringify({ ok: false, error: err.message }) };
  }
};
