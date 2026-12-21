---
name: new-feature
description: Step 1 of the software factory (Isolate). Start a build on its own branch from the right base: a whole batch from the ready to build pile, or a bug fix, after checking nothing else is building on the same files. Use at the start of any build.
---

# /new-feature <batch or item number, or a short name>

Every build starts here. Never build on `main` or `staging`.

## 1. What is being built

`git fetch origin main staging` first, then one of:

- **A batch from the pile** ("Build batch 158", "Build item 158"). The yes was given in the plan chat; the Stage `ready to build` on `main` is the record of it. Read the pile as `main` has it: `git show origin/main:docs/BATCHES.md`, find the row that holds the number, and read every item in it (`docs/backlog/<number>-*.md`). Build the whole row, in number order, even if the owner named only one item.
  - **Hold is not empty:** stop. Say whose item is being built on which file ("item 123, Cooper, on `schedule.html`") and that this batch waits for it or is built in that chat. Make no branch.
  - **Hours says long:** take items from the front, in number order, up to about 6 hours. Say which ones stay in the pile.
  - **The number is not in the pile** (already claimed, or never given its yes): stop and say so. Never build a feature plan that is not `ready to build`.
- **A bug fix** (something live is wrong), or a build the owner told this chat to take straight to the site: the yes on the plan in this chat is enough. It does not go through the pile.

## 2. Overlap check

The pile already compared the backlog items. This catches work that has no item yet:

- `git branch -r --no-merged origin/staging` (branches still building) and the open PRs (`gh api repos/ThomsonEnergy/thomson-projects/pulls --jq '.[] | "\(.number) \(.head.ref) \(.title)"'`).
- For a bug fix, also the open items that name the same files: `grep -l '<file name>' docs/backlog/*.md`, then the Stage and `**By:**` line of each hit.
- If another branch touches the same page or function: stop, say "build this in that chat" with the branch or PR number (and whose it is, when it is the other person's), and make no branch.

## 3. Claim it on `main`, before any code

Other chats and the Build board read `main`, so the claim goes there first. A batch leaves the Ready to build column for both people within a minute.

1. A docs branch off `origin/main`. In every item of the batch: the **Status:** line becomes "Building in `<branch name>`" (keep it under 160 characters), `**Stage:** building`, and `**By:** <first name>` under the Stage line (whose chat this is: `CLAUDE.md`, "Two people build"; `check` fails without it). A bug fix with no item yet gets one now: a new file with the next free number from `docs/IDEAS_BACKLOG.md`, its Touches line and the same three lines.
2. `npm run docs` (it takes the batch out of `docs/BATCHES.md`), `npm run check`, commit, push, PR into `main`, merge when `check` is green. Then merge `main` into `staging` (a merge commit).
3. **If the PR clashes on a Stage line, another chat claimed the batch first.** Stop, close the PR and say whose it is. Do not resolve the clash.

## 4. The branch

One branch for the whole batch, cut after the claim has merged:

- Batch or feature: `git checkout -b feat/batch-<number>-<short-name> origin/staging`.
- Bug fix: `git checkout -b fix/<short-name> origin/main`.
- A cloud session that may push to one branch only: claim on that branch, then once the claim PR has merged restart it with `git checkout -B <branch> origin/staging` (or `origin/main` for a fix) and push with `--force-with-lease` (it holds only merged history).
- On the laptop, where several chats share one folder, use a worktree instead so chats cannot tread on each other: `git worktree add ../te-<short-name> -b feat/batch-<number>-<short-name> origin/staging` and work in that folder.

## 5. Done means

Put every item's **Done means** list at the top of the PR body draft, under its item number; `/prove` and `/ship` use them.

Then build with `/code-structure`: the items one after the other, a commit per item. A batch with 3 or more separate parts splits into agents (`docs/BUILD_ORCHESTRATION.md`). SQL still gets the owner's yes in this chat before it runs anywhere but the PR preview.
