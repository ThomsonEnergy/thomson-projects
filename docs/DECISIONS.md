# Decisions and Progress Log

Newest first. Every chat adds its lines before it ends (`CLAUDE.md`, "Keep every chat in the loop"). Read this first to catch up.

**One short line each** (300 characters at most, `npm run check` fails on more): what changed, the item or PR number, and where the detail is. The detail goes in the item or spec file, never here.
Shorthand: "backlog 74" is `docs/backlog/074-*.md`, "built 120" is `docs/archive/backlog/120-*.md`, "spec A25" is `docs/spec/A25-*.md`.

This file holds about the last week (20 KB at most). `npm run docs` moves the oldest days into `docs/archive/DECISIONS_<yyyy-mm>.md`. On a merge clash here or in an archive keep both sides, never one.
Entries up to 3 Dec 2026 were written long and cut short that day: their full text is in `docs/archive/DECISIONS_2026-11.md` and `DECISIONS_2026-12.md`.

## 25 Dec 2026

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

## 24 Dec 2026

- 24 Dec 2026 (Cooper): build 218 then 182 now, ahead of Jasper's items, on top of item 219's branch. Item 220 (break, pay) stays Jasper's, with notes left in it. Nothing goes live before 220.
- 24 Dec 2026 (Cooper): yes to items 218 (Complete is the checkpoint) and 182 (job sign-off record on the employee card), both ready to build, 218 first. Apprentices can fill in the Disconnect and Reconnect sheets.
- 24 Dec 2026 (Cooper): item 218: the CCEW is only asked for once the job is marked complete. On a job over several days nobody is asked or needs a reason, and the pill stays grey until then. Backlog 218.
- 24 Dec 2026 (Cooper): item 218: only a tradesman can be held by the CCEW at clock-out (title says Electrician, not Apprentice). When an apprentice signs off, it goes to the last tradesman on the job as a red bar. Backlog 218.
- 24 Dec 2026 (Cooper): no extra admin in items 218 and 182: the Sorted button goes (lines clear themselves), nobody judges a reason, and the only mark on a person's record is the office having to tap Ask. Each person sees their own.
- 24 Dec 2026 (Cooper): item 182 replanned as a job sign-off record on the employee card (KPIs tab), counted from item 218's checkpoint, with a Well done. The draft staff notice must change first. Three questions for him.
- 24 Dec 2026 (Cooper): item 17 is being built: 16 ease of use fixes (own next of kin and address, one Save on My Profile, incidents save themselves, search inside chats, kept inbox replies and more). Backlog 17.
- 24 Dec 2026 (Jasper): item 213 built (PR 1313, bug fix into `main`): on a price list job Admin and Finance can type Price each on the invoice and it saves, for that invoice only; Sales sees it locked. Detail in spec item 109.
- 24 Dec 2026 (Cooper): item 211 built, straight to the live site (PR 1299, migration 20270222000000): task, booking, lead, chat, variation, call request and licence notifications land on the exact one with the amber spark. Spec A19.
- 24 Dec 2026 (Cooper): item 167 is being built: photo zoom in the one photo viewer (wheel, double click, drag, pinch). Backlog 167.
- 24 Dec 2026 (Jasper): item 213 (bug fix, building): on a price list job Finance and Admin can change Price each on the invoice and it saves; Sales sees it locked. For that invoice only, the job's own price is not changed. Replaces 212 part C2. Backlog 213.
- 24 Dec 2026 (Jasper): item 212 part C: on a price list job Finance and Admin can change Price each on the invoice; it saves as that job's own price, so sheet, invoice and Left to invoice follow. From J7074. Backlog 212.
- 24 Dec 2026 (Jasper): SI3070 (J7074) unlocked by hand on production: credit note CN-20047 removed, $1,920.00 back on the two stages, Xero link cleared (voided there). Backup `backups.r20261224_si3070_*`. Backlog 212.
- 24 Dec 2026 (Jasper): new item 212, waiting on yes: Undo on a credit note, Edit amounts while an invoice is in Xero with no payment (Xero follows, same SI number), quote style add buttons on the invoice. From SI3070 on J7074. Backlog 212.
- 24 Dec 2026 (Cooper): item 210 built, straight to the live site on his word: an amber spark runs once around the comment a notification opens, in 2 seconds, with a trail and sparks, in place of the flashing ring. Spec A19.
- 24 Dec 2026 (Cooper): item 197 is being built on its own. It owns My Day's clock-in box (205 leaves it alone): nothing booked, everyone chooses, apprentices too. Clock-out asks again when gear is unsaved on the phone. Backlog 197.
- 24 Dec 2026 (Cooper): items 205, 206 and 207 are built now, ahead of Jasper's 165. Notes for Jasper on what changed, and that 165's migration needs a new number, are at the bottom of item 165's file.
- 24 Dec 2026 (Cooper): item 197 (job page, Home, My Day, Stock) is ready to build, on its own and next. It does not wait for item 165; items 205, 206 and 208 come after it.
- 24 Dec 2026 (Cooper): item 209 built (PR 1282, migration 20270218000000): one notification per comment, it opens at the comment with an amber ring flashing for 2 seconds, and the top bar windows swap. Spec A19.
- 24 Dec 2026 (Cooper): item 208 approved, ready to build: Like on feed comments, a like answers the tag, Like on the Tags to answer tile. Built in batch 17, after item 206.
- 24 Dec 2026 (Cooper): liking the post or comment that tagged you answers the tag (off the Home tile, green tick); taking the like back brings it back. Like also sits on the tile. Items 206 and 208; 208 waits on his yes.
- 24 Dec 2026 (Cooper): new item 208: a Like button on feed comments, the same as on posts (count, take it back, who liked it). A like no longer wipes a half typed comment. Waiting on his yes. Backlog 208.
- 24 Dec 2026 (Cooper): yes to moving 31 open gear lines to Before you leave at the release, once. The release chat runs the SQL in item 201 after migration 20270216000000; it keeps job stages where they are.
- 24 Dec 2026 (Cooper): items 204, 205, 206 and 207 approved as drawn, ready to build. Build order 204, 205, 206, 207. A job dragged onto the Schedule finishes at 3:00 pm; the other booking forms keep 3:30.
- 24 Dec 2026 (Cooper): item 207 also opens a booking's right click menu when the mouse rests on it for about half a second, never while passing over. Right click stays. Waiting on his yes.
- 24 Dec 2026 (Cooper): new item 207: a Find a job box at the top of the Schedule, drag a job onto a person's day and it fills their free time (to 3:00 pm), client not told unless Inform client is tapped. Mock-ups done. Waiting on his yes.
- 24 Dec 2026 (Cooper): item 204 also gets a "Regular hours" button at the top of the Schedule: the crew's odd days in one list, tap a person to change theirs. Mock-up added. Waiting on his yes.
- 24 Dec 2026 (Cooper): items 204 and 205: times read am and pm, never 24 hour. The time boxes are a list of times, because the browser's own box follows each device's setting. Mock-ups redrawn. Waiting on his yes.
- 24 Dec 2026 (Cooper): item 204: regular hours start at 6:00 to 4:00 on every day, the same as the Schedule, so only the odd days are typed. Job bookings still start at 7:00 to 3:30. Mock-up redrawn. Waiting on his yes.
- 24 Dec 2026 (Cooper): item 205: the + Group panel gets two buttons, Just once and Recurring (opens on Just once), and Book says which it will do. Mock-up redrawn. Waiting on his yes.
- 24 Dec 2026 (Cooper): item 206 redrawn: a small yellow "Tags to answer" tile on Home, oldest three, More scrolls inside the box, traffic light by working day (today green, 1 yellow, 2 or more red), reply in place. Mock-ups for 204, 205 and 206 in `docs/mockups/`. Waiting on his yes.
