# How we build: idea to live (Jasper and Cooper)

Written 21 Dec 2026. What to type and what you will see, one step at a time. The rules behind it are in `CLAUDE.md`; this page is the day to day.

## The whole thing in five lines

1. **Plan.** One idea, one new chat. It writes a plan.
2. **Yes.** You answer its questions and approve the plan.
3. **Build.** A new chat builds it, together with any other approved plan for the same page.
4. **Test.** You try it on the test site.
5. **Release.** One word puts everything tested live.

Something live is broken? That is a bug, not a feature: go to "Bugs" below.

## Starting any chat

1. Open https://claude.ai/code (or the Code tab in the Claude app).
2. Pick the repository **ThomsonEnergy/thomson-projects** and your usual environment (Cooper: **thomson-projects**).
3. Pick **Auto** in the mode dropdown next to the message box, or it stops for an Allow tap at every database call.

## Step 1. Plan (one new chat per idea)

- Type: `Plan this: <the idea in your own words>`. A photo or screenshot helps.
- It may ask a few questions. Answer them in that same chat.
- It shows the plan and saves it with a number. You will see it in TEops under **Office > Build board**, column **Waiting on you**.
- Model: Opus, effort high. Use Fable only for a plan about money, stock, payroll, security or the database.
- Run as many plan chats at once as you like. Plans never clash with each other.
- You can close a plan chat once the plan is saved. Nothing is lost.

## Step 2. Yes

Read three lines at the bottom of the plan before you approve it:

- `Overlaps:` if it names another item, build the two together (Step 3).
- `Size:` hours of chat build time and how many PRs.
- `Simpler:` what people no longer have to do. If this line is weak, push back.

Never approve a plan that still has a question open. A build chat has nobody to ask.

To see which waiting plans belong together, ask any chat: `Which plans waiting on me touch the same pages? Group them.`

## Step 3. Build (one new chat per batch)

A batch is one plan, or a few plans that touch the same page.

1. Open a **new** chat.
2. Set the model the plan names on its last line (`Best model:`). With several plans, take the strongest. Type `/model` and pick it, then type `/effort high` (or the level it names).
3. Type one of:
   - `Build item 158. Yes to the plan.`
   - `Build items 158 and 164 together on one branch. Yes to both plans.`
4. What you will see: it checks nobody else is on the same pages, puts your name on the card (Build board, **Building and on staging**), builds, tests it in a real browser, and merges it onto the test site.
5. If the build changes the database it stops once and shows you the SQL. Say `yes`.
6. Leave that chat open until you have tested (Step 4). Then close it. The next batch gets a new chat.

How many at once: two or three build chats between the two of you, each on a different part of the app (quotes, stock, inbox, schedule). More than that and the testing piles up on you, not on Claude.

Shortcut for now: saying `yes` in the plan chat still builds it right there. Fine for a small job that overlaps nothing.

## Step 4. Test on the test site

- https://staging--thomsonprojects.netlify.app (fake data, test logins in `docs/STAGING.md`).
- The plan's `Test on staging:` line gives the login and the three or four clicks.
- Something is wrong: tell the **same build chat** what you clicked and what you saw. A screenshot helps. It fixes it and puts it back on the test site.
- All good: nothing to do. It waits on the test site for the release.

## Step 5. Release

- Weeknight or end of week, new chat, type: `release`.
- It updates the live database (with a backup first when money or stock changed), puts the test site's code live, checks the deploy and tells you what went live.
- Something on the test site you are not happy with: say so at the start of the release chat and it takes that out first.
- Saturday or Sunday (nobody is on the app): a finished build can go straight live. Say `go live` in the build chat.

## Bugs (something live is wrong)

1. New chat. Type: `Bug: <what happened, the J number, what you expected>`. Add a screenshot.
2. It finds the cause and shows a short plan. Say `yes`.
3. It fixes it and puts it live straight away, any time of day. No test site wait, no release.

- Cause unknown, or it touches money or stock: Fable, `/effort xhigh`, and nothing else in that chat.
- Reports from the crew arrive in TEops under **Bugs & Updates**. To turn them into plans: `Plan the new Bugs & Updates reports.`

## Which model

| Job | Model | Effort |
|---|---|---|
| A plan | Opus | high |
| A build | what the plan's last line says | what it says |
| Money, stock, payroll, security, the database, a bug with no known cause | Fable | xhigh |
| Small fix on one file, wording, docs | Sonnet | medium |
| A quick lookup, a yes or no | Haiku | low |

Cooper: Fable runs on paid credits on your login. Where it says Fable, use Opus with `/effort max`.

## The Build board (Office > Build board)

- **Waiting on you:** plans that need a yes or an answer, and your to-dos.
- **Building and on staging:** who is building what (the name on the card), and what is on the test site.
- **Planned and ideas:** not started.
- **Live:** what has shipped.

Look at it before you start a build. If the other person's name is on the same page, ask them first.

## Do

- One idea per plan chat. One batch per build chat.
- Answer a question in the chat that asked it.
- Test the day it lands on the test site.

## Do not

- Keep one chat going for job after job. It gets long, starts forgetting detail and costs more per message.
- Build the same page in two chats at once.
- Approve a plan with a question still open.
- Paste a real password or key into a chat. Claude opens a secure form when it needs one.

## Coming with item 163 (not built yet)

The Build board gets a **Ready to build** column. Saying yes in the plan chat moves the plan there and the chat stops. Plans that touch the same page are grouped into batches by themselves, each showing the hours and the model. A Copy button gives you the line to paste into a new chat. Until that is live, Steps 2 and 3 are as written above.
