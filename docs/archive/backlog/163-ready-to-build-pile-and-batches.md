# 163. Ready to build pile, batched by shared pages

**Status:** Built 21 Dec 2026, on `staging` (PR 947), waiting for release. No migration. The rule starts at the release. Spec A42.

**By:** Jasper

**The problem (owner, 21 Dec 2026):** a yes is said in a plan chat and that chat builds, on its own. Nothing shows which approved plans touch the same pages, so two plans for one page get built in two chats, each paying for its own read of the page, its own proof run and its own staging test. On 21 Dec 2026: 61 open items, 39 waiting on the owner, and 39 of the 52 with a `Touches:` line name `project.html` or `supabase-client.js`. The yes itself lives only in the chat that heard it.

**Decided (owner, 21 Dec 2026):** an approved plan goes into a ready to build pile and a new chat builds it. Plans that touch the same pages are grouped and built together. No scheduled chat that builds by itself, for now.

**The flow after this build:**
1. Idea: a new chat writes the plan (as now). Stage `waiting on you`.
2. Yes: said in the plan chat. That chat marks the item `ready to build` and stops. It does not build.
3. The Build board shows the pile in batches. Each batch says how long and which model.
4. A new chat builds one batch: one branch, one PR, the items one after the other.
5. Staging test, then release (as now).

Bug fixes skip the pile: the fix chat builds on the yes and goes all the way, as now.

**Plan:**

1. **The `ready to build` stage** (`_shared/build-board.js`, `scripts/docs-index.js`).
   - `STAGES` gets `'ready to build'` with its own column key `ready`.
   - On the yes to a feature plan, the plan chat sets Stage `ready to build`, starts the Status with "Approved <date> (<first name>). Ready to build.", writes the decision line and merges that as a docs PR into `main`. A plan with an open question never gets the stage.
   - `npm run check` fails a `ready to build` item that has no `Touches:` line naming a file, no `Done means` list, or no `Kind:`, `Size:` or `Best model:` line. So a chat starting cold always has what it needs.

