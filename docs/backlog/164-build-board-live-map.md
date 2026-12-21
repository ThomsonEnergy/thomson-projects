# 164. Build board as a live map: where it lives and what it touches

**Status:** Planned 21 Dec 2026 (owner asked). Waiting on the yes. Builds after item 163 (PR 947) merges.

**Stage:** waiting on you

**By:** Jasper

**The problem (owner, 21 Dec 2026):** the Build board is hard to understand and too wordy. He wants it like the dashboards "that have moving strings and stuff, looks like a brain": interactive, and explaining where something lives and what it touches.

**What is wrong today:** four columns of text. Every row carries a full Status sentence, the top of the page is a paragraph, and a tapped plan opens as raw markdown. Nothing shows which page an item changes, what else is on that page, or which tables sit behind it: that is only in each item's Touches line and in `docs/MAP.md` (150 KB, written for chats, not people).

**After this build:**

- **The map fills the screen.** Every item is a dot with its number. Every page, script, function and table is a smaller dot. A string joins an item to each file it touches. The whole thing drifts gently and opens in the same shape each visit, so a person learns where things sit.
- **Colour is the stage.** Needs you, ready to build, building, on staging, planned, live. No sentence to read.
- **Ready to build is on the map (owner asked, 21 Dec 2026).** Plans with a yes have their own colour. A batch (item 163) is a ring drawn round its plans, which already hang off the same page dot. Tap a plan or its ring: the card shows the batch, its hours and model, and the Copy button with the line to paste into a new chat. A Hold is an amber string from the batch to the item being built on the same file, with that person's name. A Could join is a dashed ring on the waiting plan that shares the file.
- **Tap anything.** The rest fades, its strings light up with small lights running along them, and a short card says in plain words:
  - an item: who is building it, the pages it lives in, the other items on those same pages, and a Read the plan button;
  - a page, script or function: what it is for (its header comment), what it loads and calls, which tables it uses, and every item touching it with its stage and name;
  - a table: what writes it, what reads it, and the items touching those files.
- **Lights always run on what is being built**, so the busy part of the app is seen at a glance.
- **The list is one line per item**, slim, on the left: number, title, name. The five groups stay (Needs you, Ready to build with its batches and Copy buttons, In progress, Planned, Live) with Your to-dos and Open pull requests where they are now. The Status sentence moves into the card.
- **Search flies to it.** Type an item number, a page or a table name.
- **The plan reads properly:** headings, bullets and bold, not raw text.
- **Phone:** the list first, as now. Tapping an item shows its own small web (the item, the files around it, the tables beyond). A Map button shows the whole thing; pinch zooms.

**Plan (four parts):**

1. **The data, written by `npm run docs`** (`scripts/code-map.js`, `scripts/docs-index.js`).
   - `code-map.js` already works out the wiring for `docs/MAP.md`. It also writes it as `docs/MAP.json`: every page, script, function, shared file, table and RPC with its one line description, and the links (loads, calls, reads, writes).
   - `docs-index.js` already holds every item's full file list (item 163 reads it for the batches; the index shows four names, then "+8 more"). It also writes that list for every open and built item to `docs/TOUCHES.json`.
   - `npm run check` fails when either is out of date, the same as `docs/MAP.md`. Nothing to keep by hand.
