# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

**One short line each** (300 characters at most, `npm run check` fails on more): what changed, the item or PR number, and where the detail is. The detail goes in the item or spec file, never here.
Shorthand: "backlog 74" is `docs/backlog/074-*.md`, "built 120" is `docs/archive/backlog/120-*.md`, "spec A25" is `docs/spec/A25-*.md`.

This file holds about the last week (20 KB at most). `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`. On a merge clash here or in an archive keep both sides, never one.
Entries up to 3 Dec 2026 were written long and cut short that day: their full text is in `docs/archive/DECISIONS_2026-11.md` and `DECISIONS_2026-12.md`.

## 23 Dec 2026

- 23 Dec 2026 (Cooper): item 197 keeps everything today's Tasks do, as a checked list in the plan; Before leaving ticks are kept off the invoice's work note. Mock-ups 25 to 29. Backlog 197.
- 23 Dec 2026 (Cooper): a saved Site report should be editable, stock and job cost following the change. New item 198, for Jasper to confirm, after item 169 is live. Backlog 198.
- 23 Dec 2026 (Cooper): item 197 Save and complete report (from Gear used) is a one second hold, not an undo, because completing takes stock and costs the job. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 keeps all six quick buttons plus Gear used, drops the Gear used box on the phone, and its buttons say Save and keep adding / Save and complete report. Mock-ups 19 to 21. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 Installer summary uses headings, Included green, Not included red, Watch for amber, no ticks or crosses. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 brings the job's one Notes field from Details to the job page: anyone edits it in place, it saves by itself and keeps old copies. Mock-ups sent. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 Gear used puts the text box, Say it and Photo first; the tiles are one closed line under them. Only what is unclear is asked, as buttons. Mock-ups sent. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 cable tile asks kind, then cores (4C+E marked 3 phase) or colour, then size; breakers and isolators ask poles. Mock-ups sent. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 gear tiles take lengths or metres (cable metres or whole roll), turned into the unit Stock counts in. Found: 18 m typed against a 100 m roll item takes 18 rolls today. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 gains quick tiles in the Site report's What did you use: Conduit, RCBO, GPO and so on, then common sizes or Custom; each person edits their own. Mock-ups sent. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 keeps Jasper's clock-out and Site report exactly as they are: Gear used on the job only opens that same report early. Mock-ups 4 and 5 dropped. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 planned, waiting on yes: the job page built around the crew's day (checklist and scope open at the top, gear lines sorted into Before leaving, Photo, Gear used and Clock at the thumb, one clock-out screen). Mock-ups sent. Backlog 197.
- 23 Dec 2026 (Cooper): yes to items 17 (with its one trigger) and 196, both ready to build. Not yet: Cooper says when. 196 waits for Jasper's items 15 and 157, then 17. Backlog 17, 196.
- 23 Dec 2026 (Cooper): item 17 planned in full: 16 fixes in one PR (crew details, incidents, chat, office), and new item 196 for the 10 on pages Jasper is changing. UX 130 and 131 moved to item 168. Waiting on yes. Backlog 17, 196.
- 23 Dec 2026 (Cooper): item 37 (one brain, many workers) is left for Jasper to continue planning, with what is left and a suggested order in the item. Backlog 37.
- 23 Dec 2026 (Cooper): yes to item 167 part C (photo zoom), ready to build, Cooper says when; it no longer waits for PRs 935 and 936. Item 37 rechecked: 1 of 9 parts built, 2 partly there, 6 to build. Backlog 167, 37.
- 23 Dec 2026 (Cooper): item 122 parts 2 and 3 (book from the job plan, jobs nearby) are left for Jasper to plan further, he has his own idea for them. Backlog 122.
- 23 Dec 2026 (Cooper): money work is left to Jasper on Fable, Cooper's chats do not plan or build it (`CLAUDE.md`, "Two people build"). Item 17 rechecked: 10 of 47 already fixed, 28 left for Cooper, the 9 money ones are new item 195.
- 23 Dec 2026 (Cooper): live work comes off the open board: items 77, 99, 103, 112, 121 and 124 checked live and archived, 152 archived (replaced by 153); 2, 17, 37, 74, 101, 122, 127 and 167 renamed to what is left. Only 169 is really on `staging`.
- 23 Dec 2026 (Cooper): built 194, straight to `main`: a show password eye in every password box (client portal, staff login, join link, Settings). Spec A51.
- 23 Dec 2026 (Cooper): yes to item 194 (show password eye), straight to the site, building in `claude/sleepy-goldberg-69xt4t`, ahead of Jasper's items 15 and 165. Backlog 194.
- 23 Dec 2026 (Cooper): item 194 planned, waiting on yes: a show password eye inside every password box (client portal, staff login, join link, Settings). The portal's "Type it again" box stays (Cooper). Mockups sent. Backlog 194.
- 23 Dec 2026 (Cooper): "push it live": batch 193 released (closed tiles on a phone for the job card, the quote steps, Settings My Profile and Timesheets). Laptop unchanged, no migration. Item 169 still held on `staging`. Spec A50, built 193.
- 23 Dec 2026 (Cooper): batch 193 (closed tiles on a phone: job card, quote steps, Settings My Profile, Timesheets) claimed, building in `claude/adoring-pascal-ykf1n9`, ahead of Jasper's item 15 on Cooper's yes (version numbers only). Backlog 193.
- 23 Dec 2026 (Cooper): yes to item 193, all three parts, ready to build: closed tiles on a phone for the job card, the quote steps, Settings My Profile and Timesheets. Tiles stay open until tapped closed; Home stays one at a time. Backlog 193.
- 23 Dec 2026 (Cooper): item 193 planned, waiting on yes: Home's closed tiles on the job card on a phone (6 screens to about 1.4), then the quote steps (12.8 screens), Settings My Profile and Timesheets. Mockups made. Backlog 193.
- 23 Dec 2026 (Cooper): release live without item 169: items 179, 180, 181, 186, 187, 189 and 191, migrations 20270211000000 and 20270214000000 on production. 169 (site report double ups) stays on `staging` until its AI read is tested; how it goes live later: backlog 169.
- 23 Dec 2026 (Cooper): the "supplier bills need a PO" line is on the main Purchase Orders page too, in place of a note on every order from that supplier (added to built 191). Spec A10.
- 23 Dec 2026 (Cooper): built 191: Create purchase order at the top of a job's Purchase Orders tab, orders that need someone first, closed ones folded, one line for supplier bills with no PO; add buttons moved up on six more lists. On `staging`. Spec A10.
- 23 Dec 2026 (Jasper): item 192 planned, waiting on yes: the job's Variations tab becomes a full page worksheet (list left, time, materials, markup, discounts and notes changed in place, prices saved). Mockup sent. Backlog 192.
- 23 Dec 2026 (Cooper): yes to item 191 (add buttons at the top of a list) with one "supplier bills need a PO" line on a job's Purchase Orders tab; building now in `claude/sweet-mendel-q6lj07`, ahead of item 174. Backlog 191.
- 23 Dec 2026 (Cooper): item 191 planned, waiting on yes: add buttons go to the top of a list (job Purchase Orders first, then the PO page, Settings lists, Incident actions, Documents on a phone). Mockups made. Backlog 191.
- 23 Dec 2026 (Cooper): batch 181 built, into `staging`: Urgent on comments, meeting actions and report replies (migration 20270214000000), last 5 jobs in search, quick buttons on a job on a phone with photos that wait for signal. Spec A20, A48, A49.
- 23 Dec 2026 (Cooper): Batch 186 built, into `staging`: Knowledge entries are edited by tapping the writing, saved by themselves, with old copies, Recently deleted, Add a line, photos and stars; everyone edits, only the adder and pricing roles delete. Migration 20270211000000. Spec A32.
- 23 Dec 2026 (Cooper): item 179 built, on `staging`: every job and quote on the client card in one slim tile, found by J number, site or name, and unsaved client changes ask to save first. Spec A47.
- 23 Dec 2026 (Cooper): item 190 built, straight to `main`: after a failed Email owners run the button sends only to the ones that failed, and one that may have gone is named, not sent again. Spec A28.
- 23 Dec 2026 (Cooper): item 190 (Email owners) goes ahead of Jasper's PR 935 after all, as a bug fix straight to `main`, building in `claude/blissful-bell-aid6ts`. A note goes on PR 935.
- 23 Dec 2026 (Cooper): yes to backlog 190, ready to build: after a failed Email owners run, the button sends only to the ones that failed. Goes into `staging` after Jasper's PR 935.
- 23 Dec 2026 (Cooper): item 179 (every job on the client card) goes ahead of Jasper's PR 935 on Cooper's yes, building in `claude/fervent-rubin-tnjugy`. The overlap on `clients.html` is small, settled in PR 935 when it next takes in `main`.
- 23 Dec 2026 (Cooper): batch 181 (187 Urgent everywhere, 189 last 5 jobs in search, 181 quick buttons on a job on a phone) claimed, building in `claude/confident-brahmagupta-bhxaf9`.
- 23 Dec 2026 (Cooper): item 178 part B built, straight to `main`: an email Gmail has taken never shows as failed, and the Gmail sync finishes the job and sender. Item 190 noted: Email owners resends to everyone after a failure. Spec A18.
- 23 Dec 2026 (Cooper): batch 186 (Knowledge: edit in place, history, photos) claimed, building in `claude/ecstatic-knuth-omer30`.
- 23 Dec 2026 (Cooper): item 178 part B (no double sent emails) goes ahead of Jasper's PR 935 on Cooper's yes, building in `claude/blissful-bell-aid6ts`. The overlap is a few lines, settled in PR 935 when it next takes in `main`.
- 23 Dec 2026 (Cooper): yes to backlog 189, ready to build: click the empty Search everything box and your last 5 jobs opened from it are there, on laptop and phone. No migration. Built with 181 and 187 in one chat (batch 181).
- 23 Dec 2026 (Jasper): WA company liability written up: a claim stops at the WA company unless a guarantee is signed, the director is personally on the hook (tax, super, safety) or the paperwork blurs the two companies. What protects it: `docs/WA_FIFO_WORK.md`.
- 23 Dec 2026 (Jasper): item 169 on staging (PR 1128, migration 20270210000000, yes to the SQL): a day's site reports read together, doubles counted once or flagged. Production starts flag only (`site_report_doubles_auto` off). Spec A43.
- 23 Dec 2026 (Jasper): WA company name still open. Payroll tax grouping follows control, not the name, so a different name does not avoid it. Using the Thomson Energy logo with the WA company's own legal name on everything is allowed. Options in `docs/WA_FIFO_WORK.md`.
- 23 Dec 2026 (Jasper): WA company plan: a sister company under the Thomson Energy brand, own ABN, Xero file, workers comp and licence; east coast stand-ins invoiced across; TEops shared for roster and paperwork first, WA money by hand in its Xero. `docs/WA_FIFO_WORK.md`.
- 23 Dec 2026 (Jasper): WA camp work: retention is not confirmed. The principal contractor said 10 to 15%, Jasper expects the usual 5% limit. Ask for the percent, the limit and the release date in the package. `docs/WA_FIFO_WORK.md`.
- 23 Dec 2026 (Jasper): WA camp work costed: every paid hour is billable; on-costs add about 20% to the wage; the charge rate needs to be about 1.6 times the wage to clear 20%; retention holds most of the profit to the end. Method: `docs/WA_FIFO_WORK.md`, no dollar figures while the repo is public.
- 23 Dec 2026 (Jasper): item 165 (subcontract install rate card) claimed, building in `claude/vigilant-cannon-x955i5`, not waiting for item 157 on Jasper's say: the overlap is one script tag on two pages. Backlog 165.
- 23 Dec 2026 (Jasper): item 165 approved and on the ready to build pile: the subcontract solar install rate card, billed by itself from the card. Held until item 157 (PR 935) is on staging. NETCC warranty years to check before the link goes out. Backlog 165.
- 23 Dec 2026 (Jasper): WA fly-in fly-out camp work offered, start July 2027, walk-through 17 Feb 2027. Jasper leans to a separate WA company. What it needs and the get-ready list: `docs/WA_FIFO_WORK.md`, steps in `docs/OWNER_TODOS.md`. No names while the repo is public.
- 23 Dec 2026 (Cooper): backlog 186: no to a new add form and to the note beside the list; the "+ Add new" button there now is only made easy to see (blue, top right, always in view). Ready to build again, 5 to 6 hours.
- 23 Dec 2026 (Cooper): Schedule Week view boxes always cover 6am to 4pm, straight to the site, no migration: one late booking no longer shrinks every bar in the week, it stops at the edge with its real times. The Day board still widens (spec A37).
- 23 Dec 2026 (Cooper): item 177 straight to the site, no migration: Inbox > Mine shows real conversations only, one row per job, search is an icon on a phone (spec A18). The Follow up button with an AI chase is held back as backlog 188 until staging has an AI key.
- 23 Dec 2026 (Jasper): yes to making the TEops repo private (Free plan). Only the owner can flip it: clicks in `docs/OWNER_TODOS.md`; a chat then changes the staging test password. History searched, no keys. `CLAUDE.md`: GitHub does not enforce `check`, chats wait for the tick.
- 23 Dec 2026 (Cooper): backlog 186 also gets a Close button that stays in view on a long Knowledge entry, one open at a time, and a PDF's title opens the PDF. Still ready to build.
- 23 Dec 2026 (Cooper): yes to backlog 187, ready to build: the Urgent tick on feed comments, meeting actions and replies on Updates and ideas (replies there also start notifying people).
- 23 Dec 2026 (Cooper): Knowledge: Edit shows the writing again and every login can edit (Delete as before), straight to the site, no migration. Yes to the rest of backlog 186, ready to build. Spec A32.
- 23 Dec 2026 (Cooper): client portal sign-in tightened, straight to the site, no migration (built 185, spec A35): tries limited per person and place, a code works only on the device that asked, longer temporary passwords. Clients log in as before.
