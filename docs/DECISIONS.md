# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

**One short line each** (300 characters at most, `npm run check` fails on more): what changed, the item or PR number, and where the detail is. The detail goes in the item or spec file, never here.
Shorthand: "backlog 74" is `docs/backlog/074-*.md`, "built 120" is `docs/archive/backlog/120-*.md`, "spec A25" is `docs/spec/A25-*.md`.

This file holds about the last week (20 KB at most). `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`. On a merge clash here or in an archive keep both sides, never one.
Entries up to 3 Dec 2026 were written long and cut short that day: their full text is in `docs/archive/DECISIONS_2026-11.md` and `DECISIONS_2026-12.md`.

## 23 Dec 2026

- 23 Dec 2026 (Jasper): WA fly-in fly-out camp work offered, start July 2027, walk-through 17 Feb 2027. Jasper leans to a separate WA company. What it needs and the get-ready list: `docs/WA_FIFO_WORK.md`, steps in `docs/OWNER_TODOS.md`. No names while the repo is public.
- 23 Dec 2026 (Cooper): backlog 186 gains + New (one button always in view, no type to pick) and the open note beside the list like the Inbox. Out of the ready pile until Cooper's yes to those two. 6 to 7.5 hours.
- 23 Dec 2026 (Cooper): Schedule Week view boxes always cover 6am to 4pm, straight to the site, no migration: one late booking no longer shrinks every bar in the week, it stops at the edge with its real times. The Day board still widens (spec A37).
- 23 Dec 2026 (Cooper): item 177 straight to the site, no migration: Inbox > Mine shows real conversations only, one row per job, search is an icon on a phone (spec A18). The Follow up button with an AI chase is held back as backlog 188 until staging has an AI key.
- 23 Dec 2026 (Jasper): yes to making the TEops repo private (Free plan). Only the owner can flip it: clicks in `docs/OWNER_TODOS.md`; a chat then changes the staging test password. History searched, no keys. `CLAUDE.md`: GitHub does not enforce `check`, chats wait for the tick.
- 23 Dec 2026 (Cooper): backlog 186 also gets a Close button that stays in view on a long Knowledge entry, one open at a time, and a PDF's title opens the PDF. Still ready to build.
- 23 Dec 2026 (Cooper): yes to backlog 187, ready to build: the Urgent tick on feed comments, meeting actions and replies on Updates and ideas (replies there also start notifying people).
- 23 Dec 2026 (Cooper): Knowledge: Edit shows the writing again and every login can edit (Delete as before), straight to the site, no migration. Yes to the rest of backlog 186, ready to build. Spec A32.
- 23 Dec 2026 (Cooper): client portal sign-in tightened, straight to the site, no migration (built 185, spec A35): tries limited per person and place, a code works only on the device that asked, longer temporary passwords. Clients log in as before.
- 23 Dec 2026 (Cooper): a website enquiry only matches a client whose email or phone is exactly the same (a `*` matched anyone; never happened live). Straight to the site, built 183. The portal sign-in got the same exact match (built 184).

## 22 Dec 2026

