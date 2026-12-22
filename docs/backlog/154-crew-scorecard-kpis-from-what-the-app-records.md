# 154. Crew scorecard: KPIs from what the app already records

**Status:** Idea 17 Dec 2026; team and roles in 21 Dec 2026, numbers set per person. Waiting on three answers before the app part is planned.

**Stage:** waiting on you

**Summary:** Six numbers per job and per crew, worked out by the app from timesheets, the job plan, quotes, close-out and reviews, shown to each person as their own scorecard and to the owner as a weekly page, so the Monday meeting and the quarterly team bonus run off the same figures. No typing of scores by anyone.

**Where it came from (owner, 17 Dec 2026).** A good client who runs a large balustrade company told the owner: set expectations, name a leader on each job, lock costs in with fixed quotes, get in and out in the booked days, check work after other trades, and make people accountable (bonuses were raised). The owner wants this done by lifting people, not cracking down.

**The rules for the numbers**

- Few: three to five a person. Each one the person can change by their own work.
- Measure the job and the crew before the person. A bad number is first a question about the quote, the stock or the plan.
- Speed is always paired with quality, so nobody rushes to hit hours.
- Each person sees their own numbers as they go. No surprise at a review.
- Four weeks of measuring with no targets, then targets agreed with the crew.
- Safety and licences are a gate, not a score: a bonus is not paid for a quarter with an unreported incident.

**The six numbers (job lead and crew)**

1. Finished on plan: jobs finished within the booked days (job plan, item 122).
2. Hours against the quote: actual labour hours over quoted hours (timesheets, quote lines).
3. Right first time: jobs with no call-back in 30 days (a return visit booked on a finished job).
4. Closed out the same day: photos, test results and certificates, site report (item 151), stock used, all in before clock-out on the last day.
5. Extras written down first: extra work that became a signed variation before it was done (item 147).
6. Client score: review asked for and the stars given (reviews page).

Apprentices: timesheet in on the day, close-out share of the above, tasks signed off by the lead, training hours. Office and quoting (the owner for now): days from enquiry to quote, quotes won, days from finish to invoice, margin per job.

**The team and each person's numbers (owner, 21 Dec 2026)**

Roles are in `docs/BUSINESS_FACTS.md` ("The team"). Job leads, in order: Guy, then Sean, Cooper or Nathan; Jasper only when nobody else can.

- **Guy** (site supervisor): the six numbers on every job he leads.
- **Sean** (ordering, site work, some supervising): materials on site before day one (jobs that started with nothing missing), orders placed within a day of a job being booked; the six when he leads.
- **Cooper** (quotes, scheduling, invoicing, installing): days from enquiry to quote, hours against the quote on jobs he quoted, jobs that started on their booked day, days from finish to invoice.
- **Nathan** (sales, project manager): days from enquiry to quote, quotes won, his jobs finished on plan, margin on his jobs, extras written first.
- **Casey, Dempsey, Jayse** (on site only): the crew's right first time and closed out the same day on their jobs, own timesheet in on the day. Hours against the quote is shown as the job's number, never one person's.
- **Andrew, Levi** (casuals): two only: timesheet in on the day, tasks signed off by the lead. No indirect overheads on their hours.
- **Jade** (admin, never on tools): to set once her main tasks are listed (question 4).
- **Jasper:** company margin, days to invoice, and the share of jobs finished with no Jasper hours on site (the measure of the leads taking over).

Nathan and Cooper on tools count in that job's crew numbers for the day, nothing extra.

**The rhythm**

- Daily: the app asks at clock-out (item 151), nothing else.
- Weekly, Monday, 15 minutes: last week's jobs against the six numbers, one win named, one thing to fix in the system.
- Monthly, 20 minutes each: one on one, their numbers, what they want to learn, what is in their way.
- Quarterly: team bonus. Suggested: a share of the labour saved against quotes, paid only if right first time and close-out hit their targets, split across the crew, through payroll.

**App part, to plan when the owner says build:** a job lead on every job (one name), a My scorecard card on My day, a Scorecard page for admin (per job, per crew, per person, by week and quarter), the six figures worked out server side from existing tables. Needs items 122 (live), 151 and 147 for numbers 4 and 5.

**Now its own item, 182** (planned, then saved for later by Cooper 22 Dec 2026 for a possible bonus scheme with a counter that goes up and down with performance; suggest it as part of this item's plan: ask for what is missing, and a first time score per person, counted against the person asked). This item reuses its table and score. What was asked (Cooper, 21 Dec 2026, record d6bc4c34): a "complete first time" record per person (jobs, how many needed a follow-up, which items were missing most), a report of each person's complete first time percentage by date range and job type, used as a KPI and for a team quality bonus (for example 90% or more in a month). On jobs with several staff, count it against the job lead or everyone on the job; later, a photo checklist per job type before a job can be marked complete. This fits number 3 (call-backs) and the close-out numbers.

**Questions for the owner**

1. Answered 21 Dec 2026 (the team, above).
2. Team bonus each quarter: yes (owner, 21 Dec 2026). The share of labour saved is still to set (question 6).
3. Answered 21 Dec 2026: a call-back is a warranty job created, meaning any return to site for any reason unless the visit is billable. So number 3 counts jobs with no warranty job raised against them in 30 days; the app marks a return visit as warranty unless it is billable.
4. Jade's three or four main tasks, to set her numbers.
5. Casuals in the bonus by hours worked on the jobs, yes?
6. What share of the labour saved against quotes goes into the bonus pot (suggested: a quarter of it)?

Touches: (to be set when planned) `my-day.html`, new `scorecard.html`, new `public/js/scorecard.js`, a new function `scorecard.js`, `job-plan` shared code, one migration (job lead on `projects`, a call-back mark).
