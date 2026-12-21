# 91. Sparky changes the app when told to

**Status:** Planned 14 Nov 2026, waiting on yes.

**Stage:** ready to build

**Summary:** Sparky changes the app when told to: an admin's ask becomes an Updates board row and a Claude Code build in GitHub Actions on its own branch, a PR with the check and a preview link, the owner's "merge it" merges it; no migrations, secrets or deletes that way

**High lead time:** N · **Depends on:** Owner: Anthropic key as a GitHub secret, wider GitHub token

**Was headed:** Sparky changes the app when told to (planned 14 Nov 2026, waiting on yes)

**Owner's ask (14 Nov 2026):** "Allow him to access the repo and change stuff when told to."

**How it works.** Sparky does not edit code himself (a Netlify function has no git, no npm and 26 seconds). The builder is Claude Code running in GitHub Actions (`anthropics/claude-code-action`) on this repo, with `CLAUDE.md`, the skills and the software factory, the same rules every chat follows, so there is one path and no second way.

1. **Ask.** An admin tells Sparky in Ask Sparky or team chat: "change the Jobs list to open on Active", "the invoice email says Kind regards twice, fix it". Sparky lines up a card: the brief as it will send it, bug fix or update (a bug goes to `main`, an update to `staging`), Confirm. Only admins see this tool.
2. **Build.** Confirm writes an Updates and ideas row (`bug_reports`, "asked through Sparky", so it is on the board like any other) and fires a `repository_dispatch` with the brief. The new workflow `.github/workflows/sparky-build.yml` checks out the right base, runs Claude Code (Opus 5.5, effort high) with the brief and the repo's rules, which builds, runs `npm run check`, pushes its own branch and opens the PR with the template filled in. Builds that would need a migration, a secret, a production data change, a change to `CLAUDE.md` or the release stop and say "needs a chat" on the PR and the board row.
3. **Tell.** When the PR opens, the board row gets the PR and Netlify preview links and the owner gets a notification (bell and push, kind `agent_alert`). Sparky answers "what happened to my Jobs list change" from the row.
4. **Merge.** The owner tests on the preview, then "merge it" to Sparky: a card naming the PR, Confirm, and Sparky merges through the GitHub API only when the check is green, into `staging` for an update or `main` for a bug fix (then `main` into `staging`). A release stays a chat's job.

**Owner steps (once).** Add the Anthropic API key as a GitHub Actions secret on the repo (Settings > Secrets and variables > Actions > New repository secret, `ANTHROPIC_API_KEY`); widen the Netlify `GITHUB_TOKEN` the Updates board already uses (or add a fine-grained token in `api_keys`) to contents, pull requests and actions on `thomson-projects`. Each build costs API tokens (roughly a dollar to ten on Opus 5.5 by size), billed to the same Anthropic account as Sparky.

**Done means.**
1. As admin, "Sparky, make the Tasks page open on My tasks": the card says update, into staging, Confirm; within a few minutes a row on Updates and ideas has a PR link and a preview link, and a push arrives.
2. The preview shows the change; "merge it": the card names the PR, Confirm, the PR merges into `staging` with a merge commit, the row says Merged.
3. "Sparky, add a column to the jobs table": the PR says "needs a chat: this needs a migration", nothing merges.
4. As the sales login, the tool is not offered.

**Not in scope.** Sparky editing code outside GitHub; merges without the owner's "merge it"; migrations, secrets, data fixes, releases; the website repo (the same workflow can be copied there later).

- Touches: new `.github/workflows/sparky-build.yml`, `netlify/functions/_shared/ops-actions.js` (`request_app_change`, `merge_app_change`), new `netlify/functions/_shared/github-builds.js` (dispatch, PR status, merge), `netlify/functions/sync-bugs-to-repo.js`, `public/bugs.html` (the PR and preview links on a row), `docs/SOFTWARE_FACTORY.md`, `docs/ENV_VARS.md`, one small migration (`bug_reports.pr_url`, `preview_url`, `build_status`).
- Overlaps: item 90 (`ops-actions.js` is loaded by `ai-actions.js`): build after 90; none on the workflow.
- Kind: feature (into `staging`); migration yes (three columns, additions only); money, stock, RLS or payroll no.
- Size: medium (a morning for the workflow and the two actions, an afternoon to prove it end to end on a throwaway ask).
- Test on staging: admin@staging.test, the four Done means clicks; needs the GitHub secret and token first, and the first real build is on this repo (there is no staging GitHub).
- Simpler: a small change no longer needs the owner to open a chat, pick a model and watch it; the ask, the PR, the preview and the merge are four lines in Sparky. Manual steps kept on purpose: Confirm on the ask and "merge it", so no code reaches the live site on a sentence alone.
- Best model: Opus 5.5, effort high, because it is wiring between known pieces (a workflow, two ops actions, three columns) with no money or RLS.
