# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

**One short line each** (300 characters at most, `npm run check` fails on more): what changed, the item or PR number, and where the detail is. The detail goes in the item or spec file, never here.
Shorthand: "backlog 74" is `docs/backlog/074-*.md`, "built 120" is `docs/archive/backlog/120-*.md`, "spec A25" is `docs/spec/A25-*.md`.

This file holds about the last week (20 KB at most). `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`. On a merge clash here or in an archive keep both sides, never one.
Entries up to 3 Dec 2026 were written long and cut short that day: their full text is in `docs/archive/DECISIONS_2026-11.md` and `DECISIONS_2026-12.md`.

## 24 Dec 2026

- 24 Dec 2026 (Cooper): item 201 built, on `staging` (PR 1239): two crew lists on every job (Before you leave, On site checklist), one Add task screen, one task panel, Tasks page one line per task. Migration 20270216000000. Spec A13, item 201.

## 23 Dec 2026

- 23 Dec 2026 (Cooper): item 205 planned, waiting on yes: standing meetings (Wednesday meeting, Friday toolbox) booked once for a group on the Schedule. Built in one chat with 204. One question open: a job booked over a meeting. Backlog 205.
- 23 Dec 2026 (Cooper): item 204 planned, waiting on yes: Regular hours on the staff page (late starts, early finishes, the reason), set once and grey every week. The grey time and pop-up are already live (spec A41) but nobody has used them. Backlog 204.
- 23 Dec 2026 (Cooper): gear entry (202) is now screens only, no money or stock, so his exception to the money rule is gone. Cable by the metre (new 203) and editing a saved report (198) go to Jasper on Fable.
- 23 Dec 2026 (Cooper): his chats and their agents use `xhigh` (Extra) at most, never `max`. Items 198, 201 and 202 changed; rule in `BUILD_ORCHESTRATION.md`.
- 23 Dec 2026 (Cooper): items 197 to 202 were planned at medium effort, so the chat that builds each one checks its plan against the live code before writing any (the note is at the top of each item).
- 23 Dec 2026 (Cooper): builds 3 (197) and 4 (202, 198) approved, each marked ready when the one before is on `staging`. Cable in Stock is priced per metre but counted in rolls: build 4 sets it up as Cable from a list he checks (202).
- 23 Dec 2026 (Cooper): item 201 (Tasks) approved, ready to build beside 199 and 200. A saved Site report can be edited by its writer for two weeks and by the office until invoiced (198). My Day and Stock drawn (197).
- 23 Dec 2026 (Cooper): the four builds (items 197 to 202) all go to the test site first, weekends too, live only when he says release. Tasks page mock-ups drawn (201).
- 23 Dec 2026 (Cooper): items 197 to 202 sorted into four builds, all Cooper's, none waiting on Jasper. Item 199 ready with 200. Gear entry (202) and report edits (198) are his own exception to the money rule, on Opus max. Backlog 197.
- 23 Dec 2026 (Cooper): suggested build order for items 197 to 201: four builds, three Cooper's and one (gear entry and report edits) Jasper's. Waiting on yes. Backlog 197.
- 23 Dec 2026 (Cooper): item 199 is now Timesheets only, mock-ups approved: a missed day opens filled in with the finish time blank, and a past day needs one to save. My Day, Tasks and Stock moved to item 201.
- 23 Dec 2026 (Cooper): item 200 (over 12 hours pop-up) approved, ready to build. Item 197: the Home line stays closed on a laptop. Item 199: Timesheets mock-ups drawn, pay side untouched.
- 23 Dec 2026 (Cooper): Add buttons go at the top of a list, beside the heading; the bottom only where it makes more sense (line by line forms). Rule in CLAUDE.md, mock-ups in backlog 197 redrawn.
- 23 Dec 2026 (Cooper): new item 200, a pop-up asks "is that right?" before more than 12 hours is saved for a day. Backlog 200, waiting on yes.
- 23 Dec 2026 (Cooper): item 199 keeps every function each page has today; anything touching money or how hours are saved goes to Jasper on Fable. Backlog 199.
- 23 Dec 2026 (Cooper): new idea, item 199: Timesheets, My Day clock in, Tasks and Stock in the same style as the new job page. Pay run side is Jasper's. Backlog 199.
- 23 Dec 2026 (Cooper): item 197 laptop mock-ups redrawn on the real pages: the job header stays as it is, Home gets one closed line. Backlog 197.
- 23 Dec 2026 (Cooper): item 197, Home stays as it is and gets one card (today's Before you leave list), only when booked. On site list is one line until packed. Backlog 197.
- 23 Dec 2026 (Cooper): item 197, the job page keeps all its tabs in view (no More), and the phone keeps closed tiles for all but the crew lists and summary. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 compared with the live site line by line: what was missing (booking notes, two jobs a day, Switch, photo sending) is now in the plan. Backlog 197.
- 23 Dec 2026 (Cooper): item 197, all tasks sit together: Other tasks goes straight under the two crew lists, laptop and phone. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 final mock-ups, phone and laptop, are in `docs/mockups/197/`. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 has one kind of task: gear is an ordinary task or subtask on the Before you leave list, with one Add task screen and one opened panel everywhere, ticking rules as now. Mock-ups 40 to 42. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 adds tasks on one screen, What needs doing and What do they need to bring; leave the first empty to just bring gear, no heading. Gear is entered like Gear used and takes no stock. Mock-ups 33 to 35. Backlog 197.
- 23 Dec 2026 (Cooper): item 197 shows the crew two lists and nothing moves between them: work is a task on On site, its gear sits under it and is ticked in Before you leave. Next visit tasks carry with their gear. Mock-ups 30 to 32. Backlog 197.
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
- 23 Dec 2026 (Cooper): batch 193 built and on `staging`: closed tiles on a phone for the job card, the quote steps, Settings My Profile and Timesheets. Laptop unchanged, no migration. Spec A50, built 193.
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
