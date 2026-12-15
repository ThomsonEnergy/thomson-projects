# A41. Schedule: Not available (grey time)

Built 16 Dec 2026 (item 145, PR 868, migration 20270118000000), on `staging`. Owner, 16 Dec 2026: "Can we put random training or grey someone out of the schedule eg if they don't start til 9 on thursdays".

**Training** with no job was already there (item 125): Schedule > Day > double-click beside the person (phone: + Add, Job left blank), pick Training, a note, Repeats every week if it is standing.

**The kind.** `unavailable` is one more no-job kind for `schedule_assignments.block_type` and `schedule_repeats.block_type`. It is picked as **Not available** in the same box as Admin, TAFE, Training and Meeting (`scheduleCategoryOptionsHtml`, `js/schedule-repeat.js`), and repeats every week the same way (a weekly repeat, 8 weeks ahead, topped up every night, public holidays and approved leave skipped). "Not in till 9am on Thursdays" is one booking, 7:00 to 9:00 on a Thursday, Repeats ticked, set once.

**The box.** The double-click box now has Start and Finish times, filled from where the board was clicked (start) and four hours on (finish), so grey time is exact without dragging. The phone's + Add panel has a Note field for time with no job.

**The words** (`scheduleAwayLabel`, `js/supabase-client.js`, the same everywhere): starting by 7am counts from the start of the working day and finishing from 3:30pm to its end, so a block reads "Not in till 9am", "Gone from 2pm", "Not available all day" or "Not available 11am to 1pm", then the note ("Not in till 9am - school drop off").

**How it looks.** Grey with diagonal stripes, never the blue of work: the Day board block, the Week view chip, the Month view chip ("Not available · names", after the work chips, and not counted in the day's booking count) and the phone lists. The page's subtitle says "grey is time someone is not available".

**Booking over it asks first** (`confirmClearOfAway`, `js/supabase-client.js`, one check for every screen): "Test Sparky on Thu 17 Dec: not in till 9am - school drop off. Book anyway?" for a job dropped on the Day board, a booking added by double-click or + Add, a Day board drag or stretch, a Week view drag and Adjust time (all three through `ScheduleMenu.change`), the job page's Move on its Schedule tab, a site inspection booked from a lead or job, and a Meetings follow-up put on someone's Schedule. Cancel leaves everything as it was. In Book more people, someone whose grey time overlaps the booking is greyed out with the reason, like leave. The job page's Book people and the client time offers name it in their clash messages ("not in till 9am" rather than "already booked"); a client's time pick already counts it as busy (`time_offer_person_busy`). The inspection panel's day list shows it in its own words. At clock-out, Book back in (7 to 3 next day) no longer calls grey time "another job": it says "that day your Schedule says "Not in till 9am"". A TAFE sheet upload lists it as Not available beside the TAFE day.

**Not checked (known).** A task's "Also put this on their Schedule" on the job page still books without the question (`project.html` takes no new inline code; it moves when that tab gets its own file). Setting grey time over a job already booked does not ask (the job shows beside the grey block on the board), and a weekly repeat of a booking is checked against its first date only.

**Quiet.** Nobody is told about it: no "You are booked" and no "You are booked every Thursday" (`trg_notify_schedule` and `schedule_repeat_add` skip it). Home's week and My Day's schedule show it as one quiet line; My Day's quick clock-in buttons leave it out. A past day keeps it (the Day board's clean-up of unworked past bookings leaves it alone, as TAFE and meetings).

**Not leave, not pay.** Nothing in timesheets, leave balances or Xero reads it. Paid time off is still a leave request (leave by the hour, item 118). The job plan's crew load already takes no-job time off a person's day (`plan_capacity`), so grey hours lower the crew load and First gap by themselves.

**Who.** Admin, Finance and Sales (who can change the Schedule). Staff see it and cannot add it. Sparky reads it as "not available" and cannot book it.

**Proved** (16 Dec 2026) in Chromium on a local copy against the staging database: the six Done means (Not available 7:00 to 9:00 repeating, grey on 8 Thursdays with no notification; Week view chip; a drag onto it asks and Cancel keeps the booking; Book people names it; the plan takes 2 hours off; Delete, This and all after, clears all 8), Home and My Day as staff, a past day keeps it, both themes.

Touches: `js/supabase-client.js`, `schedule.html`, `js/schedule-repeat.js`, `js/schedule-menu.js`, `js/schedule-week.js`, `js/book-people.js`, `js/job-schedule.js`, `js/tafe-days.js`, `meetings.html`, `home.html`, `my-day.html`, `_shared/ai-actions.js`, `scripts/page-budgets.json` (Schedule page 740 KB), migration 20270118000000.
