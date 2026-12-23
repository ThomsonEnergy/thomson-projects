# 122. Job plan: book the crew from the plan, and jobs nearby

**Status:** Parts 2 and 3 left for Jasper to plan further, he has his own idea for them (Cooper, 23 Dec 2026).

**Stage:** planned

**Title until 23 Dec 2026:** The job plan (Gantt) every job goes on (the title now names only what is left; the live parts are below and in `docs/spec/`)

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

## The plan (9 Dec 2026, owner's answers in, waiting on yes)

Already live from item 92 (spec A36), not rebuilt: approved jobs go in the first gap after the gear lead time, "No dates yet", drag to move, the order-by mark, the "Nobody booked" chip.

**Part 1: every job on the plan, nothing lost (built and released first)**
- Count line on top of the Plan: jobs to do, dated, no dates, on hold. Tap a number for that list.
- Undo after every move, and a who, from and to history on the job's plan panel.
- A find box (J or Q number jumps to the bar). A bar cannot be dragged off the chart.
- On hold: a ticked reason (Waiting on client, Waiting on gear, Waiting on approval, Other with a note) and an optional "check back on" date. The 7am run reminds the quoter on that date, or every 2 weeks when there is none. Held jobs sit in their own list and are not in the crew load. This is the only way an approved job is off the chart.
- Quotes: a "Likely to go ahead" button on the quote puts it on the plan as a dashed bar that holds its place and can be dragged.
- Pipeline page (owner, 9 Dec): the Plan also shows under the pipeline columns (the same `plan-chart.js`, a fold). Drag a tile down onto a week: the tile stays where it was in the pipeline and a bar appears on the plan. Each tile shows its plan dates or "Not on plan". On a phone the tile has an "Add to plan" button (first gap) instead of a drag.
- Drag from "No dates yet" or "On hold" onto the chart.

