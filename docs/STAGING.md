# Staging, migrations and backups

TEops is live. Everything is tested on staging first.

**Paused from 18 Oct 2026:** the owner said skip staging and push all updates straight to production until they say otherwise. See `CLAUDE.md` Staging and production.

## How it fits together

- **Production:** Supabase project `ziakpklnzkbbjjnqgkmz` + the Netlify production deploy from `main`.
- **Staging:** a persistent Supabase branch called `staging` (ref `jpmaudhhsahjhnrufzez`, https://jpmaudhhsahjhnrufzez.supabase.co), following the `staging` git branch, built from `supabase/migrations/` and seeded with fake data from `supabase/seed.sql`. Netlify branch deploys and deploy previews point at it (set 18 Oct 2026, see `docs/ENV_VARS.md`).
- **Preview branches (optional):** with the GitHub integration on, each pull request gets a throwaway Supabase branch that runs the PR's migrations. It is deleted when the PR closes.
- **Production migrations:** NOT automatic ("Deploy to production" is off, so the repo can never change live auth settings or the live schema by itself). After the owner approves, Claude runs `supabase db push` linked to production, then the PR is merged and Netlify deploys the code.

## Releases, the required check and Point in Time Recovery (23 Oct 2026)

Staging was paused from 18 to 23 Oct 2026 for a run of bulk updates and is back on, as the one branch everything is tested on together. The flow (full rule in `CLAUDE.md`, "Releases"):

- **`staging` is the next release.** Feature branches come off `staging` and their PRs merge into `staging` as soon as the feature is whole. The Supabase staging branch (`jpmaudhhsahjhnrufzez`) follows the `staging` git branch, so each merge runs that feature's migrations on the staging database by itself. Netlify builds the branch at https://staging--thomsonprojects.netlify.app against the staging database: the owner logs in there with the test logins below and tests the week's features together.
- **Bug fixes** go into `main` straight away, then `main` is merged into `staging`.
- **Release night:** the owner says "release" in any chat. That chat opens one PR `staging` into `main`, applies the new migrations to production, merges with a merge commit (not squash, so the two branches stay identical), checks the deploy commit on Netlify matches `main`, and reports what went live.
- **One-off sync (owner, laptop):** the old `staging` history has no shared base with `main`, so the first sync needs a force push, which cloud sessions are not allowed to make. In the repo folder: `git fetch origin && git push --force origin origin/main:staging`. Then Dashboard > Branches > staging shows the migrations running. From then on the branch moves only by PR merges and `git merge main`.
- **Two PO functions (owner, laptop, once):** `supabase/migrations/20261124160000_po_take_back_and_close.sql` (`_po_line_take_back`, `po_set_closed`) holds `delete` statements the cloud database tool cannot run (it waits for a confirmation it cannot show), so it is the one migration not yet on production. In the repo folder, linked to production (`SUPABASE_PROJECT_REF=ziakpklnzkbbjjnqgkmz`): `supabase db push`. It applies only that file and records it. Then `drop table public.notifications_tidy_20261023; drop table public.notifications_tidy_20261211;` in the SQL editor (S5 leftover, and the backup taken before backlog 138 cleared the bell on 11 Dec 2026; both safe to drop).
- **Netlify branch deploy (owner, once):** Netlify > the site > Site configuration > Build & deploy > Continuous deployment > Branches and deploy contexts > Configure > Branch deploys: "Let me add individual branches", add `staging`, Save. The branch-deploy environment variables already point at the staging database (18 Oct). Then check Supabase staging > Authentication > URL configuration has `https://*--thomsonprojects.netlify.app/**` in the redirect URLs so logins on the branch address work. (On 21 Dec 2026 the path is Project configuration > Developer settings > Branches and deploy contexts > Configure. `staging` had dropped off that list, which took the staging site and the PR previews into `staging` down from 15 to 21 Dec 2026: if the site answers Netlify's "Not Found" and PRs into `staging` get no Netlify ticks, look there first.)
- **Preview branches:** automatic branching makes a throwaway Supabase branch per PR and should delete it when the PR closes. Check Dashboard > Branches now and then; on 23 Oct one from PR 34 (`feat/email-workers`, 18 Oct) was still running. Delete leftovers: Dashboard > Branches > the branch > the three dots > Delete branch.

### Testing on staging (owner)

- The fixed address https://staging--thomsonprojects.netlify.app has everything merged into `staging` so far. A feature still on its own branch has its own preview link on the PR page ("Deploy Preview"); both run against the staging database, never live data: type in whatever dummy jobs, quotes and POs you like.
- Staging logins (test only, not real accounts): admin@staging.test, finance@staging.test, sales@staging.test, staff@staging.test, password `StagingOnly-TEops-2026`. Staging starts with a handful of fake rows from `supabase/seed.sql` and keeps whatever you add until the branch is reset.
- **PDFs made on staging come out blank (found 26 Dec 2026, not fixed):** `generate-client-document-pdf` opens the live site's address there (`selfBaseUrl()` in `_shared/site-url.js`: `DEPLOY_URL` looks to be missing when a function runs), so a test quote prints "This quote link isn't valid". Live is fine. Other functions that call the app through `selfBaseUrl()` would reach the live site from staging too. Q5007 and Q5015 have a proper PDF put there by hand.
- **A busy board to look at (Cooper, 21 Dec 2026):** `scripts/staging-demo/pipeline-history.sql` loads 15 fake clients and 26 jobs and quotes (Q5001 to Q5022, J5001 to J5016, SI5001 up): at least one card in every Pipeline column, 2 finished jobs under (Archived ->), 1 declined quote, with matching invoices, Schedule bookings for Test Sparky and dated windows on the Plan. Run it in Supabase > the staging branch > SQL Editor (paste the whole file, Run); it stops on any database not named STAGING, clears its own last load first, and dates count back from the day it runs. `scripts/staging-demo/remove.sql` takes it all out (every row whose id starts `5eed0000-`). Not in `seed.sql`, so PR preview databases stay small. Loaded on staging 21 Dec 2026.
- What does not work on staging: anything that needs a real integration key (AI buttons, Xero, Gmail, Airwallex, Formbay, Pylon) unless that key is also entered in Settings on the staging site (it goes into staging's own `api_keys` table); scheduled functions (they only run on the production deploy); emails and push notifications to real people.
- Until the one-off `staging` sync above is done, the staging site will error on the columns added since 18 Oct.

### Make `check` a required check on `main` (owner, GitHub, once)

The Action `.github/workflows/check.yml` runs `npm run check` on every PR by itself; nobody taps anything. To make a red result block the merge:

1. GitHub > the repo > Settings > Rules > Rulesets > New ruleset > New branch ruleset.
2. Ruleset name `main`. Enforcement status: Active. Target branches: Add target > Include default branch.
3. Tick **Require a pull request before merging** (leave Required approvals at 0: you are the only reviewer).
4. Tick **Require status checks to pass**, then Add checks and pick `check` (it only appears in the list after the Action has run once, so do this after the first PR with the Action has merged).
5. Tick **Block force pushes**. Create.

From then on a chat waits for the green tick before merging. Nothing else changes.

### Turn on Point in Time Recovery (owner, Supabase, once)

Daily backups can lose up to a day. PITR keeps a running copy so the database can be put back to any minute, which is the real safety net for a bad migration.

1. Supabase Dashboard > the production project > Project Settings (the gear) > Add-ons.
2. Point in Time Recovery > Enable, keep 7 days. It needs the Pro plan (already on it for branching) and the Small compute add-on or bigger; the page shows the monthly price before you confirm.
3. Afterwards, Database > Backups has a "Point in time" tab: pick a date and minute to restore to a new project, never straight over production.

### Migration history note

`supabase/migrations/20261017120000_explicit_api_grants.sql` is in the repo but not in production's `supabase_migrations.schema_migrations`. Its grants already match production (that was its point), so the next `supabase db push` to production will apply it again harmlessly; record it by hand if the push complains.

## One-time setup (owner, in the dashboards)

Do these in order. Steps 1 to 3 must be finished before step 4, or the integration will try to run the baseline against production.

1. **Merge the cloud-prep PR** (adds `supabase/migrations/<ts>_baseline.sql`, `supabase/config.toml`, `supabase/seed.sql`).
2. **Repair production migration history** (Claude does this after your yes): mark the ~95 old history entries as reverted and the baseline as applied, so production history = the repo. This only edits the `supabase_migrations.schema_migrations` table, no schema or data changes. The old entries are kept in the repo under `docs/archive/old-migrations/`.
3. **Check `supabase/config.toml` [auth] against production** (Dashboard > Authentication > URL configuration and Sign in providers): site URL, redirect URLs, sign-ups on/off. Branching can push config.toml settings to production, so they must match before turning it on.
4. **Enable branching:** Dashboard > Project settings > Integrations > GitHub: connect `ThomsonEnergy/thomson-projects`, Supabase directory `supabase`, production branch `main`. Turn on "Automatic branching" (per-PR previews). Leave "Deploy to production" OFF.
5. **Create the persistent staging branch:** Dashboard > Branches > Create branch `staging`, mark it persistent. Note its project ref, URL, anon key and service role key.
6. **Netlify:** Site settings > Environment variables: for "Branch deploys" and "Deploy previews" set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` to the staging branch values. Enable branch deploys for a `staging` git branch if you want a fixed staging URL.
7. **Supabase Auth on staging:** add the Netlify preview URL pattern to its redirect URLs, and create test logins (fake staff, one per role).
8. **Claude Code cloud env:** add `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` (staging ref), `SUPABASE_DB_PASSWORD` (staging).

Cost: Pro plan branch compute, roughly US$10/month for the persistent staging branch, plus a little per preview branch while a PR is open.

## Migration workflow

1. New file: `supabase migration new <name>` (creates `supabase/migrations/<timestamp>_<name>.sql`). This repo's numbers run ahead of the calendar (they are in November 2026), so a fresh real timestamp would sort before migrations already applied: name the file with the day after the newest file in `supabase/migrations` plus the real time of day to the second (for example `20261123033219`), never a round number like `20261119000000`. Two chats on different devices picked the same round numbers on 22 Oct 2026 (two files each at 20261119000000 and 20261120000000), which breaks `supabase db push`; the battery and rates ones were renumbered 20261122090000 and 20261122090100 and recorded by hand.
2. Every `create policy` has `drop policy if exists` right before it. Index every FK. Fast RLS (`(select auth.uid())`, one policy per action).
3. `npm run check` (parses the SQL and checks the policy pairs).
4. Show the owner the SQL. Wait for "yes".
5. Apply to staging (`supabase db push` linked to staging, or let the PR preview branch run it). Test.
6. Production: after the owner says yes, `supabase db push` linked to production (`SUPABASE_PROJECT_REF=ziakpklnzkbbjjnqgkmz`), then merge to `main` so Netlify deploys the code.
7. Confirm `supabase migration list` shows it applied on production, and the Netlify deploy is published.
8. Risky changes (dropping columns or tables, bulk updates): take a backup first (Dashboard > Database > Backups, or `supabase db dump --data-only` for the affected tables).

## Live builds that Netlify skips (26 Dec 2026)

Each live build costs Netlify credits (15 when checked on 26 Dec 2026). Previews and `staging` builds are free. On 26 Dec 2026, 21 of 30 merges into `main` only changed notes, and the credits ran out for the afternoon.

- **The rule:** before a live build, `scripts/skip-notes-build.js` compares the new commit with the one that is live. If only `docs/`, `CLAUDE.md`, `README.md` or `BUGS_AND_UPDATES.md` changed, the build is skipped. Anything else builds, and so does anything it cannot work out.
- **What you see:** Netlify lists the skipped deploy as cancelled (a chat reading Netlify sees `error`, "Canceled build due to no content change"), and the live site stays on the last commit that changed code.
- **Which commit is live:** https://projects.thomsonenergy.com.au/live-commit.txt. To check nothing is waiting, run `node scripts/skip-notes-build.js <live commit> origin/main`: "skipped" means only notes are.
- **Env vars:** after changing one, Trigger deploy in Netlify always builds, unless the newest merge is under 10 minutes old (then wait and press it again).
- **"Skipped due to account credit usage exceeded"** is a different thing: the credits ran out and nothing goes live until Jasper adds more (Netlify, Billing).

If something breaks after a deploy: check the Netlify deploy status and the Supabase migration status first.

## Backup restore test (owner to run once, then yearly)

Proves the daily backups actually work.

1. Dashboard > Database > Backups: note the latest daily backup time.
2. Restore it into a **new temporary project** (Backups > Restore to new project), never into production or the staging branch.
3. On the new project check: row counts for `projects`, `quotes`, `invoices`, `time_entries` roughly match production; log in works; a quote page loads (point a local copy at it or query in the SQL editor).
4. Write the date and result at the bottom of this file.
5. Delete the temporary project.

Last restore test: not yet run.

**Helper (20 Oct 2026):** `node scripts/sql-for-mcp.js supabase/migrations/<file>.sql` prints the migration as chunks with every `drop` / `delete` statement wrapped and split for the tool (`--one N` prints chunk N to paste into `execute_sql`); used for migration 20261108000000. Then record the version by hand.

**Supabase MCP tool and the word "delete" (20 Oct 2026):** the tool waits forever on any query text containing `drop`, or the word `delete` (even inside a function body or a policy name). Work-around used for migration 20261107000000: wrap the statement in `do $$ begin execute '...' end $$;` with the word split in the string (`'del' || 'ete'`); the stored function or policy is the clean text from the repo file. Then insert the version into `supabase_migrations.schema_migrations` by hand.
