# 205. Group meetings on the Schedule

**Status:** Built 24 Dec 2026, on `staging`, waiting for release night. Spec A37.

**Stage:** on staging

**By:** Cooper

**My Day's clock-in box is item 197's (Cooper, 24 Dec 2026):** this item leaves it alone. With nothing booked everyone chooses there, apprentices included, so point 7 and Done means 9 hold for Timesheets and the Schedule only.

**Summary:** Book a group once: tradesmen in the Wednesday meeting, apprentices on Maintenance, everyone at the Friday toolbox, on their Schedules every week

Cooper, 23 Dec 2026: "Is there a way we can book meetings like a standing Wednesday morning meeting and a Friday morning toolbox? It doesn't have to be those specifically but they are an example. We would want to be able to schedule people to them also."

**What is there now.** Meeting is a kind of booking on the Schedule and can repeat every week (item 125, live since 4 Dec 2026), but for one person at a time: a toolbox for 11 people is 11 double-clicks, and moving it to 7:30 is 11 more. The Meetings page (`meetings.html`) is a separate thing, for recording and notes, and puts nothing on the Schedule. Read-only count from production, 23 Dec 2026: no meetings and no weekly repeats of any kind on the Schedule.

**Wednesday is two groups at once (Cooper, 23 Dec 2026):** "it will be common for the tradesman to have an operations meeting and the apprentices will be expected to catch up on cleaning vehicles and their tags on TEops. Should they be scheduled to maintenance or something like that?" Yes, Maintenance: it is already a kind of booking and of clocked time (169 shifts by 6 people in the last 90 days), it goes to Xero as Maintenance and never on a job's cost. So the panel books any group time, not only a meeting: two bookings on a Wednesday, set once each. By "tags" he means comments they were tagged in that need a follow-up or an answer (24 Dec 2026): that is item 206.

**Built differently from the plan:** a just once booking is a repeat that ends the same day, not bookings with no repeat, so leave, TAFE and new starters need no second set of rules; `time_offer_person_busy` is unchanged and `time_offer_start` sits in front of it; `pick-time.js` now tells the client each day's own start. My Day's clock-in box was left to item 197: `noJobLabel(a)` in `supabase-client.js` gives it the words ("Maintenance: Clean vehicles"), and a meeting is not a kind of clocked time, so an apprentice's needs `startingTimeKind` in `js/time-kind.js`.

**The plan**

Mock-ups on the test site page, made-up names: `docs/mockups/205/week.webp`, `group-and-pop-up.webp`.

1. **"+ Group" at the top of the Schedule**, every view and on the phone. One panel: what it is (Meeting to begin with, or Maintenance, Training, Admin), name, day, start, finish, where, how often and who. One Book puts it on everyone.
   - **How often is two buttons, Just once and Recurring** (Cooper, 24 Dec 2026). It opens on Just once. Recurring reads the day from the date, "Every Wednesday until I stop it", and tapping "I stop it" picks a last date instead. The Book button says what it will do, "Book Wed 6 Jan" or "Book every Wednesday", so nothing repeats by accident.
   - Start and Finish are the am and pm time list from item 204, and the pop-up says am and pm too, never 24 hour.
2. **Who:** three buttons, Everyone, Tradesmen, Apprentices, then a tick for each person. The groups come from the job title on the staff card (an apprentice or trade assistant title is Apprentices, any other electrician title is Tradesmen, office titles are in neither), so a new starter joins by themselves, someone who leaves drops off, and an apprentice who finishes their time moves across when their title changes. People ticked or unticked by hand on top of a group stay that way.
3. **People who cannot be there are left out by themselves and named.** A public holiday, approved leave or a TAFE day skips that week for that person. Someone whose regular hours are grey then (item 204: "not in till 9am, school drop off") starts unticked with the reason beside their name, and can still be ticked.
4. **Change it once.** Click the meeting on anyone's row, Edit meeting: the same panel, filled in. A new time, place or person changes this week's and every later one for everybody; past ones stay as they were.
5. **Take it off:** Just this week (no toolbox this Friday), or This and all after, for everyone. Taking one person off one week is Delete on their row, as now.
6. **Told once:** "You are booked every Friday: Toolbox, 7:00 to 7:30", not once a week, and once more if the time changes. It shows on Home and My Day.
7. **Apprentices clock Maintenance, not Admin (Cooper, 24 Dec 2026: "I don't want to allocate their time to it unless they are actually doing admin").** Wherever the app picks the kind of time before anyone has chosen, someone with an apprentice or trade assistant title starts on Maintenance: My Day's clock-in, a missed entry on Timesheets, and time with no job added to their row on the Schedule. Admin is still in the list for the odd time it is true. Tradesmen and the office start on Admin, as now. Last 90 days, that group: 130 Maintenance shifts, 3 Admin.
   - What was booked comes first: today My Day's quick button for any booking with no job reads "General / Office" and picks Admin whatever was booked. It reads "Maintenance: Clean vehicles" and picks that.
   - A meeting is clocked as Admin for tradesmen, as now, and as Maintenance for apprentices, so the Friday toolbox does not put them on Admin.
8. **On the day, the Meetings page has it ready:** today's meeting sits at the top with its name and people filled in, so notes or a recording start with one tap.

