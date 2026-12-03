# 36. Software factory (built 27 Oct 2026, on `staging`, no migration)

**Summary:** Software factory: isolate, build, prove, ship, weekly cleanup (`docs/SOFTWARE_FACTORY.md`)

**Status when moved to the archive:** Built 27 Oct 2026, on `staging`

**High lead time:** N · **Depends on:** Owner: allow `*.netlify.app` on the cloud environment so phone sessions can run the smoke run

Owner's ask: one way for every chat to build so code is easy to add to, easy for a person to step in, with no dead code, no half-working features and no slow pages. Steps: isolate (`/new-feature`, own worktree), build (`/code-structure`), prove (`/prove`: check, dead code, page weight, Playwright smoke run with screenshots, agent evals, fresh review), ship (`/ship`: PR with before and after screenshots), weekly cleanup. What was built, and the one owner step (network access for the smoke run): `docs/SOFTWARE_FACTORY.md`.

Touches: `CLAUDE.md`, `.claude/skills/` (new), `scripts/deadcode.js`, `scripts/page-budgets.json`, `scripts/smoke.js` (new), `scripts/check.js`, `.github/pull_request_template.md` (new), `agents/prompts/`, `agents/evals/` (new). Size: medium. Best model: Fable 5.1, effort high (sets the rules every later build follows).
