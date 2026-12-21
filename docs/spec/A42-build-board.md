# A42. Build board

Built 16 Dec 2026 (item 149), on `staging`. No migration. Owner, 15 Dec 2026: one place to see what is built, what is waiting on him, what is planned and what is on the backlog, "instead of asking a chat each time".

**The page.** `build-board.html`, Admin only (Office > Build board; anyone else is sent Home). Five columns, each scrolling on its own; a phone shows one at a time with a button per column and its count.

| Column | What is in it |
|---|---|
| Waiting on you | Open items whose Stage is `waiting on you`, then **Your to-dos** (every line of `docs/OWNER_TODOS.md` that is not struck out) |
| Ready to build | Stage `ready to build`: plans with a yes, grouped into batches (below) |
| Building and on staging | Stage `building` or `on staging`, plus every item built on `staging` that is not on `main` yet |
| Planned and ideas | Stage `planned`, `waiting on others` (an outside party) or `idea` |
| Live | Every built item on `main`, newest date in its Status first |

One line per item (number, title, the Status line under it). Tap a line for the item's plan; the search box filters all five columns.

**Where it reads from.** Nothing is copied and nothing is stored. `get-build-board.js` (`requireAdmin`) reads six files from GitHub on every load with the `GITHUB_TOKEN` the Updates and ideas page already uses: `docs/IDEAS_BACKLOG.md` and `docs/BUILT.md` on `main` and on `staging`, and `docs/OWNER_TODOS.md` and `docs/BATCHES.md` on `main`. So the board is current the moment a PR merges, before any deploy. `_shared/build-board.js` turns the text into the columns: `main` is live, and an item in staging's `BUILT.md` that is not in main's is on staging, so no chat has to write "on staging" for the board to know. An item's plan is read the same way when tapped. The staging site has no `GITHUB_TOKEN`, so there the function reads the docs the deploy was built from and the page says so.

**The Stage line.** Every open item file has `**Stage:** <word>` under its Status line: `waiting on you`, `ready to build`, `building`, `on staging`, `planned`, `waiting on others` or `idea` (the list is `STAGES` in `_shared/build-board.js`). The Status line stays free text. `npm run docs` adds a missing Stage from the Status wording and writes it into the index's Stage column; `npm run check` fails on a missing or unknown word. The chat that changes an item's Status changes its Stage in the same edit.

**The By line (17 Dec 2026, owner: Cooper now builds through his own chats).** An item that is `building` or `on staging` carries `**By:** <first name>` under its Stage line: whose chat is building it (`CLAUDE.md`, "Two people build"). The chat writes it when it claims the item (`/new-feature` step 3); `npm run check` fails when it is missing, so it cannot be forgotten. `npm run docs` puts it in the By column of both indexes and the board shows it as a chip on the card, in every column, so a built item keeps its name once live. The search box finds a name. Items built before 17 Dec 2026 have no name (all Jasper's).

**Open pull requests (17 Dec 2026, item 155).** A second card in the Building column lists every open PR, read from GitHub on each load with the same `GITHUB_TOKEN` (`readPulls` in `get-build-board.js`, `parsePulls` in `_shared/build-board.js`): PR number, title, draft or not, the branch it goes into, and whose it is (the PR body's `Built for: <first name>` line, else the GitHub login that opened it). Tap one for its description. If GitHub refuses the list (a token without pull request read) the card is simply absent and the rest of the board still loads; the staging site has no token and never shows it.

**`docs/BUILT.md`** is written by `npm run docs` from `docs/archive/backlog/` (number, title, Status), newest number first. Not a read-every-time file.

**Ready to build and batches (21 Dec 2026, item 163, on `staging`).** Owner, 21 Dec 2026: "when we approve a plan it goes into the ready to build pile and then we create a new chat to build", with plans that touch the same things built together. No migration.

- **The stage.** A yes on a feature plan is recorded by the plan chat: Stage `ready to build`, Status starting "Approved <date> (<first name>). Ready to build.", a docs PR into `main`. That chat does not build. `npm run check` fails a ready item whose plan has no file on a `Touches:` line, no Done means list, or no `Kind:`, `Size:` or `Best model:` line, so a new chat can build it from the file alone. Bug fixes skip the pile.
- **`docs/BATCHES.md`** is written by `npm run docs` (`makeBatches` and `batchTable` in `_shared/build-board.js`, called by `scripts/docs-index.js`); `check` fails when it is out of date. Two ready items are one batch when their Touches lines share a page, script or function (`.html`, `.js`, `.css`). The four big shared files (`BIG_SHARED`: `project.html`, `supabase-client.js`, `settings.html`, `style.css`) do not join plans, unless a plan names nothing else. Chains join (A with B, B with C). A batch is named by its lowest item number.
- **Each row:** the items in number order; the files they share; the hours, added up from each plan's `Size:` line (the first figure in hours, else its size word on the `CLAUDE.md` scale; "not sized" when neither; "long" over 6 hours); the strongest `Best model:` and effort any plan asks for; **Hold**, an item at Stage `building` that names one of the same files, with its By name; **Could join**, items `waiting on you` that name one of the same files.
- **The board.** The Ready to build column shows one block per batch: "Batch 158" (or "On its own"), the hours and model as chips, the Hold line in amber, the Could join and shared files lines, then the item rows (tap for the plan). **Copy** puts the line for a new chat on the clipboard: "Build batch 158 (items 158 and 164)", or "Build item 158". The page never works out the grouping itself: `get-build-board.js` reads `docs/BATCHES.md` from `main` and `buildBoard` puts each ready item under its batch (a ready item the file does not list yet shows on its own).
- **The build chat.** `/new-feature` takes the whole batch, stops on a Hold, and claims every item on `main` before any code (Stage `building`, By, "Building in"), so the batch leaves the column for both people. One branch and one PR per batch (`/ship`); an item that cannot be finished goes back to `ready to build` or `waiting on you`.
- **Not built:** a scheduled chat that builds the top batch by itself (owner, 21 Dec 2026: not now). It would read the same file.
- **Motion:** none added. The Copy buttons are small row buttons, not the page's main button, and the phone's column buttons are left for item 164 (the board as a live map), which rebuilds this page.
