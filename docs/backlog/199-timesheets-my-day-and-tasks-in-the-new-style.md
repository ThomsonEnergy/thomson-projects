# 199. Timesheets, My Day and Tasks in the same style as the new job page

**Status:** Idea from Cooper, 23 Dec 2026. Suggestions sent, no mock-ups yet.

**Stage:** idea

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

Overlaps: item 197 (My Day and the task panel, build that first), 108 and 195 (`timesheets.html`), 169 (`my-day.html`, on `staging`).

Touches: `public/timesheets.html`, `public/my-day.html`, `public/tasks.html`, `public/stock.html`

Kind: feature into `staging`; no migration expected; payroll figures and the push are not changed.
