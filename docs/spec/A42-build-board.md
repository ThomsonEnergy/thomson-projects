# A42. Build board

Built 16 Dec 2026 (item 149), on `staging`. No migration. Owner, 15 Dec 2026: one place to see what is built, what is waiting on him, what is planned and what is on the backlog, "instead of asking a chat each time".

**The page.** `build-board.html`, Admin only (Office > Build board; anyone else is sent Home). Four columns, each scrolling on its own; a phone shows one at a time with a button per column and its count.

| Column | What is in it |
|---|---|
| Waiting on you | Open items whose Stage is `waiting on you`, then **Your to-dos** (every line of `docs/OWNER_TODOS.md` that is not struck out) |
| Building and on staging | Stage `building` or `on staging`, plus every item built on `staging` that is not on `main` yet |
| Planned and ideas | Stage `planned`, `waiting on others` (an outside party) or `idea` |
| Live | Every built item on `main`, newest date in its Status first |

One line per item (number, title, the Status line under it). Tap a line for the item's plan; the search box filters all four columns.

**Where it reads from.** Nothing is copied and nothing is stored. `get-build-board.js` (`requireAdmin`) reads five files from GitHub on every load with the `GITHUB_TOKEN` the Updates and ideas page already uses: `docs/IDEAS_BACKLOG.md` and `docs/BUILT.md` on `main` and on `staging`, and `docs/OWNER_TODOS.md` on `main`. So the board is current the moment a PR merges, before any deploy. `_shared/build-board.js` turns the text into the columns: `main` is live, and an item in staging's `BUILT.md` that is not in main's is on staging, so no chat has to write "on staging" for the board to know. An item's plan is read the same way when tapped. The staging site has no `GITHUB_TOKEN`, so there the function reads the docs the deploy was built from and the page says so.

**The Stage line.** Every open item file has `**Stage:** <word>` under its Status line: `waiting on you`, `building`, `on staging`, `planned`, `waiting on others` or `idea` (the list is `STAGES` in `_shared/build-board.js`). The Status line stays free text. `npm run docs` adds a missing Stage from the Status wording and writes it into the index's Stage column; `npm run check` fails on a missing or unknown word. The chat that changes an item's Status changes its Stage in the same edit.

**The By line (17 Dec 2026, owner: Cooper now builds through his own chats).** An item that is `building` or `on staging` carries `**By:** <first name>` under its Stage line: whose chat is building it (`CLAUDE.md`, "Two people build"). The chat writes it when its branch claims the item (`/new-feature` step 4); `npm run check` fails when it is missing, so it cannot be forgotten. `npm run docs` puts it in the By column of both indexes and the board shows it as a chip on the card, in every column, so a built item keeps its name once live. The search box finds a name. Items built before 17 Dec 2026 have no name (all Jasper's).

**Open pull requests (17 Dec 2026, item 155).** A second card in the Building column lists every open PR, read from GitHub on each load with the same `GITHUB_TOKEN` (`readPulls` in `get-build-board.js`, `parsePulls` in `_shared/build-board.js`): PR number, title, draft or not, the branch it goes into, and whose it is (the PR body's `Built for: <first name>` line, else the GitHub login that opened it). Tap one for its description. If GitHub refuses the list (a token without pull request read) the card is simply absent and the rest of the board still loads; the staging site has no token and never shows it.

**`docs/BUILT.md`** is written by `npm run docs` from `docs/archive/backlog/` (number, title, Status), newest number first. Not a read-every-time file.
