# 177. Inbox > Mine: real conversations only, one row per job

**Status:** Planned 22 Dec 2026 (Cooper). Waiting on Cooper's yes. Follows item 161 (spec A18).

**Stage:** waiting on you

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

**Plan (all in `js/inbox-mine.js` and the Mine part of `inbox.html`):**
1. **Notices stay out.** A conversation where the client has never written, and which is a booking confirmed, moved or cancelled email (`schedule_emails.thread_id`), an invoice or invoice reminder (`invoice_events.email_thread_id`, or the subject for ones sent before that was recorded) or a statement (subject), is not in Mine. "Pick a time" stays: it needs an answer. Quotes and "a message from us" stay.
2. **A client who answers a notice comes straight in.** It goes to Client replied, for the person who sent it. This is why the claim on send is kept and only the list changes. Notices stay on the job's Emails tab and in Sent.
3. **One row per job.** Waiting conversations tagged (kind `client`) to the same job or quote fold into one row showing the newest, with "3 emails" on it; tap the count to open the others. Client replied is never folded, so a question is never hidden.
4. **Three groups, not two:** Client replied, Follow up (quiet for `email_follow_up_days` or more), Waiting on client (folded to its heading, tap to open). Longest wait first, as today.
5. **Rows readable on a phone.** The heading says Follow up, so the row says only "13d", never cut off as "Follow up: 2...". The job number stays. The two line note under the heading goes.

**Done means:**
- Send a booking confirmation as Cooper: it is not in Mine, and it is on the job's Emails tab.
- The client answers that booking email: it shows in Client replied.
- Two emails to one client on one job show as one row with "2 emails", and both open.
- A "Pick a time" email with no answer is still in Mine.
- On a phone, no row has its wait cut off, and Waiting on client starts folded.
- The count beside Mine and Home > Waiting on us still match the Client replied group.

Touches: `inbox.html`, `js/inbox-mine.js`, `home.html` (`?v=` only).

Overlaps (checked 22 Dec 2026): nothing building on these files. Jasper's draft PR 935 (item 157) bumps one `?v=` on `inbox.html`: a one line clash at most. Item 7 (waiting on yes) also names `inbox.html`.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll.

Size: small to medium, 1 to 1.5 hours, one PR.

Test on staging: sales@staging.test, Inbox > Mine. The build chat seeds a few `email_threads`, `emails` and `schedule_emails` rows on staging, because real mail needs the Gmail key there.

Simpler: nobody scrolls past notices or marks them Done by hand; what needs chasing is on screen when the page opens. No new switch or setting.

Best model: Opus 5.5, effort high, because it is page code with a known cause and no database change.

**Extra ideas offered 22 Dec 2026 (not in the plan until Cooper picks):**
- A. **Names, not addresses:** rows we wrote last show the client's name from the client card or job, the address only when there is no name.
- B. **Leaves by itself when the job moves on:** an email we sent stops asking for a follow up once its job is booked or finished, or its quote is approved, after we wrote it. A client's unanswered question always stays.
- C. **Follow up in one tap:** a button on a Follow up row opens the conversation with a short chase already written for checking. Draft reply today needs an email from them first (`email-actions` `draft_reply`, `draft-reply-background.js`), so that rule changes for these.
- D. **Call button** on Follow up rows when the client has a phone number.
- E. **More rows on the phone:** the search box becomes an icon that opens (`docs/MOTION.md`, search expand).
A, B, D and E add about 1 hour. C adds about 1 hour and an agent prompt with its eval cases.

**Cooper's answers, 22 Dec 2026 (letters as in the chat, not the list above):**
- Leaves by itself (B above): not when the job is booked or the quote approved. Only once the job is complete and invoiced (stage `awaiting_payment` or later), instead of waiting for it to be archived. A client's unanswered question always stays.
- Call button (D above): not wanted, dropped.
- Names (A above) and search as an icon (E above): mockup made for Cooper, waiting on the yes.
- Follow up in one tap (C above): Cooper asked if Sparky already does this. Sparky drafts only replies to a client's email, never a chase when they have gone quiet (`draft_reply` refuses a conversation with no email from them). Waiting on yes or no.
