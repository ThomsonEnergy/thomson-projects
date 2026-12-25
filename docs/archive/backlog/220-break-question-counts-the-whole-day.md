# 220. The break question counts the whole day

**Status:** Built 25 Dec 2026, on `staging` (PR 1418). Goes live at the next release, first, with items 217 to 219 and 221 to 223. Spec A1.

**By:** Jasper

**Summary:** Clock-out asks about the break only when one job runs past 6 hours, so a long day over two jobs can be paid with no break taken off

**What happens today (code on `main` and `staging`, 24 Dec 2026):** `openClockOutModal` asks "Did you take your break today?" when the run on the job being clocked out of is over 6 hours (`shiftRunRows` in `js/clock-activity.js` only joins pieces on the same job). Three hours on one job then five on another is never asked, and the full 8 hours are paid.

**How often (production, last 60 days):** 68 person days over 6 hours were on two or more jobs. 13 of them have no break answered and no 30 minute gap between shifts. (One job days: 17 of 182, not looked into; hours typed into Timesheets are one likely cause.)

**Why now:** item 219 makes swapping jobs a one second hold, so more long days will be cut into short pieces. It must not go live without this.

**Notes for Jasper from Cooper's chat (24 Dec 2026):** Cooper is building item 218 (Complete is the checkpoint) ahead of this one, on top of item 219. It has not touched anything about breaks or pay, that is yours.
- **219, 218 and 182 all wait for this before they go live.** They can sit on the test site until then.
- How 218 does it (`openClockOutModal`): time, break and LAHA first, as before. Then `signOffFirst` holds the clock-out time and every answer so far, break included, in `clock_out_holds`, runs the sign-off (`js/job-wrapup.js`), and only then does `finalizeClockOut` save the shift, as it always has. A clock-out left part way comes back with the break answer it had (`pickUp`).
- Best started once 218 is on `staging`, so you change the clock-out screens once. The break question is still `renderStep2` and its 6 hour check: nothing there was changed. A new break answer needs its name added to the list in `hold` and `pickUp`.
- Check one day end to end when you test: two jobs at one site, a swap, over 6 hours in total, a thing missing at the checkpoint, clock out ten minutes later. One break question, and the paid hours stop at the time first tapped.

- **Going live, the order (Cooper, 25 Dec 2026):** this item first, then 217 to 219 and 221 to 223 together in one release (migrations 20270228000000 to 20270302200000, in number order). Item 182 is not on `staging` and must not go with them: it waits in PR 1389 until the staff notice email has been checked, sent, and 14 days have passed. Ask the adviser at the same time whether the amber line on My Day (223) needs any notice: it shows only the person their own unfinished jobs.
- 223 did not touch the clock-out steps. It added `signoffGapsLine` beside `jobSignOffBars` in `supabase-client.js` (now `?v=203`).

