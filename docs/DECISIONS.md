# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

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

## 7 Dec 2026

- NSW VPP incentive is not ours to claim: Formbay does not cover BESS1 or BESS2, the VPP retailer pays it (GloBird via MAC Trade Services). Fox ESS: GloBird, Origin Loop, Amber, CovaU, ENGIE listed. Item 130 part C is now words on the proposal, no credit. Detail: backlog 130.
- VPP (Q1047): plan data already holds VPP plans (52 of 1,296 on Essential) but unmarked and under-costed; NSW VPP incentive is about $55 a kWh, first 28 kWh, via certificates. Item 130 planned, waiting on yes and two answers. Detail: backlog 130.
- Item 128 follow-up (owner could not find the ticks): they now sit on the quote's bill card under What we are quoting, plus a tick per stage to leave it out of the payback price (switchboard upgrade). LIVE (PR 732, owner: yes). Detail: spec A03.
- Xero Mapping (owner: "do I choose the tax rate in the app?"): picking an account now fills its tax type from Xero's default, differences flagged, and code-less bank accounts no longer offered. LIVE, no migration.
- Release 7 Dec 2026 (PR 726): Gear arrived (127), savings estimate ticks (128), job Summary layout. Migration 20261230000000 on production after a backup (`backups.r20261207_*`). Deploy 8fe3fc46 live.
- Job Summary tab (owner: gaps between cards, long cards): cards now pack upward in columns and long text folds with "Show all"; drag and resize left out. On `staging`, no migration. Detail: spec A17.
- Xero Mapping fix LIVE (owner: "I can't read these"): the Account and Tax type dropdowns were squashed to two letters; each category is now one full-width line, key under the label. `settings.html` only, no migration.
- Item 128 LIVE (owner: "Push to main", no migration): two ticks on a quote's Savings assumptions page, hot water off the controlled load circuit and off-grid figures (no bill, kWh a generator covers shown). Q1047 off-grid: $1,108 saved. Detail: spec A03.
- Q1047 (owner: should run off-grid at no cost): the estimate always keeps the supply charge and buys the hot water (controlled load) from the grid. Item 128 planned, waiting on yes: a "Goes off-grid" answer makes the bill $0. Detail: backlog 128.
- Timesheet push still refused 7 Dec: mapping still holds Office pay item `10a6124a`, nothing in Xero since 23 Nov for 9 staff (all with non-job hours). Owner re-picks Ord. Office in Xero Mapping; plan offered (not built) for the push to check pay items first and say which is wrong.

## 6 Dec 2026

- Item 127 built (PR 717 into staging): Gear arrived photo receives the PO, tick and send, split a quantity, PO closes itself. Migration 20261230000000 on staging, production waits for the yes. Spec A10, backlog 127.
- Item 127 has its yes (owner: "yes to all build now"): a PO closes itself when all arrived and the bill matches, a note with no PO makes one to Stock, sure bills save themselves. Building in `claude/delivery-note-po-workflow-e16r3x`. Detail: backlog 127.
- Item 127 added to (owner): tick lines and send them to another job, Stock or a van in one go; tap a quantity to split it (2 here, 5 there, the rest fills itself). Same control on Create PO, Gear arrived and the PO page. Detail: backlog 127, C2.
- Item 127 planned (waiting on yes and 3 answers): a photo of the delivery note receives the PO, marks back orders and links the invoice; one PO for several jobs and Stock; fixed or open PO and the Close step go. Detail: backlog 127.

## 5 Dec 2026

- Company Vehicle Policy drafted (Claude Doc, waiting on owner's answers and adviser review): driver pays the excess if at fault, weekly clean and stocktake in paid time, fuel card work vehicle only. Detail in backlog 9.
