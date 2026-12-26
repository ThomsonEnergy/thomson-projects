# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

**One short line each** (300 characters at most, `npm run check` fails on more): what changed, the item or PR number, and where the detail is. The detail goes in the item or spec file, never here.
Shorthand: "backlog 74" is `docs/backlog/074-*.md`, "built 120" is `docs/archive/backlog/120-*.md`, "spec A25" is `docs/spec/A25-*.md`.

This file holds about the last week (20 KB at most). `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`. On a merge clash here or in an archive keep both sides, never one.
Entries up to 3 Dec 2026 were written long and cut short that day: their full text is in `docs/archive/DECISIONS_2026-11.md` and `DECISIONS_2026-12.md`.

## 26 Dec 2026

- 26 Dec 2026 (Jasper): a merge into `main` that only changes notes no longer uses a live Netlify build; its deploy shows as cancelled, which is right. The live commit is at `/live-commit.txt`. How it works: `docs/STAGING.md`, "Live builds that Netlify skips".
- 26 Dec 2026 (Jasper): staff notice version 2 published and emailed to all 11 staff from TEops. It covers all of TEops as it grows and leaves personal phones out; only own Gmail AI, texts and calls AI and location are optional. Sign-off records can start 11 January. Item 157 part G.
- 26 Dec 2026 (Jasper): Netlify skipped live deploys on both sites from about 4 pm to 7 pm (account credits used up); Jasper fixed it. If a merge to `main` does not go live, look for "Skipped due to account credit usage exceeded" on the project's Deploys page.
- 26 Dec 2026 (Jasper): the staff surveillance notice is on the live site as a required policy (he said yes). TEops emailed it to Jasper alone at 5:30 pm; the other 10 are held until he says "send the rest", by Sunday 27 December. Backlog 157 part G.
- 26 Dec 2026 (Jasper): we write "trading since 2020" (never 2011); the August 2025 company date is given when asked for. Projects are named with place and date, none guessed. Capability statements done; website still says 2011. `docs/BUSINESS_FACTS.md`.
- 26 Dec 2026 (Cooper): on `staging`: size in Mark up is a slider with an actual size sample on the page, not three dots. A picked mark changes as you slide, and its corners no longer cover small text. Spec A17.
- 26 Dec 2026 (Cooper): fixed on `staging` only (the live viewer never had it): a zoomed PDF could not move up or down and slid away from the fingers. Same fix in Mark up. A lasting check is in `scripts/steps/keep/pdf-zoom.js`. Spec A17.
- 26 Dec 2026 (Jasper): live (migration 20270223300000): a required policy emails itself to staff from sales@, once a version, and keeps who was sent it and when. Nothing sent yet: the notice is not on the live site. Spec A26, backlog 157 part G.
- 26 Dec 2026 (Jasper): on forms and tenders, a question about the business (years trading) gets 2020; a question about the company or ABN gets August 2025; give both where there is room. Never 2011. `docs/BUSINESS_FACTS.md`.
- 26 Dec 2026 (Cooper): item 232 is on `staging` (PR 1467): View client quote beside Regenerate opens only the PDF already on the quote, never makes one. 10 of 146 live jobs have one. Found, not fixed: PDFs made on the test site come out blank. Spec A53, STAGING.
- 26 Dec 2026 (Cooper): planned, waiting on his yes: the employee card splits Outstanding from Completed, with a days bubble in the Pipeline's colours and a count on the KPIs tab. No migration. Mock-ups drawn. Backlog 235.
- 26 Dec 2026 (Jasper): nothing we write gives years in business (no "established", "since 2011" or "since 2020"): the company dates from August 2025. Show the work and the people. Capability statements fixed; the website still says since 2011. `docs/BUSINESS_FACTS.md`.
- 26 Dec 2026 (Jasper): new standing rule: nothing we write reads like AI wrote it (app text, customer emails, quotes, agents, website, docs). Rules in `docs/WRITING.md`, one line in `CLAUDE.md`, checked in `/prove` step 5.
- 26 Dec 2026 (Jasper): capability statements drafted as PDFs (Remote and Industrial, Solar and Electrical, one-page tender summary); source in the website repo, `capability/`. Safety paperwork they rely on is planned, waiting on his yes. Backlog 234.
- 26 Dec 2026 (Jasper): live: public website reworded so it does not read as AI-written, Winaico warranty now "up to 30 years" (30 BDX, 25 NCX, his answer), wiring animation error fixed. Website repo PR 13. Rules in that repo's `.claude/CLAUDE.md`.
- 26 Dec 2026 (Jasper): live: a required policy cannot be put off (no Remind me later or Finish later while one is unsigned) and signed PDFs take the Sydney date. Bug fix on his yes. Spec A26, backlog 157 part F.
- 26 Dec 2026 (Cooper): item 232 approved, ready to build: View client quote PDF on the Installer summary, greyed when there is no quote. Crew see the exact client quote, prices included (his call). Email quote to client is hidden from crew. Backlog 232.
- 26 Dec 2026 (Jasper): yes to the SQL of item 192 (migration 20270306000000), run on staging. Review fixes in PR 1420: prices save as a patch, a note never reprices a signed line, billing checks the total shown. Older gaps written up as backlog 233. Spec A17.
- 26 Dec 2026 (Jasper): notice v4 loaded on `staging` as a required sign-off, signing tested; app copy in `policies/`. Found, not fixed: Remind me later lets people skip it, and signed PDFs take the UTC date. Not on production. Backlog 157.
- 26 Dec 2026 (Cooper): straight to live: a PDF saved over keeps its earlier versions, to look at or put back (item 231, migration 20270223200000). Spec A17.
- 26 Dec 2026 (Cooper): on `staging`: simpler Mark up and PDF controls (item 228). One row of tools, tap a mark to change it, a drawing is never lost, Done saves in one step and the original stays clean. Spec A17.
- 26 Dec 2026 (Cooper): on `staging`: item 227 (job rows as boxes), long notes scroll in their box, Hold to share instead of the tick, photos and PDFs zoom 20 times and stay sharp, photos saved at 2560 px. Specs A50, A53, A35, A04, A17.
- 26 Dec 2026 (Cooper): backlog ideas for later: plans with no signal (229) and page pictures (230).
- 26 Dec 2026 (Cooper): the closed rows on the job page become separate boxes with a small gap, the open one outlined in blue (mock-up option B). Approved 26 Dec 2026, ready to build. Backlog 227.
- 26 Dec 2026 (Cooper): on My Day's clock-in box (test site only, item 197), tapping a picked job, Quoting or a booking again lets it go. Spec A53.
- 26 Dec 2026 (Cooper): the general notice goes out by email so the 14 days run over the holidays: draft v4, job sign-off records start Monday 11 January 2027. 11 Gmail drafts, not sent; must go by 27 Dec. Release live by then. Backlog 182.
- 26 Dec 2026 (Cooper): item 226 fixed and live (migration 20270223100000): crew can add a job from My Day, and leaving "What's this job about" blank no longer stops anyone. Spec A03.
- 26 Dec 2026 (Cooper): one general surveillance notice covers everything (draft v3): the job sign-off record is its section 4, and sign-ins, clock times and future updates are added. The separate item 182 email is dropped. Not sent, waits for the adviser. Backlog 182, 6.

