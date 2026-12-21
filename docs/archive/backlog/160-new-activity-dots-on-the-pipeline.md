# 160. New activity dots on the job pipeline

**Status:** Built 21 Dec 2026 with days quiet and the Jobs and Quotes lists (PR 963), live 21 Dec 2026 (release PR 1001, migration 20270128000000). Spec A44.

**Stage:** live

**By:** Cooper

Reports this builds: record 66cf064a (activity indicators), record 274a4fcd (pipeline tile timers), record 57fb08f3 (day sitting counter).

**The problem (Cooper, 20 Dec 2026):** a job sits on the pipeline with no sign anything happened; to see a client reply or a change you open every job.

## What the live data says (read only, production, 21 Dec 2026)

- 137 jobs and quotes on the board, 11 people.
- **Counting everything is noise.** In the last 7 days 46 of the 137 cards had something in their activity log, mostly stage moves (276 in 30 days, and the card's column already shows those), bookings, timesheets, AI installer summaries, PO receipts and invoices we sent. A dot on a third of the board every week becomes wallpaper. Counting only the kinds below lit 19 cards from the log, plus client emails on 14 and job feed posts on 33.
- **40 jobs have a client thread whose last email is from the client and not marked Done** (many are old "thanks" emails, see item 123 B4). A dot that just means "client sent last" would light 40 cards on day one, so a client email counts only once it arrives after the person last looked.
- Everything needed already exists: `activity_log` (indexed by job and time, every action has who did it; payments are logged as `invoice_paid` by the webhook), `email_job_links.kind` tells a client thread from a supplier one, `feed_posts`, `feed_comments` and `feed_mentions`. The function is `security definer` (built 21 Dec) so everyone sees the same days quiet (installers cannot read other people's time entries); it returns only times, counts and short lines from rows every logged-in person can already read.

## Plan

1. **Remember when each person last looked at a job.** New table `job_views` (person, job, when; one row each; RLS own rows only). A tiny new `js/job-seen.js` on `project.html` writes it when the job opens (one `<script>` line on the page, no inline code). At release everyone is marked as having seen every job on the board, so day one starts clean; a job someone has never opened counts from when the job was made.
2. **What counts as new** (one database function `job_activity(job ids)`, reading the tables as they are; no webhook, payment or email code changes). Only things done by someone else, since I last looked:
   - **Orange, the client did something:** a client email in on a client-linked thread that nobody has replied to since; a portal message or request from the client (`job_client_messages`, `client_message`, `portal_request`, `client_asked_date`, `time_offer_picked`); quote or variation declined.
   - **Blue, worth a look:** payment received (`invoice_paid`); a variation logged, recorded or approved; a supplier email or supplier quote in; a task added or ticked by someone else; the installer marked the job complete or not complete; documents uploaded; job details or site changed; a booking cancelled; a feed post or comment on the job **that tags me** (Cooper, 21 Dec: no dot for ordinary feed posts; item 162's Urgent posts always tag people, so they count too).
   - **Not counted:** stage moves (the column shows it), bookings, timesheets, AI summaries, PO and stock moves, things we sent (quotes, invoices, reminders), portal views. The list lives in the one function, so changing it later is one line.
3. **The dot.** Orange beats blue. Hover (laptop) or tap (phone) shows the newest three as one line each, "Client emailed: Re install date, 2h ago", "Payment received INV 1234, 1d ago", with how many more. Tapping a line opens the job on the right tab (`?tab=emails`, `feed`, `variations`, `invoices`, `documents`; tasks sit on `summary`); the job already opens tabs from the address.
4. **Clears by itself.** Opening the job clears my dot, not anyone else's. An orange client email also clears for everyone the moment anyone replies to it (from the Inbox or the job), so nobody is chased for a reply already sent.
5. **"New activity" filter** at the top of the board ("New activity 7, Client 3"), and each column header shows its orange count.
6. **Stays up to date:** the board checks again every 2 minutes, without a reload.

7. **Days quiet (added 21 Dec, from Cooper's 3 Dec and 9 Dec ideas).** Business days (Monday to Friday, public holidays skipped) since anything at all happened on the job: any activity log line except portal views, any email in or out on a linked thread, a feed post or comment, a clock-on. A limit per column, kept as data in `company_settings.pipeline_quiet_days` (Lead 2, Draft Quote 3, Quote Sent 3, Quote Approved 2, Deposit Paid 3, Awaiting Our Action 3, Awaiting Client Action 5, Ready to Book 3, Job Not Complete 7, Client Handover 3, Ready to Invoice 2, Awaiting Payment 7; Job Booked and Complete none, they wait on a date). The card shows "Quiet 2d" in amber one day before the limit and red at it. A "Quiet" filter beside "New activity". Per job hold and extend (9 Dec idea) are for later.
8. **The same dots and quiet badges on the Jobs and Quotes lists** (added 21 Dec).

## Done means

- As Cooper (`admin@staging.test`), open a job; as `staff@staging.test` add a task to it: Cooper's card shows a blue dot, hover says "Task added by ..., just now".
- A client email in on a linked thread makes the dot orange; replying to it from the Inbox turns it back.
- Opening the job clears Cooper's dot but the other login still sees theirs.
- "New activity" shows only cards with a dot; a stage move alone gives no dot.
- Tapping "Client emailed" in the popover opens the job on its Emails tab.
- A quote left 3 business days with nothing on it shows a red "Quiet 3d"; the Quiet filter lists it; the Jobs and Quotes lists show the same dot and badge.

Touches: `project.html` (one script tag), `dashboard.html`, `projects.html`, `quotes.html`, new `js/job-activity.js` (its own styles, so `style.css` is not touched), new `js/job-seen.js`, migration `20270128000000_job_activity_dots.sql` (`job_views` with RLS, `job_activity`, `company_settings.pipeline_quiet_days`, the day-one rows).

Overlaps: item 123 PR 3 / item 62 (Cooper's, waiting on yes) also changes `dashboard.html` (the stage select and a board move writing an activity line): different part of the file; build 123 PR 3 first or in the same chat. Item 161 reads client replies on its own (nothing shared to build). No open branch or PR touches these files (checked 21 Dec).

Kind: feature into `staging`; migration yes (new table with RLS, one function); no money, stock or payroll.

Size: large, 3.5 to 4.5 hours, one PR.
