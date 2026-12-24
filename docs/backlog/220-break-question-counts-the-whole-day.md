# 220. The break question counts the whole day

**Status:** For Jasper, on Fable. From item 219, not planned in full.

**Stage:** planned

**Summary:** Clock-out asks about the break only when one job runs past 6 hours, so a long day over two jobs can be paid with no break taken off

**What happens today (code on `main` and `staging`, 24 Dec 2026):** `openClockOutModal` asks "Did you take your break today?" when the run on the job being clocked out of is over 6 hours (`shiftRunRows` in `js/clock-activity.js` only joins pieces on the same job). Three hours on one job then five on another is never asked, and the full 8 hours are paid.

**How often (production, last 60 days):** 68 person days over 6 hours were on two or more jobs. 13 of them have no break answered and no 30 minute gap between shifts. (One job days: 17 of 182, not looked into; hours typed into Timesheets are one likely cause.)

**Why now:** item 219 makes swapping jobs a one second hold, so more long days will be cut into short pieces. It must not go live without this.

**Plan to start from:** ask when the hours clocked that day (all jobs, unbroken run) pass 6, once a day as now. The break goes on the longest piece that can hold it, whichever job that is, as it does for pieces of one job. Past days are left alone; the timesheet dashboard already flags days over 6 hours with no break.

**Done means**
- 3 hours on one job, swap, 5 on another, clock out: the break is asked once, and Timesheets shows 7.5 paid hours.
- 4 hours in total over two jobs: not asked.
- Break already answered earlier that day: not asked again.

Touches: `public/js/supabase-client.js`, `public/js/clock-activity.js`

Overlaps: item 219 (Cooper: same clock-out steps, live together), item 218 (Cooper: same steps), item 108 (Jasper: payroll).

Kind: feature into `staging`; migration not expected; payroll yes.

Size: small, under an hour of chat build time, one PR (a guess until it is planned).

Test on staging: staff@staging.test clocks in on two jobs in one day, 8 hours in total, and clocks out.

Simpler: nobody has to check long days for a missing break by hand.

Best model: Fable 5.2, effort xhigh, because it changes paid hours.
