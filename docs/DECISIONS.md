# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

- 17 Dec 2026 (Jasper): backlog 155 built, on `staging`: Build board cards show whose chat is building (`**By:**` line, `check` fails without it on building or on staging items) and an Open pull requests card with names. No migration. Spec A42.
- 17 Dec 2026 (Jasper): Boss's chats get GitHub only, no Supabase or Netlify: they build, merge into `staging` and fix bugs without SQL; database and Netlify work (production migrations, releases) stays in Jasper's chats. `CLAUDE.md` "Two people build", `docs/CLAUDE_CODE_SETUP.md`.

- 17 Dec 2026 (Jasper): Boss builds through his own Claude Code chats with the owner's full say; every item, decision line and PR carries the name of whose chat built it. Rule in `CLAUDE.md` "Two people build", his setup in `docs/CLAUDE_CODE_SETUP.md`, invites in `docs/OWNER_TODOS.md`.

- 17 Dec 2026: backlog 154 idea (owner asked): crew KPIs, six numbers per job and crew worked out by the app (on plan, hours against quote, right first time, closed out, extras written first, client score), weekly meeting and a quarterly team bonus. Detail in the item. Three questions open.

- 17 Dec 2026: release (PR 889): items 145, 146, 147, 149, 151 live. Migrations 20270118000000, 20270119000000, 20270121000000 on production after a backup (`backups.r20261217_*`, drop once happy).
- 17 Dec 2026: backlog 153 (owner): the Plan builder's Solar group is to replace Pylon in the end, built last as its own plan. Nearmap is a subscription direct (per picture only inside OpenSolar or SolarPlus); detail in the item. Still waiting on yes.

- 17 Dec 2026: backlog 153 planned (owner asked): a desktop Plan builder page and Plans dashboard (aerial or uploaded picture to scale, four toolbars, measured runs, counts to quote lines, sheets in the proposal). Replaces 152; 114 keeps the aircon type, stages separate. Waiting on yes.

- 17 Dec 2026: backlog 152 planned (owner asked): a Site plan on any quote (drone or Google Earth picture to scale, trenches, pits, garden lights, movable marks, lines from the plan, a proposal page); item 114 (aircon type) builds on it. Waiting on yes and three questions.

- 17 Dec 2026: backlog 151 Site report: owner said yes to migration 20270121000000, PR 885 merged into `staging`; live at the next release (backup first, stock).
- 17 Dec 2026: backlog 151 built (owner: required, voice yes, no client signature): Site report at clock-out replaces the note box and stock popup; PR 885 into `staging`, waiting on yes to the SQL (migration 20270121000000). Spec A43.

- 17 Dec 2026: plan `Size:` is now hours of chat build time (owner asked: estimates were well off). 49 built items measured: medium ran about 1.3 h not a morning, large about 4 h not a day. New scale in `CLAUDE.md` (small under 1 h, medium 1 to 2, large 3 to 6, very large 10 to 20).

- 16 Dec 2026: owner's rule: nine motion moves to use when building (toggle squash, hold to confirm, magnetic button and six more). Detail in `docs/MOTION.md`, pointers in `CLAUDE.md` and `/code-structure`. Nothing built yet.

- 16 Dec 2026: backlog 151 planned (owner asked): one Site report at clock-out (what I did, what I used, left to do), talk or type, any part goes on the job, replaces the note box (used 0 times in 30 days) and the stock popup. Waiting on yes and three questions.

- 16 Dec 2026: backlog 149 built, on `staging` (owner: yes): Build board, Admin only, Office menu: waiting on you, building and on staging, planned, live, read live from GitHub. Every open item now has a `**Stage:**` line (`npm run docs` adds it). No migration. Spec A42.

- 16 Dec 2026: backlog 147 built (owner: yes), on `staging`: Sign on this device for any variation, Schedule of rates variations get an estimate and a client signature, email to sign, "not signed" in red. Migration 20270119000000 needs a yes for production. Spec A03.

