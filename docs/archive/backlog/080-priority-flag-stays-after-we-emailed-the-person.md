# 80. Priority flag stays after we emailed the person another way (bug, owner's yes 12 Nov 2026)

**Summary:** Priority says "Nobody has replied yet" after we emailed the person another way (a booking or quote email from the job): now any email to that address marks their open Priority conversations answered

**Status when moved to the archive:** Bug, owner's yes 12 Nov 2026, building in `fix/answered-elsewhere`, migration 20261202010000

**High lead time:** N · **Depends on:** None

**Owner, 12 Nov 2026 (with a picture):** an email we did not reply to, but we created the job and emailed them a schedule, should leave Priority and lose "Nobody has replied yet" by itself; he had to press Done. "If we email them in any way."

**Cause:** a conversation counted as answered only when a reply went out in its own Gmail thread. A booking or quote email from the job is a new thread to the same person.

**Fix (migration 20261202010000: `email_threads.answered_at`, `answered_by`, `answered_email_id`):** every email sent from TEops (`_shared/send-recorded-email.js`, the one send path: booking, quote, Email the client, a reply in another thread, review request) marks the open Priority conversations in that inbox whose last email came from one of the recipients as answered, and claims them for the sender when nobody was on them. They leave Priority and sit in Other as "You emailed them 2h ago (a new email), waiting on them" (list, open conversation, the job's Emails tab). Postie does not draft for them. A new email from the person clears the mark (`gmail-sync.js`), so it is back in Priority. Nothing is marked Done by itself. Limit: the match is on the email address; a different client address on the job still needs Done.

Building in: `fix/answered-elsewhere`.

Done means: (1) a Priority email from a client, make the job, Schedule > Email client booking to that address: it leaves Priority, shows in Other as "You emailed them ... (a new email), waiting on them", the Priority count drops by one. (2) The job's Emails tab shows it green. (3) They reply: back in Priority as "Nobody has replied yet". (4) Draft reply and Done still work.

Touches: `public/inbox.html`, `public/project.html` (the Emails tab status rule and its query), `netlify/functions/_shared/send-recorded-email.js`, `netlify/functions/_shared/gmail-sync.js`, `netlify/functions/_shared/email-agent.js`, migration `20261202010000_email_threads_answered.sql`, `docs/PROJECT_SPEC.md` A18, `docs/DECISIONS.md`. Overlaps: none. Kind: bug fix into `main`, migration yes (additions only), no money, stock, RLS or payroll. Size: small. Test on staging: sales@staging.test, Inbox, a Priority conversation, Create quote / job from this email, then Email client booking from the job's schedule. Simpler: nobody presses Done on an email they answered from the job. Best model: Fable 5.1, effort xhigh.
