# A58. Job sign-off record on the employee card (backlog item 182, built 25 Dec 2026, migration 20270305100000)

What each person was asked at clock-out (A57), what was not done, in their words, and how it ended. It is for following up and for looking back: paperwork is an expectation of the role, so a lazy reason needs a talk. **It stays off until a start date is set, at least 14 days after the general surveillance notice has gone to staff** (backlog 182): until that day the server gives nothing, the card has no trace of it, and Well done cannot be written. A chat sets the date on the owner's yes: `update company_settings set signoff_record_from = '<date>' where id = 1`. Setting it back to null turns it off.

No score, no target, no label, nobody compared, no notifications, no AI. It never changes pay.

## On the card, KPIs tab (`js/signoff-record.js`)

In this order, side by side on a laptop, one under the other on a phone:

- **"Photos missed 3 times this month"**: from 3 sign-offs in the calendar month (Sydney). Photos, site report, tasks and CCEW are each counted on their own.
- **Reasons:** newest first, eight then Show older, the last 12 months. The job and day (a tap opens the job there), what was not done, their words, and how it ended: Happy with that, Followed up (the question and the answer under it), Added later, or Not looked at. Admin and Finance can tick **Happy with that** there, on anyone's but their own; it is the same tick as Home and the pill (`job_reasons_ok`).
- **Job sign-offs:** the percentage with everything done and one for each thing, with the count beside it ("83%, 10 of 12"), for one month. Tap a month to see it. Rounded down.
- **Well done:** a line of praise from Admin or Finance, added here or beside a sign-off on the job's Site reports card. Happy clients (item 223) of jobs they have on-site time on show here too. Whoever wrote one can hold Remove. Nobody is notified.

## What counts as done

- Done at the sign-off, **added later** (any photo on the job since that day, the report for that day, the task ticked, the CCEW or sheet finished), or **ticked Happy with that**.
- "No materials" with a reason is an answer, not a miss. It is only on the list once the office has asked about it, and never in a percentage.
- A CCEW is only ever on a tradesman's record: done by their own sign-off, or the reason they gave (on anyone's sign-off). One still waiting on someone is on nobody's.
- The app cannot tell which day a photo is of, so the next photo on that job clears an earlier day's miss, even an ordinary one on a later day. The same rule as My Day (A57).
- A task deleted since is left out.
- Only the person who signed the job off, never the rest of the crew. A day nobody signed off is on nobody's record (Home shows it as not signed off).
- Nothing before `company_settings.signoff_record_from`, happy clients included. Nobody signed in can move it.

## Who can see what

The person sees their own, the same list. Admin and Finance see anyone's. Sales and other crew cannot: the server refuses (`job_signoff_record`). The reasons themselves are also on each job's day record, which staff who open that job can read (A57), and the notice says so.

## Tables

`staff_well_dones` (the person reads their own; Admin and Finance read all, write as themselves and take back their own; a merged job carries them) and `company_settings.signoff_record_from`. The rest is worked out each time from `job_wrapups`, `job_wrapup_items`, `job_wrapup_asks` and `job_happy_clients`, never stored.
