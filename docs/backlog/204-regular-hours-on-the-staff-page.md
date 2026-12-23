# 204. Regular hours on the staff page: late starts and early finishes, set once

**Status:** Planned 23 Dec 2026, waiting on Cooper's yes.

**Stage:** waiting on you

**By:** Cooper

**Summary:** Set a person's late starts and early finishes once on their staff page, with the reason; every week goes grey on the Schedule and booking over it asks first

Cooper, 23 Dec 2026: "some guys on the crew who have kids and on particular days they don't start till a certain time and on other days they need to finish by a certain time. Is there a way we can grey out sections on their schedule so if they are booked to these times then an alert pops up and says they are unavailable and reason. This would be a recurring greyed out time and would probably be set when looking at the specific crew member."

**What is there now.** The grey time, the weekly repeat and the pop-up are live since 16 Dec 2026 (item 145, spec A41), but it is set by double-clicking the Schedule's Day board and picking Not available, one weekday at a time. Read-only count from production, 23 Dec 2026: nobody has set any. The staff card is `staff.html` (Team, click a name): it has nothing about hours. Known holes in A41: setting grey over a job already booked says nothing, and a task's "Also put this on their Schedule" books without asking.

**The plan**

Mock-ups on the test site page: `docs/mockups/204/staff-card.webp`, `edit-hours.webp`.

1. **A Regular hours card on the staff page's Overview tab**, near Leave. Monday to Friday, one line each: Starts, Finishes, Reason. **Every day starts at 6:00 am to 4:00 pm, the same as the Schedule shows** (Cooper, 24 Dec 2026), so only the odd days are typed. A normal day reads "6:00 am to 4:00 pm" in the muted colour, so only the different days stand out: "Tue: from 9:00, school drop off". Admin and Finance (who can open the page) get Edit at the top of the card; it opens the five lines filled in and one Save does the whole week. The person sees their own card, read only.
   - **Times always read am and pm, never 24 hour** (Cooper, 24 Dec 2026): in the boxes, on the card and in the pop-up. The boxes are a list of times every 15 minutes ("6:00 am, 6:15 am"), not the browser's own time box, because that one follows each phone or laptop's setting and can show 16:00.
   - **A "Regular hours" button at the top of the Schedule** (Cooper, 24 Dec 2026), for everyone who can change the Schedule, on the phone too. It lists the whole crew, people with odd days first ("Dave: Tue from 9:00 am, School drop off"), and a tap on a person opens the same edit box without leaving the Schedule. The menu on a grey block made this way also gets "Regular hours", which opens that person straight away. Mock-up: `docs/mockups/204/schedule-button.webp`.
2. **Reason is needed** on any day that is not normal, because it is what the pop-up says. A line under the boxes says the crew can see it on the Schedule, so "School drop off" is enough.
3. **Save does the rest, all or nothing** (one database function, `staff_regular_hours_save`): each different day is a weekly Not available repeat, the same rows the Schedule makes now, kept 8 weeks ahead every night, public holidays and approved leave skipped. A changed day stops the old repeat from today and starts the new one; a day set back to normal clears from today; a day not touched is left alone, dates taken off by hand included. Past days stay as they were.
4. **One truth.** The card reads the live repeats, so grey time set on the Schedule shows on the card and the other way round. Something that is not a late start or early finish (Wednesday 11:00 to 1:00) is listed under the five lines as it is, and is changed on the Schedule as now.
5. **Jobs already booked over it are named when it is saved** (as the TAFE sheet does): "Already booked in this time, nothing was moved: Tue 6 Jan, J1234, 7:00 to 3:30", each opening that day on the Schedule.
6. **A late start covers everything before it and an early finish everything after it.** Today grey ends at 3:30, so a 3:30 to 5:00 booking for someone who leaves at 2:30 is not asked about. The one overlap check (`scheduleAwayOverlaps`) treats "Not in till" and "Gone from" as open ended. The same rule goes in the job's Book people, Sparky's booking card and the times offered to a client.
7. **The Add task hole closes:** "Also put this on their Schedule" asks like every other booking. It goes in the one Add task screen item 201 built (on `staging` since 24 Dec 2026).

**The pop-up offers the fix (24 Dec 2026).** Today it is OK or Cancel: "Dave on Tue 5 Jan: not in till 9am - School drop off. Book anyway?" It becomes one box with three buttons, the same one item 205 uses for a job over a meeting:
- **Start at 9:00** (or **Finish at 2:30** for an early finish), the main button: the booking is made with that person's time moved, the others on it as typed.
- **Keep 7:00**: booked as typed, because some days the person can do it.
- **Cancel**: nothing changes.
Someone away for all of the booking's hours, or in the middle of it, gets Book anyway and Cancel only.

