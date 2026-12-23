# 201. My Day, Tasks and Stock in the same style as the new job page

**Status:** Idea from Cooper, 23 Dec 2026, split from item 199. No mock-ups yet. Build after item 197.

**Stage:** idea

**By:** Cooper

**Summary:** Carry the job page ideas (item 197) to the other pages the crew use: what needs doing first, the rest one line each

Cooper, 23 Dec 2026: "Should this UI update be carried through any other areas ... like the timesheets that could be made more user friendly?"

1. **My Day clock in.** With no job picked it is set to Admin, so a quick tap logs a job day as Admin. Booked today: today's job is already picked. No booking: the person has to choose. Item 197 already adds the "Before you leave" card here: build after it.
2. **Tasks page.** Each task takes three buttons. One line per task with a tick box, a tap opens the same task panel as the job page (item 197), empty boxes are one line.
3. **Stock on a phone.** Scan a part and search first, office buttons (Suggest restock PO, Upload pricelist) after them.

Leave alone: Schedule (redone in item 158), and Home.

**Rules (Cooper, 23 Dec 2026: "keep all the original functionality for everything and if it touches financials then leave it to Jasper and fable").**

- Every button, field, filter, link and message on the page today still works after. The live page is listed line by line before any mock-up, and the build checks the same list.
- Cooper's part is how the page looks and what is filled in to start with. How hours, breaks, stages, rates, leave and LAHA are worked out does not change. Anything that needs that moves to Jasper's part.
- "+ Add" buttons sit at the top beside the heading (CLAUDE.md).
- Stock is order on the page only: costs, prices, POs, pricelists and stock counts are not touched.

Overlaps: item 197 (My Day and the task panel, build that first), 169 (`my-day.html`, on `staging`)

Touches: `public/my-day.html`, `public/tasks.html`, `public/stock.html`

Kind: feature into `staging`; no migration expected; money and payroll no.
