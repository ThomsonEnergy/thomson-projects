# 199. Timesheets, My Day and Tasks in the same style as the new job page

**Status:** Timesheets mock-ups sent to Cooper 23 Dec 2026, waiting on a look. My Day, Tasks and Stock not drawn yet.

**Stage:** waiting on you

**By:** Cooper

**Summary:** Carry the job page ideas (item 197) to the other pages the crew use: what needs doing first, the rest one line each, the app fills in what it knows

Cooper, 23 Dec 2026: "Should this UI update be carried through any other areas ... like the timesheets that could be made more user friendly?"

Looked at on the test site on a phone and a laptop, with read-only counts from production (last 30 days): 412 time entries by 11 people; 122 saved more than 15 minutes after their start time (typed in later, or saved again after a change); 25 added on a later day; 5 of 83 booked person-days (3 people) with no time and no leave.

1. **Timesheets, the person's own week (first).** Every empty day says "No entry" twice, including weekends and days still to come, so a real gap looks the same as a Sunday. Instead: the week's total and "1 day to fix" at the top; a past day booked on a job with no time goes amber with the job and booked times and one Add button that fills the day editor from the booking (the person checks and saves, never saved by itself); weekends and days to come are quiet lines; the help sentence goes.
2. **My Day clock in.** With no job picked it is set to Admin, so a quick tap logs a job day as Admin. Booked today: today's job is already picked. No booking: the person has to choose. Item 197 already adds the "Before you leave" card here: build after it.
3. **Tasks page.** Each task takes three buttons. One line per task with a tick box, a tap opens the same task panel as the job page (item 197), empty boxes are one line.
4. **Stock on a phone.** Scan a part and search first, office buttons (Suggest restock PO, Upload pricelist) after them.

Leave alone: Schedule (redone in item 158), and Home.

**Rules for this item (Cooper, 23 Dec 2026: "keep all the original functionality for everything and if it touches financials then leave it to Jasper and fable").**

- Every button, field, filter, link and message on each page today still works after. The plan lists them page by page against the live page before any mock-up, as item 197 does, and the build checks the same list.
- Cooper's part is how the pages look and what is filled in to start with. How hours, breaks, stages, rates, leave and LAHA are worked out or saved does not change. Anything that needs that to change moves to Jasper's part.
- "+ Add" buttons sit at the top beside the heading (CLAUDE.md). On Timesheets, "+ Add another job for this day" is under the blocks today: keep it there only if it is in view with two or three jobs in the day, else move it up.
- Stock is order on the page only: costs, prices, POs, pricelists and stock counts are not touched.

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

**Open question:** does + Add fill in the booked finish time, or leave it blank for the person to put in? Leaving it blank is suggested, so booked hours never become paid hours by a tap.

**Not touched (Jasper's, or fine as it is):** Timesheets need fixing with Fix and Answer, Team timesheets and Lunch breaks, All entries (Dev Mode) with bulk delete, Request leave and How leave works, My leave requests and balances, Leave with Add leave for someone, its filters, Approve, Decline and Delete, Push to Xero Payroll, Non-billable time. On a phone they stay the closed tiles they are now.

Overlaps: item 197 (My Day and the task panel, build that first), 108 and 195 (`timesheets.html`), 169 (`my-day.html`, on `staging`).

Touches: `public/timesheets.html`, `public/my-day.html`, `public/tasks.html`, `public/stock.html`

Kind: feature into `staging`; no migration expected; payroll figures and the push are not changed.