**One week different** (school holidays, a swap): right click the grey on the Schedule, Delete, "Just this one", as now. School holidays are not skipped by themselves: the crew still have kids to mind then, and a wrong guess would book someone who is not there.

**Not changed:** pay, timesheets, leave and Xero never read grey time. Nobody is sent a notification (they asked for it). Sales still set grey time on the Schedule; the staff page stays Admin and Finance.

**Done means**

1. Admin, Team, a crew member, Regular hours, Edit: Tuesday starts 9:00 "School drop off", Thursday finishes 2:30 "School pick up", Save. The card shows both and the Schedule is grey on the next 8 Tuesdays and Thursdays.
2. Drag a 7:00 job onto that Tuesday: the pop-up gives the name, "not in till 9am" and the reason. Start at 9:00 books it 9:00 to its finish; Cancel leaves the job where it was.
3. Book them 3:30 to 5:00 on that Thursday: it asks. 9:00 to 3:30 on the Tuesday does not ask, and neither does an ordinary 7:00 to 3:30 job on a normal day.
4. Change Tuesday to 8:30 with a 7:00 job already booked on one: Save names that job, and the grey is 6:00 to 8:30 with no old block left behind.
5. Set Tuesday back to normal: the grey goes from today on, Thursday stays.
6. Log in as that crew member: their own staff page shows the hours with no Edit.
7. Add a task with "Also put this on their Schedule" on a grey day: it asks first.
8. On the Schedule, tap Regular hours: the crew is listed, odd days first. Tap a person, change a day, Save: the grey moves on the Schedule behind it. A crew login has no such button.

**For the build chat:** the am and pm time list is one small shared function (item 205 uses it too), and it still shows a saved time that is not on a quarter hour. the 6:00 and 4:00 live once, in one place both the card and the function read. A day left at 6:00 to 4:00 stores nothing. Only a start after 6:00 or a finish before 4:00 makes grey. `scheduleAwayLabel` already reads a 6:00 grey as "Not in till". `confirmClearOfAway` becomes one check that hands back the bookings to save (times moved or not) or nothing on Cancel, in its own small file loaded when needed, and every caller saves what it hands back: `schedule.html`, `js/schedule-menu.js`, `js/job-schedule.js`, `js/book-people.js` (its own clash question goes), `js/supabase-client.js` (inspections), `meetings.html`, `js/job-tasks.js`. New `js/regular-hours.js`, loaded by the page with `loadJsOnce` like `tafe-days.js` (`staff.html` gets the empty card and one call). The function checks `is_pricing_role()` and an active person, takes the same lock as `schedule_repeat_fill`, sets `teops.repeat_fill` before stopping a repeat (as `tafe_days_save`), checks start before finish and a reason, and returns the clashes. A late start is stored 6:00 to the start, an early finish from the finish to 4:00. Crew load (`plan_capacity`) is changed to count only the part of a Not available block inside 7:00 to 3:30, the usual job day, so a 9:00 start takes off 2 hours, not 3. A day can have both, with the one reason. `time_offer_person_busy` is recreated with the open ended rule. Next free migration number on 23 Dec 2026 is 20270217000000: look again before naming it.

Touches: `public/staff.html`, new `public/js/regular-hours.js`, new `public/js/booking-check.js` (the pop-up), `public/js/supabase-client.js`, `public/schedule.html`, `public/js/schedule-menu.js`, `public/js/job-schedule.js`, `public/meetings.html`, `public/js/book-people.js`, `public/js/job-tasks.js` (new in item 201), `netlify/functions/_shared/ai-actions.js`, one migration (`staff_regular_hours_save` new, `time_offer_person_busy` and `plan_capacity` changed), `docs/spec/A41-schedule-not-available.md`

Overlaps: item 201 (Cooper, PR 1239) made `js/job-tasks.js` and is on `staging` since 24 Dec 2026: branch from there. Batch 199 is on `staging` since 24 Dec 2026. PR 1158 (item 15, Jasper) only changes a version number in `staff.html`. Item 205 (standing meetings, Cooper) is built in the same chat straight after this one.

Kind: feature into `staging`; migration yes (three functions, no new table, no data changed); money, stock, RLS and payroll no.

Size: medium, 2.5 to 3.5 hours of chat build time, one PR.

Test on staging: admin@staging.test, Team, open a crew member, Regular hours, Edit, set Tuesday from 9:00 with a reason, Save; then Schedule, drag a job onto that Tuesday morning. No outside keys needed (Sparky's line needs the AI key).

Simpler: nobody has to remember who has school drop off or set grey time day by day on the board. Set once per person, no switch added, and the pop-up fixes the time in one tap. The one manual step, taking off a single week, stays because only the person knows which week is different.

Best model: Opus 5.6, effort high, because it reuses what is live; the migration at xhigh.