**The plan (25 Dec 2026, Jasper's chat, read against `staging` with items 217 to 223 on it)**

**What is wrong, checked in the code:** the 6 hour test in `openClockOutModal` runs from `runStartIso`, the start of the pieces on the same job (`shiftRunRows`). A hold to swap (`swap_open_shift`) ends one job and starts the next with no clock-out steps, so it never asks, and the last clock-out only counts its own job. Office time before a job is not counted either (`shiftRunRows` is empty for time not on a job). The day form in Timesheets already counts the whole day and puts the break on any piece of it, so clock-out is the odd one out.

**Production, 60 days to 25 Dec 2026 (read only):** 242 person days over 6 hours. 31 had an unbroken run over 6 hours with no break answer: 30 of them over more than one job, or a job plus office time (this fix), 1 on one job. 4 more days show "Break not recorded" on Team timesheets although the person was off the clock for 30 minutes or more. 12 gaps of 15 minutes between shifts.

**The rule, one function used in three places:** an unbroken run is the person's shifts one after the other, any job, office or other time, where each gap is under 30 minutes (punches are on the quarter hour, so that means back to back or 15 minutes apart). ServiceM8 imports are left out. The hours of a run are the time worked, gaps not counted. Over 6 hours with no break answer that day: asked, once.

1. **Clock-out** (`openClockOutModal`): the 6 hour test, the default break time (12:00 when it is inside the run, else the middle) and the check when it saves all use the day's run, not the job's. The break step gains one line saying why it is asked: "You have been on the clock 8h since 7:00 am." A hold to swap still asks nothing: the question comes at the real clock-out and counts everything. Switch job asks at the switch when the run is already past 6 hours, as now, and the last clock-out does not ask again.
2. **Where the break goes** (`saveClockOutRunFixes` in `js/clock-activity.js`): the same rule as today, over every piece of the day's run instead of the pieces on one job: the piece the break started in when it is long enough to hold it, else the longest piece. A piece already pushed to Xero is never picked. The stage fix in that function stays on the same job's pieces. The break comes off the labour cost of the job that holds it, as it does today.
3. **Team timesheets** (`timesheets.html`): "Break not recorded" and the day form's "Let us know if a lunch break was taken today" use the same run test in place of the day's total, so a day with 30 minutes or more off the clock is not flagged and nobody adds a break that takes the half hour off twice.

**Answered (Jasper, 25 Dec 2026, with the yes):** 30 minutes or more off the clock counts as the break: nothing is asked and nothing is flagged. Before this, any gap at all, even 15 minutes, started the 6 hours again at clock-out; now it takes 30.

**Not changing:** the hold and pick up of a clock-out left part way (the break answers keep their names, nothing to add to `hold` or `pickUp`), the 12 hour check (item 200), the sign-off (item 218), `share_shift_at_site` (it already keeps a break in one piece), past days, and Sparky's add time. No migration: staff already edit their own shifts under "Staff can manage own time entries".

**Build notes:** new `unbrokenRuns(rows)` and `dayRunRows(entry, recentEntries)` in `js/clock-activity.js`, beside `shiftRunRows` (which stays for the stage fix and the site swap). `recentRead` in `openClockOutModal` also reads `xero_pushed_at` and `sm8_activity_uuid`. "Answered today" becomes any piece of today or of the run (a run over midnight). Bump `clock-activity.js?v=3` in `home.html`, `my-day.html`, `timesheets.html` and the `loadJsOnce` line, and `supabase-client.js?v=203` on every page.

**Done means**
- 3 hours on one job, hold to swap, 5 on another at the same site, clock out: the break is asked once, and Timesheets shows 7.5 paid hours with the break on the piece it started in.
- 4 hours in total over two jobs: not asked.
- 4 hours, 45 minutes off the clock, 4 hours: not asked, and Team timesheets does not list "Break not recorded" for that day.
- 5 hours of office time, then 2 hours on a job: asked.
- Break answered at a Switch job earlier that day: not asked again at the last clock-out.
- A clock-out left at the sign-off and picked up ten minutes later: the break answer is still there, and the paid hours stop at the time first tapped.

Touches: `public/js/supabase-client.js`, `public/js/clock-activity.js`, `public/timesheets.html`, `scripts/page-budgets.json`, and version numbers only in `public/home.html`, `public/my-day.html`, `public/project.html`, `public/js/job-time.js`, `public/js/job-quick-bar.js` and every page that loads `supabase-client.js`

Overlaps: none building on the clock-out steps (checked 25 Dec 2026: branches, open PRs, backlog). Items 217 to 219 and 221 to 223 are on `staging` already: build on top of them. Item 165 (Jasper, `claude/vigilant-cannon-x955i5`) and item 15 part 3 (PR 1158) change only version numbers in `timesheets.html`, so a Hold from either can be passed. Item 108 (payroll in one push) and item 195 name `timesheets.html` and are not started.

Kind: feature into `staging` (it sits on items 218 and 219, which are not live); migration no; payroll yes (paid hours), no data changed so no backup.

Size: small, about 1 hour of chat build time, one PR. Jasper's own time: one answer and a 10 minute test.

Test on staging: staff@staging.test. The build chat sets that login up with a day in progress (3 hours on one job, swapped 5 hours ago to a second at the same site), so the test is: tap Clock out, see the break question once with the "on the clock" line, Continue, then open Timesheets and see 7.5 hours. No keys needed.

Simpler: nobody has to check long days over two jobs for a missing break, and the office no longer chases a "Break not recorded" that was a lunch off the clock. No toggle and no new step: one question, asked at the right time.

Best model: Fable 5.2, effort xhigh, because it changes paid hours.

**Built (25 Dec 2026, PR 1418).** As planned, with three things the review added:
- Shifts that overlap count once in a run (a block typed over a clocked shift no longer makes a short day look long).
- A clock-out left at the sign-off and finished the next morning still reads the whole run, so the break answer is kept.
- `my-day.html` and `timesheets.html` budgets went up one 5 KB step each: the rule is 2.2 KB of new shared code and `staging` had left 2 KB and 0.4 KB.

Proved in a browser on a build of the branch against the staging database (the preview link is not reachable from a cloud chat): all six Done means, plus 3 hours, 15 minutes off, 5 hours (asked), the Timesheets day form, and Team timesheets' "Break not recorded".

Known edge, left as the rule says: on a Switch job, 23 minutes or more spent on the sign-off steps leaves 30 minutes between the two shifts, and that counts as the break (it is off the clock and unpaid).

**Found by the last review, not part of this build, not fixed (25 Dec 2026):**
- **Bug, needs Jasper's yes (payroll):** the Timesheets day form can put a break on a row already pushed to Xero. `timesheets.html` picks the block that carries the break without looking at `xeroPushed`, and the save writes it (`if (isBreakTarget) Object.assign(fields, breakFields)`). A day already in Xero as 8.5 hours, then "Yes, taken" in the form: TEops shows 8.0, Xero paid 8.5. Read in the code, not yet tried in a browser. The open question is what the form should do when every block of the day is already in Xero.
- A clock-out left with nothing more to sign off goes back to step 1 when picked up, and shows the break step again with the answer filled in (item 218's pick up).
- A shift over midnight puts the break on the row before midnight, so the total is right and each day is out by the break.
- By the rule as agreed: 5 hours, 15 minutes off the clock, 3 hours is asked, and a Yes takes the usual 30 minutes off on top of the 15 (before, it was not asked at all).