- 22 Dec 2026 (Jasper): yes to backlog 169 (site report double ups): office clears flags, combined report above the separate ones, costs correct themselves. Ready to build.
- 22 Dec 2026 (Cooper): backlog 186 takes in all three extras: Add a line, photos in a note, favourites. Part B now 5 to 6 hours, one migration. Waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): backlog 186 changed: everyone can edit every Knowledge entry (crew add things on site), Delete stays as now. Old copies and deleted notes can be brought back, typing survives no signal: one migration, 3 to 4 hours. Waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): backlog 186 planned: Edit in Knowledge is broken (hides the text), fix straight to the site; then tap the writing to edit it in place, saves by itself. No migration, about 2 hours. Waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): batch 177 (Inbox > Mine: no notices, one row per job, follow up in one tap) claimed, building in `claude/gallant-ritchie-v6okmp`.
- 22 Dec 2026 (Cooper): item 178 part A built, straight to `main`: the staff check tries again when the database is slow, and emails say why in plain words instead of "Not authorized". Part B (no double sends) waits for PR 935. Spec A18.
- 22 Dec 2026 (Cooper): item 178 part A (no false "Not authorized" when the database is slow) claimed, building in `claude/blissful-bell-aid6ts`. Part B still waits for PR 935.
- 22 Dec 2026 (Cooper): item 180 built: Home on a phone is slim tiles that open one at a time, one card for the job you are on, tags can be ticked off, drag the sections into your own order. No migration. On `staging`, spec A45. Next: "Build batch 181".
- 22 Dec 2026 (Cooper): backlog 182 saved for later, not to build yet: it may feed a bonus scheme with a counter that goes up and down with performance. Any chat planning bonuses, KPIs or scores suggests it (rule in CLAUDE.md).
- 22 Dec 2026 (Cooper): item 180 (short Home page on a phone) claimed, building in `claude/laughing-lovelace-zdec9z`. Item 181 stays in the pile for the next chat.
- 22 Dec 2026 (Cooper): yes to backlog 181 (quick buttons on a job on a phone, photos kept until sent), and the solid blue top on 180's job card. Both ready to build, one chat, 180 first. `docs/BATCHES.md`.
- 22 Dec 2026 (Cooper): backlog 180: the "You're on this job" tile becomes one card with Packing, Travelling, On site, Switch job and Clock out inside it.
- 22 Dec 2026 (Cooper): backlog 181 gains photos kept on the phone until sent (3 to 4 hours, still waiting on Cooper's yes); backlog 180 gains a "You're on this job" tile on Home (about 4 hours). Build 180 and 181 in one chat.
- 22 Dec 2026 (Cooper): backlog 182 planned: ask the crew for missing photos, description or materials from the invoice panel, and a first time score per person (counted against the person asked). One migration, 4 to 5 hours. Waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): backlog 181 changed: Photo offers camera or camera roll with many at once, Call and Email show or ask who first, Directions reads Map. Waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): backlog 181 brainstormed: a row of quick buttons at the top of a job on a phone (Clock, Photo, Post, Call, Directions, Email). No migration, about 2 hours. Waiting on Cooper's answers and yes.
- 22 Dec 2026 (Cooper): yes to backlog 180: Home on a phone as slim tiles, sections each person can reorder in the Edit panel, refreshes by itself, tags can be cleared, red only when overdue, directions. No migration, about 3.5 hours, ready to build.
- 22 Dec 2026 (Cooper): yes to backlog 179: jobs on the client card as a slim tile that opens, plus next booking on each job, tappable site counts, Call and Email, and a save question. About 2 hours, ready to build after PR 935.
- 22 Dec 2026 (Cooper): yes to backlog 178 (bug fix): false "Not authorized" on emails was a database timeout, not permission; plus no double sends. Planned only: Cooper wants the ideas planned one at a time first, builds at the end or in separate chats.
- 22 Dec 2026 (Cooper): yes to backlog 177 (Inbox > Mine: no notices, one row per job, names, search icon, leaves once invoiced, follow up in one tap). Ready to build on Opus 5.5, 3 to 3.5 hours. `docs/BATCHES.md`.
- 22 Dec 2026 (Cooper): backlog 177 answers: an email leaves Mine only once its job is complete and invoiced, no call button. Mockup of names and the search icon shown, waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): five extra ideas for Mine written in backlog 177 (names, leaves when the job moves on, one tap follow up, call button, search as an icon). Waiting on Cooper to pick.
- 22 Dec 2026 (Cooper): backlog 177 planned: Inbox > Mine drops booking and invoice notices nobody answered, one row per job, Follow up in its own group (Cooper's list 81 rows to 29). No migration, 1 to 1.5 hours. Waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): release PR 1053 live: items 158, 161, 162 and 170, migrations 20270206000000 and 20270207000000 on production, so `db push` no longer needs `--include-all`. 96 emails on closed jobs marked Done, listed in `backups.email_threads_closed_20270206`.
- 22 Dec 2026 (Cooper): migration 20270208000000 (item 176) is on production ahead of 20270206000000 and 20270207000000: at the next release `supabase db push` needs `--include-all`. Backups `backups.*_20261222_item176`, drop when happy.
- 22 Dec 2026 (Cooper): item 176 built, straight to `main`: Edit amounts keeps a credit variation on the invoice and shows it. Migration 20270208000000. Spec A22.
- 22 Dec 2026 (Cooper): backlog 176 planned (bug fix): Edit amounts drops a credit variation off a do and charge invoice. No live invoice affected. One function migration, 1 to 1.5 hours, before 174. Waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): the staging database had lost the server's right to run 30 functions (no invoice could be made there); the 6 invoicing needs were granted back by hand, the other 24 are not. Production has them all.
- 22 Dec 2026 (Cooper): item 175 built, straight to `main`: changes made on an invoice after Create now save (Save button on a change, Email saves first), quoted form opens the invoice's own panel. Spec A22.
- 22 Dec 2026 (Cooper): yes to backlog 175 (save changes after an invoice is created), bug fix on Opus, building in `claude/sharp-sagan-z0ozfc`.
- 22 Dec 2026 (Cooper): backlog 175 planned (bug fix): changes made on an invoice after Create are lost (SI3063). Save button appears on a change, Email saves first, the quoted form too. No migration, 1 to 1.5 hours. Waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): batch 161 built, PR 1042: Inbox > Mine and Urgent messages, migrations 20270206000000 and 20270207000000. A closed job closes its emails, except a client email nobody has answered. Specs A18, A20.
- 22 Dec 2026 (Cooper): item 170 built, on `staging` (PR 1041): Hold to change to quote on a job made from a lead by mistake, a quote from a lead picks its client, Create job works with no AI summary. Spec A03.
- 22 Dec 2026 (Cooper): batch 158 built, on `staging`: Schedule bars as long as their hours, hours booked per cell, slimmer Day board that widens by itself. No migration. Spec A37.
- 22 Dec 2026 (Cooper): batch 161 (items 161 and 162: My emails, Urgent messages) claimed, building in `claude/laughing-tesla-jhio6s`.
- 22 Dec 2026 (Cooper): backlog 174 goes to Jasper to build on Fable, as 168 does (Cooper's account has no Fable). `docs/OWNER_TODOS.md`.
- 22 Dec 2026 (Cooper): backlog 174 migration renumbered 20270205000000 (168 had 20270203000000 too). 174 stays its own batch: no file shared with batches 158, 161 or 170.
- 22 Dec 2026 (Cooper): yes to backlog 174 (move PO items off a credited invoice, credit and move in one step, Ask Finance yes). Ready to build, one PR into `staging`. `docs/BATCHES.md`.
- 22 Dec 2026 (Cooper): backlog 173 folded into 174, built together in one PR into `staging`. Credit notes keep the Push to Xero step as today. Waiting on Cooper's answer on Ask Finance and yes. Backlog 174.
- 22 Dec 2026 (Cooper): backlog 174 planned: credit and move PO items in one step (credit just the items, materials only, to Xero by itself; or take them off an invoice not yet in Xero), credit note form gets Materials only and Pick items. Waiting on 2 answers and yes.
- 22 Dec 2026 (Cooper): yes to backlog 170 (Change to quote on a job made from a lead by mistake), ready to build, Opus 5.5; it makes `js/hold-confirm.js`. Backlog 168 left for Jasper to build on Fable.
- 22 Dec 2026 (Cooper): yes to backlog 158 (Schedule bars by hours) and 161 with 162 (My emails, Urgent messages on Home). Ready to build on Opus 5.5 (no Fable on Cooper's account). `docs/BATCHES.md`.
- 22 Dec 2026 (Cooper): backlog 173 planned (bug fix): a PO item billed on an invoice that was credited back in full can move to another job (PO2031, SI3034, J7073 to J7105). One function migration, under an hour. Waiting on Cooper's yes.
- 22 Dec 2026 (Cooper): yes to backlog 172 (variation approver signed by the client). Ready to build; holds behind Jasper's 157 on `quote.html`, may join batch 171. `docs/BATCHES.md`.
- 22 Dec 2026 (Cooper): backlog 172 changes taken in: Part B swapped for the offer on the first variation, approver emailed, client copied on each signed variation, wording in Settings. About 4 to 4.5 hours, 2 PRs. Waiting on yes to build.
- 22 Dec 2026 (Cooper): backlog 172 answers: one job per authority, client may set a limit. Suggested: drop Part B (3 of 18 quotes signed online) for an offer on the first variation, email the approver, copy the client on each. Waiting on yes.
- 22 Dec 2026 (Cooper): backlog 172 planned, variation approver: the client signs once that a named person (Matt on Red Shed J7002) can approve variations, emails go to them, server checks a limit. About 3 to 4 hours, 2 PRs. Waiting on Cooper's 3 answers and yes.
- 22 Dec 2026 (Cooper): item 123 all live: PR 2 (Home > Waiting on us, call and email reminders) went live with the 22 Dec release (PR 1001). Item archived; B7's other tasks in `docs/OWNER_TODOS.md`.
- 22 Dec 2026 (Cooper): yes to backlog 171 (brand spider chart: Settings, the quote, the proposal). Ready to build; Jasper builds it on Fable, after his item 157 is on staging. `docs/OWNER_TODOS.md`.
- 22 Dec 2026 (Cooper): backlog 171 answers in (per brand, Warranty spoke, on the quote, AI first fill, proposal chart as a tick, one chart covers batteries). About 4 to 5 hours, 2 PRs; holds behind Jasper's 157 on quote.html. Waiting on yes.
- 22 Dec 2026 (Cooper): backlog 171 planned, a spider chart on Brand pros and cons (score 0 to 5 per brand on the nine tags, see-through shapes, toggle chips). One small table, about 2 hours. Waiting on Cooper's answers and yes.
- 22 Dec 2026 (Jasper): daily plan: item 169 planned (site report double ups, record 1395fbd1), 2 PRs, waiting on 3 answers and yes. Record d6bc4c34 adds to 154, record 12393183 is in 116.
- 22 Dec 2026 (Jasper): item 165 prices confirmed: panel $99.98, edge protection $26 a metre, inverter $712.73, battery $1,500 with blackout protection. The card is final in the item; the build waits on the yes. Backlog 165.
- 22 Dec 2026 (Cooper): backlog 170 planned, Change to quote on a job made from a lead by mistake (after J7143), plus a quote from a lead picks its client by itself. Waiting on Cooper's yes.