**A job booked over a meeting asks (Cooper, 24 Dec 2026: "yes, I want it to show a pop-up because if I have booked a meeting then a job should start half an hour or an hour after that").** The same box as item 204: "Dave and Sam on Wed 6 Jan: Operations meeting, 7:00 to 7:30. Start the job after it?"
- **Start at 7:30** (main button): those in the meeting start when it finishes, the job's finish time stays, and anyone on the job who is not in the meeting keeps 7:00.
- **Keep 7:00**, or **Cancel**.
- The job starts when the meeting finishes, so a meeting that needs an hour is booked for an hour.
- It asks for any time with no job: Meeting, Maintenance, Training, Admin and TAFE. Booking a job for a week asks once, and only the days with a meeting move.
- **The other way round:** booking or moving a meeting onto jobs already there names them, with one button, "Start them at 7:30". A job whose client was already told a time is marked, and goes back to not informed if moved, as any change of time does now.
- **Times offered to a client:** the first day still shows red with the reason, as now, so the office offers 7:30 or another day. A meeting on a later day of a longer job no longer blocks it: that day starts after the meeting by itself.

**Not changed:** a tradesman's meeting is clocked as Admin, as now. How hours, pay and the Xero push work. Weekly or once only; fortnightly or monthly can come later if one is needed.

**Done means**

1. Sales or Admin, Schedule, + Group: "Toolbox", Friday, 7:00 to 7:30, Recurring, Everyone: the button reads "Book every Friday". Tap it: it is on every row for the next 8 Fridays, public holidays left out.
2. A person on leave one of those Fridays, or at TAFE, does not have it that week and has it the next.
3. Click it on one row, Edit meeting, 7:30 to 8:00, Save: every person's moves, this week and after, last week's does not.
4. Untick one person, Save: it goes from their row only. Take off, Just this week: gone for everyone that Friday and still there the next.
5. Log in as a crew member: one notification, and it shows on Home. No + Group button.
6. On the day, Meetings shows it at the top; one tap opens it with the name and people filled in.
7. Drag a 7:00 job onto someone in the 7:00 meeting: it asks. Start at 7:30 books it 7:30 to its own finish, Keep 7:00 books both, Cancel does nothing. A three day job from Tuesday offered to a client can still be picked with the Wednesday meeting in it.
8. Wednesday: + Group, Meeting, "Operations meeting", Tradesmen; then + Group, Maintenance, "Clean vehicles", Apprentices, same time, both Recurring. Each person has only their own. An apprentice's My Day has a "Maintenance: Clean vehicles" button that clocks Maintenance.
9. As an apprentice with nothing booked, My Day's kind of time and a missed entry on Timesheets both start on Maintenance; as an electrician they start on Admin.

**For the build chat:** new table `schedule_meetings` (kind, title, place, first date, times, group, people added or left out by hand, repeats, last date, dates left out), read by active staff, written only by two functions, `schedule_meeting_save` and `schedule_meeting_remove` (`is_pricing_role()`, all or nothing). `schedule_repeats` and `schedule_assignments` get `meeting_id` (indexed); each person keeps their own repeat row, so the nightly `schedule_repeat_fill` does the work and first brings the people of each group up to date. A once only meeting is bookings with no repeat. `time_offer_person_busy` and `book_time_offer` are changed once, for this and item 204 together. Who counts as an apprentice is one function used by the group buttons and the starting kind of time. An entry already saved never has its kind changed. The panel is a new `js/schedule-meeting.js`, loaded with `loadJsOnce` (`schedule.html` has a page budget). A single Meeting made from the double-click box still works as now; its box points to + Group for more than one person. Take the next free migration number after item 204's.

Touches: `public/schedule.html`, new `public/js/schedule-meeting.js`, `public/js/schedule-menu.js`, `public/js/schedule-repeat.js`, `public/js/book-people.js`, `public/meetings.html`, `public/my-day.html` (the quick clock-in button, the starting kind), `public/timesheets.html` (the starting kind of a missed entry), `public/js/supabase-client.js`, `public/js/booking-check.js` (from item 204), `public/js/job-schedule.js`, `netlify/functions/_shared/ai-actions.js`, one migration (`schedule_meetings`, `meeting_id` on two tables, two new functions, `schedule_repeat_fill`, `time_offer_person_busy` and `book_time_offer` changed), `docs/spec/A37-schedule-week-view-and-booking-menu.md`

Overlaps: item 204 (Cooper, same yes: one chat, 204 first, because the people list reads the grey hours and the pop-up is made there). Item 206 follows (`my-day.html`). Batch 199 is on `staging` since 24 Dec 2026. Item 17 (ready, Cooper) changes another part of `meetings.html`. Item 197 (Cooper, not started) and item 165 (Jasper) change other parts of `my-day.html`. PR 1158 (item 15, Jasper) only changes a version number.

Kind: feature into `staging`; migration yes; RLS yes, only for the one new table (read only for active staff, no existing rule changed); money, stock and payroll no (only which kind of time is picked to begin with; hours, pay and the Xero push save as now).

Size: medium, 3.5 to 5 hours of chat build time, one PR.

Test on staging: admin@staging.test, Schedule, + Group, Friday, Everyone, Book, then Week view on the next Friday. No outside keys needed.

Simpler: a meeting is booked and changed once for everybody, new starters are added by themselves, and nobody checks who is on leave or at TAFE or corrects an apprentice clocked as Admin. One tick (Every week), on to begin with, because only a person knows if it is a one-off.

Best model: Opus 5.6, effort high, because it builds on the repeats already live; the migration at xhigh.
