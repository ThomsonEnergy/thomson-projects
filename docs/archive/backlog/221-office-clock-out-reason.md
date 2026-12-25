# 221. Office clock-out reason

**Status:** Built 25 Dec 2026, on `staging`. Goes live with items 218 and 220. Spec A57.

**Stage:** on staging

**By:** Cooper

**Goes live only with item 220** (the break question).

**Where it came from:** Cooper, 25 Dec 2026, on being told that item 218's lock never stops the office ending someone's shift: "I still want the office to have to give a reason for the overall override."

**What exists (item 218, on `staging`, spec A57):** the person asked cannot clock out until the job is signed off. Someone in the office who types a finish time on that person's running shift (Timesheets, Edit the day) goes straight past it, and nothing says it happened. The person still gets the red bar "Is J7201 finished?" afterwards. `signoff_lock` is an emergency off switch with no screen.

## Built

As planned. The lock itself writes the record, so when the job is changed and the shift ended in one save the reason lands on the job it ended on. Removing a running shift altogether (a wrong clock-in) asks nothing: no hours are kept. Removing it and typing it in again with a finish time is the same shift being ended, so it asks. A second visit the same day is asked about again, on the red bar and Home, even when the morning was signed off.

## Plan

1. **One question, only when it matters.** In Timesheets, a finish time put on someone else's shift that is still running, while they owe a sign-off, opens a box above Save: "Bob has not signed off J7201. Why are you clocking them out?" Save stays grey until it has a few words. Every other timesheet edit is as now.
2. **A forgotten shift counts too:** ending yesterday's shift for someone asks the same.
3. **The server refuses it without the reason,** so an old page or another screen cannot get past. With several stages ticked, the running shift is ended first and the rest added after it, so that way round closes as well.
4. **Where it shows:** the job's record for that day and its Activity ("Clocked out by Sal, 7:10 pm: phone was flat"), and the line on Home, Not done as expected.
5. **The crew member still owes the sign-off:** the red bar asks them for the photos, report and tasks. The office's reason explains the clock-out, not the missing photos, and never answers for them.
6. **The off switch** cannot be turned off without a reason either (`signoff_lock_reason`, checked by the database).

**Migration (SQL shown to Cooper first):** table `clock_out_overrides` (shift, job, day, person, who, reason, when; Admin, Finance and Sales read, written only by its function; "Active staff only"; index on every foreign key), function `clock_out_override(shift, reason)`, the lock trigger from 20270301000000 also checking the office, `signoff_lock_reason` on `company_settings` with a check.

**Done means:**
- As admin, end a running shift for someone who owes a sign-off: the box names them and the job, and Save is grey until a reason is typed.
- Save: the shift ends at the time typed, and the job's record, Activity and Home show who did it and why.
- That person opens TEops: the red bar still asks them to finish the job off.
- End the shift of someone who owes nothing (second person on the job, or already signed off): no question.
- Change the times of a finished shift: no question, as now.
- Ending it with two stages ticked asks as well, and the hours add up as before.

Touches: `public/timesheets.html`, `public/js/signoff-office.js`, `public/js/site-reports-list.js`, one migration.

Overlaps: item 218 (Cooper, on `staging`: this adds to it, same chat). Items 108, 165 and 195 name `timesheets.html` too, none is being built.

Kind: feature into `staging`; migration yes; RLS yes; no money, stock or payroll (hours save as they do now).

Size: small, about an hour of chat build time, one PR.

Test on staging: staff@staging.test clocks in to J5015 on a phone; admin@staging.test opens Timesheets, that day, Edit, types a finish time and Save. No keys needed.

Simpler: the office no longer has to remember or explain later why someone was clocked out. It adds one line to type, because only the person doing it knows why.

Best model: Fable 5.2, effort xhigh, because it changes the clock-out lock and RLS (Opus where the account has no Fable).