## 25 Dec 2026

- 25 Dec 2026 (Jasper): item 192 (Variations tab as a full page worksheet) on `staging`: PR 1414 the page, PR 1420 saved prices, quantity that moves Stock and line notes (migration 20270306000000). Backup before the production migration. Spec A17, built 192.
- 25 Dec 2026 (Cooper): item 182 staff notice is draft v5: it does not look at anything else on a personal phone, it only uses what is put into TEops. Goes to everyone, Cooper and Jasper too: 11 Gmail drafts, none sent. Backlog 182.
- 25 Dec 2026 (Cooper): found live, not fixed: crew cannot use "+ New job (no quote)" on My Day, a database rule refuses every one. One line fix, waiting on a yes. Backlog 226.
- 25 Dec 2026 (Cooper): item 225 is on `staging` (PR 1415, migration 20270305000000), all nine checks passed there. No "Gone quiet" list on Home: the Pipeline's own signs of inactivity cover it. Not live before items 218 and 220. Backlog 225.
- 25 Dec 2026 (Cooper): item 182 is on `staging` (PR 1389, migration 20270305100000), switched off until a start date is set, so it can go live with the rest. The staff notice is drafted to all 9 in Cooper's Gmail, not sent: adviser, release, then 14 days. Backlog 182.
- 25 Dec 2026 (Cooper): item 225 built (PR 1415, migration 20270305000000): Assigned to on quotes and jobs, jobs to book go to the bookings owner, Home shows your own work first and its tiles scroll and drag taller. Not live before items 218 and 220. Spec A59.
- 25 Dec 2026 (Jasper): found, not fixed: the Timesheets day form can put a break on a row already in Xero (TEops shows 30 minutes less than Xero paid). Needs a yes for a bug fix. Backlog 220, OWNER_TODOS.
- 25 Dec 2026 (Jasper): item 220 is on `staging` (PR 1418, no migration): the break question counts the whole day, 30 minutes off the clock is the break. Six checks passed in a browser. my-day and timesheets budgets up 5 KB each. Spec A1; test steps in OWNER_TODOS.
- 25 Dec 2026 (Jasper): Tweed council moves all quotes and tenders to VendorPanel from 11 Jan 2027 (old portal closed 11 Dec). Register before then: steps in `docs/GROWTH_PLAN.md` 3.3, to-do in OWNER_TODOS.
- 25 Dec 2026 (Jasper): item 174 is on `staging` (PR 1413, migration 20270304000000): a billed PO item moves with one button (take off or credit, then move), Ask Finance for other logins. Six checks passed on the preview. Spec A10, A22; release steps in OWNER_TODOS.
- 25 Dec 2026 (Jasper): yes to item 220, built in the plan chat on his say (`claude/elegant-newton-q6daup`). 30 minutes or more off the clock counts as the break: not asked, not flagged. Backlog 220.
- 25 Dec 2026 (Cooper): item 225 approved, ready to build: Assigned to on quotes and jobs, To book, a shorter Needs attention, and Home tiles that scroll inside themselves and drag taller on a computer. Backlog 225.
- 25 Dec 2026 (Jasper): item 220 planned: the break question counts the whole day's unbroken run (any job, office time too), same rule at clock-out, the day form and Team timesheets. No migration. Waiting on yes and one answer. Backlog 220.
- 25 Dec 2026 (Jasper): batch 192 claimed (item 192, Variations tab as a full page worksheet): building in `claude/zealous-curie-f8ffx0`, 2 PRs into `staging`, the second with the migration. Backlog 192.
- 25 Dec 2026 (Jasper): batch 174 claimed (item 174, move PO items off a credited invoice): building in `claude/vibrant-noether-ebghe0`. Migration number moves to 20270304000000 (20270205 is now behind what staging has run). Backlog 174.
- 25 Dec 2026 (Cooper): plan for item 225: an Assigned to button on quotes and jobs, all bookings go to Cooper (he can hand one to Nathan, Jasper covers his leave), Needs attention shows your own work first. Waiting on yes. Overdue invoice date fix is Jasper's, item 195.
- 25 Dec 2026 (Cooper): item 223 built (migration 20270302200000): + Happy client on a job, nobody notified; one amber line on My Day for photos, report or CCEW still to add. Not live before item 220. Item 224 (sign a notice in TEops) dropped for an email. Spec A57.
- 25 Dec 2026 (Cooper): item 222: "Happy with that" on Home and the pill puts a good reason away for the whole office; left alone it leaves Home after 2 working days. No materials with a reason is green at clock-out. Spec A57.
- 25 Dec 2026 (Cooper): item 218 built (migration 20270301000000): clock-out is locked until photos, site report and tasks are done or have a reason, Home lists what was not done with Ask, and a Ready to invoice pill sits by the job number. Not live before item 220. Spec A57.
- 25 Dec 2026 (Cooper): item 217 is built (PR 1374, migration 20270228100000): fewer, shorter task lists, drag to reorder, and Before you leave read by the AI from the checklists. Spec A13, A53. Item 201's one-off sort was rewritten for it.
- 25 Dec 2026 (Cooper): item 219 built (PR 1376, migration 20270228000000): Other jobs at this site, hold one second to swap, one set of questions a job, and a forgotten swap put right at clock-out. Not live before item 220. Spec A56.
- 25 Dec 2026 (Cooper): yes to item 218's database change on the test site. Merged into `staging` (PR 1383), sign-offs there start from 25 Dec. Not live before item 220.
- 25 Dec 2026 (Cooper): the office must give a reason to clock someone out before the job is signed off. Item 221 built (migration 20270302000000, spec A57). Then 182, which stays off `staging` until the staff notice is changed.
- 25 Dec 2026 (Cooper): item 182 plan settled: reasons list, a line from 3 misses a month, percentages, amber line on My Day. No targets, no comparing staff, no notifications. Staff notice is one email. All in PR 1389. Not to be built yet.
- 25 Dec 2026 (Cooper): item 223 is on `staging` (PR 1394, migration 20270302200000): + Happy client on a job, nobody notified, and one amber line on My Day for what is still to add. Live after item 220. Item 224 dropped for a plain email.
- 25 Dec 2026 (Cooper): item 182 rebuilt in draft PR 1389, off `staging`: reasons, percentages by month, Well done; no score or comparing. Waits for the notice email plus 14 days. Go-live order and notes for Jasper are in backlog 220.
- 25 Dec 2026 (Cooper): item 222: "Happy with that" on Home and the pill puts a good reason away for the whole office; left alone it leaves Home after 2 working days. No materials with a reason is green at clock-out. Backlog 222.
- 25 Dec 2026 (Cooper): the office must give a reason to clock someone out before the job is signed off. Item 221, on `staging` (PR 1386). Backlog 221. Not live before item 220.
- 25 Dec 2026 (Cooper): item 182 (job sign-off record on the employee card) is built in a draft PR. It stays off `staging` until the staff notice is changed and 14 days old. Backlog 182.
- 25 Dec 2026 (Cooper): item 182: "no materials used" with a reason counts as all done on a person's record, and a reason is never amber there. No AI reads the reasons: none lowers the score. Backlog 182.