2. **The function** (`get-build-board.js`, `_shared/build-board.js`, `netlify.toml`).
   - Reads the two new files with the six it reads after item 163 (`docs/BATCHES.md` is one of them) (GitHub on live, the deploy's own copy on staging, so both go in `included_files`). Staging's `TOUCHES.json` wins for an item that is further along on staging.
   - A new `buildMap` in `_shared/build-board.js` joins items to files by name (`project.html`, `js/x.js`, `fn x`, `_shared/x`). A file a plan names that does not exist yet is a hollow "new" dot. Still `requireAdmin`: the app's wiring is never a public file.
3. **The map** (new `public/js/build-map.js`, new `public/css/build-board.css`, new `public/js/vendor/d3-force.js`).
   - Drawn on one canvas (works inside the native wrap). Layout by d3-force, saved into the repo (about 20 KB, nothing loaded from an outside site). Seeded, so the same data gives the same picture.
   - Tap, drag a dot, scroll or pinch to zoom, search. Wiring strings between files and tables are drawn only for the tapped dot, so the default view is not a hairball.
   - Still when the device asks for reduced motion, and paused when the tab is hidden.
4. **The page** (`public/build-board.html`).
   - List on the left, map in the rest, each scrolling on its own. The page keeps the login, the role check and the load; the drawing lives in the new script.
   - Motion from `docs/MOTION.md`: tab pill glide on the group buttons, skeleton handoff while it loads, search expand on the search box, the card grows from the dot tapped (origin-aware), a dragged dot swings its strings (velocity tilt).
   - The plan text formatter (headings, bullets, bold, code), escaped first.

**With item 163 (changed 21 Dec 2026):** item 163 has its yes and is being built now in PR 947 (Jasper, branch `claude/admiring-mccarthy-2ozp2i`), on these same files. So the order is 163 first: this build starts from `staging` once PR 947 has merged and is built on top of it. Nothing of 163 is redone: the batches, the Hold and Could join notes and the Copy line come from `docs/BATCHES.md` as 163 writes them, and the map only draws them.

**Mock-up (21 Dec 2026, owner asked to see it):** a clickable mock-up with the real items and wiring (728 dots, 163 items) is a private artifact on Jasper's Claude account: https://claude.ai/artifact/7g3WLqmPELBMC7kwyS2LbN. Not app code, nothing merged. What it settled:
- Each stage gathers in its own patch of the map (needs you on the left, in progress on the right, live round the outside). Strings to the four big shared files pull less, so the patches hold.
- Lights run on everything in progress: building and on staging.
- Names: the busiest files always, pages from a closer zoom, everything when zoomed right in. No headings drawn on the map.
- Phone: tapping an item in the list opens the map flown to that item, with the card above the List and Map switch.
- The mock-up's `map.js` (drawing, tap, drag, zoom, search, the card, the plan formatter) is the starting point for `public/js/build-map.js`: read it from the artifact.
- The Ready to build batch in it (items 4 and 158) is an example only: nothing has that stage yet.

**Not in this build:** nothing is edited from the board (it stays read only), and open pull requests are not joined to files (GitHub would need one more call per PR).

**Done means:**
- Open Office > Build board on a laptop: the map fills the window and drifts, the list is one line per item, and there is no paragraph at the top.
- Tap item 158 in the list: the map flies to it, the rest fades, its strings light up and the card names `schedule.html` and who has it. Read the plan opens with headings and bullets, not raw text.
- Tap the `schedule.html` dot: the card says it is a page, what it loads, calls and which tables it uses, and lists every item touching it.
- Type `invoices` in search: the map flies to the invoices table and shows what writes and reads it.
- A plan with its yes shows in the Ready to build colour with a ring round its batch. Tap it: the card shows the batch, hours and model, and Copy puts the build line on the clipboard.
- On a phone: the list shows first, tapping an item shows its own small web, the Map button shows everything and pinch zooms.

Touches: `public/build-board.html`, `public/js/build-map.js` (new), `public/css/build-board.css` (new), `public/js/vendor/d3-force.js` (new), `netlify/functions/get-build-board.js`, `netlify/functions/_shared/build-board.js`, `scripts/code-map.js`, `scripts/docs-index.js`, `netlify.toml`, `docs/MAP.json` (new, written by `npm run docs`), `docs/TOUCHES.json` (new, written by `npm run docs`), `scripts/steps/build-board.js`, `docs/spec/A42-build-board.md`.

Overlaps: item 163 (Jasper, building in PR 947, branch `claude/admiring-mccarthy-2ozp2i`) is on the same four Build board files, `scripts/docs-index.js` and `netlify.toml`: build this after PR 947 merges into `staging`, on top of it. PR 877 (item 1, draft) has a one line `?v=` bump on `build-board.html` and a line in `netlify.toml`.

Kind: feature into `staging`. No migration. No money, stock, RLS or payroll.

Size: large, about 4 hours, one PR, plus a likely small second PR for what the owner's look on staging finds. Four parts, so it splits into agents (`docs/BUILD_ORCHESTRATION.md`): the page and map to `ui-builder`. The owner's own time: about 10 minutes on staging.

Test on staging: login `admin@staging.test`. Office > Build board. Tap an item in the list, tap a page dot, search `invoices`, tap Read the plan, tap a Ready to build plan and its Copy button. No keys needed: the staging site reads the docs it was built from.

Simpler: nobody reads a Status sentence to learn where an item stands (the colour says it), asks a chat what a build touches or what else is on that page (tap it), or checks two plans for a shared page before saying yes (they hang off the same dot). No toggle and no manual step: the map is written by the `npm run docs` every PR already runs.

Best model: Opus 5.5, effort high, because it is a feature build with no database, money or stock.
