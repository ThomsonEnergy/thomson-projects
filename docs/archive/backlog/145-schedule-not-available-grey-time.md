# 145. Schedule: grey a person out (Not available)

**Status:** Built 16 Dec 2026, on `staging` (PR 868), migration 20270118000000 on production at release. Spec A41.

**Summary:** A grey "Not available" block on the Schedule for time a person is not at work (not in till 9am on Thursdays), repeating weekly, that every booking screen respects

Owner, 16 Dec 2026: "Can we put random training or grey someone out of the schedule eg if they don't start til 9 on thursdays".

**What is there today (read from the code, 16 Dec 2026):**
- **Training with no job is live** (item 125, live 4 Dec 2026). Schedule > Day view > double-click the empty spot beside the person (phone: + Add, leave Job blank), pick Training, type a note, Save. Tick **Repeats every week** for a standing one.
- **Greying someone out is not there.** The nearest is an "Other" booking with a note. It looks like work, the person gets a "you have been booked" notification, and nothing asks before a job is booked over it.

**Plan:**
- **One more choice in the same list: Not available.** Same box, same times, same note, same Repeats every week tick. "Not in till 9am on Thursdays" is one booking, 5am to 9am Thursday, Repeats ticked, set once.
- **Drawn grey with stripes, never as work.** Day board: a grey striped block reading "Not in till 9am" (or "Gone from 2pm", or "Not available 11am to 1pm") with the note. Week view: a grey chip. Month view and the phone list the same.
- **Every place that books a person respects it** (one shared check, `ScheduleMenu.clearOfAway` in `js/schedule-menu.js`, which already owns moving a booking; no new file): the Day board (new booking and drag), the Week view drag, Adjust time and Book more people in the booking menu, and Book people on the job's Schedule tab. A booking that overlaps grey time asks "Sam is not in till 9am on Thursday. Book anyway?". A person greyed out for the whole day is greyed out in the tick lists, as leave is.
- **Quiet for the person.** No "you have been booked" notification, no clock-in button for it on Home or My Day (it shows as one grey line, "Not in till 9am").
- **The job plan follows by itself.** `plan_capacity` already takes any no-job booking's hours off that person's day, so crew load and First gap need no change.
- **Not leave, not pay.** It changes nothing in timesheets, leave balances or Xero. Paid time off is still a leave request (leave by the hour, item 118).
- **Who:** the people who can already change the Schedule (Admin, Finance, Sales). Staff cannot grey themselves out.
- **Sparky** reads it as "not available" when asked about someone's day. It cannot add one in this build.

**Migration (one, next free number, checked at build time; 20270118000000 on 16 Dec 2026):** `unavailable` added to the two kind checks (`schedule_assignments.block_type`, `schedule_repeats.block_type`); `trg_notify_schedule` skips it (one line). Nothing dropped, no data changed, safe to run twice.

**Done means:**
1. Schedule > Day > double-click beside a person on a Thursday, pick Not available, 7:00 to 9:00 (the box now takes Start and Finish), tick Repeats every week, Add: a grey striped block "Not in till 9am" shows, and on the next 8 Thursdays.
2. Week view shows a grey chip that Thursday, and the person got no notification.
3. Drag a job booking onto 7:30am that Thursday for that person: it asks "not in till 9am, book anyway?"; Cancel puts it back.
4. A job > Schedule tab > Book people for that Thursday at 7am: the same person shows "not in till 9am".
5. Schedule > Plan: that week's crew load for the person is lower by the greyed hours.
6. Right click the grey block > Delete > "this one or all after" clears it.

Touches: `supabase-client.js` (`scheduleAwayLabel`, the shared check `confirmClearOfAway`, every page's `?v=`), `schedule.html`, `schedule-repeat.js`, `schedule-week.js`, `schedule-menu.js`, `book-people.js`, `job-schedule.js`, `tafe-days.js`, `meetings.html`, `my-day.html`, `home.html`, `_shared/ai-actions.js` (the label only), `scripts/page-budgets.json` (Schedule page 740 KB; home, my-day, quote up 10 KB), migration 20270118000000.
Overlaps: none building now (open PRs 629, 607, 560, 475, 34 touch other files). Items 122 parts 2 and 3, 123 and 101 name `schedule.html` or `job-schedule.js` but are not being built: build this in the item 122 chat.
Kind: feature, into `staging`. Migration: yes. Money, stock, RLS or payroll: no.
Size: medium (a morning).
Test on staging: admin@staging.test. Schedule > Day > double-click beside Test Sparky, pick Not available, Repeats every week; then drag a job onto the grey time.
Simpler: nobody has to remember who starts late on which day: it is set once, shows grey every week, and booking over it asks. No new switch or screen: one more choice in a list the booking box already has.
Best model: Opus 5.5, effort high, because it is a feature build with a small migration and no money, stock or RLS.
