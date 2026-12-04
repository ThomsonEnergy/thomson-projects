# 122. The job plan (Gantt) every job goes on

**Status:** Idea 2 Dec 2026, needs its own plan session.

**Summary:** The job plan (Gantt) every job goes on: a window the job can be done in, who is needed and for how long, an order-by date for gear, Add to plan from the quote, the job and the Schedule, drag a job on, a reason when a job is left off, book from the window

**Status in full (as written 3 Dec 2026):** Idea 2 Dec 2026 (owner, after the walkthrough with Cooper), needs its own plan session

**High lead time:** Likely · **Depends on:** None

**Was headed:** The job plan (Gantt) every job goes on (idea 2 Dec 2026, needs its own plan session)

Owner, 2 Dec 2026, after walking the app with Cooper: the Plan on the Schedule page "needs more work and more visibility" (on the day he dragged a job, lost it, and there is no Undo). What he wants:
- **Every job is on the plan**, so the plan shows how many jobs there are to do and how to fill the Schedule. A job that should not be on it yet carries a ticked reason (waiting on client, or another reason); otherwise it is on.
- **A window** the job can be done in, and **an order-by date** for the gear.
- **Click the window:** who is needed (and whether a named person must be there) and how long it takes ("2 guys 2 days"), then **book into the Schedule from there**.
- **Add to plan** button on the Schedule page and on the quote (and the job). A job not on the plan can be dragged onto it.
- "Super user friendly." He wondered about the Pipeline page as its home, then settled on the buttons.
- From the walkthrough, for the same session: a first gap button that leaves time to order gear, Undo on a move, a nudge when another job or site visit is nearby ("book this one while you're there"), and later an AI draft schedule that asks clients and reshuffles (only good on jobs quoted in TEops).

Exists today: `public/js/plan-chart.js`, `public/js/plan-calc.js`, `public/schedule.html` (Plan view), migration 20261207000000 (`job_plan`). Touches (expected): `schedule.html`, `js/plan-chart.js`, `js/plan-calc.js`, `js/job-schedule.js`, `project.html` (wiring only), `quote` steps, a migration. Large; plan it in its own chat.
