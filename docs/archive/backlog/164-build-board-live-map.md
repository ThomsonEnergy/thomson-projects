# 164. Build board as a live map: where it lives and what it touches

**Status:** Built 21 Dec 2026 (PR 992), on `staging`, live at the next release. Spec A42.

**Stage:** on staging

**By:** Jasper

**The problem (owner, 21 Dec 2026):** the Build board is hard to understand and too wordy. He wants it like the dashboards "that have moving strings and stuff, looks like a brain": interactive, and explaining where something lives and what it touches. Then: it must be easy to know where a build is at, at any time, and it should group by itself what is best built together and which bugs and updates should be planned together.

**Changed 21 Dec 2026 (owner's two questions: is this the best way to know where a build is at, and will it group things by itself):** the map got a left to right stage track and a progress line on every card, and two kinds of groups made by themselves (waiting plans best built together, reports to plan together). Item 163 is on `staging` (PR 947), so this can start from there.

**What is wrong today:** four columns of text. Every row carries a full Status sentence, the top of the page is a paragraph, and a tapped plan opens as raw markdown. Nothing shows which page an item changes, what else is on that page, or which tables sit behind it: that is only in each item's Touches line and in `docs/MAP.md` (150 KB, written for chats, not people). Reports from Updates and ideas are not on the board at all: 32 open ones have no plan, and nothing says which of them belong together.

**After this build:**

- **Left to right is how far along.** A track runs across the top with seven stops, each with its count: Reported, Planned, Needs your yes, Ready to build, Building, On staging, Live. Every dot sits under its stop, in its stop's colour. The pages, scripts, functions and tables gather underneath, and a string joins each item to each file it touches. The map drifts gently and opens in the same shape each visit.
- **Every plan's card says where it is at.** A six step line (Planned, Your yes, Ready, Building, Staging, Live) with the current step lit, and one "Next" line in plain words: "Next: your yes, or an answer to its question", "Jasper's chat is building it now. PR 935 is open (draft), check green", "Built and on the test site. Next: it goes live at the next release".
- **It keeps itself up to date.** The page reads again every minute while it is open, and a dot that changed stage glides to its new stop. Nothing to reload.
- **Tap anything.** The rest fades, its strings light up with small lights running along them, and the card says in plain words:
  - an item: where it is at, who has it, the pages it lives in, the other plans on those pages, and a Read the plan button;
  - a page, script or function: what it is for (its header comment), what it loads and calls, which tables it uses, every item touching it, and the reports about it;
  - a table: what writes it, what reads it, and the items touching those files.
- **Lights always run on what is in progress** (building and on staging), so the busy part of the app is seen at a glance.
- **Ready to build is on the map.** A batch (item 163) is a ring round its plans. Tap one: the card shows the batch, its hours and model, and the Copy button with the line to paste into a new chat. A Hold is an amber string to the item being built on the same file, with that person's name. A Could join is a dashed ring on the waiting plan.
- **Waiting plans are grouped by themselves: "Best built together".** Plans waiting on a yes that name the same page sit together in a thin ring named by that page, and the list shows each set first with its plans, its hours and a Copy yes button ("Yes to items 58, 113, 114 and 153"). A plan's card says what it is best built with. Say yes to a set and it lands in Ready to build as one batch.
- **Reports are grouped by themselves: "Plan together".** Every open bug or idea from Updates and ideas that has no plan yet is a small dot under the Reported stop (a bug is filled, an idea is a ring), tied by a string to the page it is about. Reports about the same page sit in one ring named by the page. Tap one: the card says "Next: one chat plans it with the 2 other reports about Pipeline", what the person typed, the plans and builds already on that page, and a Copy button with the line that has a new chat plan the whole group.
- **The list is one line per item**, slim, on the left, in six groups in track order (Reported, Planned and ideas, Needs your yes, Ready to build, Building and on staging, Live), with Your to-dos and Open pull requests where they are now. The Status sentence moves into the card.
- **Search flies to it.** Type an item number, a page, a table or a report.
- **The plan reads properly:** headings, bullets and bold, not raw text.
- **Phone:** the list first, as now. Tapping an item opens the map flown to it with its card. A Map button shows the whole thing; pinch zooms.

**Plan (five parts):**

1. **The data, written by `npm run docs`** (`scripts/code-map.js`, `scripts/docs-index.js`).
   - `code-map.js` already works out the wiring for `docs/MAP.md`. It also writes it as `docs/MAP.json`: every page, script, function, shared file, table and RPC with its one line description, and the links (loads, calls, reads, writes).
   - `docs-index.js` already holds every item's full file list (item 163 reads it for the batches). It also writes that list for every open and built item to `docs/TOUCHES.json`.
   - `npm run check` fails when either is out of date, the same as `docs/MAP.md`. Nothing to keep by hand.
2. **The function** (`get-build-board.js`, `_shared/build-board.js`, `netlify.toml`).
   - Reads the two new files and `BUGS_AND_UPDATES.md` with the six it reads after item 163 (GitHub on live, the deploy's own copy on staging, so all three go in `included_files`). Staging's `TOUCHES.json` wins for an item that is further along on staging.
   - A new `buildMap` in `_shared/build-board.js` joins items to files by name (`project.html`, `js/x.js`, `fn x`, `_shared/x`). A file a plan names that does not exist yet is a hollow "new" dot. Still `requireAdmin`: the app's wiring is never a public file.
   - Each open pull request gets its item (the "Item 157" in its title) and its `check` result (one more GitHub call per open PR, eight today).
3. **The groups** (`_shared/build-board.js`, new `docs/PAGE_WORDS.json`).
   - **Sets of waiting plans** (`makeSets`, beside item 163's `makeBatches`): one set per page that two or more waiting plans name (failing a page, a script or function), the most shared first, each plan in one set. The four big shared files never make a set. Hours are the plans' `Size:` lines added up, shown only when every plan in the set is sized.
   - Why not item 163's own rule: a batch also joins plans through a third plan (A with B, B with C), which is right for the few plans that have a yes (no two chats on one file) but over all 36 waiting plans it makes one lump of 17. A set is always part of one batch, so a yes to a whole set becomes exactly one batch.
   - **Groups of reports** (`groupReports`): the open and in progress reports in `BUGS_AND_UPDATES.md` that no plan names. Each is sorted to a page by its words: first the "Page/feature" line the person typed, then its title, matched against the page names in `docs/MAP.json` and a short "also called" list in `docs/PAGE_WORDS.json` (job card, gantt, emails, homepage, the job card's tabs). No page found: the "No page named" group. First run on the real reports (21 Dec 2026): 31 of 35 sorted, 4 with no page named.
   - A report leaves Reported when a plan names its record id (the first 8 characters, as items 158, 161 and 162 do) or its exact title, or when it is ticked resolved on Updates and ideas.
   - Why words and not AI: it is free, instant and needs no key, and staff keep typing the page in their own words. An agent that reads each report as it is filed would sort the last few better but needs a key, a migration and its own test set: later, only if "No page named" grows.
4. **The map** (new `public/js/build-map.js`, new `public/css/build-board.css`, new `public/js/vendor/d3-force.js`).
   - Drawn on one canvas (works inside the native wrap). Layout by d3-force, saved into the repo (about 17 KB, nothing loaded from an outside site). Seeded, so the same data gives the same picture.
   - Tap, drag a dot, scroll or pinch to zoom, search, tap a stop on the track. Still when the device asks for reduced motion, and paused when the tab is hidden.
5. **The page and the rules** (`public/build-board.html`, `CLAUDE.md`, spec part M).
   - List on the left, map in the rest, each scrolling on its own. The page keeps the login, the role check and the load; the drawing lives in the new script.
   - Motion from `docs/MOTION.md`: tab pill glide on the group buttons, skeleton handoff while it loads, search expand on the search box, the card grows from the dot tapped (origin-aware), a dragged dot swings its strings (velocity tilt).
   - The plan text formatter (headings, bullets, bold, code), escaped first.
   - One line in `CLAUDE.md`: a plan written from a report names its record id in the Status line. The daily planner's prompt (spec part M) gets the same line and one more: when it plans a new report it plans the whole group, every open report about the same page.
   - One pass at build time over the reports already covered by a plan or a build that never named them (item 160 built what the three Pipeline reports ask for): the build chat lists them and the owner says which to tick off.

**With item 163:** merged into `staging` on 21 Dec 2026 (PR 947). This build starts from `staging` on top of it. Nothing of 163 is redone: the batches, the Hold and Could join notes and the Copy line come from `docs/BATCHES.md` as 163 writes them, and the map only draws them.

**Mock-up (21 Dec 2026, owner asked to see it):** a clickable mock-up with the real items, reports and wiring (728 file dots, 163 items, 32 reports) is a private artifact on Jasper's Claude account: https://claude.ai/artifact/7g3WLqmPELBMC7kwyS2LbN. Not app code, nothing merged. What it settled:
- The track, the six step line and the "Next" line (above). The first version put each stage in its own patch with no order, which showed what a build touches but not where it is at.
- Sets and report groups as thin rings named by their page, with Copy on each in the list and on the card.
- Strings to the four big shared files pull less, so the stops hold. Lights run on everything building and on staging.
- Names: the busiest files always, pages from a closer zoom, everything when zoomed right in.
- Picking a stage in the list shows the whole map with that stage lit; tapping a stop on the track zooms to it.
- Phone: tapping an item in the list opens the map flown to that item, with the card above the List and Map switch. The stage row keeps the chosen stage in sight.
- The mock-up's `map.js` (drawing, track, tap, drag, zoom, search, the cards, the plan formatter) is the starting point for `public/js/build-map.js`: read it from the artifact. Its report sorting was a hand list of words; the build reads page names from `docs/MAP.json`.
- The Ready to build batch in it (items 4 and 158) is an example only: nothing has that stage yet. The self refresh is not in the mock-up (it is a fixed copy of the data).

**Could also act, not only show (owner asked 21 Dec 2026: "is this the most we can do from TEops"). Owner's answer the same day: only if it saves time or makes it better, so none of it. Left out. Kept here so the next chat does not offer it again:** none saves real time, because Copy already makes a yes or a new chat one paste, and a report can be ticked off on Updates and ideas today.
- **Yes with a tap.** A Yes button on a plan or a set writes the approval into the item file on `main` (Stage, and Status with the date and the name from the login), the way `sync-bugs-to-repo.js` already writes the reports file with the same `GITHUB_TOKEN`. Admin only. The index and `docs/BATCHES.md` must follow by themselves (the function rewrites them with the shared code, or a GitHub Action runs `npm run docs` on `main`), or the next chat's `check` fails on a stale index. About 1.5 hours more.
- **Tick a report off from its card.** The same update Updates and ideas does (`bug_reports.status`), then the sync. Admin only. About half an hour more.
- **Start the chat from the board** (Plan this group, Build this batch). Possible: a Claude scheduled task can be started by a call from a Netlify function with the line as its text, and hands back a link to the session (checked against the Claude Code docs 21 Dec 2026: one token per task, research preview, runs count against the Claude plan, 100 starts an hour). Needs that token in Netlify, and the session runs with nobody watching, so its questions wait in the Claude app. It brushes the decision in item 163 (no chat that builds by itself, for now): this is a button the owner presses, not a timer, but it is his call. Its own item if wanted, plans first and builds later. Item 91 (Sparky builds through GitHub Actions) is another road to the same place.
- **Tell the owner instead of him looking:** a push when something needs his yes, lands on staging or a check goes red. Needs a timed function and a table to remember the last state (a migration). Later.
- **Stays in a chat:** a release to live, and any yes on SQL, money or stock.

**Not in this build:** nothing is edited from the board (it stays read only), a yes is still said in a chat (the Copy yes button only saves typing), reports are not changed from the board, and open pull requests are not joined to files.

**Done means:**
- Open Office > Build board on a laptop: the map fills the window, the track across the top shows seven stops with counts, and there is no paragraph at the top.
- Tap an item that is being built: its stop on the track lights up and the card shows the six steps with Building lit, who has it, and its PR with the check tick.
- Open Needs your yes: the list starts with Best built together. Tap a plan in a set: its card names the plans it is best built with, and Copy yes puts "Yes to items ..." on the clipboard.
- Open Reported: reports sit in groups named by page. Tap one: the card says which reports to plan with it and Copy puts the plan line on the clipboard. A report a plan names is not there.
- Tap the `schedule.html` dot: the card says it is a page, what it loads, calls and which tables it uses, every item touching it and the reports about it. Type `invoices` in search: the map flies to the table.
- On a phone: the list shows first, tapping an item opens the map at that item with its card, and pinch zooms.

Touches: `public/build-board.html`, `public/js/build-map.js` (new), `public/css/build-board.css` (new), `public/js/build-map-list.js` (new), `public/js/vendor/d3-force.js` (new), `public/css/motion.css` (new), `public/js/motion.js` (new), `netlify/functions/get-build-board.js`, `netlify/functions/_shared/build-board.js`, `netlify/functions/_shared/build-map.js` (new), `netlify/functions/_shared/github-docs.js` (new), `scripts/code-map.js`, `scripts/docs-index.js`, `netlify.toml`, `docs/MAP.json` (new, written by `npm run docs`), `docs/TOUCHES.json` (new, written by `npm run docs`), `docs/PAGE_WORDS.json` (new), `scripts/steps/build-board.js`, `CLAUDE.md`, `docs/spec/A42-build-board.md`, `docs/spec/part-M-bugs-and-updates-board.md`, `docs/MOTION.md`.

Overlaps: none building. Item 163 (the same Build board files) is on `staging`. PR 877 (item 1, draft) has a one line `?v=` bump on `build-board.html` and a line in `netlify.toml`. Item 91 (Sparky changes the app, waiting on a yes) reads the same reports but names none of these files.

Kind: feature into `staging`. No migration. No money, stock, RLS or payroll.

Size: large, about 6 hours, one PR, plus a likely small second PR for what the owner's look on staging finds. Five parts, so it splits into agents (`docs/BUILD_ORCHESTRATION.md`): the page and map to `ui-builder`. The owner's own time: about 15 minutes on staging, and a look over the list of reports to tick off.

Test on staging: login `admin@staging.test`. Office > Build board. Tap an item in the list, open Needs your yes and tap Copy yes on a set, open Reported and tap a report, tap a page dot, search `invoices`. No keys needed: the staging site reads the docs and the reports file it was built from.

Simpler: nobody reads a Status sentence to learn where an item stands (its place on the track says it), asks a chat what a build touches (tap it), works out which plans to say yes to together (the sets), reads 32 reports to find the ones about one page (the groups), or reloads the page to see if a build moved. No toggle and no manual step: the map is written by the `npm run docs` every PR already runs, and the reports file is rewritten by the app at every report. Copy yes is a button and not automatic because the yes is the owner's decision.

Best model: Opus 5.5, effort high, because it is a feature build with no database, money or stock.
