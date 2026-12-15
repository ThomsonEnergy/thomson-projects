# 149. Build board: one page for what is built, waiting, planned and live

**Status:** Built 16 Dec 2026, on `staging`, waiting for release night. No migration. Spec A42.

Owner (15 Dec 2026): "Is it easy for me to see somewhere what's built, what's waiting action, what's planned, and what's on backlog ... instead of asking a chat each time". Yes to the plan the same day.

## What was there

The answer was spread over four files on GitHub (`docs/IDEAS_BACKLOG.md`, `docs/OWNER_TODOS.md`, `docs/DECISIONS.md`, `docs/archive/backlog/`), sorted by item number with free-text statuses, so nothing could group them and the owner asked a chat.

## Plan (built as written)

1. A **Build board** page, Admin only, in the Office menu: four columns side by side (a phone shows one at a time): Waiting on you (items waiting on your yes or an answer, then your to-dos), Building and on staging, Planned and ideas, Live (newest first). One line per item, tap for the plan.
2. It fills itself: the page reads the docs every chat already keeps, live from GitHub, on `main` (the live site) and `staging` (the next release). Built on `staging` but not on `main` means "on staging", with nobody writing that down.
3. Each open item file gets one fixed word on a `**Stage:**` line. `npm run docs` adds a missing one from the Status line and `npm run check` fails on a missing or unknown word.
4. `docs/BUILT.md`: an index of the built items, written by `npm run docs`, for the Live column.

## Done means

1. Office > Build board on a phone: the four groups, no chat needed.
2. Waiting on you lists the owner to-dos and every item waiting on a yes or an answer.
3. Change an item's Stage line in a docs PR and merge: the live board shows it on the next page load.
4. A login that is not Admin is sent Home, and the function answers "Not authorized".

Touches: `supabase-client.js` (one menu line), `build-board.html`, `get-build-board.js`, `_shared/build-board.js`, `docs-index.js`, `netlify.toml`, `CLAUDE.md`, every file in `docs/backlog/` (one Stage line each), `docs/BUILT.md`.
