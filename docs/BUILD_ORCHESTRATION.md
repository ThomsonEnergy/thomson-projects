# Build orchestration: one chat plans, agents build

**Status: agreed 20 Dec 2026 (Jasper).** How the main chat splits a big build into parts and hands each part to a subagent with the right model and effort. It sits inside the software factory (`docs/SOFTWARE_FACTORY.md`), it does not replace it.

## When to use it

- **Do it yourself, no agents:** a one-file change, a small fix, copy, a `?v=` bump, or a bug nobody has found the cause of (that needs one unbroken line of thought).
- **Split it:** a build with 3 or more separate parts, or parts that can run side by side without touching the same files (for example a migration, a Netlify function and a page).

Agents cost tokens to get their bearings, so splitting a small job costs more than it saves.

## How it runs

1. **Plan in the main chat (Fable recommended, Opus if the account cannot run Fable, see below).** For a batch from the ready to build pile the plans are already written and approved: the build chat is the main chat, and it reads them and writes the parts list. The normal plan and footer, plus a parts list: each part's files, its Done means checks, the decisions already made (table and column names, RPC names, API shapes) and the order (the migration before the page that reads it).
2. **`/new-feature` as normal.** One branch for the whole build. Agents work in that branch, never their own. A batch from the ready to build pile (`docs/BATCHES.md`) counts its parts across all its items: three small plans on one page are three parts.
3. **Hand each part to an agent** (table below). Parts that touch different files run together in one message. Parts on the same file run one after the other.
4. **Brief every agent fully.** It only knows what is in its prompt: the goal, the exact files it may touch, the decisions already made, what is out of scope, and the Done means checks it must meet. Tell it to follow `CLAUDE.md` and `/code-structure`.
5. **Read each result before moving on.** Fix small slips yourself. If a part is wrong, re-brief once with what was missed; if it is still wrong, do it yourself. Never redo work an agent finished correctly.
6. **`/prove` and `/ship` in the main chat**, on the whole branch. The fresh reviewer in `/prove` is the independent check, so there is no separate reviewer agent.

## Which agent, model and effort

Follows the model guide in `CLAUDE.md` ("Plan mode: name the best model and effort").

| Part | Agent | Model, effort |
|---|---|---|
| Finding where code lives, reading how something works | `Explore` | Sonnet, low |
| Pages, tabs, components, styling, motion | `ui-builder` | Opus, high |
| Netlify functions and fixes with a known cause | general-purpose, `model: opus` | Opus, high |
| Copy, docs edits, `?v=` bumps across many files | general-purpose, `model: sonnet` | Sonnet, medium |
| Migrations, tables, RLS, database functions | `supabase-builder` | Fable, xhigh |
| ServiceM8 import and sync (`sm8-*` functions) | `servicem8-integrator` | Opus, high |
| Anything that changes money, stock or payroll (invoices, claims, Xero, receiving) | general-purpose, `model: fable`, `effort: xhigh` | Fable, xhigh |

- Never Haiku for code that ships.
- If a part does not clearly fit a row, take the stronger option.
- The named agents live in `.claude/agents/`. Their model and effort are set in each file.

## When Fable is not available (owner's rule from 20 Dec 2026)

Fable is the first choice wherever the table says Fable. Some subscriptions (Cooper's) only run Fable on paid credits, so:

- **Planning:** plan on Fable. If the chat cannot switch to Fable, or the account has no Fable left, plan on Opus at `high` (`max` for money, stock, RLS or migrations) and say so in the `Best model:` line.
- **Agents:** call the Fable parts with Fable. If that agent call fails because the model is not available on the account (no access, no credits, usage limit), check `git status` for anything it half wrote, keep or undo it, then run the same part again with `model: opus` and `effort: max`. Never stop the build over it.
- **Cooper's chats never use `max` (Cooper, 23 Dec 2026):** wherever this page, a plan or an agent file says `max`, his chats use `xhigh` (Extra), agents included.
- **Say so:** the final reply names any part that ran on Opus instead of Fable, so the owner can ask for a Fable review of it later.

## Why

- Fable's planning cuts the costly mistakes (wrong schema, missed edge case). Cheaper models do the routine parts.
- Agents keep file reading out of the main chat, so it stays sharp through a long build.
- The risky parts (database, money, stock) always get the strongest model, whoever is building.
