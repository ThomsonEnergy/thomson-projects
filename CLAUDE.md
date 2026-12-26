# CLAUDE.md

TEops: the live operations app for Thomson Energy Australia (electrical and solar). See README.md for the stack and folder layout, and `docs/` for the spec, backlog, agents plan, env vars, staging and external accounts (Twilio, Apple, Telstra, Google).

**The app is live and used on real jobs every day.** Code is the source of truth; if a doc disagrees, fix the doc.

## How the owner works

- Never use em dashes, anywhere: chat, code, comments, docs, commit messages. Use commas, colons or brackets.
- Short and concise.
- **Nothing reads like AI wrote it (owner's rule from 26 Dec 2026).** Anything a person reads (app text, emails and texts to customers, quote and PDF wording, what the agents write, the website, docs, PRs) follows `docs/WRITING.md`: plain words and facts, no "not X, but Y" lines, no slogans, no filler words (genuinely, seamless, proven, properly, ensure), no puffed-up endings, sentence case headings.
- **Every reply ends with a status line (owner's rule from 15 Dec 2026).** The last line of every message, after the docs line: `Status:` where the work is (planned, building, on `staging` with the PR number, or live on `main`), then `Needs input` with what is needed from the owner, or `No further input`.
- **Simple for the people using it (owner's rule from 9 Nov 2026).** Every plan makes the app simpler for the people on it and leaves no room for human error: the right thing happens by itself (a sensible default, an automatic step, one obvious path) rather than a switch, a reminder or a second way of doing it that someone has to know about. A plan that still adds a toggle or a manual step says why it cannot be automatic. Prefer removing a step over adding a screen.
- **Use the whole screen (owner's rule from 12 Nov 2026).** No wasted page. On a laptop a page fills the window edge to edge: no card sitting inside a frame, no fixed width with empty margins at the sides. A page with two or three things on it puts them side by side, each column scrolling on its own, rather than stacking them so a person scrolls a long way (the job Summary tab: Tasks on the far left, the summary in the middle). Team chat and the Inbox are the pattern: a grid under the top bar, every pane scrolls on its own, the reply box always in reach. Less scrolling wherever possible (owner, 12 Nov 2026): what a person needs most is on screen when the page opens, columns and folded sections before a long page, tall rows become one line, and nothing important sits below the fold if it can sit beside something instead. Size everything to the most practical size (owner, 12 Nov 2026): rows, cards, padding, pictures and headings only as big as they need to be to read and tap easily, never oversized so more fits on one screen; on a phone, buttons and taps stay finger sized. A phone stacks the columns and shows one at a time, as now. New pages are built this way from the start; existing pages move over as they are touched (backlog item 77).
- **Add buttons go at the top (Cooper, 23 Dec 2026).** "+ Add", "+ New" and boxes for typing a new one sit beside the list's heading, never under the list where a person has to scroll to reach them. The bottom is fine where it makes more sense: a form filled in line by line (invoice, quote or order lines), where the next line goes under the last.
- **Make it feel alive (owner's rule from 16 Dec 2026).** When building or touching a switch, delete, main button, tab bar, loading list, save button, menu, search box or anything dragged, use the matching move from `docs/MOTION.md` (nine of them: toggle squash, hold to confirm, magnetic button, tab pill glide, skeleton handoff, button to progress, origin-aware menu, search expand, velocity tilt).
- Numbers over names everywhere: J, Q, PO, SI numbers, migration numbers.
- State the plan and wait for "yes" / "let's build" before building.
- **Plan mode: name the best model and effort.** Every plan (plan mode, or any "here is the plan, yes?" reply) ends with one line: `Best model: <name>, effort <level>, because <one reason>`, and, for a bug fix (built by the chat that gets the yes), whether to switch with `/model` and `/effort <level>` before saying yes (in cloud sessions type `/effort high`, the slider does not open). A feature is built by a new chat: its batch on the Build board shows the model to set there. Pick by the job, not the question's length:
  - Fable 5.2: anything that touches money, stock, RLS or migrations plus code in one go; whole-site review passes; a bug nobody has found the cause of; new agents. Slowest and dearest, worth it when a mistake hits live jobs.
  - Opus 5.5: the default for building features, agent changes, fixes with a known cause, and most plans.
  - Sonnet 5.5: small well-specified changes (one-file fixes, copy, `?v=` bumps), docs edits, reading logs and deploy status.
  - Haiku 5.5: lookups and yes/no checks only, never code that ships.
  - Effort: `high` for feature builds and most plans; `xhigh` or `max` only for migrations, money, stock, RLS or an unknown bug; `medium` (the Opus 5.5 default) for chat, docs and small fixes; `low` for lookups. A level saved on the laptop does not reach cloud sessions; set `CLAUDE_CODE_EFFORT_LEVEL` on the cloud environment for a standing default.
- **Every plan ends with the same footer** (plan mode, or any "here is the plan, yes?" reply), so the owner can tell which chat to build in and what the release will need:
  - `Touches:` every page, script, function and migration the build will change, by file name, the big shared ones first (`project.html`, `supabase-client.js`, `settings.html`, `style.css`).
  - `Overlaps:` other work on the same files, or "none". Check three places first: `git fetch origin` then branches not yet merged into `staging` (`git branch -r --no-merged origin/staging`), the open PRs on GitHub, and open backlog items that name the same files (`grep -l '<file name>' docs/backlog/*.md`). If there is an overlap, say "build this in that chat" with the PR number or branch name.
  - `Kind:` bug fix (straight into `main`) or feature (into `staging`); migration yes or no; money, stock, RLS or payroll yes or no (then a backup before the production migration).
  - `Size:` in hours of chat build time, never people time (measured 17 Dec 2026 over 49 built items: the old "a morning" and "a day" guesses ran 3 to 6 times too long). Small: under an hour, one PR. Medium: 1 to 2 hours. Large: 3 to 6 hours over 2 to 5 PRs, counting the fixes the owner's testing finds. Very large: 10 to 20 hours across several days (many parts, like items 74, 109 and 120). Give the hours and the number of PRs; the owner's own time (answers, the staging test, release night) is a separate figure. Items written before 17 Dec 2026 are on the old scale.
  - `Test on staging:` which login to use and the three or four clicks that show it working; anything that needs a key on the staging site (AI, Xero, Gmail).
  - `Simpler:` what a person no longer has to do, remember or check after this build, and any toggle or manual step the plan still adds, with why it cannot be automatic.
  - `Best model: <name>, effort <level>, because <one reason>` (the line described above).
  The same `Touches:` line goes in the item's own file in `docs/backlog/` when the plan is written up, so other chats can see the overlap before a branch exists.
- **A yes on a feature plan sends it to the ready to build pile (owner's rule from 21 Dec 2026).** The plan chat sets the item's Stage to `ready to build`, starts its Status with "Approved <date> (<first name>). Ready to build.", merges that as a docs PR into `main`, and stops: it does not build. A yes given in any other chat is recorded by that chat the same way. A plan with a question still open never gets the stage. A new chat then builds a whole batch: the ready plans that share a page, script or function (`docs/BATCHES.md`; the Build board's Copy button gives the line, "Build batch 158"). Bug fixes skip the pile and are built by the chat that got the yes (`check` fails a ready item whose `Kind:` is a bug fix); so is a weekend build the owner says to take straight to the site, handled like a bug fix off `main`.
- The build chat carries the whole plan through without asking again: build, push, open the PR. A bug fix then goes all the way (production migration, merge to `main`); a feature merges into `staging` once it is whole and waits there for release night (see "Releases" below). Only stop and ask the owner if there is a real question or a change of direction (new scope, a different migration, deleting data not in the plan, or a failure that changes the plan).
- **Bonuses, KPIs, scores or crew performance (Cooper, 22 Dec 2026):** when a plan or idea touches these, whether Jasper or Cooper is planning, suggest item 182 (paperwork follow-ups and first time score, with a counter that goes up and down) as part of it, next to item 154.
- One consolidated delivery, not lots of small ones.
- Talk plainly, one step at a time: say exactly what to click and what they should see, especially in dashboards (Netlify, Supabase, Twilio, Apple, Google). No "see line 6 of seed.sql": test-only staging logins can be stated in chat directly. Real keys and passwords never go in chat.
- Owner is also the bookkeeper (does Xero payroll). Give Xero steps directly, never "ask your bookkeeper". Xero entity is Thomson Energy Australia only, never Thomson Energy Solutions, and use the real account codes (see `docs/BUSINESS_FACTS.md`).

## Two people build (owner's rule from 17 Dec 2026)

- **Jasper (the owner) and Cooper (nickname Boss, the same person) each run their own Claude Code chats** on the Thomson Energy Claude account. Cooper has the owner's full say: wherever this file or a skill says "the owner", a yes from either of them counts, including the SQL, production migrations, money, stock, RLS, payroll and "release". Xero and payroll steps are still written for Jasper (he is the bookkeeper).
- **Cooper's chats have GitHub and Supabase, no Netlify (owner, 17 Dec 2026).** They do everything Jasper's do on Cooper's yes, production migrations and releases included, with the same checks (plan and yes first, staging first, a backup before money or stock). Where a step says to confirm the Netlify deploy, read the deploy ticks GitHub shows on the `main` commit (`gh api repos/ThomsonEnergy/thomson-projects/commits/<sha>/check-runs`). Only a job that needs the Netlify dashboard itself (env vars, logs, settings) goes to Jasper: say so and add the line to `docs/OWNER_TODOS.md`.
- **Money work is Jasper's, on Fable (Cooper, 23 Dec 2026).** Cooper's chats do not plan or build anything to do with money (prices, invoices, credit notes, payments, STC money, payroll, overheads, Xero). When a plan of Cooper's has a money part, split that part into its own item for Jasper and carry on with the rest.
- **Know whose chat it is:** the first name of the person on the Claude account the session runs under (the account email says it; ask once if it does not). Cooper's Claude account is the `sales@` one (his GitHub and Supabase logins are `cooper@`), so a chat on `sales@` is Cooper's.
- **Put that name on the work**, so each can see what the other is doing: a `**By:** <first name>` line under the Stage line of the backlog item when the branch claims it (the Build board shows it on the card, `npm run check` fails without it on an item that is `building` or `on staging`); the decision line starts `17 Dec 2026 (Cooper): ...`; the PR body says `Built for: <first name>`.
- **Chats are private to each person; GitHub and the Build board are the shared view.** The overlap check in every plan and in `/new-feature` is what stops two chats landing on one page: when the overlapping item is the other person's, stop and say "that is <name>'s, on <branch or PR>: build it there or ask them".
- Setting up a person's Claude Code: `docs/CLAUDE_CODE_SETUP.md` (they paste it into their first chat).

## Working across devices (phone and laptop)

The owner switches between Claude Code on the laptop and cloud sessions on the phone. Cloud sessions only see GitHub, and the laptop's local Claude memory does not travel. So:

- **GitHub is the only shared memory.** Anything worth remembering (rules, decisions, account progress, business facts) goes in this file or `docs/`, never only in local memory or chat.
- **Never leave work only on one device.** Before ending a turn that changed files: commit, push, and open (or update) a PR. Merge it (features into `staging`, bug fixes and docs into `main`) once the owner approves, so the next session on any device starts from it.
- **Start of every session:** pull the latest `main` (or sync the worktree with the base branch) before working, and check open PRs/branches from the other device.
- Decisions and progress from planning chats go in `docs/` the same day (for example `docs/EXTERNAL_ACCOUNTS.md`).

## Keep every chat in the loop (every chat, no exceptions)

Other chats only know what is on `main`. So in every session, before the final reply:

1. **Write it back.** Anything finished, decided, added as an idea, or changed in scope (including talk-only planning chats with no code) goes in the repo:
   - one dated line at the top of `docs/DECISIONS.md` saying what changed and where the detail lives (one short line, 300 characters at most; the detail never goes in the log);
   - the detail in the right doc: the section's file in `docs/spec/` (built or in scope), the item's file in `docs/backlog/` (ideas and plans), `docs/OWNER_TODOS.md` (steps only the owner can take), `docs/AI_AGENTS_PLAN.md` (agents), `docs/EXTERNAL_ACCOUNTS.md` (outside accounts), `docs/BUSINESS_FACTS.md` (business facts).
2. **Get it onto `main`.** Commit, push, open a PR. Docs-only PRs (`docs/`, `CLAUDE.md`, `README.md`) are merged straight away so the next chat sees them. Code and migrations wait for the owner's "yes" on the plan; bug fixes then go all the way to `main` without asking again, a feature plan goes to the ready to build pile and the chat that builds its batch merges it into `staging`, where it waits for release night (see "Releases").
3. **Say so.** End the reply with one line naming the docs updated, or "no repo notes needed".

At the start of every session: pull `main` and read `docs/DECISIONS.md` before answering questions about plans or status. Then read only what the task needs: the index `docs/IDEAS_BACKLOG.md` and the one item file, the index `docs/PROJECT_SPEC.md` and the one section file, and search `docs/MAP.md` by name to find where code lives. Never read `docs/backlog/`, `docs/spec/`, `docs/MAP.md` or `docs/archive/` whole. If the owner says something that contradicts the docs, ask, then fix the doc.

Chats that cannot write to GitHub (for example Claude Projects): end with a short "Notes for the repo" list for the owner to paste into a Claude Code session.

## Releases (owner's rule from 23 Oct 2026)

- **Two branches matter.** `main` is the live site. `staging` is the next release: the staging database follows it and Netlify builds it at https://staging--thomsonprojects.netlify.app (staging database, test logins in `docs/STAGING.md`). Everything is tested there, together, before it goes live.
- **Bug fixes** (something live is wrong): branch off `main`, `npm run check`, PR into `main`, merge straight away, any time of day. A migration in a fix still gets the owner's yes first and goes to production before the merge. Then merge `main` into `staging` (a merge commit) so the fix is on the test site too.
- **Features and updates**: branch off `staging`, one branch and one PR per batch (the ready plans that share a page, script or function, `docs/BATCHES.md`), PR into `staging`. Merge into `staging` as soon as the feature is whole and `check` is green, any time of day (nothing on `staging` is live). The staging database runs the feature's migrations by itself when the PR merges. Half-built work stays on its own branch and its own preview link; a feature that is on `staging` but not ready on release night holds up the whole release until a chat reverts it out, so merge only what is finished.
- **Release** (overnight or end of week, when the owner says "release"): one PR `staging` into `main`. The release chat applies every new migration to production (`supabase db push` linked to production), merges with a merge commit (never squash, so `main` and `staging` stay identical), confirms the live commit (`/live-commit.txt`) is the release merge (notes merged after it do not build), and tells the owner what went live. The one exception: the owner says at the start of the chat "upload this straight to the site" (then it is handled like a bug fix).
- **Weekends (owner's rule from 24 Oct 2026):** nobody is on the app on a Saturday or Sunday (Sydney), so a finished build goes straight live when the owner says go: production migration, PR into `main`, merge, confirm the deploy. No staging wait. Weekday builds still go through `staging`.
- Features that touch the same page: one chat, one branch, one after the other. `npm run docs` puts them in one batch by itself, and a batch that shares a file with something being built shows Hold with whose it is, until that build is on the test site. The four big shared files (`project.html`, `supabase-client.js`, `settings.html`, `style.css`) do not count for either, because most plans name one: `/new-feature` checks those against the branches still building. Plans that depend on each other without sharing a file say so in both plans and are built in one chat. Parallel chats are for separate batches (quotes, stock, inbox).
- The GitHub Action `check` runs `npm run check` on every PR. GitHub does not enforce it (`main` has no rule, and the Free plan cannot add one to a private repo), so the chat itself waits for the green tick before merging, every time. Nobody approves anything by hand.
- Docs-only PRs still go straight into `main`, then `main` into `staging`. Netlify skips the live build for them to save credits (26 Dec 2026, `scripts/skip-notes-build.js`), so its deploy shows as cancelled and the live site stays on the last commit that changed code. That is right, not a fault: `docs/STAGING.md`.

## Software factory (owner's rule from 27 Oct 2026)

Every build goes through the same five steps, each a skill in `.claude/skills/` (full reasoning in `docs/SOFTWARE_FACTORY.md`):

1. **Isolate** `/new-feature`: takes a whole batch from the ready to build pile (or a bug fix on its yes), stops on a Hold, claims every item on `main` first ("Building in", Stage `building`, By), then its own branch from `origin/staging` (batch) or `origin/main` (fix). On the laptop, a worktree per chat.
2. **Build** `/code-structure`: pages and functions decide when and who, `_shared/` and `public/js/` own how. `project.html` and `settings.html` take no new inline code (new tabs are their own file). Reuse before writing, delete what you replace, settings as data not constants, prompts in `agents/prompts/`.
3. **Prove** `/prove`: before screenshot first, `npm run check` (now also dead code and page budgets), the smoke run (`scripts/smoke.js`) on the PR preview with the plan's Done means as a steps file, agent eval sets, `/code-review` and `/simplify` until clean, a fresh reviewer, a plain-words pass.
4. **Ship** `/ship`: PR from `.github/pull_request_template.md` with the before and after table, screenshots on the `pr-assets` branch (never a public host), docs written back, merge by the release rules.
5. **Look after** `/weekly-cleanup`: weekly read-only sweep, worst first, one fix PR after the yes.

**Big builds split into agents (owner's rule from 20 Dec 2026).** A build with 3 or more separate parts: the build chat reads the plans (Fable recommended), then hands each part to a subagent with the model and effort for that part (named agents in `.claude/agents/`). Small jobs and unknown bugs stay in one chat. Where the account cannot run Fable, the chat and its Fable parts fall back to Opus at `max` by themselves. Full rule: `docs/BUILD_ORCHESTRATION.md`.

Every plan now includes a **Done means** list (3 to 6 checks as clicks a person could do). A page over its budget in `scripts/page-budgets.json` fails `check`; raise a budget only with a reason in the PR, and never for `project.html` or `settings.html`.

## Delivery standards

- `npm run check` before finishing: syntax checks every JS file, every inline HTML script block, every SQL migration, the policy pairs below, dead code (new findings against `scripts/deadcode-baseline.json`), page weight budgets (`scripts/page-budgets.json`), and the docs limits and code map under "Docs" (`npm run docs` fixes those two).
- Every `create policy` has a matching `drop policy if exists` right before it.
- New tables: fast RLS (`(select auth.uid())`, one policy per action), and an index on every FK. Policies are `to authenticated` unless the row is meant for the public (client pages read through token functions, never table policies).
- **Active staff only (21 Dec 2026, migration 20270131000000).** A login works only while its profile is active: the API runs `api_gate()` before every request, and every table with RLS carries the restrictive policy `"Active staff only"` (`using ((select public.is_active_staff()))`). A new table gets that policy with its others (running section 1b of that migration again adds any that are missing). Off switch if it ever locks people out: `alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';`.
- Every new or changed database function: `set search_path = public`; `security definer` ones check the caller (`auth.uid()`, `is_admin()`, `is_pricing_role()` or a token) and end with `revoke execute ... from public, anon` plus a `grant` only to who needs it (`authenticated`, or nobody when only the server calls it). No new `security definer` views: use `security_invoker` or a function.
- Every Netlify function checks who is calling (`requireAdmin`, `requirePricingRole`, `requireActiveUser`) unless it is public by design, in which case a random token or a verified webhook signature is the check, and the function does only what that token is for.
- Any text a person typed or that came from outside (names, notes, emails, PDFs, lead forms) goes through `escapeHtml()` before it lands in HTML, including inside `value="..."` and `data-*` attributes.
- Anything that changes money or stock (invoices, claims, credit notes, receiving, moving) runs on the server or in one database function, checks its limits there (not only in the browser), and finishes all or nothing.
- "Today" is the Sydney date (`toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' })` or `sydney_today()`), never `toISOString().slice(0, 10)`.
- Verify schema dependencies exist (tables, columns, functions) instead of assuming.
- Bump the `?v=` number on every script and stylesheet reference you change (`/js` and `/css` are cached for 10 minutes).
- Compress images: static images squashed before committing; every upload goes through `compressImage()`.
- Keep the app Capacitor-ready (native iPhone wrap is planned): no web-only tricks that break inside a native WebView; anything that must work offline uses save-locally-then-sync (local queue, temp IDs, timestamps at the moment of the action).
- If something breaks after a deploy, check the Netlify deploy status and the Supabase migration status first.
- After each big chunk of features, run a whole-site review pass (read only, every area, like `docs/BUG_REVIEW.md` on 19 Oct 2026), list what it finds worst first, then fix in consolidated deliveries. The owner chose these manual passes over automatic rule checks.

## Security rules (owner's rule from 21 Dec 2026)

Rules to build by, not a checklist to run each time: never build anything that weakens one of these. If a plan has to bend one, say so in the plan and why. (From the 27 point sweep, backlog item 15.)

- **Who gets in:** only an active staff profile reaches data (`api_gate()` and the "Active staff only" rule). No sign-ups, no shared logins, no function or page that skips the gate. Admin and Finance areas are locked by role on the server, never only hidden in the page.
- **Each person sees only what is theirs:** RLS on every table, by role and owner. Visitors and clients reach data only through token functions, never a table policy. Backup copies of tables go in the `backups` schema, never `public`.
- **Passwords and links:** passwords only ever as hashes (Supabase bcrypt, portal scrypt), never stored, logged or emailed in clear, except a portal temporary password that runs out. Reset, invite and sign-in links expire. Sign-ins stay recorded (`record-login.js`) and the new device and wrong password alerts keep working.
- **The server decides:** every form, price, payment, money and stock change is checked on the server or in one database function, never trusted from the browser. Webhooks are accepted only with a verified signature (`sameText()`), and amounts come from the provider, not the page.
- **Nothing secret leaves the server:** the browser holds only the public anon key, the VAPID public key and the website-restricted Maps key. Nothing secret gets a public prefix (`VITE_`, `NEXT_PUBLIC_`, `PUBLIC_`). No `.env`, dump, backup or `.git` is ever served. A leaked key is revoked at the provider and replaced the same day.
- **Text from outside is escaped** (`escapeHtml()`), and incoming email stays in the sandboxed viewer.
- **Limits:** logins and every public endpoint are rate limited (a new public endpoint gets one); uploads are limited by type and size (bucket limits, `compressImage()`).
- **The browser's own guards stay on:** HTTPS only; the headers in `public/_headers` (CSP, frame blocking, nosniff) are kept and not loosened; no function answers another site's browser (no `Access-Control-Allow-Origin: *`). Today sessions are tokens, not cookies; a cookie ever added is HttpOnly, Secure and SameSite with CSRF protection.
- **No debug output on the live site:** client pages show plain words, never a stack trace or an internal error.
- **Packages:** no package with a known high hole without a written reason, no unused packages, `npm audit` whenever packages change.

## Secrets

- Never commit secrets. Env vars live in Netlify, Supabase and the Claude Code cloud environment only. Integration keys live in the `api_keys` table. See `docs/ENV_VARS.md`.
- The Supabase anon key and the VAPID public key in the code are public by design.

## Staging and production

- Test migrations, features and agents on the `staging` Supabase branch first, never on production data. Cloud sessions use staging credentials by default.
- Production changes (migrations, data fixes, settings) only after the owner approves.
- Supabase SQL runs without a permission popup (`.claude/settings.json` allows `execute_sql`, `list_migrations`, `list_tables`) on staging and production alike, so asking in chat is the only check: get the owner's yes before any production write. In cloud sessions (phone) that file is not enough on its own: the owner picks **Auto** in the mode dropdown next to the prompt box when starting the task (it can be switched mid-run too). In any other mode the worker stops at every Supabase call until the owner taps Allow once. If a cloud session is not in Auto, say so in the plan reply before the owner says yes. Edits to `CLAUDE.md` itself still stop for one Allow tap even in Auto; the owner is happy with that one.
- The Supabase MCP tool hangs and times out on `drop ...` statements (it waits for a confirmation it cannot show). Skip `drop ... if exists` when the object is known not to exist, send big migrations in small chunks, and record the repo's migration version in `supabase_migrations.schema_migrations` by hand. A plain `update` with long quoted text can time out the same way: wrap it in `do $$ begin ... end $$;` and it runs.
- New AI agents start read-only on production until proven.

## Migrations

1. `supabase migration new <name>` (files go in `supabase/migrations/`, never the old archive in `docs/archive/old-migrations/`).
2. Write the SQL, run `npm run check`.
3. Show the owner the SQL and wait for "yes".
4. Apply to staging: merging the feature PR into `staging` runs it on the staging database by itself (or `supabase db push` linked to staging to test earlier on the PR preview). Test there.
5. At release time (a bug fix: straight after the owner's yes): `supabase db push` linked to production, then merge `staging` into `main` (a bug fix: its PR into `main`) so Netlify deploys. Confirm both succeeded. (Supabase "Deploy to production" is off on purpose.)
6. Risky changes (dropping columns or tables, bulk updates): take a backup first.
7. Before naming a migration: `git fetch`, look at the migration names on `origin/main`, `origin/staging` and every open PR's branch, and take a number none of them has (two PRs took 20261227000000 on 3 Dec 2026 and staging skipped one without a word).
8. On staging and production run SQL with `execute_sql` and record the repo's own version by hand; never the tool's "apply migration", which invents a version number (a version that is in no repo file stops staging running migrations by itself). Test SQL on staging without recording its number until the branch merges, and write every migration so it is safe to run twice.

Full detail in `docs/STAGING.md`.

## Docs

Update the spec section, the backlog item and `docs/AI_AGENTS_PLAN.md` in the same change whenever a decision changes or a feature ships. Do not edit `BUGS_AND_UPDATES.md` by hand (it is written by `sync-bugs-to-repo.js`).

**Keep the read-every-time files short (owner's rule from 13 Nov 2026, rebuilt 3 Dec 2026 when they had grown to 800 KB).** `CLAUDE.md`, `docs/DECISIONS.md` and the two index pages are read at the start of most chats, so they stay small and `npm run check` fails when they grow. History lives in `docs/archive/` and is read only when needed.

- **`docs/DECISIONS.md`:** one short line per decision (300 characters at most), about the last week (20 KB at most). The detail goes in the item or spec file. `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`.
- **`docs/IDEAS_BACKLOG.md` is an index.** Each open item is its own file, `docs/backlog/<three digit number>-<short-name>.md`: line 1 `# <number>. <title>`, a `**Status:** ...` line, then the plan with its `Touches:` line. Under the Status line sits `**Stage:** <word>`, one of `waiting on you`, `ready to build`, `building`, `on staging`, `planned`, `waiting on others`, `idea`: the Build board page in TEops (spec A42) groups by it, so change it whenever the Status changes (`npm run docs` adds a missing one). A new item takes the next free number on the index. A plan written from an Updates and ideas report names it in the item file as `record 1a2b3c4d` (the first 8 characters of its record id), so the Build board stops listing that report as unplanned (item 164). When an item ships, `git mv` its file to `docs/archive/backlog/` in the same PR, write what was built in `docs/spec/`, and put any step only the owner can take in `docs/OWNER_TODOS.md`.
- **`docs/BATCHES.md` is the ready to build pile,** written by `npm run docs` from the items at Stage `ready to build`: one row per batch with its items, shared files, hours, model, Hold and Could join. `npm run check` fails a ready item whose plan has no file on a `Touches:` line, no Done means list, no `Kind:` line, no `Size:` line in hours, or no `Best model:` line naming a model, because a new chat builds it from that file alone.
- **`docs/PROJECT_SPEC.md` is an index.** Each section is its own file in `docs/spec/` ("spec A25" is the file starting `A25`). A newly built feature gets the next free A number as its own file.
- **`docs/MAP.md` is the code map:** what each page loads and calls, what each script and function is for, which files touch each table and RPC. Search it by name before searching the repo, and to check whether something already exists before writing it.
- **`npm run docs` rewrites both indexes, the batches and the map (with the Build board's `docs/MAP.json` and `docs/TOUCHES.json`), and rolls the log.** Run it after changing anything in `docs/backlog/` or `docs/spec/`, or the code's wiring (a new script, function call, table or header comment); `npm run check` says when it is needed. Never edit the written parts by hand. If a merge clashes in `docs/MAP.md`, `docs/MAP.json`, `docs/TOUCHES.json`, `docs/BATCHES.md` or an index, take either side and run `npm run docs`. A clash in `docs/DECISIONS.md` or its archive is different: keep both sides, never one (two chats can roll different days).
- A standing rule never lives only in the log: it goes in this file or the right doc, because the log rolls away.
- Finished reviews and handoffs go to `docs/archive/` unless code comments point at them.
- Branches from before 3 Dec 2026 that still edit the old big files: on a clash take `main`'s copy of `docs/IDEAS_BACKLOG.md`, `docs/PROJECT_SPEC.md` and `docs/DECISIONS.md`, redo the edit in the item or spec file (a new decision as one short line), then `npm run docs`. Remove this line once those PRs have merged.