**Part 2: two kinds of booking, and booking from the plan**
- Owner, 9 Dec, two styles, shown in different colours:
  - **Flexible window** (the client's): the dates the client is happy with and the gear can be here by. We pick the days inside it by staffing, then either send the client three days that work (the existing client-picks email, item 21) or book a day in that week.
  - **Fixed start** (a builder's date): "they need us there Monday 31, 4 days on site" goes in as 4 days from that date, tentative, and is confirmed with the builder a week out (a task and a 7am reminder to the quoter 7 days before; one tap marks it confirmed and the bar goes solid).
- Click the bar: how many people, how many days, "must be there" names (named people only). "Book it" puts the days on the Schedule for the people picked (free people first) through the Schedule tab's booking code; the client email stays a draft a person reads first.
- The job's Schedule tab and the quote's "When" card show one line: "On the plan: 12 to 14 Jan, 2 people, order gear by 29 Dec".

**Part 3: "book this one while you're there"** (after part 2): when booking, list other unbooked jobs and site visits near that address in the same window.

Not in this item: the AI draft schedule.

Open with the owner: whether likely quotes count in the crew load (suggested: a paler stripe on top, "full if these go ahead").

Done means (parts 1 and 2): (1) drag a bar, Undo puts it back; (2) "J412" in the find box jumps to it; (3) hold a job as Waiting on client: off the chart, under On hold, load drops; (4) on Pipeline drag a quote tile onto a week: the tile stays in its column and a dashed bar shows on the plan; (5) a builder job set to start on a Monday for 4 days shows tentative, and Confirmed makes it solid; (6) click a flexible window, 2 people 2 days with one named, Book it, both days show on the Schedule.

Touches: `schedule.html`, `dashboard.html`, `js/plan-chart.js`, `js/plan-calc.js`, `js/job-schedule.js`, `js/job-window.js`, new `js/plan-window.js` and `js/pipeline-plan.js`, `js/supabase-client.js` (pipeline tiles), `_shared/job-plan.js`, `remind-client-bookings.js`, `project.html` (wiring only), a migration (hold reason and check-back date, window kind and dates, builder confirmed, likely flag, required people, a moves log).

## Changes after the mockups (owner, 9 and 10 Dec 2026)

- **Who is needed** replaces "must be there names only". A job's bar carries any mix of: Anyone can go, Licensed electrician, SAA accredited (three kinds, suggested solar, battery, off-grid: owner to confirm), Specific staff (named). Each person's chip shows their tickets; Book stays off until every ticked need is covered each day; an expired ticket does not count. Needs a `kind` on `profile_licences` (today only a typed name), picked from a list on the Staff page and filled in from the existing names for the owner to check.
- **Capacity comes from the Overheads calculator, one place only** (owner: "just use the data on the overheads calculator"). 100% for a week = for each person with `overhead_people.billable`, their `days_per_week` (default from `overhead_settings`), less approved leave and public holidays. The Plan's own "On the tools" ticks (`profiles.on_tools`) and that part of Plan settings are deleted. Overheads is Finance only, so the Plan reads the numbers through a function that returns days per person and nothing about pay. Tapping the Crew load row shows how the week's number was worked out (read only) with a link to Overheads for Finance. Before the switch, list anyone whose on-tools tick and billable tick disagree for the owner.
- Watch with item 100 (overheads rebuild, waiting on yes): it keeps `billable` and `days_per_week`, and the what-if person "Big Johnny" must go or he adds false capacity to the plan.
- Legend: every colour on the chart has a legend line, always on screen (owner). Mockups were shown in chat, not kept in the repo.
- Still open: the three SAA kinds; whether one holder on site each day is enough; whether likely quotes show as a striped extra on the load (suggested).

Touches (added): `staff.html` or `js/staff-editor.js` (licence kind), `overhead_people` (read only, through a new function), `profiles.on_tools` dropped.

- **Training and TAFE (owner, 10 Dec 2026: the apprentices' 40 training days are TAFE, one day a week).** The calculator's 40 days is a yearly cost figure and does not say which day, so the plan takes the day from the Schedule: any time booked with no job (TAFE, Training, Admin, Meeting, Quoting, Maintenance) comes off that person's capacity for that day by its hours, and they are not offered for a job that day. A TAFE day is set once as a weekly repeat (item 125) and skips holidays and leave by itself. Safety net so the two cannot drift: a person with training days in the calculator and no TAFE or Training repeat on the Schedule is flagged on the Crew load panel ("Jordan: 40 training days, no TAFE day booked"). Later, under item 100: the calculator counts training days from the Schedule so the 40 is not typed at all.

- **TAFE days from TAFE's own spreadsheet (owner's idea, 10 Dec 2026), replaces the weekly repeat as the main road.** TAFE sends an XLS at the start of the year with each apprentice's days. Team, tap the person, "TAFE days", upload it: the app reads the dates (the `xlsx` package is already in the repo), shows them back to check (unreadable rows in red, never guessed), and Save makes a TAFE booking on the Schedule for each date. The person is then blocked on those days, not offered for jobs, and out of the crew load, by the rule above. A new upload replaces the days still to come and leaves past days alone. Waiting on a real TAFE spreadsheet from the owner to build the reader against, and whether one sheet covers several apprentices (then the upload sits on the Team page and matches by name). Small, goes in part 1. Touches (added): `staff.html`, `js/staff-editor.js`, a new `js/tafe-days.js`, `schedule_assignments` (writes).

- **TAFE sheet format (a real 2026 TAFE Queensland Gold Coast sheet read 10 Dec 2026, one sheet per apprentice, a new version mid-year when a unit is rebooked).** One tab. Row 6 has MONDAY to FRIDAY, each day two columns (AM, PM, merged for a full day); rows 8 and 9 the class times (8:00 to 3:45); from row 10 one row per week, column A the Monday ("Week commencing", the first a real date, the rest `=A10+7`). A cell under a day with a unit code (two letters and four digits, for example CD0007, EL0021, sometimes "Group 1A" above it) is a TAFE day. "TERM BREAK" (merged across the week), "NO TAFE" and public holiday names are not. "ABSENT" after a code is a day already missed. The student number is in A7; the name is only in the file name. The sample gives 40 days: Mondays through the year, one Thursday for a second group, and a four day block in December. Reader rules: a day counts only when the cell holds a unit code; anything else is listed as "not a TAFE day" for the owner to see; AM only or PM only becomes a half day booking; the student number is saved on the person so a sheet dropped on the wrong apprentice is refused; a new version replaces days from today on.

- **The unit shows on the Schedule (owner, 10 Dec 2026: "helpful for us to know").** Each TAFE booking made from the sheet carries the cell's unit code and group as its note, so the Schedule, My Day and Home read "TAFE: CD0007" (or "TAFE: Group 1D, CD0019/CD0020"), and the check list before Save shows the unit beside each date.

## Checked against item 100, the overheads rebuild (10 Dec 2026)

- **TAFE has one source: the Schedule bookings from TAFE's sheet.** The calculator counts today's typed 40 days and the clocked TAFE share on top (a double count, detail on item 100); item 100 changes it to read the Schedule bookings, so the typed box and the "no TAFE day booked" flag both go once every apprentice has a sheet.
- **Item 100 is built first and provides `overhead_capacity()`** (on the tools, days a week, hours a day, share of time on jobs, training days; nothing about pay). This item calls it and writes no overhead function of its own. Item 100 keeps `overhead_people.billable` (shown as "On the tools") and `days_per_week`.
- **Capacity should use each person's share of time on jobs** from that function: without it Jasper, Nathan and Cooper count as 5 days a week on the tools unless admin is booked on the Schedule (timesheets: about 37%, 58% and 17% of their time is not on jobs). Owner to confirm.
- Migration numbers 20270103 to 20270108 are taken (items 133, 136, 135, 100, 137, 138); this item's part 1 is 20270117000000.
- **Part 1 was built before item 100 (owner's yes to build, 10 Dec 2026), so it reads the calculator's tables itself:** `plan_capacity(from, to)` uses `overhead_people.billable`, `days_per_week`, `training_days` and `overhead_settings.default_days_per_week`, all columns item 100 keeps. It does not take a share of time on jobs. When item 100 lands, `plan_capacity` is the one function to point at `overhead_capacity()`. Asked of the owner 10 Dec: release part 1 like this, or hold it until item 100 is built.

## Part 1 as built (10 Dec 2026, PR 813; onto `staging` 15 Dec 2026 as PR 853)

What it does is in spec A36. Differences from the plan above: the colour cut-offs stay at 70% and 100% (no editing screen); site visits and inspections come off capacity with the other non-job bookings; `profiles.on_tools` is no longer read but the column is dropped in the next plan migration; the student number is readable only by `tafe_days_save` (no column grant). Big Johnny needed nothing: his login is inactive, so the calculator and the Plan already skip him. On-tools ticks against Billable ticks on production (10 Dec, read only): no active person differs.

Touches: `public/schedule.html`, `public/dashboard.html`, `public/staff.html`, `public/project.html` (one `?v=`), `public/css/plan.css`, `public/js/plan-chart.js`, `public/js/plan-calc.js`, `public/js/plan-panels.js`, `public/js/pipeline-plan.js`, `public/js/job-window.js`, `public/js/tafe-days.js`, `netlify/functions/read-tafe-sheet.js`, `netlify/functions/_shared/tafe-sheet.js`, `netlify/functions/_shared/job-plan.js`, `supabase/migrations/20270117000000_job_plan_every_job.sql`.

## Fresh review before it went on `staging` (15 Dec 2026)

Fixed in PR 853: a TAFE cell joined down over several weeks was read for its first week only; a bar shortened by its grip lost its days the next time the quote was opened; a do and charge variation moved off the day it was worked when its job was first dated; a variation with its own bar was counted in the main bar too; `tafe_days_save` now refuses a sheet with no day from today on. A one-day bar could not be dragged (the stretch grip covered it): the grip now takes a third of the bar at most.

Known and left, to weigh in parts 2 and 3:
- **First gap needs the whole crew free on every day of the run.** TAFE and office days now come off capacity, so a job that needs everyone can jump to the next term break. Look at it once the real TAFE sheets are loaded.
- **A job on hold keeps the dates the client was told.** The portal shows those dates until someone tells the client (the same rule as a moved job); nothing prompts "tell the client it is parked".
- Stretching a bar does not snap to a working day (a bar can finish on a Saturday).
- Undo works from the page's memory: tapped in the half second a change is still saving it undoes the change before, and it can write over a change someone else made since the page last loaded.
- The 7am summary lists "still on hold" every day after the check date (the bell is fortnightly); `plan-hold` and `plan-undated` notifications are never tidied away.

## Last answers (owner, 10 Dec 2026): nothing open

- **The three SAA kinds:** PV (grid connect solar), Battery, and SPS (stand-alone power systems, off-grid). What a job needs is worked out from the job by itself and can be changed on the bar: off-grid needs SPS; grid connect with a battery needs PV and Battery; grid connect solar only needs PV; battery only needs Battery.
- **One holder on site each day is enough** for each ticked need (a licensed electrician, each SAA kind). Assumed, to confirm at build: for a job needing PV and Battery, one person holding both, or two people holding one each, both pass.
- **"Big Johnny" is an ex employee and should be gone** from the Overheads calculator. Taking him out changes the overhead rates, so it is a production data fix done with the owner's yes at build time (and noted on item 100).
- **Likely quotes:** a striped extra on the crew load, never counted as real load.

**Part 1 now holds:** count line, Undo and history, find box, on hold, Likely quotes, the Plan on Pipeline with drag, the legend, capacity from the Overheads calculator (non-job time off by its hours, the Crew load panel), and the TAFE sheet upload with unit codes. **Part 2:** flexible windows and fixed starts, who is needed (licence kinds on Staff), Book it, the "On the plan" line. **Part 3:** nearby jobs.
