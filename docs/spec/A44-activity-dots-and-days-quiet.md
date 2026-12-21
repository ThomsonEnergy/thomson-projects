# A44. Activity dots and days quiet on the Pipeline, Jobs and Quotes (backlog item 160, built 21 Dec 2026, migration 20270128000000)

Cooper, 20 Dec 2026: a job sat on the pipeline with no sign anything had happened, so seeing a client reply or a change meant opening every job.

- **The dot** (`js/job-activity.js`) sits after the J or Q number on the Pipeline board cards (`dashboard.html`), the Jobs list (`projects.html`) and the Quotes list (`quotes.html`). It lights when someone else did something on the job since this person last opened it. Orange: the client did something. Blue: worth a look. The count shows inside it from 2.
- **What counts** (one list in the database function `job_activity`, one line each to change):
  - Orange: a client email in on a linked conversation that nobody has answered and is not Done; a portal message, request or addition, client files, a date asked for, a time offer picked, a quote or variation declined by the client, booking questions answered.
  - Blue: payment received, deposit in Xero, a variation logged, recorded or approved, a supplier email or supplier quote in, a task added or ticked, the job marked complete or not complete, a site report, documents uploaded, job details changed, a booking cancelled, a feed post or comment **that tags this person** (ordinary feed posts give no dot, Cooper 21 Dec 2026).
  - Not counted: stage moves, bookings, timesheets, AI summaries, PO and stock moves, what we sent, portal views. A "client" action logged by one of us (Mark declined on the job) is blue, not orange.
- **Hover (laptop) or tap (phone)** shows the newest three as one line each with how long ago and "and N more"; a line opens the job on its tab (Emails, Documents, Schedule, Quote, Variations, Invoices, Supplier quotes, Feed, Details, Summary).
- **Clears by itself.** Opening the job (`js/job-seen.js` on `project.html`) clears that person's dot only (`job_views`, one row per person and job, own rows only). A client email also clears for everyone once anyone replies.
- **Days quiet:** business days (Monday to Friday, public holidays skipped) since anything at all happened on the job: an activity log line other than a portal view or a quote running out, an email in or out, a feed post or comment, a clock-on, a move to another column (`projects.pipeline_stage_changed_at`, stamped by a trigger). "Quiet 2d" in amber a day before the stage's limit, red at it. Limits per stage are data in `company_settings.pipeline_quiet_days` (Lead 2, Draft Quote 3, Quote Sent 3, Quote Approved 2, Deposit Paid 3, Awaiting Our Action 3, Awaiting Client Action 5, Ready to Book 3, Job Not Complete 7, Client Handover 3, Ready to Invoice 2, Awaiting Payment 7; Job Booked and Complete have none). No Settings editor yet: change them with SQL.
- **On the board:** chips "New activity N", "Client N", "Quiet N" above the board (one on at a time, tap again for everything), and each column header shows its orange count.
- **Stays up to date:** the page asks again every 2 minutes while it is open, when it comes back to the front, and on Back from a job.
- Day one: every active person was marked as having seen every job, so nobody starts with dots everywhere.

Not built: per job hold and extend of the quiet limit (Cooper's 9 Dec idea), a Settings editor for the limits.
