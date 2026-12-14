# 141. Packing, travelling or on site: every shift says which

**Status:** Planned 14 Dec 2026, waiting on yes (and one answer: is travel and packing charged at the same rate as on site).

Owner's ask (14 Dec 2026): "a simple way to distinguish packing for a job, traveling to a job and working onsite at a job." Today a shift on a job is just hours on the job (`time_entries`: job, stages, in, out), so loading the ute, the drive and the work on site all read the same on the job's Time tab, the timesheet and Invoice actual costs.

The plan:

- **One new field on a shift:** `time_entries.activity`, one of `packing`, `travel`, `onsite`, default `onsite`. Every old shift and every ServiceM8 shift counts as On site. Non-job time (office, TAFE, training) is untouched.
- **Clocking in (My Day):** once a job is picked, the one Clock in button becomes three side by side: **Packing**, **Travelling**, **On site**. One tap clocks in, same as now.
- **While clocked in:** the heading reads "Travelling to J7102 since 6:40am" and the same three sit in a row with the current one lit. Tapping another ends this shift and starts the next on the same job and stages at the same moment (the Switch job code, no job picker). That covers the drive home and a second load too. Clock out and Switch job stay as they are.
- **Where it shows:** a small tag on each shift on the job's Time tab with three totals at the top (Packing, Travel, On site hours and cost); the same tag on the timesheet day; Invoice actual costs names the labour lines "Travel" and "Packing" so they can be seen, re-rated or unticked before invoicing. Admin changes a shift's tag in the edit that already moves shifts (`admin-update-time-entry`).
- **Unchanged:** pay, Xero timesheets, LAHA nights, breaks. Hours are hours. The build checks the break prompt and the overnight question look at the whole day, not each of the three shorter shifts.
- **Why three taps and not automatic:** a web page cannot see where the phone is while it is in a pocket. Once the iPhone app is wrapped (Capacitor), arriving at the site address can flip Travelling to On site by itself; the field is the same.

Open question for the owner: is travel and packing charged to the client at the job's normal rate (the plan's default, shown as their own lines), or at a different rate, or not at all?

Done means:
1. staff@staging.test, My Day, pick a job: three buttons Packing, Travelling, On site. Tap Packing: heading says "Packing for J... since ...".
2. Tap Travelling, then On site: three shifts on the job, back to back, no gap, same stages.
3. Job page, Time tab: each shift tagged, totals for Packing, Travel and On site at the top.
4. admin@staging.test, Timesheets: the day shows the three tags and the day's total hours are the same as one long shift; change one tag, it saves.
5. A no-quote job, Invoice actual costs: the lines read Travel, Packing and the tier name.

Touches: `public/js/supabase-client.js`, `public/my-day.html`, `public/timesheets.html`, `public/js/job-time.js`, `netlify/functions/admin-update-time-entry.js`, `netlify/functions/_shared/time-entry-moves.js`, `netlify/functions/get-invoiceable-actuals.js`, `netlify/functions/create-invoice.js`, migration `20270112000000_shift_activity.sql` (one column and a check). Overlaps: none on 14 Dec 2026 (PR 813 holds 20270109000000; items 123, 125, 127 name `my-day.html` but none is on a branch). Kind: feature into `staging`; migration yes; money: the wording of labour lines on Invoice actual costs only, no amounts; payroll no. Size: medium. Simpler: nobody writes "travel" in a note or works out the drive from clock times; the job shows the split by itself. Adds two taps a day (leaving, arriving), which cannot be automatic until the native app.
