# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

**One short line each** (300 characters at most, `npm run check` fails on more): what changed, the item or PR number, and where the detail is. The detail goes in the item or spec file, never here.
Shorthand: "backlog 74" is `docs/backlog/074-*.md`, "built 120" is `docs/archive/backlog/120-*.md`, "spec A25" is `docs/spec/A25-*.md`.

This file holds about the last week (20 KB at most). `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`. On a merge clash here or in an archive keep both sides, never one.
Entries up to 3 Dec 2026 were written long and cut short that day: their full text is in `docs/archive/DECISIONS_2026-11.md` and `DECISIONS_2026-12.md`.

## 21 Dec 2026

- 21 Dec 2026 (Cooper): not doing three of Cooper's Bugs & Updates ideas: AI summary at the top of the job feed (Jasper against it), side by side tabs on the job card, quotes on a Gantt. Do not plan them; to be marked resolved on the Bugs & Updates page.
- 21 Dec 2026 (Jasper): item 164 plan changed: a left to right stage track with a six step line and Next on every card, and groups made by themselves (sets of waiting plans by shared page, open reports by the page they name, 31 of 35 sorted). About 6 hours. Waiting on yes. Backlog 164.
- 21 Dec 2026 (Jasper): item 15 part 2 live (PR 934, migration 20270131000000): active staff gate, sign-in record and alerts, bucket and form limits. Tested on staging first; backup in `backups.r20261221_*`. Part 3 (two-step login) next.
- 21 Dec 2026 (Jasper): the 27 security checks are now standing rules to build by (not a checklist to run each time): never build anything that weakens one. `CLAUDE.md`, "Security rules".
- 21 Dec 2026 (Jasper): item 15 part 1 live on `main` (PR 922). Part 2 built (active staff gate, sign-in record and alerts, bucket limits, form limits), waiting on yes to migration 20270131000000. Dashboard steps in `docs/OWNER_TODOS.md`. Backlog 15, spec A14.
- 21 Dec 2026 (Jasper): item 164 mock-up made for the owner to look at (private artifact, link in the item): real items and wiring on a live map, tap for where it lives and what it touches, with an example Ready to build batch. Still waiting on yes. Backlog 164.
- 21 Dec 2026 (Jasper): item 164 (Build board live map) will carry the Ready to build pile: own colour, a ring round each batch, Hold and Could join drawn in, Copy on the card. Order flipped: it builds after item 163 (PR 947) merges into staging. Backlog 164.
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

## 20 Dec 2026

- 20 Dec 2026 (Jasper): item 157 answers: turnover about $2.8m so the Privacy Act is by choice; production shows the surveillance notice and AI consent are not loaded and nobody has consented; Email owners never used. Detail in the item. Waiting on yes.
- 20 Dec 2026 (Jasper): build orchestration: Fable recommended for planning and risky parts; when the account cannot run Fable (Cooper's is credits only) the chat and agents fall back to Opus at max. `docs/BUILD_ORCHESTRATION.md`.
- 20 Dec 2026 (Jasper): big builds (3 or more parts) now split: Fable plans, subagents build each part with a set model and effort (ui-builder, supabase-builder, servicem8-integrator). `docs/BUILD_ORCHESTRATION.md`, `.claude/agents/`.
- 20 Dec 2026 (Cooper): fix: item 123 PR 1 live: Schedule's Clocked in now is one line (B5), the Formbay battery task is before the job and ticks itself (B7), Polish Undo stays (B8); B6 was already done. PRs 2 and 3 wait on yes. Backlog 123.
- 20 Dec 2026 (Cooper): backlog 158 planned from Cooper's idea "Schedule page improvements": Week bars sized by hours (6:00 to 4:00), hours per cell, Clocked in now as a one-line strip (Schedule and Team), slimmer Day board. Waiting on yes. `docs/backlog/158-schedule-page-easier-to-read.md`.
- 20 Dec 2026 (Jasper): Cooper's Claude account is `sales@`, his GitHub and Supabase logins are `cooper@`; a chat on `sales@` is Cooper's (`CLAUDE.md`, "Two people build"). His GitHub connection works.
- 20 Dec 2026 (Cooper): Supabase connector connected and checked (live project and staging branch visible, `select 1` on staging). Only the staging site is left, Jasper's Netlify step in `docs/OWNER_TODOS.md`.
- 20 Dec 2026 (Cooper): setup check: repo, `check`, GitHub push and Auto ticked; Supabase connector missing and staging site "Not Found". New cloud environment `thomson-projects` for the staging hosts. `docs/OWNER_TODOS.md`, `docs/CLAUDE_CODE_SETUP.md`.
- 20 Dec 2026 (Jasper): Boss is a nickname, his name is Cooper: `CLAUDE.md`, the setup file and the to-do now say Cooper (older log lines say Boss, same person). His GitHub login is added to the repo as a collaborator.
- 20 Dec 2026 (Jasper): `ThomsonEnergy` on GitHub is a personal account, not an organisation: Boss is added as a collaborator on the repo (Settings > Collaborators), no People page. `docs/OWNER_TODOS.md` and `docs/CLAUDE_CODE_SETUP.md` corrected.
- 20 Dec 2026 (Jasper): privacy law check of TEops and the website (owner asked): no privacy policy or collection notice, marketing email with no unsubscribe, two public photo buckets, staff notices still draft. Plan in `docs/backlog/157-privacy-law-compliance.md`, waiting on yes and four answers.

## 17 Dec 2026

- 17 Dec 2026 (Jasper): bug found: every timesheet entry is marked billable, admin and shed time too. Rule: billable is job hours only. Plan in `docs/backlog/156-billable-only-on-job-hours.md`.
- 17 Dec 2026 (Jasper): found the TEops repo is public on GitHub; checked it is safe to make private (nothing needs it public). Owner's call, steps and the three checks after in `docs/OWNER_TODOS.md`. Also: `main` has no rule making `check` required.
- 17 Dec 2026 (Jasper): changed the same day: Boss's Claude gets Supabase too (he needs fixes run straight away), so his chats do everything on his yes, production included; only Netlify dashboard jobs come to Jasper. `CLAUDE.md` "Two people build", `docs/CLAUDE_CODE_SETUP.md`.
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
