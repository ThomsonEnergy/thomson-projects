// POST /.netlify/functions/mailbox-work-background
//
// Background function (up to 15 minutes). Started by the Gmail sync (_shared/gmail-sync.js)
// when new mail came in or work is waiting, by a new Gmail connection, and by the Clean up
// buttons. Calling it with no body is harmless: it only works through what is waiting.
//   0. sales@ mail the 5-minute sync ran out of time for (_shared/gmail-sync.js catchUpSharedMailbox).
//   1. A newly connected My inbox: its last 60 days of mail into TEops.
//   2. Clean up: the whole-inbox scan by sender, Sparky's suggestions, then the archive /
//      read / unsubscribe taps (_shared/mailbox-cleanup.js).
//   3. Writing style: learn it from the sent replies when asked (Settings > Email Agent) or
//      every 30 days (_shared/writing-style.js), before the drafts below use it.
//   4. The email agent: sections, labels (and label sweeps over older mail), job tags and
//      drafts (_shared/email-agent.js).
//   5. Supplier quotes (item 81): a supplier's reply to a request for quote with a file is filed on
//      the job and read by Tally (_shared/supplier-quote-intake.js).
//   6. Portal emails (item 116): Essential Energy, Endeavour and BCNSW eCert emails onto their jobs
//      (_shared/portal-email-intake.js).
// One run per mailbox at a time (mailboxes.busy_until). Starts itself again if time runs out.

const { getAdminClient } = require('./_shared/require-admin');
const { gmailRequest } = require('./_shared/google-client');
const { processMessageId, startMailboxWork, catchUpSharedMailbox } = require('./_shared/gmail-sync');
const { scanInbox, suggestForSenders, runQueuedActions } = require('./_shared/mailbox-cleanup');
const { runEmailAgent } = require('./_shared/email-agent');
const { learnWritingStyle, wantsLearning } = require('./_shared/writing-style');
const { sweepSupplierQuotes } = require('./_shared/supplier-quote-intake');
const { sweepPortalEmails } = require('./_shared/portal-email-intake');
const { runAgent } = require('./_shared/agent-log');
const { requireInternal } = require('./_shared/require-internal');

const BUDGET_MS = 12 * 60 * 1000;
const BACKFILL_QUERY = 'newer_than:60d -in:spam -in:trash -in:drafts -in:chats';

async function claim(admin, mailbox) {
  const now = new Date();
  const { data } = await admin.from('mailboxes').update({ busy_until: new Date(now.getTime() + 14 * 60000).toISOString() })
    .eq('id', mailbox.id).or(`busy_until.is.null,busy_until.lt.${now.toISOString()}`).select('*').maybeSingle();
  return data;
}
const release = (admin, mailbox) => admin.from('mailboxes').update({ busy_until: null }).eq('id', mailbox.id);

// A newly connected mailbox: the last 60 days, a page of 100 at a time, carrying on where it stopped.
async function backfill(admin, mailbox, startedAt) {
  let mb = mailbox;
  if (!mb.history_id) {
    // new mail from now on comes through the normal sync
    const profile = await gmailRequest('profile', {}, mb);
    await admin.from('mailboxes').update({ history_id: String(profile.historyId) }).eq('id', mb.id);
    mb = { ...mb, history_id: String(profile.historyId) };
  }
  let loaded = 0;
  while (Date.now() - startedAt < BUDGET_MS) {
    const list = await gmailRequest(`messages?q=${encodeURIComponent(BACKFILL_QUERY)}&maxResults=100${mb.backfill_page_token ? `&pageToken=${mb.backfill_page_token}` : ''}`, {}, mb);
    // 3 at a time: a 60 day load is thousands of emails (more trips Gmail's per minute limit)
    const ids = (list.messages || []).map((m) => m.id);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(3, ids.length) }, async () => {
      while (next < ids.length) {
        const id = ids[next++];
        try { await processMessageId(admin, id, null, mb); } catch (err) {
          if (err.status !== 404 && !/not found/i.test(err.message || '')) throw err;
        }
        loaded += 1;
      }
    }));
    const patch = { backfill_page_token: list.nextPageToken || null };
    if (!list.nextPageToken) patch.backfill_done_at = new Date().toISOString();
    await admin.from('mailboxes').update(patch).eq('id', mb.id);
    mb = { ...mb, ...patch };
    if (!list.nextPageToken) break;
  }
  return { loaded, done: !!mb.backfill_done_at };
}