- 16 Dec 2026: backlog 145 built, on `staging` (PR 868): Not available on the Schedule (grey, striped, "Not in till 9am"), repeats weekly, every booking screen asks before booking over it, nobody is notified. Migration 20270118000000 needs production at release. Spec A41.

- 16 Dec 2026: backlog 146 built, on `staging` (owner asked): White Card required for everyone (office too), electrical licence for electricians (not apprentices); red bar until added, rows ready in My licences, red tags on Team. No migration. Spec part B.
- 16 Dec 2026: owner's rule: nine motion moves to use when building (toggle squash, hold to confirm, magnetic button and six more). Detail in `docs/MOTION.md`, pointers in `CLAUDE.md` and `/code-structure`. Nothing built yet.

- 16 Dec 2026: bug fix (owner asked): the job's client phone can be changed in the same "Change address, phone or email" box, with the client card's numbers offered as you type. Spec A17.

- 16 Dec 2026: bug fix (owner asked): a job's site address and client email can be changed again ("Change address or email" in the header); the email is picked from the client card, a new address saves as a client site. No migration. Spec A17.

- 16 Dec 2026: bug fix (owner asked): a job's Client messages card moved from the Feed tab to the Emails tab, beside the job's emails, so nobody writes to the client by mistake; the client-message notification opens Emails. Spec A35.

- 16 Dec 2026: backlog 1 planned (owner asked): Airwallex deposits match themselves to invoices and post to Xero as one-tap lines, fees to 404 Merchant Fees, part payments recorded. Plan in the item file, waiting on yes.

- 16 Dec 2026: backlog 1 (owner): no accountant sign-off needed for payment reconciliation, his yes is enough; try the existing Airwallex key first. Waiting on the merchant fee account code, then the full plan.

- 16 Dec 2026: backlog 1 (owner): all customer money lands in the one Airwallex account; reconciliation to cover bank transfers, card fees as their own line, and one transfer paying several invoices. Detail in the item file. Not built.

- 16 Dec 2026: backlog 150 planned (owner asked): the deposit invoice emails itself to the client (PDF and pay button) the moment a quote is accepted online or marked approved; no migration. Waiting on yes and one question (Xero push).

- 16 Dec 2026: bug fix (owner asked): Settings works on a phone again; the tab strip was pushing every panel 1,400px wide, so cards were cut off and half the tabs could not be tapped. Now one column the width of the screen, tabs scroll sideways.

- 15 Dec 2026: backlog 148 researched (owner asked): Sigenergy sites read straight from the Sigen Cloud API onto Customer equipment, no Node-RED; VRM the same way later. Waiting on the owner to apply for developer access (OWNER_TODOS).

- 15 Dec 2026: backlog 147 planned (owner asked): client signs variations on site on the tech's device or by email; "Schedule of rates" (estimate, billed on actuals) or "Quoted price". Waiting on yes and two questions.

- 16 Dec 2026: bug fix (owner asked): your own staff page now has Add or update my licences, opening Settings > My licences; the empty Licences card no longer sends staff to the Team page, where only admin can add. Spec part B.

- 16 Dec 2026: backlog 145 planned (owner asked): a grey "Not available" block on the Schedule (not in till 9am Thursdays), weekly repeat, every booking screen asks before booking over it. Training with no job is already live (item 125, now archived as live). Waiting on yes.

- 16 Dec 2026: release live (PR 858, `main` at ba16343c): items 122 part 1, 133, 141, 144. Production migrations 20270103000000, 20270115000000, 20270117000000 run and recorded, each matching staging; backup `backups.r20261216_*`. Server parts clicked on the release preview first.

- 15 Dec 2026: item 122 part 1 (the job plan) on `staging`, PR 853 replaced draft PR 813: owner's yes to the SQL, migration now 20270117000000 (20270116 went to item 143), one-day bars drag again. Owner chose it ahead of item 100. Spec A36.

- 15 Dec 2026: bug fix (4 Bugs & Updates reports): job from email fills blanks from the client card (J7123 fixed), one line per signed document and no re-signing unchanged ones (31 repeats deleted, backup kept), booking notes banner, Book people takes several dates. Specs A17, A18, A26, A34.

