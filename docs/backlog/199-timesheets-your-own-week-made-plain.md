# 199. Timesheets: your own week made plain

**Status:** On `staging` 24 Dec 2026, waiting on Cooper's test.

**Stage:** on staging

**By:** Cooper

**Check this plan before building (Cooper, 23 Dec 2026).** It was planned on Opus 5.6 at medium effort and is to be built at high or above, so read it as a careful draft, not as settled fact. Before writing any code: read the pages, functions and tables it names on `staging`, and check that the files are right, nothing on the live page is missing, the figures and sums still hold, and the Done means can really be clicked. Look hardest at: that hours, breaks, leave and pay come out the same as today, and that a past day cannot save as still clocked in. Fix small slips in this file and carry on. If something changes what people see, a price, stock or hours, tell Cooper in plain words and wait for his answer. What he decided stands.

**Found when the plan was checked against the code (24 Dec 2026):** a day whose time came in from ServiceM8 has time, though the page does not list it, so it is never amber. The length of each shift was on the page and missing from the table: kept on a day with more than one. With two jobs in the editor the finish check has to run before the overlap check, or two blank finishes read as an overlap.

**Summary:** A missed day stands out with one button to add it, the week's hours are at the top, and quiet days are one line

**Note:** What was built: spec A52. No migration.

Cooper, 23 Dec 2026: "Should this UI update be carried through any other areas ... like the timesheets that could be made more user friendly?"

The other pages from that answer (My Day, Tasks, Stock) are items 201 and 197.

Looked at on the test site on a phone and a laptop, with read-only counts from production (last 30 days): 412 time entries by 11 people; 122 saved more than 15 minutes after their start time (typed in later, or saved again after a change); 25 added on a later day; 5 of 83 booked person-days (3 people) with no time and no leave.

**Why:** Every empty day says "No entry" twice, including weekends and days still to come, so a real gap looks the same as a Sunday. Instead: the week's total and "1 day to fix" at the top; a past day booked on a job with no time goes amber with the job and booked times and one Add button that fills the day editor from the booking (the person checks and saves, never saved by itself); weekends and days to come are quiet lines; the help sentence goes.

**Rules (Cooper, 23 Dec 2026: "keep all the original functionality for everything and if it touches financials then leave it to Jasper and fable").**

- Every button, field, filter, link and message on the page today still works after. The live page is listed line by line before any mock-up, and the build checks the same list.
- Cooper's part is how the page looks and what is filled in to start with. How hours, breaks, stages, rates, leave and LAHA are worked out does not change. Anything that needs that moves to Jasper's part.
- "+ Add" buttons sit at the top beside the heading (CLAUDE.md).

**For Jasper, on Fable:** the team side of Timesheets that pay runs from (Team timesheets, the "Timesheets need fixing" list, leave approvals, the Xero push). One suggestion for it: list a booked day with no time under "Timesheets need fixing", which today covers overlaps, a clock left running and LAHA answers. Goes with items 108 and 195.

## Timesheets: what is there now and where it goes

Mock-ups, drawn on the real test site page: `docs/mockups/199/timesheets-phone.webp` and `timesheets-laptop.webp`. Read from `timesheets.html` on 23 Dec 2026.

**Changes (a person's own week and the page top only)**

| Now | After |
|---|---|
| Previous, week dates, This week, Next | The same four; on a phone they fit one row as arrows |
| Page sentence with the My Day link | Laptop the same; on a phone just the link, beside the title |
| + TAFE day (8h), + Add missed entry | The same, at the top of the card |
| "Click any day to edit it" sentence | Gone; every day has an arrow, and every day still opens with a tap, weekends and days to come too |
| Each day: hours, jobs, times, stages or split, Packing / Travelling tag, "No stage selected" in red, break or "No break taken" with the reason, leave and part-day leave, in progress | All kept, tidied to one block a day |
| "No entry" twice on an empty day | Once, quiet |
| (new) | The week's hours so far and "1 day to fix" at the top, from the same sum the days use now |
| (new) | A day to come shows its booking |
| (new) | A past day booked on a job with no time is amber, with + Add |

A day is amber only when it is over, had a job booking, and has no time, no approved whole day leave, no public holiday and no "Not available" time. Two jobs booked: + Add opens with a block for each.

**The day editor is not changed:** job search and recent jobs, what the time is for, Packing / Travelling / On site, the overnight question, stages and their split, the whole-day waterfall, start and finish, Remove, + Add another job for this day (in view under one job; check with three), lunch break and why not, the Xero lock, overlap checks, Save, Cancel. + Add uses the filling-in it already has for Sparky (`openDayEditPanel(..., prefill)`), with one amber line saying it came from the booking. Nothing is saved until the person taps Save.

**The finish time is left blank (Cooper, 23 Dec 2026),** so booked hours never become paid hours by a tap. The job and booked start are filled in, the finish box is amber, and the line above says "Put in when you finished (booked until 3:30 pm), then Save."

**A day that is over needs a finish time to save.** Today the editor saves a past day with no finish as a shift still running (`clockOut` null in `saveDayBlocks`), which then shows under "Timesheets need fixing". Save on a past day with a blank finish says "Put in when you finished" and saves nothing. Today's day can still be saved with no finish, as now. This only stops a wrong save, it does not change how hours are worked out.

**Not touched (Jasper's, or fine as it is):** Timesheets need fixing with Fix and Answer, Team timesheets and Lunch breaks, All entries (Dev Mode) with bulk delete, Request leave and How leave works, My leave requests and balances, Leave with Add leave for someone, its filters, Approve, Decline and Delete, Push to Xero Payroll, Non-billable time. On a phone they stay the closed tiles they are now.

**Done means**

- As staff with a past job booking and no time: that day is amber, "1 day to fix" shows, + Add opens the editor with the job and start in and the finish blank.
- Save with the finish still blank: it says to put in when you finished, and nothing is saved. Put one in and Save: the day shows its hours, the amber and the count are gone.
- A day on approved leave, a public holiday, a day marked Not available, a weekend with no booking, and today are never amber.
- Tap a Saturday with no entry: the editor opens as it does now.
- Every line of the "Now" table is there after, on a phone and a laptop. The admin page's other cards look and work the same before and after.
- The week's total equals the sum of the days, and matches Team timesheets for the same person and week.

Overlaps: item 200 (same page, one batch), item 15 (Jasper) changes only a version number on this page, no need to wait, items 108 and 195 (Jasper, the pay side of the page).

Touches: `public/timesheets.html`, a new `public/js/my-week.js` for the week list

Kind: feature into `staging`; migration no; money, stock, RLS and payroll no.

Size: 1 to 2 hours of chat build time, one PR.

Test on staging: log in as admin@staging.test and book staff@staging.test on a job yesterday on Schedule, then log in as staff, Timesheets: yesterday is amber. Tap + Add, Save (it asks for the finish), put in 3:30 pm, pick the stage and the lunch break, Save.

Simpler: nobody has to read seven "No entry" days to find the one they missed, or look up which job it was. The finish time is still typed by hand, because only the person knows it.

Best model: Opus 5.6, effort high, because it is a page people's pay starts from, though the pay side is not touched.
