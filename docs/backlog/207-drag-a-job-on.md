# 207. Drag a job into free time

**Status:** Building in `claude/amazing-bell-713nkd`, ahead of item 165 (Cooper's call, 24 Dec 2026).

**Stage:** building

**By:** Cooper

**Summary:** A Find a job box at the top of the Schedule: drag a job onto a person's day and it fills their free time, and the client is only told if you say so

Cooper, 24 Dec 2026: "a box that we can search jobs then drag them onto the schedule, they will populate on the schedule defaulting to whatever space is free eg if there is a job from 6:30-10 already there then it will fill the gap so 10-3. It will not inform the client unless you specify to inform client."

**What is there now.** A Find a job box with drag exists, but only at the side of the Day view, and the Schedule opens on Week. It books 8 hours from wherever the job is let go, over the top of anything already there. It never tells the client, but nothing on the Schedule offers to either: that is on the job's own Schedule tab.

**The plan**

Mock-ups on the test site page, made-up jobs and names: `docs/mockups/207/drag.webp`, `booked.webp`, `hover-menu.webp`.

1. **A Find a job box at the top of the Schedule**, on Week and Day, for everyone who can change the Schedule. It searches by job number, name, client or address. Tapping it with nothing typed shows the jobs that are Ready to Book, so often there is nothing to type. Results are one row of cards under the box, gone when it is cleared. The side panel on Day goes, so the board gets the full width.
2. **Drag a job onto a person's day and it fills their free time.** The usual day is 7:00 am to 3:00 pm (8 hours, what a dropped job books today; 3:00 pm confirmed by Cooper, 24 Dec 2026).
   - Nothing on: 7:00 am to 3:00 pm.
   - A job 6:30 to 10:00: it books 10:00 am to 3:00 pm.
   - A meeting to 7:30, or not in till 9:00: it starts when that ends. A 2:30 finish: it ends at 2:30.
   - Two gaps: the longer one on Week. On Day, the gap it is dropped on.
   - A quote or lead with no job number is a one hour site visit at the start of the first gap, as now.
3. **It shows the times before letting go:** a dashed bar in the gap and "Sam, Tue 5 Jan, 10:00 am to 3:00 pm" on the card being dragged.
4. **A full day says so.** With under an hour free the cell turns red and reads Full. Dropping there anyway asks: Book on top, or Cancel. Full day leave and past days cannot be dropped on.
5. **The client is not told.** A bar at the bottom says "J5015 booked, Sam, Tue 5 Jan, 10:00 am to 3:00 pm. Client not told", with **Inform client** and **Undo**. The booking keeps the dashed edge that already means not told.
   - Inform client opens the booking email already used on the job page, filled in, to check and Send. Nothing goes until Send.
   - Drag the same job onto more people or days first and the email covers them all.
   - Not now? Inform client is also in the menu on the booking.
6. **The crew are told as now** when they are booked.
7. **On a phone** there is no dragging: tap Find a job, tap the job, then tap the person and day. The same gap, the same bar at the bottom.
8. **Rest the mouse on a booking and its menu opens** (Cooper, 24 Dec 2026), the same one as right click, which stays as it is.
   - It opens after the mouse has been still on the booking for about half a second. Passing over bookings opens nothing.
   - It opens beside the booking, not over it, so a click still opens the job and click and hold still moves it. One menu at a time.
   - It closes shortly after the mouse leaves both the booking and the menu, with enough time to cross from one to the other. A menu opened by right click stays until a click elsewhere, as now.
   - Its heading is the job, person, day, times and whether the client has been told. The browser's own hover label, which shows those today, goes, so two things never pop up together.
   - Never while dragging, and not on a phone or tablet, where a tap already opens it.

**Not changed:** a job with a required task not done still cannot be booked, and says which. A booking already there is never moved or shortened. Moving a booking keeps its times. The Plan view (item 122, left for Jasper).

**Done means**

1. Schedule on Week: tap Find a job, the Ready to Book jobs show. Type a J number, only that job shows.
2. With someone on a job 6:30 to 10:00, drag another onto that day: the dashed bar shows 10-3, and it books 10:00 am to 3:00 pm.
3. Drag one onto an empty day: 7:00 am to 3:00 pm. Onto someone not in till 9:00: 9:00 am to 3:00 pm, no question asked.
4. Drag one onto a full day: red, Full, and it asks. Cancel books nothing.
5. The bar says Client not told and no email has gone. Undo takes the booking off.
6. Inform client: the email opens filled in. Send: the dashed edge goes and the job says Client informed.
7. On a phone: tap a job, tap a person's day, the same booking. A crew login has no box.
8. Sweep the mouse across a row of bookings: nothing opens. Rest on one: the menu opens in about half a second. Move onto the menu: it stays. Move off both: it closes. Right click still opens it straight away.

**For the build chat:** the hover goes in `js/schedule-menu.js` as one function both views call, only for `pointerType` mouse, with the timer started again on every move and cleared on leave, press, scroll and drag. the gap sum is one small function with no page in it (day's bookings, grey time, leave by the hour, meetings; back come start and finish), in a new `js/schedule-find-job.js` with the box and the drag, loaded by `schedule.html` (it has a page budget). It drags with pointer events like `beginDrag` in `js/schedule-week.js`, not the browser's own drag. Read that person's day again at the drop, because someone else may have booked it since. Leave by the hour has no set time: take it off the start of the day, as the Week bars draw it. `openEmailBookingOverlay` in `js/job-schedule.js` is reused, so it must open away from the job page (it reloads the job's Schedule tab after sending). The drop code on Day and its `sidebarDropStart` are deleted.

Touches: `public/schedule.html`, new `public/js/schedule-find-job.js`, `public/js/schedule-week.js`, `public/js/schedule-menu.js`, `public/js/job-schedule.js`, `docs/spec/A37-schedule-week-view-and-booking-menu.md`

Overlaps: items 204 and 205 (Cooper, same page: build after them, in the same chat, because the gap reads the grey hours and the meetings). Item 122 (Jasper) works on the Plan view of the same page.

Kind: feature into `staging`; migration no; money, stock, RLS and payroll no.

Size: medium, 2.5 to 3.5 hours of chat build time, one PR.

Test on staging: admin@staging.test, Schedule, Find a job, drag one onto a day that already has a morning job, then Inform client. Then rest the mouse on a booking. Sending the email needs the Gmail key on the staging site.

Simpler: nobody works out the free time or types a start and finish, and nobody opens the job to book it or to tell the client. No switch added. Inform client is a tap on purpose: Cooper wants the choice each time.

Best model: Opus 5.6, effort high, because it is a new way to book on the busiest page and reuses what is live.
