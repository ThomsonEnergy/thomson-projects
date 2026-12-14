# 141. Packing, travelling or on site: every shift says which

**Status:** Planned 14 Dec 2026, waiting on yes (and one answer: is travel and packing charged at the same rate as on site).

Owner's ask (14 Dec 2026): "a simple way to distinguish packing for a job, traveling to a job and working onsite at a job." Today a shift on a job is just hours on the job (`time_entries`: job, stages, in, out), so loading the ute, the drive and the work on site all read the same on the job's Time tab, the timesheet and Invoice actual costs.

The plan (owner's design, 14 Dec 2026: "On the home page, show the job you're clocked into (allow it to be clickable so you can go to the job) then have multiple buttons you can select packing, traveling and onsite"). This replaces the two earlier drafts of the same day (three buttons at clock in on My Day; the phone working it out from its location). No location is used.

- **One new field on a shift:** `time_entries.activity`, one of `packing`, `travel`, `onsite`, default `onsite`. Every old shift and every ServiceM8 shift counts as On site. Non-job time (office, TAFE, training) is untouched and shows no buttons.
- **Home page, top:** while clocked in, the job shows as a line you can tap ("Clocked into J7102 Smith, Murwillumbah") that opens the job. Under it three buttons side by side, finger sized: **Packing**, **Travelling**, **On site**, the current one lit. Clock out and Switch job stay where they are.
- **Tapping another button** ends this shift and starts the next on the same job and stages at the same moment (the Switch job code, no picker, no question). One is always lit, never two. Tapping the lit one does nothing.
- **Clocking in is unchanged** and a new shift starts as On site, so a day nobody taps anything reads exactly as it does today.
- **My Day shows the same row** on its Clock card (one shared script, `public/js/clock-activity.js`), so the two pages always agree.
- **Where it shows:** a small tag on each shift on the job's Time tab with three totals at the top (Packing, Travel, On site hours and cost); the same tag on the timesheet day; Invoice actual costs names the labour lines "Travel" and "Packing" so they can be seen, re-rated or unticked before invoicing. Admin changes a shift's tag in the edit that already moves shifts (`admin-update-time-entry`).
- **Unchanged:** pay, Xero timesheets, LAHA nights, breaks. Hours are hours. The build checks the break prompt and the overnight question look at the whole day, not each shorter shift.
- **Later, in the native app (Capacitor):** arriving on site can light On site by itself; same field, no rework.

Open question for the owner: is travel and packing charged to the client at the job's normal rate (the plan's default, shown as their own lines), or at a different rate, or not at all?

Done means:
1. staff@staging.test, clock in to a job, open Home: "Clocked into J..." at the top; tap it, the job opens.
2. Back on Home: Packing, Travelling, On site under the job, On site lit. Tap Packing, then Travelling, then On site: each lights at once.
3. My Day shows the same row with the same one lit.
4. Job page, Time tab: the shifts sit back to back with no gap, each tagged, totals for Packing, Travel and On site at the top.
5. admin@staging.test, Timesheets: the day shows the tags and the same total hours as one long shift; change one tag, it saves.
6. A no-quote job, Invoice actual costs: the lines read Travel, Packing and the tier name.

Touches: `public/js/supabase-client.js`, `public/home.html`, `public/my-day.html`, new `public/js/clock-activity.js`, `public/timesheets.html`, `public/js/job-time.js`, `netlify/functions/admin-update-time-entry.js`, `netlify/functions/_shared/time-entry-moves.js`, `netlify/functions/get-invoiceable-actuals.js`, `netlify/functions/create-invoice.js`, migration `20270112000000_shift_activity.sql` (one column and a check). Overlaps: none on 14 Dec 2026 (PR 813 holds 20270109000000; items 123, 125, 127 name `my-day.html` but none is on a branch). Kind: feature into `staging`; migration yes; money: the wording of labour lines on Invoice actual costs only, no amounts; payroll no. Size: medium. Simpler: the job and the three buttons are on the first page the guys open, one tap each, no typing and no picker; nobody writes "travel" in a note or works out the drive from clock times. The taps cannot be automatic until the native app; a day with no taps is no worse than today.