- 15 Dec 2026: backlog 143 live (owner: yes): leave counts working days only, released on its own ahead of the rest of `staging`. Migration 20270116000000 is on production before 20270115000000 (item 141, still on `staging`): the next release applies 15 out of order.

- 15 Dec 2026: backlog 143 built: leave counts working days only (7.6h), form names the public holidays and the hours, push makes Xero match, Schedule names holidays, How leave works page. Migration 20270116000000 needs a yes before production. Spec A01.

- 15 Dec 2026: backlog 143 (owner): part time and casual staff are not paid public holidays, so a weekday public holiday inside their leave counts as a leave day (all business days); full-timers unchanged. Their "Days you would have worked" box starts at every weekday. Spec A01.

- 15 Dec 2026: backlog 143 built, on `staging`: leave counts working days only (7.6h), form names the public holidays and the hours, push makes Xero match, Schedule names holidays, How leave works page. Migration 20270116000000 needs a yes before production. Spec A01.

- 15 Dec 2026: backlog 143 (owner): a part-timer with no fixed days (Jade) gets one box on the leave form, "Days you would have worked", at 7.6h a day; full-timers stay automatic. Public holidays inside unpaid leave are still paid (Jayse).

- 15 Dec 2026: backlog 144 planned (owner asked): when Admin asks for a licence update the person sees a red bar on every page, no close button, until the new expiry date or file is saved. No migration. Waiting on yes.

- 15 Dec 2026: backlog 141 grows (owner): a Stage list under the three buttons changes stage on the fly (`switch_open_shift` does both); a fresh review's clock-out fixes are in (old page cannot write over an ended shift, missing stages filled). Spec A40.

- 15 Dec 2026: backlog 141 built, on `staging` (PR 838): Packing, Travelling, On site buttons on Home and My Day, tags on Time tab, Timesheets and Invoice actual costs; the break question counts the whole run. Migration 20270115000000. Spec A40.

- 15 Dec 2026: backlog 144 built (PR into `staging`): Admin's Ask to update puts a red bar on every page for that person, no close button, gone when the new expiry date or file is saved. No migration. Spec part B.

- 15 Dec 2026: backlog 143 (owner: "7.6 for all"): contracts say 40h a week including 2 additional hours, so a leave day and an unworked public holiday are both 7.6h; the push changes from 8h to 7.6h in the build. Jade (30h a week) shows 7.6h a day in Xero, owner to check.

- 15 Dec 2026: owner's rule: every reply ends with a status line (where the work is, then Needs input or No further input), now in `CLAUDE.md`. Backlog 141 (Packing, Travelling, On site, plus change stage on the fly) is built and on `staging` (PR 838), waiting for release.

- 15 Dec 2026: backlog 143 planned (owner asked): leave counts working days only (7.6h each), public holidays named on the form, the Leave card and the Schedule, the push corrects Xero when its hours differ, plus a How leave works page. No migration. Waiting on yes.

- 15 Dec 2026: backlog 142 grows (owner): a Next visit task also goes straight onto every open job already at that address; ticking it anywhere ticks every copy. Migration 20270114000000 on production. Spec A13.

- 15 Dec 2026: backlog 142 live (owner: straight to main): Next visit tasks on the job Tasks tab copy onto the next job at the same site or address as "From J...", with photos; ticking the copy ticks the original. Migration 20270113000000. Spec A13.

- 15 Dec 2026: Bugs & Updates tidy (owner): deleted 2 built and live (bell count, item 138; schedule meetings, item 125); Overheads (item 100) and the clocked-in shortcut (item 141, PR 838) in progress; 23 left open with no plan.

- 14 Dec 2026: backlog 141 re-planned to the owner's design: Home shows the job you are clocked into (tap to open it) with three buttons, Packing, Travelling, On site; same row on My Day. No location used. Still waiting on yes.

