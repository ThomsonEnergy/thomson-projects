# 205. Standing meetings: book a group once, every week

**Status:** Planned 23 Dec 2026, waiting on Cooper's yes and one answer (a job over a meeting, below).

**Stage:** waiting on you

**By:** Cooper

**Summary:** Book a meeting such as the Wednesday morning meeting or Friday toolbox once, tick who is in it, and it sits on everyone's Schedule each week

Cooper, 23 Dec 2026: "Is there a way we can book meetings like a standing Wednesday morning meeting and a Friday morning toolbox? It doesn't have to be those specifically but they are an example. We would want to be able to schedule people to them also."

**What is there now.** Meeting is a kind of booking on the Schedule and can repeat every week (item 125, live since 4 Dec 2026), but for one person at a time: a toolbox for 11 people is 11 double-clicks, and moving it to 7:30 is 11 more. The Meetings page (`meetings.html`) is a separate thing, for recording and notes, and puts nothing on the Schedule. Read-only count from production, 23 Dec 2026: no meetings and no weekly repeats of any kind on the Schedule.

**The plan**

1. **"+ Meeting" at the top of the Schedule**, every view and on the phone. One panel: name, day, start, finish, where, who, and Every week (ticked to begin with) or just once. One Book puts it on everyone.
2. **Who:** Everyone at the top, then a tick for each person. Everyone means everyone: a new starter joins by themselves and someone who leaves drops off, with nobody to remember it.
3. **People who cannot be there are left out by themselves and named.** A public holiday, approved leave or a TAFE day skips that week for that person. Someone whose regular hours are grey then (item 204: "not in till 9am, school drop off") starts unticked with the reason beside their name, and can still be ticked.
4. **Change it once.** Click the meeting on anyone's row, Edit meeting: the same panel, filled in. A new time, place or person changes this week's and every later one for everybody; past ones stay as they were.
5. **Take it off:** Just this week (no toolbox this Friday), or This and all after, for everyone. Taking one person off one week is Delete on their row, as now.
6. **Told once:** "You are booked every Friday: Toolbox, 7:00 to 7:30", not once a week, and once more if the time changes. It shows on Home and My Day.
7. **On the day, the Meetings page has it ready:** today's meeting sits at the top with its name and people filled in, so notes or a recording start with one tap.

**Waiting on Cooper: a job booked over a meeting.** With a 7:00 meeting every Wednesday, a 7:00 job that day overlaps it for everybody. Suggested: the job keeps its time, both show side by side, and nothing asks, or a pop-up would come up on every Wednesday booking and people would stop reading it. The other way is to ask each time, like grey time. Either way a client's time offer stops counting a meeting as busy: today a 7:00 Wednesday meeting would take every Wednesday morning off the times a client can pick.

**Not changed:** a meeting is clocked as Admin, as now. Pay, timesheets and Xero are not touched. Weekly or once only; fortnightly or monthly can come later if one is needed.

**Done means**

1. Sales or Admin, Schedule, + Meeting: "Toolbox", Friday, 7:00 to 7:30, Everyone, Book. It is on every row for the next 8 Fridays, public holidays left out.
2. A person on leave one of those Fridays, or at TAFE, does not have it that week and has it the next.
3. Click it on one row, Edit meeting, 7:30 to 8:00, Save: every person's moves, this week and after, last week's does not.
4. Untick one person, Save: it goes from their row only. Take off, Just this week: gone for everyone that Friday and still there the next.
5. Log in as a crew member: one notification, and it shows on Home. No + Meeting button.
6. On the day, Meetings shows it at the top; one tap opens it with the name and people filled in.
7. A client time offer still has that Friday morning to pick.

**For the build chat:** new table `schedule_meetings` (title, place, first date, times, everyone, people, repeats, last date, dates left out), read by active staff, written only by two functions, `schedule_meeting_save` and `schedule_meeting_remove` (`is_pricing_role()`, all or nothing). `schedule_repeats` and `schedule_assignments` get `meeting_id` (indexed); each person keeps their own repeat row, so the nightly `schedule_repeat_fill` does the work and first brings the people of an Everyone meeting up to date. A once only meeting is bookings with no repeat. `time_offer_person_busy` is changed once, for this and item 204 together. The panel is a new `js/schedule-meeting.js`, loaded with `loadJsOnce` (`schedule.html` has a page budget). A single Meeting made from the double-click box still works as now; its box points to + Meeting for a group. Take the next free migration number after item 204's.

Touches: `public/schedule.html`, new `public/js/schedule-meeting.js`, `public/js/schedule-menu.js`, `public/js/schedule-repeat.js`, `public/js/book-people.js`, `public/meetings.html`, `netlify/functions/_shared/ai-actions.js`, one migration (`schedule_meetings`, `meeting_id` on two tables, two new functions, `schedule_repeat_fill` and `time_offer_person_busy` changed), `docs/spec/A37-schedule-week-view-and-booking-menu.md`

Overlaps: item 204 (Cooper, same yes: one chat, 204 first, because the people list reads the grey hours). Batch 199 (Cooper, PR 1241, building) changes `ai-actions.js`: first. Item 17 (ready, Cooper) changes another part of `meetings.html`. PR 1158 (item 15, Jasper) only changes a version number.

Kind: feature into `staging`; migration yes; RLS yes, only for the one new table (read only for active staff, no existing rule changed); money, stock and payroll no.

Size: medium, 2.5 to 3.5 hours of chat build time, one PR (with item 204 about 4 to 6 hours).

Test on staging: admin@staging.test, Schedule, + Meeting, Friday, Everyone, Book, then Week view on the next Friday. No outside keys needed.

Simpler: a meeting is booked and changed once for everybody, new starters are added by themselves, and nobody checks who is on leave or at TAFE. One tick (Every week), on to begin with, because only a person knows if it is a one-off.

Best model: Opus 5.6, effort high, because it builds on the repeats already live; the migration at xhigh.