2. **Batches, written by `npm run docs`** (`scripts/docs-index.js`, new file `docs/BATCHES.md`).
   - A new written file, not a column in the index: `docs/IDEAS_BACKLOG.md` was at its 20 KB limit when this was planned (PR 939 has since cut its Touches column to 4 files).
   - Two `ready to build` items are one batch when their `Touches:` lines share a page, script or function (`.html`, `.js`, `.css`). The four big shared files (`project.html`, `supabase-client.js`, `settings.html`, `style.css`, the `SHARED_FIRST` list) do not count, or everything would be one batch. An item that names only those four links on them. Chains join: A with B and B with C is one batch.
   - A batch is named by its lowest item number ("Batch 158"), so naming any item in it finds it.
   - Each batch line carries: the items in build order (number order), the files they share, the hours (from each `Size:` line, added up), and the strongest `Best model:` and effort among them.
   - Two notes worked out the same way: **Hold** (a file is also named by an item at Stage `building`, with that item's number and its `By:` name) and **Could join** (a `waiting on you` item that shares a file: say yes to it first and it builds in the same chat).
   - A batch over 6 hours is marked long. The build chat takes the first items up to about 6 hours and leaves the rest in the pile.
   - `npm run check` fails when `docs/BATCHES.md` is out of date, the same as the index.

3. **The board shows the pile** (`get-build-board.js`, `_shared/build-board.js`, `build-board.html`).
   - Five columns, left to right: Waiting on you, Ready to build, Building and on staging, Planned and ideas, Live. A phone keeps one column at a time with a button each.
   - `get-build-board.js` reads `docs/BATCHES.md` from `main` with the files it already reads. A new `parseBatches` in `_shared/build-board.js` puts each ready item under its batch.
   - Ready to build: one card per batch. Heading "Batch 158: 2 items, about 3 h, Opus high", the Hold or Could join line when there is one, then the item rows (tap for the plan, as now).
   - A **Copy** button on each batch copies the line to paste into a new chat: "Build batch 158 (items 158 and 164)". Its motion follows `docs/MOTION.md`.

4. **The build chat takes a whole batch** (`/new-feature`, `/ship`).
   - `/new-feature` takes an item or batch number, reads `docs/BATCHES.md` and takes every item in the batch. On a Hold it stops and says whose item it is waiting on.
   - It claims every item first (Stage `building`, `**By:**`, "Building in `<branch>`") as a docs PR into `main`, merged at once, then `main` into `staging`. The batch leaves the Ready column for both people within a minute, before any code exists. Two chats claiming the same batch: the second PR clashes on the Stage line and that chat stops.
   - Then one branch from `origin/staging`, the items built and committed one after the other, one PR for the batch. A batch with 3 or more parts splits into agents as `docs/BUILD_ORCHESTRATION.md` says.
   - The yes on any SQL is still asked in the build chat (the Migrations rule does not change).
   - An item that cannot be finished goes back to `ready to build`, or to `waiting on you` with the question.

5. **Rules and docs** (in the same PR, so they go live with the code at the release).
   - `CLAUDE.md`: after the yes on a feature plan the item goes to `ready to build` and the plan chat stops; a new chat builds a batch; "one branch and one PR per feature" becomes per batch; bug fixes and the weekend rule do not change.
   - `docs/SOFTWARE_FACTORY.md` step 1, one line in `docs/BUILD_ORCHESTRATION.md`, spec A42, and `docs/HOW_WE_BUILD.md` (the "until item 163 is live" notes come out, Steps 2 and 3 become the board's Copy button).
   - No existing item needs changing: the 39 at `waiting on you` reach the pile as each gets its yes.

**Not in this build:** the scheduled chat that takes the top batch each night (owner, 21 Dec 2026: not now). Nothing here blocks adding it later: it would read the same `docs/BATCHES.md`.

**Done means:**
- Say yes to a feature plan in its plan chat: within a minute the item is in Ready to build on the Build board, and that chat has not started building.
- Say yes to a second plan that names the same page: both sit under one batch card that shows the hours and the model.
- Tap Copy on the batch and paste it into a new chat: both items move to Building with your name on them, and one PR into `staging` covers both.
- A ready item that shares a page with one the other person is building shows "Hold" with their name and the item number.
- Set an item to `ready to build` with no Done means list: `npm run check` fails and names the item.
- On a phone the board shows five buttons and one column at a time.

Touches: `netlify/functions/_shared/build-board.js`, `scripts/docs-index.js`, `public/build-board.html`, `netlify/functions/get-build-board.js`, `.claude/skills/new-feature/SKILL.md`, `.claude/skills/ship/SKILL.md`, `CLAUDE.md`, `docs/BATCHES.md` (new, written by `npm run docs`), `docs/SOFTWARE_FACTORY.md`, `docs/BUILD_ORCHESTRATION.md`, `docs/spec/A42-build-board.md`, `docs/HOW_WE_BUILD.md`, `docs/CLAUDE_CODE_SETUP.md`.

Overlaps: none open. `staging` already carries the By column and the Open pull requests card on these same files (merged, waiting for the release), so the branch starts from `origin/staging`. PR 877 (item 1) lists `build-board.html` only for a one line `?v=` bump.

Kind: feature into `staging`. No migration. No money, stock, RLS or payroll. The new rule starts at the release, not before: `main` has to know the new Stage word before any item on `main` uses it.

Size: medium, about 2 hours, one PR. The owner's own time: about 10 minutes on staging.

Test on staging: login `admin@staging.test`. Office > Build board shows five columns. Ready to build holds a batch card for each plan with a yes by then (the build chat sets those on `staging`; they reach `main` at the release). Tap a card's item for its plan, tap Copy and paste into a note to see the line. No keys needed: the staging site reads the docs it was built from.

Simpler: nobody has to remember which plans touch the same page, check what the other person is building before starting, remember which plans have a yes, or work out the model for a build chat: the board says all four. One step stays manual: opening a new chat and pasting the batch line. It cannot be automatic without the scheduled build chat, which the owner left out for now.

Best model: Opus 5.5, effort high, because it is a feature build with a known shape on four code files and no database, money or stock.

**Built 21 Dec 2026 (PR 947), as planned, with these differences:**
- The batch block's heading is "Batch 158" (or "On its own" for one plan) with the hours and the model as chips beside it, not one long heading line.
- A row of `docs/BATCHES.md` names at most 6 shared files and 6 Could join items, then "+3 more".
- `parseBatches` gives the board the Hold and Could join cells as the words to show, not as lists: the page only prints them.
- No motion was added to the Copy button (a small row button, not the page's main button). The phone's column buttons are left for item 164, which rebuilds the page.
- None of the 61 open plans is `ready to build` yet, so the column is empty until the first yes after the release. Plans written before 21 Dec 2026 mostly lack a `Best model:` line (and many a `Kind:` or `Size:` line): the chat that records the yes adds them, or `check` stops it.
- From the fresh review, fixed before the merge: a Hold ends when the other build is on the test site (`main` keeps an item at `building` until the release, so the board and `/new-feature` also read `staging`); a batch on Hold has no Copy button; the footer lines are read inside a one-paragraph footer too; `check` also fails a ready item whose Size cannot be read as hours, whose Best model names no model, or whose Kind is a bug fix; the claim is checked against `main` right before it merges; no force push in a cloud session.
- Known limits, left as planned: the four big shared files never join plans or raise a Hold (`/new-feature` checks them against the branches still building), and a chain of plans can make one long batch.
