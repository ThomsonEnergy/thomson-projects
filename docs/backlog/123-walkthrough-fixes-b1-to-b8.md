# 123. Walkthrough fixes, B1 to B8

**Status:** PR 1 and PR 3 (B1) live, PR 2 (B3, B4) on `staging` for release night. Left: the owner to name other unneeded tasks (B7).

**Stage:** on staging

**By:** Cooper

**Summary:** Walkthrough fixes (B1 to B8): pipeline moves by the database (item 62), the invoice follows the quote's payment schedule, call requests and unanswered Priority emails stay in front of people, Schedule page clocked-in line, Open PO the default, the Formbay task before the job, Polish Undo stays

**High lead time:** Y (item 62's, PR B only) · **Depends on:** None

**Was headed:** Walkthrough fixes, B1 to B8 (planned 2 Dec 2026, waiting on yes)

From the owner's walkthrough with Cooper (2 Dec 2026). Causes checked in the code and read only on production.

- **B1 Jobs do not move along the pipeline by themselves.** **Live 21 Dec 2026 (PR 3, PR 967, built 62, spec A06).** Was: Item 62 as planned (three browser-only checks become database triggers, the stuck jobs put right). The list of stuck jobs is from 9 Nov and is re-checked at build time.
- **B2 The Invoice tab asks for a percentage.** **Built 15 Dec 2026 as a bug fix (J7122), straight to `main`, spec A03.** The quote's payment schedule is saved (`payment_milestones`: label and percent) but the claim panel in `project.html` never reads it. Fix: the panel lists the schedule, shows which rows are already invoiced (worked out from what has been claimed), and has the next one picked with its amount; one tap raises it. The percentage box stays underneath for anything off the schedule. No migration.
- **B3 A call request can be missed.** The alerts did fire for the 30 Nov requests (one when each came in, one "not done" at 7 am next day), and the same person had asked twice. They were lost among other notifications. Fix: a "Waiting on us" strip at the top of Home for Admin, Finance and Sales with each open call request (name, time asked for, tap to call, Called), there until it is done; a reminder 15 minutes before the time asked for, not only the next morning; a second request from the same phone joins the first.
- **B4 A Priority email can sit unanswered.** Production: 222 Priority threads with no reply, 132 of them over 30 days old (back to August), so the box is never empty and a new one (18 Nov) is hidden. Fix: one-off, Priority threads with no reply and nothing new for 30 days go to All (owner's yes, reversible, a list first); from then on a Priority thread a customer is waiting on for a working day shows on the same Home strip and in the 7 am reminder, to whoever it is assigned to, else Admin and Sales.
- **B5 Schedule page** **Built 20 Dec 2026 (PR 1):** one line "4 clocked in: names" that opens a list on a click (`renderClockedInNowCard(el, { compact: true })`); Team keeps the full card. Was:, "Clocked in now" squashes the schedule.** The card sits in the page head, which never scrolls (`schedule.html`); the Plan view hides it. Fix: one line ("4 clocked in: names"), opens on a click.
- **B6 New POs default** **Already done before 20 Dec 2026:** the choice was removed; a PO with no lines is Open, one with lines is fixed (`poTypeForRows` in `po-lines.js`). Was: to "Lines known now".** `poTypeChoiceHtml` in `supabase-client.js` has `fixed` ticked. Fix: Open PO is the default; a PO made from a supplier quote or a scanned invoice stays fixed (its lines are known).
- **B7 Tasks in the wrong place.** **Built 20 Dec 2026 (PR 1):** new battery jobs get "Create the Formbay battery form (BSTC) from the STCs tab" as a before-the-job task that does not hold the booking; it ticks itself when a form is made or linked on the job (`formbay-sync.js`). The compliance documents now come back from Formbay by themselves, so that half of the old task is gone. Other tasks: the owner still to name them. Was: "Create the Formbay battery job" is a handover task (`template-job-tasks.js`). Fix: it is a before-the-job task on new jobs, and it ticks itself when the form is made from the job's STCs tab (item 101). Jobs already under way are not changed. Other tasks the owner finds unnecessary: he names them.
- **B8 Polish** **Built 20 Dec 2026 (PR 1):** after Polish, Polished and Undo stay until the text is typed over or the box is emptied by sending. Fix spelling keeps the 8 second message. Was: Undo vanishes after 8 seconds** (`MSG_MS` in `writing-help.js`). Fix: after Polish, Undo stays until the text is sent or typed over.

Done means: (1) on a job quoted 10/50/40 with the deposit paid, Invoice shows the schedule with 50% picked and its dollar amount, and one tap raises it; (2) a website call request shows on Home for a Sales login until Called is tapped; (3) Home shows a Priority email left a working day, and it goes when someone replies; (4) Schedule on a laptop: the clocked-in line is one row and the day board has the room; (5) Create PO opens with Open PO ticked; (6) press Polish, wait 30 seconds, Undo is still there; (7) item 62's six checks.

Touches: `project.html` (the claim panel moves out to a new `js/invoice-claim.js`, the item 62 calls removed), `js/supabase-client.js` (PO default, clocked-in card, item 62 deletions), `home.html` (a new `js/waiting-on-us.js`), `schedule.html`, `tasks.html`, `my-day.html`, `dashboard.html`, `js/assets.js`, `js/writing-help.js`, `js/formbay-card.js`, `netlify/functions/remind-leads.js`, `send-notifications.js`, `create-invoice.js`, `_shared/template-job-tasks.js`, the website callback intake, one migration (item 62's triggers and job moves).