- 14 Dec 2026: backlog 141 made simpler (owner: "very easy for the guys onsite"): clock in stays one button, the phone works out Packing, Travelling or On site from where it is, then one big button (Leaving now, Arrived on site). Still waiting on yes.
- 15 Dec 2026: fix (J7122): Invoice project opens on the quote's payment schedule with the next payment picked, Other amount takes % or $ inc GST, the STC and BSTC credits always show, and a credit no longer lands on a $0 variation stage. Backlog 123 B2, spec A03.

- 14 Dec 2026: backlog 141 planned (owner asked): every job shift says Packing, Travelling or On site (three buttons on My Day, one tap to move on), shown on the Time tab, timesheet and Invoice actual costs. Migration 20270112000000. Waiting on yes.

- 15 Dec 2026: backlog 140 live (owner: straight to main): who gets each email follows the client card (site bookings contact, Cc on quotes and invoices, job Contacts fill themselves in). Daily planner now adds to plans in progress, spec part M. Spec A34.

- 11 Dec 2026: idea parked (owner): Thomson Energy Wrapped, a year-in-numbers Instagram carousel, waits for Dec 2027 when the whole year is in TEops. Fuel is the one gap (no fuel data in TEops). Backlog 139.

- 11 Dec 2026: fix (PO2035): PO page crashed ("insertAdjacentHTML" of null) on a PO with a bill and a line the bill does not charge for; the "Not on a bill" tag now goes on the item's group heading. `public/js/po-bills.js`.

- 11 Dec 2026: data fix (owner): J7086 archived (invoiced in ServiceM8); its TEops POs PO2035, PO2041, their follow-up tasks, 2 photos and 19 Nov bookings moved to J7102, empty Variation 1 removed (note copied to J7102). Shifts were already on J7102.

- 11 Dec 2026: fix (SI3014): invoice page shows PAID, not OVERDUE, when nothing is left to pay (a credit note or credits took the balance to $0). `public/invoice.html`.

- 11 Dec 2026: fix (J7081 Variation 1): approved variations can be edited (stage re-priced in one step, migration 20270110000000 on production after a backup), Approved on date, a minus quantity becomes a Credit line, the job reloads after approval. Spec A03.

- 11 Dec 2026: backlog 138 live (owner: "build, go to main"): the bell clears itself every minute (replaced, dealt with by anyone, past its date, a week old); tags, comments and money owed stay. "Order gear" no longer notifies. Migration 20270108000000. Spec A20.

- 10 Dec 2026: item 136 live on the owner's word ("push it to main"): credit lines, dollar and percent discounts on variations, a credit variation comes off the next invoice. Production migration 20270104000000 after a backup; not clicked through on staging. Spec A03.
- 10 Dec 2026: item 122 part 1 built, draft PR 813 into `staging`: every job on the Plan, hold, likely quotes, Undo, the Plan under the Pipeline, TAFE sheet upload, crew load from Overheads (`plan_capacity`). Migration 20270109000000 waits on the yes; order with item 100 asked. Spec A36.

- 10 Dec 2026: fix: invoice, PO and statement links on a phone (SI3047): tables stay tables and iPhone text resizing is off inside the shrunk A4 sheet. CSS only, `public/invoice.html`, `po.html`, `statement.html`.

- 10 Dec 2026: backlog 138 planned (owner: 254 on the bell): notifications remove themselves once replaced, resolved by anyone, past their date or a week old news; "Order gear" PO check leaves the bell. Migration 20270108000000. Waiting on yes.

- 10 Dec 2026: backlog 137 grows (owner asked): STC counts fill from the parts picked. Panels get watts on their product sheet (migration 20270107000000, one column), the install year follows the expected install date. Waiting on yes.

- 10 Dec 2026: STC double-entry check done (read only): invoices, Xero, the proposal and options are safe; six gaps on the quote's credits and the job's STC list. Fix planned as backlog 137, waiting on yes.

- 9 Dec 2026: Bugs & Updates page checked against the code: 5 already built ticked off on production with a note each (Gantt, clock-out slider, overheads calculator, week view, client sites). 21 still open, none approved yet. No code changed.

- 10 Dec 2026: Bugs & Updates approval step removed (owner); a daily scheduled Claude task now reads open reports and writes a plan for the owner's yes. Spec part M.

