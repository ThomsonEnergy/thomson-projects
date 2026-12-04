# 118. Leave by the hour, topped up to 8 hours (live 26 Nov 2026, PR 661)

Building in: `claude/annual-leave-hourly-requests-6v3jkz` (bug fix into `main`, owner 26 Nov 2026: "It's a bug so straight to main"). Migration `20261224000000_leave_hours.sql` is on staging (tested: 2h on a weekday saves; two dates, 8h, 0h and a Saturday are refused), and on production (26 Nov 2026, backup `backup_20261126.leave_requests`).

As built, where it differs from the plan below: (a) a part day goes to Xero only once that day is over, so the hours worked are known; (b) times offered to a client still skip a person with any approved leave that day, part day included (the database rule `time_offer_person_busy` is unchanged), while the Schedule itself lets them be booked by hand and the job plan counts them as at work; (c) the rules live in `public/js/leave-hours.js`, used by the pages and the push; (d) the `timesheets.html` page budget went from 725 KB to 735 KB for it. Not clicked through in a browser by the build chat, and Xero taking the stated hours is not proven until the first real push.

Owner, 26 Nov 2026: "Annual leave only allows employees to request a full day off, allow them to request hours off if they want 2 hours annual leave for a day. Also don't allow them to go into overtime for the day so the annual leave would be a top up to 8 hours max."

Today a request is whole days only (`leave_requests` has dates, no hours) and Xero works the hours out from the person's ordinary hours.

1. **Hours on a one day request.** Timesheets > Request leave gets an Hours box. Blank means the whole day, as now. Hours can be typed only when the start and end date are the same weekday (not a weekend or public holiday, where every hour is overtime), more than 0 and less than 8. Same box on Add leave for someone (Admin and Finance). Read by this chat as: all leave types, not only annual (to confirm).
2. **Never past 8 hours in the day.** Hours worked plus leave is 8 at most. Checked when asking (if the day is already clocked) and again on the server at Push timesheets, which is the one that counts: leave sent to Xero is the lesser of what was asked and 8 minus the hours clocked that day. A trimmed request says so on the push result and on the request ("asked 2h, paid 1.5h, worked 6.5h"); nothing left means nothing is sent. Nobody has to work it out.
3. **Xero.** A part day goes as a leave application with the hours stated (`LeavePeriods.NumberOfUnits`) instead of letting Xero work them out. Not proven until a push on staging with a Xero key.
4. **Everywhere leave shows.** Schedule, My Day and the Timesheets week show "2h annual leave" on the day and the person can still be booked and clock in; the booking clash check and the job plan count them as at work. The Leave lists show hours in place of days.

Done means: (1) ask for 2 hours on one weekday: it saves and reads "2h" in My leave requests; (2) pick two different dates: the Hours box is off; (3) type 9, or 3 on a day with 6h clocked: refused with the reason; (4) approve it, the Schedule shows "2h leave" and the person can still be booked; (5) Push timesheets on a day with 6.5h clocked and 2h asked: 1.5h goes to Xero and the result says why.

Touches: `public/timesheets.html`, `public/schedule.html`, `public/my-day.html`, `public/js/job-schedule.js`, `public/js/plan-chart.js`, `public/js/job-window.js`, `netlify/functions/push-timesheets-to-xero.js`, `netlify/functions/_shared/job-plan.js`, one new migration (`leave_requests.hours` with its check).
Overlaps: none that matter (`origin/claude/sleepy-carson-kpbe9s`, item 113, only bumps a `?v=` on `timesheets.html`).
Kind: feature (into `staging`); migration yes; payroll yes (leave hours into Xero), backup of `leave_requests` before the production migration.
Size: medium (a morning).
Test on staging: a staff login asks for 2 hours, admin@staging.test approves on Timesheets > Leave, check the Schedule, then Push timesheets (needs the Xero key on staging).
Simpler: nobody takes a whole day for a two hour appointment or fixes the hours in Xero by hand, and leave can never push a day into overtime; adds one optional box, blank is the old behaviour.
Best model: Fable 5.1, effort xhigh, because it is a migration plus payroll hours into Xero in one go.