exports.handler = (event) => {
  // only the Gmail sync, the Inbox and Settings functions and this worker itself start it (x-internal-secret)
  if (!requireInternal(event)) {
    console.error('mailbox-work-background: refused, no internal secret');
    return { statusCode: 202, body: '' };
  }
  return runAgent('mailbox-work', () => mailboxWork());
};

async function mailboxWork() {
  const admin = getAdminClient();
  const startedAt = Date.now();
  const usage = { input_tokens: 0, output_tokens: 0 };
  const parts = [];
  let more = false;

  // a sales@ backlog first (up to 6 minutes), so the agent below sorts it in the same run
  try {
    const c = await catchUpSharedMailbox(admin, 6 * 60000);
    if (c.synced) parts.push(`sales@: ${c.synced} email${c.synced === 1 ? '' : 's'} caught up`);
    if (c.done === false) more = true;
  } catch (err) {
    console.error('sales@ catch up failed:', err.message);
    parts.push(`sales@ catch up: ${String(err.message).slice(0, 120)}`);
  }

  const { data: mailboxes } = await admin.from('mailboxes').select('*').not('connected_at', 'is', null).order('kind', { ascending: false });
  for (const row of (mailboxes || [])) {
    if (Date.now() - startedAt > BUDGET_MS) { more = true; break; }
    const mb = await claim(admin, row);
    if (!mb) continue; // another run has it
    try {
      if (mb.kind === 'personal' && !mb.backfill_done_at) {
        // sort what has loaded so far first (newest first), so the inbox is usable while the rest loads
        const early = await runEmailAgent(admin, mb, { budgetMs: 3 * 60000 });
        usage.input_tokens += early.usage.input_tokens; usage.output_tokens += early.usage.output_tokens;
        if (early.sorted) parts.push(`${mb.address}: ${early.sorted} sorted, ${early.priority} need a reply, ${early.drafted} drafted`);
        const r = await backfill(admin, mb, startedAt);
        if (r.loaded) parts.push(`${mb.address}: ${r.loaded} emails loaded`);
        if (!r.done) more = true;
      }
      if (mb.cleanup_started_at && !mb.cleanup_done_at && Date.now() - startedAt < BUDGET_MS) {
        const r = await scanInbox(admin, mb, { startedAt, budgetMs: BUDGET_MS });
        if (r.scanned) parts.push(`${mb.address}: ${r.scanned} scanned for clean up`);
        if (!r.done) more = true;
      }
      if (mb.cleanup_started_at && Date.now() - startedAt < BUDGET_MS) {
        const fresh = (await admin.from('mailboxes').select('*').eq('id', mb.id).single()).data;
        if (fresh.cleanup_done_at) await suggestForSenders(admin, fresh, usage);
        const q = await runQueuedActions(admin, fresh, { startedAt, budgetMs: BUDGET_MS });
        if (q.done) parts.push(`${mb.address}: ${q.done} clean up actions`);
        const { count } = await admin.from('mailbox_cleanup_senders').select('sender', { count: 'exact', head: true }).eq('mailbox_id', mb.id).not('queued_action', 'is', null);
        if (count || (await admin.from('mailboxes').select('cleanup_read_older_days').eq('id', mb.id).single()).data?.cleanup_read_older_days) more = true;
      }
      if (wantsLearning(mb) && Date.now() - startedAt < BUDGET_MS) {
        try {
          const r = await learnWritingStyle(admin, mb, usage);
          parts.push(`${mb.address}: writing style learned from ${r.replies} sent replies`);
        } catch (err) {
          console.error(`writing style for ${mb.address} failed:`, err.message);
          await admin.from('mailboxes').update({ writing_style_requested_at: null, writing_style_error: String(err.message).slice(0, 300) }).eq('id', mb.id);
          parts.push(`${mb.address}: writing style failed, ${String(err.message).slice(0, 120)}`);
        }
      }
      if (Date.now() - startedAt < BUDGET_MS) {
        const r = await runEmailAgent(admin, mb, { budgetMs: Math.max(0, BUDGET_MS - (Date.now() - startedAt)) });
        usage.input_tokens += r.usage.input_tokens; usage.output_tokens += r.usage.output_tokens;
        if (r.sorted) parts.push(`${mb.address}: ${r.sorted} sorted, ${r.priority} need a reply, ${r.drafted} drafted`);
        if (r.invoicesPassed) parts.push(`${mb.address}: ${r.invoicesPassed} supplier invoice${r.invoicesPassed === 1 ? '' : 's'} passed to invoice@, ${r.routingReplies} "use invoice@" repl${r.routingReplies === 1 ? 'y' : 'ies'}`);
        if (r.labelsMade) parts.push(`${mb.address}: ${r.labelsMade} new label${r.labelsMade === 1 ? '' : 's'} made`);
        if (r.suggestionsGrouped) parts.push(`${mb.address}: ${r.suggestionsGrouped} conversation${r.suggestionsGrouped === 1 ? '' : 's'} filed from waiting label suggestions`);
        if (r.olderFiled) parts.push(`${mb.address}: ${r.olderFiled} older conversation${r.olderFiled === 1 ? '' : 's'} given a label`);
        if (r.labelsSwept || r.labelsFound) parts.push(`${mb.address}: ${r.labelsSwept} label sweep${r.labelsSwept === 1 ? '' : 's'}, ${r.labelsFound} older conversation${r.labelsFound === 1 ? '' : 's'} filed`);
        if (r.pending) more = true;
      }
      if (mb.last_error) await admin.from('mailboxes').update({ last_error: null }).eq('id', mb.id);
    } catch (err) {
      console.error(`mailbox work for ${mb.address} failed:`, err.message);
      await admin.from('mailboxes').update({ last_error: String(err.message).slice(0, 300) }).eq('id', mb.id);
      parts.push(`${mb.address}: ${String(err.message).slice(0, 120)}`);
    } finally {
      await release(admin, mb);
    }
  }
  // supplier quotes that came back to a request for quote, once the mail above is in
  if (Date.now() - startedAt < BUDGET_MS) {
    try {
      const sq = await sweepSupplierQuotes(admin, usage);
      if (sq.filed || sq.read) parts.push(`supplier quotes: ${sq.filed} filed, ${sq.read} read`);
    } catch (err) {
      console.error('supplier quote sweep failed:', err.message);
      parts.push(`supplier quotes: ${String(err.message).slice(0, 120)}`);
    }
  }
  // network application and BCNSW eCert emails onto their jobs (item 116)
  if (Date.now() - startedAt < BUDGET_MS) {
    try {
      const pe = await sweepPortalEmails(admin);
      if (pe.filed || pe.pick || pe.errors) parts.push(`portal emails: ${pe.filed} filed, ${pe.pick} waiting for a job${pe.errors ? `, ${pe.errors} failed` : ''}`);
    } catch (err) {
      console.error('portal email sweep failed:', err.message);
      parts.push(`portal emails: ${String(err.message).slice(0, 120)}`);
    }
  }
  if (more) await startMailboxWork();
  return {
    quiet: !parts.length,
    summary: parts.join('; ') || 'Nothing waiting',
    details: { more },
    usage,
  };
}