- 10 Dec 2026: item 133 (battery options on a proposal) merged into `staging` (PR 772), migration 20270103000000 run on the staging database. Production at the next release, backup first. Detail in spec A39.

- 10 Dec 2026: backlog 135 overlap check: build it after PR 779 merges (same Create PO code in `supabase-client.js`); no file shared with item 136; its migration takes 20270105000000. Still waiting on yes.

- 9 Dec 2026: backlog 136 planned (owner's answers in): credit lines, dollar and percent discounts on variations, a variation may go negative while the job has that much left to invoice, credits never move stock. Migration 20270104000000. Waiting on yes.

- 9 Dec 2026: fix (J7081): Create PO from Warehouse stock or a vehicle now adds a typed item that is not in Stock (Needs a price, Left after is its count) instead of refusing it; search matches part numbers. Spec A10.

- 9 Dec 2026: fix (J7081): bill reader does the sums in code (line totals, invoice discounts), a carrier's bill lands on its PO whole, new checks `po_differs` and `already_paid`. PO2026 and PO2065 repaired on production. Spec A11c. Backlog 135 opened (PO materials with no stage).

- 8 Dec 2026: item 133 built, PR 772 into `staging`: product sheets, an alternative on the same proposal, the client picks one (checked on the server too), the AI drafts the reasons for a person to review. Waits on the yes to migration 20270103000000. Spec A39 on the branch.

- 8 Dec 2026: plan download forced again on production (owner's yes): all 7,744 active plans re-read on converter 6 by 2:20pm Sydney. On a quote already ticked (Q1047), untick and re-tick its plan options to pick up the new readings.

- 8 Dec 2026: Apple Developer Program approved and paid (order W1590102116, A$149 a year). Next is the 9 setup steps in `docs/IOS_APP.md`; progress in `docs/EXTERNAL_ACCOUNTS.md`, owner steps in `docs/OWNER_TODOS.md`.

- 8 Dec 2026: one-page accounts guide for setting a new hire up in Xero and linking them in TEops, `docs/guides/xero-new-employee.pdf` (5 steps, spec A38).

- 8 Dec 2026: item 134 released to `main` on the owner's word (PR 764, production migration 20270102000000 after a backup; not clicked through on staging first).

- 8 Dec 2026: item 134 built, on `staging`: $5 Google review bonus (policy version 2, admin presses "Posted on Google" on Reviews), first login tour on Home, pop up for anyone with notifications never turned on. Migration 20270102000000. Spec A21, A38.

- 8 Dec 2026: item 131 went straight to `main` on the owner's word ("I need it merged to main"), production migration 20270101000000 run first, not tested on the staging site (local harness and scratch database only). First live run is the test: `docs/OWNER_TODOS.md`.

- 8 Dec 2026: item 131 built (spec A38): New hire makes a 24 hour join link, they set a password, save the app, onboard; Finance told to do Xero. Replaces invite email and set-password adds. Migration 20270101000000. Guide: `docs/guides/iphone-home-screen.pdf`.

- 8 Dec 2026: one-page staff guide for adding TEops to the iPhone home screen, `docs/guides/iphone-home-screen.pdf` (real iPhone screenshots, 4 steps).

**One short line each** (300 characters at most, `npm run check` fails on more): what changed, the item or PR number, and where the detail is. The detail goes in the item or spec file, never here.
Shorthand: "backlog 74" is `docs/backlog/074-*.md`, "built 120" is `docs/archive/backlog/120-*.md`, "spec A25" is `docs/spec/A25-*.md`.

This file holds about the last week (20 KB at most). `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`.
Entries up to 3 Dec 2026 were written long and cut short that day: their full text is in `docs/archive/DECISIONS_2026-11.md` and `DECISIONS_2026-12.md`.

## 10 Dec 2026

- Backlog 100 (owner): exact, not averages. Labour sales priced shift by shift with the invoice code, labour targets per person at their own rate, materials in markup dollars, forecasts only where unknowable and labelled. Detail in the item.
