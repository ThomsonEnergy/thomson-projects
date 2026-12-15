# 143. Leave counts working days only, public holidays shown

**Status:** Built and live 15 Dec 2026 (owner: yes to the SQL and to going live; released on its own, ahead of the rest of `staging`). Spec A01. Migration 20270116000000 on production.

Owner (15 Dec 2026): staff put in the whole time they are away, weekends and public holidays included; only working days come off annual leave; the form shows the hours it will use and how many public holidays are inside it; a walk-through guide; the Schedule shows public holidays.

## What the check found (production, read only)

- Public holidays are already in TEops (`public_holidays`, the NSW list to 2036, correct for Christmas 2026: Fri 25 Dec, Mon 28 Dec, Fri 1 Jan). Xero's payroll API does not hand out public holidays, so they cannot come from Xero. Leave balances already come from Xero every night.
- The leave form and the Leave card count every weekday as leave (`leaveWeekdays` in `public/timesheets.html`): 24 Dec to 10 Jan shows "12 working days", the true figure is 9 days of leave and 3 public holidays.
- The push sends leave to Xero as dates only and Xero works out the hours (`push-timesheets-to-xero.js`). The same push pays every full-timer 8h Public holiday (base) for an unworked weekday holiday. No leave has crossed a public holiday yet, so this has never been tested: if Xero counts the holiday as leave, the person loses 7.6h of leave and is paid the day twice. Seven Christmas requests are waiting (Dempsey, Guy, Casey, Sean, Jayse, Cooper, Nathan).
- A leave day in Xero is 7.6h (every request so far), a public holiday is pushed as 8h.
- The Schedule shades public holidays and tags them "Public holiday" on the month and day views, but never says which holiday; My Day and Home do not show them.

## Plan

1. **One counting rule** in `public/js/leave-hours.js`: for a request, the days away, the working days of leave (weekdays that are not public holidays), the hours (7.6 a day), the public holidays by name and the weekend days. Used by the form, the lists and the push.
2. **Request leave form** (and Add leave for someone): as the dates are picked it says, for example, "18 days away. 9 days of annual leave (68.4h). 3 public holidays, paid as holidays, no leave used: Christmas Day, Boxing Day (additional day), New Year's Day. 6 weekend days. Balance 120h, 51.6h left after this." Wording on the form: "Put in your whole time away, weekends and public holidays included."
3. **My leave requests and the Leave card:** the same breakdown in place of "12 working days".
4. **Push to Xero:** after sending a leave request the push compares Xero's hours with the app's; if they differ it corrects the leave in Xero in the same push (hours stated per pay period, the way leave by the hour already does) and says so in the result. The "check Xero pays it as the holiday" warning goes.
5. **Schedule:** the holiday's name on the month, week and day views; My Day and Home's "My schedule" show the holiday too.
6. **Guide:** a "How leave works" page (`public/leave-guide.html`) linked from the form: five short steps and the Christmas example.

Done means:
- Pick 24 Dec to 10 Jan, annual: the form shows 9 days, 68.4h, 3 public holidays named, before Request is pressed.
- The Leave card shows the same figures for the seven Christmas requests.
- A staging push of a leave request across a public holiday lands in Xero with the app's hours, and the public holiday is paid once.
- Schedule month view for December shows "Christmas Day" and "Boxing Day (additional day)" on the right days.
- "How leave works" opens from the form on a phone.

Touches: `public/timesheets.html`, `public/schedule.html`, `public/my-day.html`, `public/home.html`, `public/js/leave-hours.js`, `public/js/schedule-week.js`, `netlify/functions/push-timesheets-to-xero.js`, new `public/leave-guide.html`, new `public/js/leave-form.js`, new `netlify/functions/_shared/leave-hours-in-xero.js`, `public/settings.html` (one sentence), `docs/spec/A01-time-tracking-and-payroll.md`. Migration `20270116000000_leave_work_days.sql` (the part-timer box needs one column, added after the plan said no migration).

Overlaps: item 141 (PR 838, `timesheets.html`, `my-day.html`, `home.html`, different parts of each); item 108 (`push-timesheets-to-xero.js`, planned, no branch).

## Hours in a day (owner, 15 Dec 2026: "7.6 for all", checked against the contracts)

- Every full-time contract (clause 3.1) says 40 hours a week "inclusive of two (2) reasonable Additional Hours": 38 ordinary hours, so 7.6h a day for leave and for a public holiday not worked. Xero already uses 7.6.
- The push pays an unworked public holiday as 8h (`FULL_TIME_PUBLIC_HOLIDAY_HOURS`). This build changes it to 7.6h. No public holiday has been pushed yet (`public_holiday_pay_pushes` is empty on production), so nobody has been paid at 8h.
- Jade is part time with no fixed days (owner, 15 Dec 2026: "only works 2-3 days a week, or 30 hours, but any day Mon-Fri"). The app cannot know which days she would have worked, so for a part-timer the form has one box, "Days you would have worked" (prefilled with every weekday in the request, public holidays included: owner, 15 Dec 2026, "for someone that is casual or part-time that doesn't get public holidays ... it would just be for all the business days. So if they wanted to be paid for that public holiday, it would be annual leave"); hours are that many days at 7.6h. It cannot be automatic because her days are not fixed. A public holiday is not paid to her by itself (the push already only flags it). The 7.6h Xero took for each of her single leave days is right.
- Jade's contract is ready to sign, Jayse's and Sean's are still drafts: none of the three is signed.

Answered (owner, 15 Dec 2026): Jayse is still paid the three public holidays inside his unpaid leave (25 Dec to 3 Jan), so the push pays public holidays inside unpaid leave as it does now.
