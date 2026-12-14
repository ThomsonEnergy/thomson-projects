# 141. Packing, travelling or on site: every shift says which

**Status:** Planned 14 Dec 2026, waiting on yes (and one answer: is travel and packing charged at the same rate as on site).

Owner's ask (14 Dec 2026): "a simple way to distinguish packing for a job, traveling to a job and working onsite at a job." Today a shift on a job is just hours on the job (`time_entries`: job, stages, in, out), so loading the ute, the drive and the work on site all read the same on the job's Time tab, the timesheet and Invoice actual costs.

The plan (made simpler 14 Dec 2026, owner: "make it simple and very easy for the guys onsite to do"). Nothing new to choose: the phone works out which one it is.

- **One new field on a shift:** `time_entries.activity`, one of `packing`, `travel`, `onsite`, default `onsite`. Every old shift and every ServiceM8 shift counts as On site. Non-job time (office, TAFE, training) is untouched.
- **Clocking in is the same one button as today.** At that tap the phone checks where it is: at a yard (Fernvale or Kenwick) the shift is Packing, at the job's site it is On site, anywhere else it is Travelling. The location is used for that one check and not saved or tracked.
- **While clocked in, one big button for the next step**, in plain words: Packing shows **Leaving now**, Travelling shows **Arrived on site**, On site shows **Leaving site** beside Clock out. One tap ends this shift and starts the next on the same job and stages at the same moment (the Switch job code, no picker). The heading says where they are: "Travelling to J7102 since 6:40am".
- **A missed tap fixes itself where it can:** whenever My Day is opened (or Used stock, Clock out), the same check runs. Still Travelling but standing on site: it flips to On site and says so ("On site from 7:42am"). Clocking out while Travelling at the site is saved as arriving then.
- **Only when the phone cannot tell** (location refused or off, or the job has no pin) the three choices show as three big buttons: Packing, Travelling, On site.
- **Where it shows:** a small tag on each shift on the job's Time tab with three totals at the top (Packing, Travel, On site hours and cost); the same tag on the timesheet day; Invoice actual costs names the labour lines "Travel" and "Packing" so they can be seen, re-rated or unticked before invoicing. Admin changes a shift's tag in the edit that already moves shifts (`admin-update-time-entry`).
- **Unchanged:** pay, Xero timesheets, LAHA nights, breaks. Hours are hours. The build checks the break prompt and the overnight question look at the whole day, not each shorter shift.
- **Pins:** the site's pin is `projects.lat` and `lng` (already there for most jobs; a job without one gets it looked up from its address the first time). The two yards' pins are saved once in `company_settings` (data, not constants). "At" means within about 300 metres.
- **To check on a real iPhone on staging:** how often the phone asks "Allow location" again (it can ask afresh now and then for a home screen app). Saying no only brings up the three buttons.
- **Later, in the native app (Capacitor):** arriving flips by itself with the phone in a pocket; same field, no rework.

Open question for the owner: is travel and packing charged to the client at the job's normal rate (the plan's default, shown as their own lines), or at a different rate, or not at all?

Done means:
1. staff@staging.test on a phone, My Day, pick a job, Clock in (one button, Allow location): away from a yard and the site the heading says "Travelling to J... since ...".
2. Tap Arrived on site, then Leaving site: three shifts on the job, back to back, no gap, same stages.
3. Location off for the site: the three big buttons show instead and each one clocks in with its tag.
4. Job page, Time tab: each shift tagged, totals for Packing, Travel and On site at the top.
5. admin@staging.test, Timesheets: the day shows the tags and the same total hours as one long shift; change one tag, it saves.
6. A no-quote job, Invoice actual costs: the lines read Travel, Packing and the tier name.

Touches: `public/js/supabase-client.js`, `public/my-day.html`, `public/timesheets.html`, `public/js/job-time.js`, `netlify/functions/admin-update-time-entry.js`, `netlify/functions/_shared/time-entry-moves.js`, `netlify/functions/get-invoiceable-actuals.js`, `netlify/functions/create-invoice.js`, migration `20270112000000_shift_activity.sql` (one column, a check, the yards' pins in `company_settings`). Overlaps: none on 14 Dec 2026 (PR 813 holds 20270109000000; items 123, 125, 127 name `my-day.html` but none is on a branch). Kind: feature into `staging`; migration yes; money: the wording of labour lines on Invoice actual costs only, no amounts; payroll no. Size: medium. Simpler: the guys clock in exactly as now and tap one plain button when they leave or arrive; nobody picks a type, writes "travel" in a note or works out the drive from clock times. The leave and arrive taps cannot be automatic until the native app, so a missed one is caught the next time the app is opened.
