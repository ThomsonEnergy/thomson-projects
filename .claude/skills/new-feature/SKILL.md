---
name: new-feature
description: Step 1 of the software factory (Isolate). Start a feature or bug fix on its own branch from the right base, after checking nothing else is building on the same files. Use at the start of any build, right after the owner's yes.
---

# /new-feature <short-name>

Every build starts here, after the plan has its yes. Never build on `main` or `staging`.

1. `git fetch origin main staging`.
2. **Overlap check**, three places, before making the branch:
   - `git branch -r --no-merged origin/staging` (branches still building) and the open PRs (`gh api repos/ThomsonEnergy/thomson-projects/pulls --jq '.[] | "\(.number) \(.head.ref) \(.title)"'`).
   - Open backlog items that name the same files: `grep -l '<file name>' docs/backlog/*.md` for each file in the plan's Touches line, then read the Status line of each hit ("Building in" or "waiting on yes") and its `**By:**` line (whose chat has it).
   - If another branch touches the same page or function: stop, say "build this in that chat" with the branch or PR number (and whose it is, when it is the other person's), and do not make a branch.
3. **Make the branch from the right base:**
   - Feature or update: `git checkout -b feat/<short-name> origin/staging`.
   - Bug fix (something live is wrong): `git checkout -b fix/<short-name> origin/main`.
   - On the laptop, where several chats share one folder, use a worktree instead so chats cannot tread on each other: `git worktree add ../te-<short-name> -b feat/<short-name> origin/staging` and work in that folder. Cloud sessions are already their own copy.
4. **Claim it:** put "Building in `feat/<short-name>`" on the **Status:** line of the item's file in `docs/backlog/`, set its Stage to `building` and add `**By:** <first name>` under the Stage line (whose chat this is: `CLAUDE.md`, "Two people build"; the Build board shows it and `check` fails without it) (or add the item as a new file with the next free number from `docs/IDEAS_BACKLOG.md` and its Touches line, if the plan was only in chat), run `npm run docs`, commit and push straight away so other chats see the claim before any code exists.
5. Write the plan's **Done means** list (3 to 6 checks a person could do by clicking) at the top of the PR body draft; `/prove` and `/ship` use it.

Then build with `/code-structure`.
