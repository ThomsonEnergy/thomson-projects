# A58. Job sign-off record on the employee card (backlog item 182, built 25 Dec 2026, migration 20270303000000)

Each person's own record from the clock-out checkpoint (A57), so a catch-up is about real jobs and nobody keeps a list of who had to be chased. **Not on `staging` and not live until the surveillance notice is changed and its 14 days are up** (backlog 182).

## What is counted

- **One count each time a person signs off a job at clock-out** (`job_wrapups`), for the person who was asked, never the rest of the crew. The app works out which of three it is, nobody marks anything:
  - **All done:** every line was there. "No materials used" with a reason is all done too: it is an answer, not a miss, and the words still show.
  - **Reason given:** something was not, and they said why. Never a mark against them, and shown plain, not amber.
  - **Chased:** Admin, Finance or Sales tapped Ask about a line of that sign-off. The only one that counts against them, and one sign-off is one chase however many times they were asked.
- **Which sign-off an Ask is about** (`job_signoff_asks`): that person's latest on the job, on or before the day asked about, because Ask uses the last day anyone was on site (someone went back, or a shift ran past midnight). Only for a line they were asked at that sign-off: never a task given to someone else, or something missing from a later day. Deleting the question from the Feed does not clear it.
- **The score** is all done plus reasons given, out of all of them: "31 of 34". Always worked out by `job_signoff_days`, never stored.
- **Not counted:** any day before `company_settings.signoff_record_from` (the day after the migration runs), an ask about a job that person did not sign off, and a CCEW that is waiting on a tradesman (never on an apprentice).
- **Labels** (Meeting, Exceeding, Under target) start four weeks after the first day, and only with 10 or more sign-offs in the dates picked. Under 10 is the count alone. The percentage is rounded down.

## Where it shows: `js/signoff-record.js`

- **Employee card, KPIs tab:** the score by three months, twelve months or any dates, month by month; every day signed off, newest first, with the reasons, the question and the answer (a tap opens the job at that day); what gets missed, and tasks put off more than twice; Well done.
- **Don't count this** (Admin and Finance, not on their own record) takes that day's asks out of the score. Count it puts them back. Who did it is kept (`job_wrapup_asks.not_counted_by`).
- **Well done** (Admin and Finance), on the card or beside a sign-off on the job's Site reports card: one line, with the job. The person gets a notification that opens their card. No score depends on it.
- **A KPI that fills itself in:** + Add KPI, Job sign-off. A target and dates; the result, and Met or Not met once the dates are over, are worked out each time the card opens.
- **Team page** (Admin and Finance): everyone by name, not ranked. **My Day:** one line, their own. **Settings, Users & Roles:** the target (90 and 98 to start with).

## Who can see what

- Admin and Finance: anyone's. Everyone else, Sales included: only their own. The server decides (`job_signoff_record`, `job_signoff_scores`).
- The sign-offs themselves are on each job's day record, which everyone on the job can read (A57). The score, the list per person and whose ask was taken out of a score are not (those two columns are closed to the pages).
- Only Admin can change the target, and nobody signed in can move the first day (trigger `signoff_target_admin`).
- It never writes a letter, never changes pay, and uses no AI.

## Tables

`staff_well_dones` (the person reads their own; Admin and Finance read all, write as themselves and take back their own), `staff_kpis.measure_key` and `measure_pct`, `job_wrapup_asks.not_counted_by` and `not_counted_at`, `company_settings.signoff_record_from`, `signoff_meeting_pct`, `signoff_exceeding_pct`. Merging two jobs carries the Well dones to the kept job, and leaves a question with the sign-off it was about (`merge_carries_signoffs`, made again here).
