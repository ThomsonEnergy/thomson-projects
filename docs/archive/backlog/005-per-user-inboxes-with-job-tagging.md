# 5. Per-user inboxes with job tagging

**Summary:** Per-user inboxes with job tagging

**Status when moved to the archive:** Built 18 Oct 2026 (spec A18), on staging

**High lead time:** N · **Depends on:** Per-user Gmail OAuth, tagger agent, staff notice

**Goal:** most job emails sit in personal work inboxes (Cooper to a customer, Guy to a builder). Bring each user's work email into TEops so job emails are tagged, read and drafted by AI, and visible on the job.

**Built today:** shared sales@ inbox is LIVE: `google-oauth-start` / `google-oauth-callback`, `sync-gmail` every 5 min, Inbox / Sent / All tabs, `send-gmail`, `extract-email-job`. Not built: per-user Gmail OAuth, Mine tab, AI tagging and drafting.

**Decision:** per-user, opt-in. Supersedes admin-granted access to all mailboxes (see AI_AGENTS_PLAN.md). Admin access only revisited if people don't connect, and only after the staff notice.

### Layout
- One inbox screen, tabs: **Sales** (shared) and **Mine** (logged-in user). Later an SMS tab (item 7).
- Same tagging, AI reading and drafting code for both.

### Access
- Each user connects their own Gmail with one-tap Google sign-in. Opt-in, disconnect any time.
- Only users with an AI start date (item 6) get AI processing.

### Job tagging
- AI auto-tags when sure (job number, customer, site address), suggests when guessing, anyone tags manually.
- "Tagged by Claude" with one-tap undo, same as chat.
- **Tagged threads appear on the job for everyone.** **Untagged emails stay private** to the user, never shown or summarised.

### AI drafting
- Drafts from the thread plus job context (quote, schedule, POs, chat). Draft also created in Gmail.
- Drafts only; nothing sends without the user's click.

### Under the hood
- Gmail watch (push) for per-user mailboxes instead of polling.
- Store tagged emails and summaries only, not full mailbox copies.
- Feeds the ops manager digest ("3 customer emails unanswered 2+ days") and the chat assistant ("did the customer reply to Cooper?").

**Dependencies:** per-user Gmail scopes on the internal OAuth app; refactor `inbox.html` into a shared component; tagger agent; staff notice before AI reading.

### Inbox layout (built 18 Oct 2026, see spec A18)
- Page renamed **Sales inbox**. Toggle at the top: **Sales inbox** (sales@, shared) | **My inbox** (logged-in user's Gmail). jasper@ connected first.
- My inbox: connect from Inbox > My inbox with Google sign-in (same internal OAuth app, own refresh token per user, service-role only table), open to all staff. Workplace Surveillance Act notice first: agree (waives the 14 days) connects now, don't agree locks Connect for 14 days. Private to that user; only threads tagged to a job show on the job.
- Clean up for big old inboxes (owner has 23,613 unread): whole-inbox scan by sender, agent suggests archive / look / keep, one tap per sender. Full load of every old email was not done (slow and costly); 60 days are loaded in full.
- Sections, sorted by the triage agent (Gmail category labels and unsubscribe headers first, AI for the rest): **Priority** (agent flagged "you need to reply", with a one-line reason), **Other**, **Subscriptions and updates** (newsletters, receipts, notifications, marketing; skim when free to check nothing was missed), **Sent**, **All**. One tap moves a thread to another section; "always do this for this sender" saves a sender rule.
- Labels like Gmail: job threads keep job tagging (`email_job_links`); non-job matters get labels (for example "Supplier dispute: X", "Electrical licence application"). Labels sidebar with counts, open/done per label. Agent applies existing labels when sure, suggests new ones for a person to confirm. Sales inbox labels are team labels, My inbox labels are private. Built 20 Oct 2026: label sweeps over the last 60 days, agent-made labels (per-inbox switch), who-has-it (replied by, I've got this, assign) and the Tagged to jobs view (spec A18).
- Drafts: agent drafts replies for Priority threads. Draft shows inline at the bottom of its thread (edit, Send, Discard) and in a **Drafts** list in the top corner with a count. Nothing sends without a click.
- Migration planned: mailboxes table, `mailbox_id` on threads (sales@ backfilled), triage section and reason, labels and thread labels, drafts, sender rules. RLS changes so My inbox threads are private.

**Open questions**
- [ ] Replies to tagged threads auto-tag to the same job? (probably yes)
- [x] User disconnects: tagged emails stay on the job, private ones are removed from TEops (built).
- [ ] Director inbox: connect but exclude from auto-tagging?
