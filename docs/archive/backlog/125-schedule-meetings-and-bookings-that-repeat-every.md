# 125. Schedule: meetings, and bookings that repeat every week

**Status:** Live 4 Dec 2026 (PR 692, in the 4 Dec 2026 release, migration 20261228000000).

**Summary:** Schedule: meetings beside admin, TAFE and training (no job needed, built already), and any of them repeating every week

**Status in full (as written 3 Dec 2026):** **Built 2 Dec 2026, on `staging`** (PR 692), waiting for release night (migration 20261228000000 on production then)

**High lead time:** N · **Depends on:** Item 123 changes `schedule.html` too: build after it

**Was headed:** Schedule: meetings, and admin, TAFE, training or a meeting repeating every week (planned 2 Dec 2026, yes given 2 Dec 2026)

**Built 2 Dec 2026 (owner: "Yes to all"), PR 692 into `staging`.** How it works is in `docs/PROJECT_SPEC.md` ("Meetings and weekly repeats"). Proved: 31 checks on a scratch database (holidays, leave, just this one, this and all after, who may, a booking deleted or moved by another road), 11 clicks in a local browser. An independent review found 8 faults, all fixed (the worst: the ops manager would have been told every morning that the nightly job was not working; a repeat booking removed through the assistant would have come back overnight). Differs from the plan in two ways: **a meeting is a Schedule kind only and is clocked as Admin** (no new clock category, so nothing in timesheets, Xero or payroll changed), and **changing the time of a repeat** is done by removing "this and all after" and adding it again at the new time (dragging one booking still moves just that one).

Owner, 2 Dec 2026: "In the schedule, we need to be able to schedule someone to admin without it being a job. Maybe we could include being able to schedule meetings as well as Tafe or training. These need to have the ability to be recurring each week."

**What is there today (read from the code, 2 Dec 2026):** time with no job is built. On the Schedule day board, double-click an empty spot beside the person and pick Admin, TAFE, Training, Quoting, Maintenance or Other with a note; on the phone, + Add and leave Job blank. It shows on the Schedule, My Day and Home. Missing: there is no Meeting type, nothing repeats, and when a past day is opened the board deletes any no-job booking that has no clock-in, which would wipe TAFE days and meetings (TAFE is never clocked).

**Plan:**
- **Meeting** added as a type (bookings and the clock), with who else is in it as a note.
- **Repeats every week** on any no-job booking: a tick and an optional last date. A repeat is kept as one row (who, weekday, times, type, note, until) and the app keeps the next 8 weeks booked by itself every night, so a TAFE day set once runs all year. Change or remove asks "this one or all the ones after".
- A public holiday or approved leave skips that week by itself.
- The past-day clean-up leaves TAFE, training and meetings alone.

Done means: a meeting can be booked with no job; ticking Repeats every week on a TAFE day shows it on the same weekday for the next 8 weeks and a new week appears each week; removing "all after" clears the rest; opening last week does not delete a TAFE day; a public holiday week has no TAFE booking.

Touches: `schedule.html` (a new `js/schedule-repeat.js` for the tick and the this-or-all question), `my-day.html` and `js/supabase-client.js` (the Meeting clock category), `_shared/ai-actions.js` (Sparky can book a meeting), a new scheduled function for the nightly top-up, one migration (`meeting` in the two type checks, `schedule_repeats`, `schedule_assignments.repeat_id`).
Overlaps: item 123 changes `schedule.html` (the clocked-in line). Build after it, or in the same chat.
Kind: feature, into `staging`. Migration: yes. Money, stock, RLS or payroll: payroll only lightly (a Meeting clock category needs its Xero tracking label, the same as Admin unless the owner says otherwise).
Size: medium (a morning to a day).
Test on staging: admin@staging.test: book a meeting, tick Repeats every week on a TAFE day, check the next 8 weeks, remove all after.
Simpler: nobody re-books TAFE or the Monday meeting each week or remembers to. One tick added (Repeats every week), because only a person knows whether a booking is a one-off.
Best model: Opus 5.5, effort high, because it is a feature build with a small migration and a nightly job.
