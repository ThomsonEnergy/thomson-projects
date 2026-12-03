# 126. Docs that chats can read quickly (built 3 Dec 2026, owner's "Yes build", docs and scripts only, no migration)

**Status:** Built 3 Dec 2026, straight into `main`.

Owner, 3 Dec 2026: "Is there anything we are doing that is inefficient ... really big issues that make it hard for the chats to see what's going on or make them dig through the whole repo unnecessarily. Should we have more docs for them to read in a master folder?" The answer was no: `docs/` was already the master folder, and the trouble was that the files every chat reads first were too big.

**What was wrong (measured on `main`, 3 Dec 2026):**

- `docs/DECISIONS.md` was 200 KB (about 50,000 tokens) and every chat read it first. "One line per decision" had become paragraphs of up to 1,800 characters, five weeks of them.
- `docs/IDEAS_BACKLOG.md` was 344 KB and `docs/PROJECT_SPEC.md` 267 KB, one file each, so a chat working on one item loaded or searched past all the others.
- Nothing said which page uses which script, function and table, so every chat worked it out again by searching. `project.html` (592 KB) and `supabase-client.js` (478 KB) cannot be read in one go.
- Two standing rules (how to number a migration, never the database tool's own "apply migration") lived only in the log.

**What was built:**

- `docs/DECISIONS.md`: one short line per decision, 300 characters at most, 20 KB at most. `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`. Every entry written before the change is kept in full in `docs/archive/DECISIONS_2026-11.md` and `DECISIONS_2026-12.md` (328 entries).
- `docs/backlog/`: one file per open item (46). `docs/IDEAS_BACKLOG.md` is an index written from them: number, title, status, the files each touches, and the next free number. Built items went to `docs/archive/backlog/` (77 files, replacing `docs/archive/IDEAS_BACKLOG_BUILT.md`). Each file holds everything the old write-up and its table row said.
- `docs/spec/`: one file per spec section (65). `docs/PROJECT_SPEC.md` is an index written from them.
- `docs/MAP.md`: the code map, written from the code: what each page loads and calls, the first sentence of every script's and function's header comment, each function's caller check and schedule, and which files read and write each table and RPC.
- `docs/OWNER_TODOS.md`: the owner's steps that used to sit at the top of the backlog.
- `scripts/docs-index.js` and `scripts/code-map.js`, run by `npm run check` (fails when an index or the map is out of date, a decision line or the log is too long, a title or status is too long, or two open items share a number) and by the new `npm run docs` (rewrites the indexes and the map, rolls the log).
- The two migration rules moved into `CLAUDE.md` "Migrations". `CLAUDE.md` "Docs", the README and the `/new-feature`, `/ship` and `/weekly-cleanup` skills follow the new layout.

**Start-up reading, before and after:** decisions 200 KB to 5 KB, backlog 344 KB to 13 KB (index), spec 267 KB to 6 KB (index).

**Reviewed by a fresh reader before merging (3 Dec 2026):** it found that a day heading written the wrong way could lose the lines under it when `npm run docs` rolled the log (fixed: such a file is reported and never rewritten), and that the map missed calls made through the pages' own helpers, server to server calls and browser scripts the functions also load (fixed). Known limits, stated at the top of `docs/MAP.md`: a table named through a variable is not seen, and a function's name in quotes in browser code counts as a call.

**Done means (all met):** `DECISIONS.md` under 20 KB; the backlog index under 20 KB with every open item in its own file; `docs/MAP.md` exists and `check` fails when it is stale; `check` fails when `DECISIONS.md` goes over its limit; no item number lost (46 open and 77 built before and after, every line of the old files found in the new ones by script).

**Not done here:** deleting old branches (333 were not merged into `staging`; the list goes to the owner first). Splitting `project.html` and `supabase-client.js` carries on as they are touched (backlog 77 and the `/code-structure` skill).

Touches: `CLAUDE.md`, `README.md`, `docs/DECISIONS.md`, `docs/IDEAS_BACKLOG.md`, `docs/PROJECT_SPEC.md`, `docs/backlog/`, `docs/spec/`, `docs/archive/`, `docs/MAP.md`, `docs/OWNER_TODOS.md`, `scripts/check.js`, `scripts/docs-index.js`, `scripts/code-map.js`, `package.json`, the three skills, `docs/SOFTWARE_FACTORY.md`, `.github/pull_request_template.md`.
