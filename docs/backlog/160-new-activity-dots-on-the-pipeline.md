# 160. New activity dots on the job pipeline

**Status:** Full plan 21 Dec 2026 from Cooper's idea "Activity indicators on the job pipeline" (record 66cf064a), checked on live data. Waiting on the yes.

**Stage:** ready to build

**By:** Cooper

**The problem (Cooper, 20 Dec 2026):** a job sits on the pipeline with no sign anything happened; to see a client reply or a change you open every job.

## What the live data says (read only, production, 21 Dec 2026)

- 137 jobs and quotes on the board, 11 people.
- **Counting everything is noise.** In the last 7 days 46 of the 137 cards had something in their activity log, mostly stage moves (276 in 30 days, and the card's column already shows those), bookings, timesheets, AI installer summaries, PO receipts and invoices we sent. A dot on a third of the board every week becomes wallpaper. Counting only the kinds below lit 19 cards from the log, plus client emails on 14 and job feed posts on 33.
- **40 jobs have a client thread whose last email is from the client and not marked Done** (many are old "thanks" emails, see item 123 B4). A dot that just means "client sent last" would light 40 cards on day one, so a client email counts only once it arrives after the person last looked.
- Everything needed already exists: `activity_log` (indexed by job and time, every action has who did it; payments are logged as `invoice_paid` by the webhook), `email_job_links.kind` tells a client thread from a supplier one, `feed_posts` and `feed_comments`, `job_client_messages` (portal messages). Linked email threads are readable by every logged-in person, so the check runs as the person (no `security definer`).

## Plan

1. **Remember when each person last looked at a job.** New table `job_views` (person, job, when; one row each; RLS own rows only). A tiny new `js/job-seen.js` on `project.html` writes it when the job opens (one `<script>` line on the page, no inline code). At release everyone is marked as having seen every job on the board, so day one starts clean; a job someone has never opened counts from when the job was made.
2. **What counts as new** (one database function `job_new_activity(job ids)`, run as the person, reading the tables as they are; no webhook, payment or email code changes). Only things done by someone else, since I last looked:
   - **Orange, the client did something:** a client email in on a client-linked thread that nobody has replied to since; a portal message or request from the client (`job_client_messages`, `client_message`, `portal_request`, `client_asked_date`, `time_offer_picked`); quote or variation declined.
   - **Blue, worth a look:** payment received (`invoice_paid`); a variation logged, recorded or approved; a supplier email or supplier quote in; a task added or ticked by someone else; the installer marked the job complete or not complete; documents uploaded; job details or site changed; a booking cancelled; a feed post or comment on the job.
   - **Not counted:** stage moves (the column shows it), bookings, timesheets, AI summaries, PO and stock moves, things we sent (quotes, invoices, reminders), portal views. The list lives in the one function, so changing it later is one line.
3. **The dot.** Orange beats blue. Hover (laptop) or tap (phone) shows the newest three as one line each, "Client emailed: Re install date, 2h ago", "Payment received INV 1234, 1d ago", with how many more. Tapping a line opens the job on the right tab (`?tab=emails`, `feed`, `variations`, `invoices`, `documents`; tasks sit on `summary`); the job already opens tabs from the address.
4. **Clears by itself.** Opening the job clears my dot, not anyone else's. An orange client email also clears for everyone the moment anyone replies to it (from the Inbox or the job), so nobody is chased for a reply already sent.
5. **"New activity" filter** at the top of the board ("New activity 7, Client 3"), and each column header shows its orange count.
6. **Stays up to date:** the board checks again every 2 minutes, without a reload.

## Done means

- As Cooper (`admin@staging.test`), open a job; as `staff@staging.test` add a task to it: Cooper's card shows a blue dot, hover says "Task added by ..., just now".
- A client email in on a linked thread makes the dot orange; replying to it from the Inbox turns it back.
- Opening the job clears Cooper's dot but the other login still sees theirs.
- "New activity" shows only cards with a dot; a stage move alone gives no dot.
- Tapping "Client emailed" in the popover opens the job on its Emails tab.

Touches: `project.html` (one script tag), `dashboard.html`, `style.css` (dot and popover), new `js/pipeline-activity.js`, new `js/job-seen.js`, migration `20270122000000_job_activity_dots.sql` (`job_views` with RLS and an index on the job, `job_new_activity`, the day-one rows).

Overlaps: item 123 PR 3 / item 62 (Cooper's, waiting on yes) also changes `dashboard.html` (the stage select and a board move writing an activity line): different part of the file; build 123 PR 3 first or in the same chat. Item 161 reads client replies on its own (nothing shared to build). No open branch or PR touches these files (checked 21 Dec).

Kind: feature into `staging`; migration yes (new table with RLS, one function); no money, stock or payroll.

Size: medium to large, 2 to 3 hours, one PR.

Best model: Opus 5.5, effort high, because it is a page build with a known shape.
