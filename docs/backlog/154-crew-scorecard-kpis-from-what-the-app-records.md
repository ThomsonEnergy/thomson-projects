# 154. Crew scorecard: KPIs from what the app already records

**Status:** Idea 17 Dec 2026 (owner asked for a KPI plan after a client's business advice). The business plan is agreed in chat first; the app part is not planned in detail yet.

**Stage:** idea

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

**The rhythm**

- Daily: the app asks at clock-out (item 151), nothing else.
- Weekly, Monday, 15 minutes: last week's jobs against the six numbers, one win named, one thing to fix in the system.
- Monthly, 20 minutes each: one on one, their numbers, what they want to learn, what is in their way.
- Quarterly: team bonus. Suggested: a share of the labour saved against quotes, paid only if right first time and close-out hit their targets, split across the crew, through payroll.

**App part, to plan when the owner says build:** a job lead on every job (one name), a My scorecard card on My day, a Scorecard page for admin (per job, per crew, per person, by week and quarter), the six figures worked out server side from existing tables. Needs items 122 (live), 151 and 147 for numbers 4 and 5.

**Questions for the owner**

1. Who is on the crew now, and who could be a job lead?
2. A team bonus each quarter: yes, and roughly what share of labour saved?
3. What counts as a call-back (any return visit inside 30 days, or only faults)?

Touches: (to be set when planned) `my-day.html`, new `scorecard.html`, new `public/js/scorecard.js`, a new function `scorecard.js`, `job-plan` shared code, one migration (job lead on `projects`, a call-back mark).
