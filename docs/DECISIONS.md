# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

**One short line each** (300 characters at most, `npm run check` fails on more): what changed, the item or PR number, and where the detail is. The detail goes in the item or spec file, never here.
Shorthand: "backlog 74" is `docs/backlog/074-*.md`, "built 120" is `docs/archive/backlog/120-*.md`, "spec A25" is `docs/spec/A25-*.md`.

This file holds about the last week (20 KB at most). `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`. On a merge clash here or in an archive keep both sides, never one.
Entries up to 3 Dec 2026 were written long and cut short that day: their full text is in `docs/archive/DECISIONS_2026-11.md` and `DECISIONS_2026-12.md`.

## 22 Dec 2026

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

## 21 Dec 2026

- 21 Dec 2026 (Jasper): release PR 1001 live: items 160, 164, 166 and 167 (A, B), migrations 20270128000000, 20270201000000, 20270202000000 on production; feed tables backed up in `backups`.
- 21 Dec 2026 (Cooper): items 166 (feed: who liked, edit own post or comment) and 167 A and B (typed contact role, Tenant, Invoice sent column) built and on staging; migrations 20270201000000 and 20270202000000. 167 C waits for PRs 935 and 936.
- 21 Dec 2026 (Jasper): item 164 built, Build board as a live map (track, sets, report groups by page, PR checks), on `staging`. Plans name report record ids (`CLAUDE.md` Docs, part M); the planner task plans by page. Spec A42, built 164.
- 21 Dec 2026 (Cooper): planned backlog 168 (Leads: Ignore for spam, doubles spotted and merged in one tap, Admin delete from Ignored). One migration, about 1.5 hours. Waiting on Cooper's yes.
- 21 Dec 2026 (Cooper): yes to backlog 166 (feed likes, edit posts and comments) and 167 parts A and B (Tenant and own role on contacts, Invoice sent column); building in `claude/jolly-carson-4fgu50`. Six item 159 reports marked resolved.
- 21 Dec 2026 (Cooper): answers on backlog 166 (Admin cannot edit others' posts; comments editable too, one new RLS update policy) and 167 (Renter becomes Tenant). Both still waiting on the yes.
- 21 Dec 2026 (Cooper): item 159 built and live (PR 983, no migration): booking answers one per line, task titles wrap, Required tick on the job card, no `<text>` in Polish, prompts say Northern Rivers (`agents/prompts/company.js`). Spec A13, A18, A33.
- 21 Dec 2026 (Cooper): planned backlog 166 (feed: who liked a post, edit your own post) and 167 (contact roles and Tenant, Jobs page Invoice sent column, photo zoom after Jasper's PRs 935 and 936), from Cooper's Bugs & Updates ideas. Both waiting on Cooper's answers and yes.
- 21 Dec 2026 (Jasper): item 164 (Build board live map) has its yes and is building in `claude/elegant-lovelace-p22a3k`, into `staging`. Backlog 164.
- 21 Dec 2026 (Jasper): item 164: owner wants no extras on the Build board (yes with a tap, report tick-off, start a chat, push alerts): none saves real time. Plan stays as written, about 6 hours, waiting on yes. Backlog 164.
- 21 Dec 2026 (Jasper): item 164: owner asked if the board can do more than show. Options written in the item: yes with a tap, tick a report off, start a chat from the board, push alerts. Recommended: the first two inside 164. Waiting on his pick. Backlog 164.
- 21 Dec 2026 (Cooper): not doing three of Cooper's Bugs & Updates ideas: AI summary at the top of the job feed (Jasper against it), side by side tabs on the job card, quotes on a Gantt. Do not plan them; to be marked resolved on the Bugs & Updates page.
- 21 Dec 2026 (Jasper): item 164 plan changed: a left to right stage track with a six step line and Next on every card, and groups made by themselves (sets of waiting plans by shared page, open reports by the page they name, 31 of 35 sorted). About 6 hours. Waiting on yes. Backlog 164.
- 21 Dec 2026 (Jasper): item 15 part 2 live (PR 934, migration 20270131000000): active staff gate, sign-in record and alerts, bucket and form limits. Tested on staging first; backup in `backups.r20261221_*`. Part 3 (two-step login) next.
- 21 Dec 2026 (Jasper): the 27 security checks are now standing rules to build by (not a checklist to run each time): never build anything that weakens one. `CLAUDE.md`, "Security rules".
- 21 Dec 2026 (Jasper): item 15 part 1 live on `main` (PR 922). Part 2 built (active staff gate, sign-in record and alerts, bucket limits, form limits), waiting on yes to migration 20270131000000. Dashboard steps in `docs/OWNER_TODOS.md`. Backlog 15, spec A14.
- 21 Dec 2026 (Jasper): item 164 mock-up made for the owner to look at (private artifact, link in the item): real items and wiring on a live map, tap for where it lives and what it touches, with an example Ready to build batch. Still waiting on yes. Backlog 164.
- 21 Dec 2026 (Jasper): Item 163 built, on `staging` (PR 947): a yes on a feature plan sends it to Ready to build, `docs/BATCHES.md` groups ready plans by shared files, a new chat builds a batch. Rule starts at the release. Spec A42, guide `docs/HOW_WE_BUILD.md`.
- 21 Dec 2026 (Jasper): item 164 (Build board live map) will carry the Ready to build pile: own colour, a ring round each batch, Hold and Could join drawn in, Copy on the card. Order flipped: it builds after item 163 (PR 947) merges into staging. Backlog 164.
- 21 Dec 2026 (Cooper): item 160 built (PR 963, into `staging`): new activity dots and days quiet on the Pipeline, Jobs and Quotes lists; feed posts give a dot only when they tag you. Migration 20270128000000. Spec A44.
- 21 Dec 2026 (Cooper): item 123 PR 2 on `staging`: Home > Waiting on us (call requests, Priority emails waiting a working day), 15 min call reminders, 7am email reminder; Home Release bug fixed. No one-off email move needed. Spec A28, backlog 123.
- 21 Dec 2026 (Cooper): staging has a busy fake Pipeline: 15 clients, 26 jobs and quotes in every column, with invoices, bookings and Plan dates. Load or clear with `scripts/staging-demo/` (staging only). How to run: `docs/STAGING.md`.
- 21 Dec 2026 (Cooper): fix: item 62 live (item 123 PR 3, PR 967): pipeline moves done by the database, migration 20270130000000 on production; 21 jobs put right, Awaiting Our Action ones left (owner's B). Backup `backups.r20261221_project_stages`. Spec A06.
- 21 Dec 2026 (Jasper): the iPhone app is called TEops, not TEgo (owner). Rename planned in backlog 3 (one PR, before the first upload to Apple), waiting on yes. Item 7 (calls and texts) still waits on yes; only its last PR needs the app.
- 21 Dec 2026 (Jasper): item 165 owner's prices in: panel as the panel prebuild less rail and panel, DC per metre as now, inverter 4 hours, tile feet $80, over 28 degrees $50 a panel, RCBO $120, battery $1,500, NETCC warranty. Four points open. Backlog 165.
- 21 Dec 2026 (Jasper): Apple Developer membership is switched on (valid through 8 Dec 2027). Owner starting the 9 setup steps in `docs/IOS_APP.md`; steps 1 to 3 put the push keys in Settings > API Keys. Unblocks item 3. `docs/EXTERNAL_ACCOUNTS.md`.
- 21 Dec 2026 (Jasper): correction: the Formbay webhook secret is not needed (the 15 minute check replaced the webhook, spec A25; 0 webhook rows on live). Earlier line today said to paste it: leave the box empty. `docs/OWNER_TODOS.md`.
- 21 Dec 2026 (Jasper): AssemblyAI key saved on live through the fixed Save keys (PR 949), confirmed by name only. Still to paste: the Formbay webhook secret, Photoroom (optional). `docs/OWNER_TODOS.md`.
- 21 Dec 2026 (Jasper): fix: Settings > API Keys Save keys works again (it said "permission denied" since the 24 Nov lockdown); saved by `save-api-keys.js` now. AssemblyAI and the Formbay webhook secret are not saved on live: `docs/OWNER_TODOS.md`. Spec part B.
- 21 Dec 2026 (Jasper): item 165 planned: a rate card for subcontract solar installs (their panels, inverters, rail and batteries; our cable and conduit), run on the item 109 price list engine. Draft prices and five questions in the item. Waiting on yes. Backlog 165.
- 21 Dec 2026 (Jasper): item 164 planned: the Build board becomes a live map (dots and moving strings): tap an item, page or table to see where it lives and what it touches; the list drops to one line each. Build before item 163 (same files). Waiting on yes. Backlog 164.
- 21 Dec 2026 (Cooper): Book people folds past bookings away, one line per day, hold the x to remove (`js/hold-confirm.js`). Live in release PR 1001, spec A34.
- 21 Dec 2026 (Jasper): item 156 live: billable is job hours only (migration 20270122000000, spec A01).
- 21 Dec 2026 (Jasper): staging site is back (down since 15 Dec): `staging` had dropped off Netlify's Branch deploys list, owner added it back; login and Build board names (item 155) click-tested there. Cooper's GitHub and Supabase connections work. Note in `docs/STAGING.md`.
- 21 Dec 2026: backlog 154 (owner): quarterly team bonus yes (share still to set); a call-back is a warranty job, any return to site unless it is billable. Detail in the item.
- 21 Dec 2026: backlog 154 (owner): the team and who does what, now in `docs/BUSINESS_FACTS.md` ("The team"); KPIs set per person in the item; casuals (Andrew, Levi) carry no indirect overheads. Bonus share, call-back rule and Jade's tasks still open.
- 21 Dec 2026 (Jasper): heads up: `docs/IDEAS_BACKLOG.md` (20.2 KB) and this log (19.6 KB) are at their 20 KB limits, and `npm run docs` cannot roll this log (new lines sit above the first day heading). Fix offered in `scripts/docs-index.js`, waiting on yes; until then roll by hand as PR 899 did.
- 21 Dec 2026 (Jasper): item 163 planned: a yes puts a feature plan in a Ready to build pile, batched by shared pages on the Build board, and a new chat builds a batch. No scheduled autobuild (owner). Waiting on yes. Day to day guide for Jasper and Cooper: `docs/HOW_WE_BUILD.md`.
- 21 Dec 2026 (Jasper): item 116 answers: booking warns (never stops), Nathan and Cooper both lodge, API ask emails drafted in Gmail, NSW sites allowed on the cloud environment; CER portal guides found, Essential form still needs screenshots. Waiting on yes to build. Backlog 116.
- 21 Dec 2026 (Jasper): item 157 yes, building E, A, B, C, D. Part E done: `docs/PRIVACY.md` (breach plan, keep-for table, privacy requests) and the three staff drafts at v2 (AI reads shared work systems on notice; consent only for own Gmail, texts, calls). Adviser to confirm.
- 21 Dec 2026 (Jasper): item 15 security sweep run again (27 checks), owner said yes to the fixes and to two-factor for Admin and Finance. Three PRs; part 1 is headers, webhook checks, escapes and dependency fixes. Detail in the item once the repo is private.
- 21 Dec 2026 (Cooper): item 160 (pipeline activity dots) fully planned on live data: only worth-a-look activity counts, orange for the client, clears on open or reply, day one starts clean. Waiting on yes. `docs/backlog/160-new-activity-dots-on-the-pipeline.md`.
- 21 Dec 2026 (Jasper): item 116 replanned: grid application, Formbay and CER portal shown as one Ready to install line before booking, portal emails read themselves, lodge sheet with Fill with Claude (Cooper's Updates idea folded in). No portal API. Waiting on yes. Backlog 116.
- 21 Dec 2026 (Cooper): nine Bugs & Updates reports planned: bugs as item 159 (one fix PR), ideas as items 160 (pipeline activity dots), 161 (My emails), 162 (Urgent); site picker bug closed (PR 880 covers it); item 158 trimmed (Clocked in done by PR 916).
- 21 Dec 2026 (Jasper): docs script guards (PR 937, on top of PRs 939 and 942): a quoted `Touches:` in prose is not read as a Touches line (item 163's row was wrong), a top line with no day fails `check`, and a merge clash in this log or its archive is settled by keeping both sides.
