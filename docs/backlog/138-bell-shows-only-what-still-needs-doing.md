# 138. The bell shows only what still needs doing

**Status:** Yes 10 Dec 2026 (owner: "build, go to main"). Building in `claude/quirky-lamport-vta2c7`.

**Why (owner, 10 Dec 2026):** 254 unread on his bell. "Once someone else has done something or the date is passed or it's resolved then remove the notification so it's only showing urgent ones. Also checking up on a PO is not notification worthy."

**What the 254 were (production, read only, 10 Dec 2026):** 116 booking reminders (the 7am plan run makes a new row per job per day: "Tell the client", "Dates not confirmed", "Did not start", "Client still waiting"), 44 morning digests (one a day, never replaced), 21 bookings (most in the past), 10 quote expiry, 8 Knowledge Base reads from October, 7 leads, 5 supplier quotes, 5 weekly licence rows about the same licence, 24 tags, 8 tasks. Nothing is ever removed except by age (read rows at 60 days, all at 180). Every other person has the same pattern (Nathan 140, Guy 111).

## Plan

One database function, `tidy_notifications()`, run every minute by `send-notifications.js` (it already runs every minute and already does the age clean-up). It deletes bell rows, for everyone who got them, when:

1. **A newer one replaced it.** A daily repeat keeps only its newest row per person: plan reminders per job per reason, lead and call reminders per lead, the licence list, the morning digest.
2. **It is resolved, by anyone.** Client told the dates (plan-confirm, plan-slip, book-remind), job started or moved (plan-late), people booked (plan-book), lead claimed, converted or closed, supplier quote approved or denied, task ticked off, portal request answered, service price sent, quote extended, accepted or declined, licence updated.
3. **Its date has passed.** "You are booked", booking moved or cancelled, call reminders, "client not told yet" once the booking day is over; "runs out in 3 days" once the quote has expired.
4. **It was only news and is a week old.** Knowledge Base reads, Formbay, letter signed, reviews, quote declined, variation answered, worker alerts that have recovered.

Never removed by the tidy: tags, comments and tasks still open. They stay until read or done.

**PO check off the bell:** "Order gear for J..." (job starts soon, no purchase order yet) stops making a notification. It stays as a line in the 5am digest.

The rules read the row's `dedupe_key` (it already carries the job, lead, quote or task id) and the live tables, so no new column and no change to the places that make notifications. First run clears the backlog on production by itself.

**Done means**
1. Jasper's bell drops from 254 to roughly 40 (tags, open tasks, and reminders that are still true) within a minute of release.
2. Mark a client as told on the Plan: "Dates not confirmed" for that job goes from every person's bell within a minute.
3. Claim a lead as one person: the lead notification goes from the others' bells.
4. Tick a task off: its "gave you a task" row goes.
5. Next morning: one digest and one row per job per reason, not two.
6. No new "Order gear" notification after the 7am run.

Touches: `supabase/migrations/20270108000000_tidy_notifications.sql` (new), `netlify/functions/send-notifications.js`, `netlify/functions/_shared/job-plan.js`, `public/js/notifications.js` (label only), `docs/spec/A20-notifications.md`.
