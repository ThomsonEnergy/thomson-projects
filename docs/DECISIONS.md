# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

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
- Backlog 100 (owner): a monthly report of minimum billable hours and materials sales for break even, 6% and 12%, with actuals from job data (hours clocked at sell rate, gear put on jobs), never invoices; Xero beside it as a lagging check. Run on the 1st. Waiting on yes.
- Backlog 100 model settled (owner): indirect labour is the same dollars on every job hour; every business cost is a line with a "to overheads %" (the rest is indirect labour, out of labour sales; overheads come out of materials sales). Final plan in the item, waiting on yes to build.
- Backlog 100 (owner): wages are a forecast from today's team, never Xero history; Xero only for non-wage running costs. Proposed, not agreed: each indirect line carries a "covered by materials %", rates held by the month, a missed TAFE day flagged for rebooking.
- Backlog 100 checked against 122: TAFE is counted twice in the calculator today (typed days plus clocked share); one source agreed, the Schedule bookings. 100 builds first and provides `overhead_capacity()` for the plan; the On the tools tick stays. Owner to upload Xero reports.
- Backlog 122: every question answered (SAA kinds are PV, Battery and SPS, worked out from the job; one holder a day is enough; Big Johnny is an ex employee to come out of Overheads; likely quotes a striped extra). Waiting on the owner's yes to build part 1.
- Backlog 122 (owner): TAFE bookings made from the sheet show the unit code on the Schedule ("TAFE: CD0007"). Detail: backlog 122.
- Backlog 122: a real TAFE sheet read (one per apprentice, weeks down, Mon to Fri across, unit codes mark TAFE days, 40 days in the sample). Reader rules written in the item; no more needed from the owner for the TAFE upload.
- Backlog 122 (owner's idea): upload TAFE's yearly spreadsheet on the team member and its dates become TAFE bookings, blocking the person and their capacity. Waiting on a real sheet from the owner. Detail: backlog 122.
- Backlog 122 (owner): TAFE and training come off the plan's capacity from the Schedule's own bookings (the weekly TAFE repeat, item 125), with a flag when the calculator has training days and no TAFE day is booked. Detail: backlog 122.
- Backlog 122 (owner): the plan's crew capacity comes from the Overheads calculator (billable people, days a week), the Plan's own on-tools ticks go; a job says who is needed (anyone, licensed electrician, SAA kinds, named staff). Detail: backlog 122.

## 9 Dec 2026

- Backlog 122 (the job plan) planned in three parts with the owner's answers: on hold reasons, Undo, likely quotes, drag from Pipeline onto the plan, flexible windows and fixed builder starts, book from the bar. Waiting on yes.

## 8 Dec 2026

- Backlog 100 widened (owner): indirect split between labour and materials sales by what was invoiced, materials sales needed a month for break even, 6% and 12%, net profit from Xero by month, casuals get no leave or public holidays, data from 1 Oct 2026 only. Waiting on yes.
- Item 133: on Q1047 the Sigenergy option against the Fox 27 kWh is "10s-27" (10 kW energy controller, 3 of the 10 kWh modules). No open questions left; waiting on the owner's yes to build.
- Item 133: "throughput" means grid pass-through to the backup side, not warranty: Sigenergy Gateway 63 A whatever the inverter, Fox limited to its inverter (43 A on 10 kW). Recorded as a brand point in the item file.
- Backlog 133 widened (owner's answers): three parts, product sheets (part numbers, CEC listed, usable kWh, STCs) and brand pros and cons in Settings, options the client picks on the proposal, then a read-only AI pick per job. Waiting on yes.
- Backlog 133 planned (owner, Q1047): one proposal shows the recommended battery (Sigenergy) and an alternative (Fox ESS) with price, saving and payback, why we recommend it, and the client picks when accepting. Migration, touches accepted price. Waiting on yes.
- Fix (item 132): plan credits are counted only when the words are about a bill credit; points, gifts, vouchers, refer a friend and donations stay in words; yearly only when the period sits beside the amount; biggest of each kind, not the sum. Converter 6. Spec A03.
- Item 132 live (owner: push to main): a plan's published credits are read into dollars and counted on plan options, NSW VPP incentive shown as first year only, and the proposal says we only read public information, have no affiliation and cannot help with a VPP. Spec A03.
- Backlog 129 parts 7 to 9 built (migration 20261231000000): same packing slip refused on any PO, extras need a tick, slip and invoice pick the PO, Don't know leaves gear Unallocated. Live (owner yes, straight to main, backup first). Detail in spec A10.
- Item 130 live (owner: push to main): plan finder marks VPP and battery plans, a tick shows only those, a plan's evening export window is costed with a battery, NSW VPP incentive is a line on the proposal. A typed export window now sells below the buy rate too. Spec A03.
- Backlog 129 first drop live (owner: straight to main): PO lines show items and dollars per place, place totals, Split button, Send asks how many, job shows its share in items, Not for TEops. No migration. Parts 7 to 9 next.
- Backlog 129 gains parts 8 to 10 (owner): invoice and packing slip pair both ways and pick the PO, "Don't know" receives gear as Unallocated for the office, "Not for TEops" removes an emailed bill from a PO. Plan only.
- Backlog 129 gains part 7 (owner): the same packing slip cannot be received twice. Checked at the photo across the supplier's POs, same file caught, extras over the order need a tick, database enforces it. Needs a migration.
- Backlog 129 planned (owner, after PO2075): a PO shows where every item went in items and dollars, one visible Split, Send asks how many, a job shows only its own share. No migration. Waiting on the yes.
