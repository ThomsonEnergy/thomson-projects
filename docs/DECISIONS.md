# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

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

## 4 Dec 2026

- Data fix on production: Variation 4 ($964.76) taken off SI3047 (J7002, billed by mistake), back to to bill and unpriced; SI3047 now Fitout claim only, $27,446.00 + GST, PDF rebuilds. No code change. The app has no way to remove a claim from a progress claim yet.
- Google reviews Part A live (item 74b point 7, PR 691 via 707): My review link and QR on Home > My link, review page is one button to Google, migration 20261227000000 on production. Detail: backlog 74, spec A21.
- Release: items 121, 124, 125 live (PR 701). Migrations 20261226000000, 20261228000000, 20261229000000 run on production; backup of the touched tables in schema `backup_20261204` (drop once happy).
- LIVE (straight to `main`, owner: "straight to live"), PR 705, no migration: the Schedule opens on a Week view (Mon to Fri), a click opens the job, right click has the menu, click and hold moves a booking to another day. Detail: spec A37.
- Bug fix into `main`: the wheel did nothing over wide tables, clipped cards and short lists because `style.css` told every box to hold the scroll. Now only boxes that really scroll hold it (comment in `style.css`, `?v=26`).

## 3 Dec 2026

- Address suggestions stopped on 26 Nov 2026: Google refuses both Maps keys (TEops and the website) with BillingNotEnabledMapError. No code fault. Owner turns billing back on in Google Cloud. Steps: `docs/OWNER_TODOS.md`.
- Found (read only): the 30 Nov timesheet push skipped 6 staff (week 23 to 29 Nov, about 240 h not in Xero) because Xero refused the Ordinary Hours (Office) pay item `10a6124a`. Same code pushed fine 23 Nov, so the item changed in Xero. Owner fixes the item or the mapping, then pushes again.
- Docs reshaped so chats read less (owner: "Yes build"): decisions are short lines, one file per backlog item (`docs/backlog/`) and spec section (`docs/spec/`), a code map (`docs/MAP.md`), all kept by `npm run docs` and checked by `npm run check`. Detail: `CLAUDE.md` "Docs", built 126.
- Branches older than 3 Dec 2026 that edit the old `IDEAS_BACKLOG.md`, `PROJECT_SPEC.md` or `DECISIONS.md`: on a clash take `main`'s copy of those three and redo the edit in the item or spec file. Detail: `CLAUDE.md` "Docs", built 126.
- Item 74b point 7 (not built, waiting on yes): reviews are written on Google, TEops asks for no stars or photos, and the $5 is paid only once TEops has read the review from Google. Blocker: Google API access (owner step). Detail: backlog 74.
- Items 124 and 125 merged into `staging` (PR 692), waiting for release night. Item 124's migration renumbered to 20261229000000 after a clash with PR 691; the naming rule is now in `CLAUDE.md` "Migrations".

## 2 Dec 2026

- Built, PR 692 into `staging`: item 124 (invoice shows the stage name and a description, Show every line tick, migration 20261229000000) and item 125 (meetings and weekly repeats on the Schedule, migration 20261228000000). Detail: backlog 124, 125.
- Item 121 built, reviewed (8 faults fixed) and merged into `staging` (PR 686), waiting for release night: backup of `materials`, `material_supplier_links`, `price_changes`, `supplier_price_items` first, then migration 20261226000000. Detail: backlog 121.
- Staging database fixed (bookkeeping only): 4 stray migration versions removed so staging runs migrations by itself again (copy in `backup_20261202.stray_schema_migrations`). The rule is in `CLAUDE.md` "Migrations".
- Owner's four questions answered: invoicing by the quote's payment schedule is item 123 B2, not 121; items 124 and 125 planned; admin, TAFE and training with no job are already on the Schedule. Detail: backlog 123, 124, 125.
- Owner and Cooper walked the whole app: 15 bugs, 23 ideas. B1 to B8 planned as item 123 (waiting on yes); the job plan (Gantt) is item 122 (idea); ideas U1 to U23 wait for the owner to read them. Detail: backlog 122, 123.
- Checked on production, read only (item 100): the hourly cost per person shows low, because company running costs are still $0 and Xero is not linked. Detail: backlog 100, "Checked again 2 Dec 2026".
- LIVE (straight to `main`): item 99 PR 2, the quote's stages and prices save themselves. Backup in `backup_20261202`, migration 20261216120000. Not clicked on the live site: the owner's first quote is the test. Detail: backlog 99.
- Bug fix into `main`, no migration: a stage with anything in it always saves (no name saves as "Stage N"), and stages move up and down (`js/stage-order.js`). Q1043's lost "Solar Panel Swap" lines have to be added again.
