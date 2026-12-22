# 177. Inbox > Mine: real conversations only, one row per job

**Status:** Built 23 Dec 2026, on `staging` for release night. What was built: spec A18. No migration.

**Stage:** on staging
**By:** Cooper

**The problem (Cooper, 22 Dec 2026):** Mine is clogged with "Booking confirmed" emails. It was meant to organise talking with clients, not be a long list to scroll.

**Why:** every email the app sends for a person goes through `sendRecordedEmail`, which claims the conversation for them (`assigned_to`). Mine lists everything claimed, so a booking or invoice notice nobody needs to answer sits under Waiting on client and turns orange "Follow up" after 3 working days.

**On production, 22 Dec 2026 (Waiting on client rows):**

| Person | Now | Notices out | One row per job |
|---|---|---|---|
| Cooper | 81 | 35 | 29 |
| Nathan | 39 | 28 | 26 |
| Jasper | 35 | 14 | 12 |
| Sean | 13 | 7 | 3 |

Of Cooper's 81, 36 are booking emails and 10 are invoices or invoice reminders with no answer from the client.

**Plan (the list in `js/inbox-mine.js` and the Mine part of `inbox.html`; the chase in the email agent):**
1. **Notices stay out.** A conversation where the client has never written, and which is a booking confirmed, moved or cancelled email (`schedule_emails.thread_id`), an invoice or invoice reminder (`invoice_events.email_thread_id`, or the subject for ones sent before that was recorded) or a statement (subject), is not in Mine. "Pick a time" stays: it needs an answer. Quotes and "a message from us" stay.
2. **A client who answers a notice comes straight in.** It goes to Client replied, for the person who sent it. This is why the claim on send is kept and only the list changes. Notices stay on the job's Emails tab and in Sent.
3. **One row per job.** Waiting conversations tagged (kind `client`) to the same job or quote fold into one row showing the newest, with "3 emails" on it; tap the count to open the others. Client replied is never folded, so a question is never hidden.
4. **Three groups, not two:** Client replied, Follow up (quiet for `email_follow_up_days` or more), Waiting on client (folded to its heading, tap to open). Longest wait first, as today.
5. **Rows readable on a phone.** The heading says Follow up, so the row says only "13d", never cut off as "Follow up: 2...". The job number stays. The two line note under the heading goes.
6. **Leaves by itself once the job is complete and invoiced** (Cooper: not when it is booked or the quote approved). A conversation we wrote last in is out of Mine once every job it is tagged to (kind `client`) is at `awaiting_payment`, `complete` or `archived`. Read from the stage when the list loads, so moving a job back brings it back and nothing is marked Done. Client replied always stays. One tagged to a quote stays until item 161's own rule closes it.
7. **Names, not addresses.** A row we wrote last in shows the client's name (client card, else the job's client name), the address only when there is no name.
8. **Search is an icon on the phone,** first in the tab strip; tap and the box opens across the strip with Cancel (`docs/MOTION.md`, search expand). A search in progress stays open. Laptop keeps the box.
9. **Follow up in one tap.** A Follow up button on each Follow up row opens the conversation with a short chase already written in the reply box, to check and Send. Nothing sends by itself. It uses the Draft reply path (`draft_reply`, `draft-reply-background.js`, `draftOnRequest`), which already writes a follow-up when we wrote last, but only where the client has written before: `email-actions.js` refuses the rest ("every email here is from us") and `draftReplies` addresses the draft from their last email. Change both for a conversation we wrote last in: To and Cc come from our own last email. An open draft is opened, never a second one made. The chase is two or three friendly lines that mention what we asked and claim nothing new. New eval cases in `agents/evals/postie/`. On a folded row it chases the newest email.

**Mockup (shown to and approved by Cooper, 22 Dec 2026):** tab strip with the search icon first; "Client replied" in red with its count; "Follow up" in amber; "Waiting on client" folded with an arrow. Row: name and the wait ("13d", in the group's colour) on line one; subject, a blue "3 emails" chip and the job number on line two. Unfolded emails sit indented under their row with "You wrote 9 Dec". The Follow up button was not drawn: keep it finger sized without making the rows taller than they need to be, and put it in the proof screenshots.

**Done means:**
- Send a booking confirmation as Cooper: it is not in Mine, and it is on the job's Emails tab.
- The client answers that booking email: it shows in Client replied.
- Two emails to one client on one job show as one row with "2 emails", and both open.
- A "Pick a time" email with no answer is still in Mine.
- On a phone, no row has its wait cut off, and Waiting on client starts folded.
- Move a test job to Invoice Sent: its waiting emails leave Mine; move it back and they return. A booked job's stay.
- Tap Follow up on a client who has never written back: a short chase to that client is in the reply box, and nothing has been sent.
- On a phone, tap the search icon: the box opens, finds an email, and Cancel brings the tabs back.
- The count beside Mine and Home > Waiting on us still match the Client replied group.

Touches: `inbox.html`, `js/inbox-mine.js`, `js/inbox-labels.js`, `css/motion.css`, `home.html` and `build-board.html` (`?v=` only), `agents/prompts/postie-drafts.js`, `netlify/functions/email-actions.js`, `netlify/functions/draft-reply-background.js`, `netlify/functions/_shared/email-agent.js`, `agents/evals/postie/cases.json`, `agents/evals/postie/run.js`.

Overlaps (checked 22 Dec 2026): item 178 part A (Cooper, `claude/blissful-bell-aid6ts`) is building on `email-actions.js`, so this waits until that is on `staging`. Item 180 (`home.html`) is already on `staging`. Jasper's draft PR 935 (item 157) bumps one `?v=` on `inbox.html`: a one line clash at most. Item 7 (waiting on yes) also names `inbox.html`.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll.

Size: large, 3 to 3.5 hours, one PR.

Test on staging: sales@staging.test, Inbox > Mine. The build chat seeds a few `email_threads`, `emails` and `schedule_emails` rows on staging, because real mail needs the Gmail key there. Follow up needs the AI key on the staging site.

Simpler: nobody scrolls past notices or marks them Done by hand; what needs chasing is on screen when the page opens. A chase is written for them. No new switch or setting; Send stays a person's tap because it goes to a client.

Best model: Opus 5.5, effort high, because it is page code and one agent change with a known shape, no database change.
