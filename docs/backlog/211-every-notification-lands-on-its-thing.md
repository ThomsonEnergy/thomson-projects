# 211. Every notification lands on the thing it is about

**Status:** Planned 24 Dec 2026 (Cooper). Waiting on his yes.

**Stage:** waiting on you

**By:** Cooper

**Summary:** Tapping a task, booking, lead, chat or variation notification goes to that exact one, with the amber spark around it

Cooper, 24 Dec 2026, on items 209 and 210: "understand how that works and take that logic and apply it to other notifications".

**How 209 and 210 work**
1. The notification's link names the exact thing (`&post=<id>&comment=<id>`), written by the trigger that makes the notification.
2. The page reads the id once its list is drawn, opens anything folded over it, then takes the id out of the address so a refresh does not jump again.
3. `landOn(el)` (`js/land-on.js`) puts it in the middle of the screen, holds it there while the page loads and runs the spark once.

`landOn` works on any box, so it is reused as it is. What is missing is 1 and 2 on the other pages.

**What is sent on the live site (30 days to 24 Dec 2026)**

| Notification | Sent | Today | After |
|---|---|---|---|
| New lead | 57 | opens the lead, no spark | spark around the lead |
| Booked on the Schedule | 54 | top of My Day | that booking, spark |
| Task given to you, urgent task, task reminder | about 30 | top of the job, Tasks or meeting | that task, spark |
| Chat | 6 | right message, old blue flash | right message, spark |
| Licence | 2 | goes to the row, no spark | spark around the row |
| Variation approved or declined, meeting follow-up done | 0 | right tab or meeting only | that variation or action, spark |

**The plan**
1. **Tasks:** the link carries `task=<id>` (`trg_notify_task`, and the reminder in `send-notifications.js`). The job page, Tasks and Meetings go to that row and unfold the list it is in. A task already done, deleted or given to someone else: the page opens as now, with a short line saying so.
2. **Bookings:** the link carries `booking=<id>` (`trg_notify_schedule`, `schedule-emails.js` for a moved one). My Day goes to that line. It lists at most 7 days, so a booking further out adds its own day to the list for that visit. A cancelled booking has nothing to land on: My Day opens as now.
3. **Leads, chat, licences:** the link is already right, only `landOn` is added. In chat it replaces `flashMessage` and the `cm-flash` style, which are deleted.
4. **Variations and follow-ups:** the link carries `variation=<id>` or `task=<id>`.
5. One small helper beside `landOn` does the shared part (find the row, land, take the id out of the address), so every page does it the same way. `feed.js` and `report-replies.js` move onto it where it fits.
6. Unread task and booking notifications already sent get the full link once: their id is in `dedupe_key` (`task:<id>:`, `urgent-task:<id>:`, `sched:<id>:`).

Left alone: emails (the conversation fills the screen), and anything about a whole page or a list (new device signed in, 5am digest, price lists, Formbay, link bonuses).

**For the build chat:** build from `staging` after item 197 is on it (197 changes My Day and the job page, 201 already replaced the task lists there). Take the newest copy of both triggers from the migrations on `staging`, not the ones named here. A chat redraw replaces the row, so land after the last draw. Check the spark shows above the lead popup on a phone.

**Done means**
1. Give someone a task on a job: they tap the notification, the job opens at that task with the spark around it, also when its list was folded.
2. The same for a task with no job (Tasks) and one from a meeting.
3. Book someone for tomorrow, and for three weeks away: each notification opens My Day at that booking, spark around it.
4. Tap a lead notification: the lead opens with the spark, on a laptop and a phone.
5. Tap a chat notification for an older message, and one in a thread: the spark runs around that message, no blue flash.
6. Refresh after any of these: the page does not jump or spark again.

Touches: `public/js/land-on.js`, `public/js/job-tasks.js`, `public/js/task-core.js`, `public/tasks.html`, `public/meetings.html`, `public/my-day.html`, `public/leads.html`, `public/js/chat.js`, `public/css/chat.css`, `public/chat.html`, `public/js/profile-tiles.js`, `public/js/feed.js`, `public/js/report-replies.js`, `public/project.html` (variations and version numbers only), `public/js/supabase-client.js` (version numbers only), `netlify/functions/send-notifications.js`, `netlify/functions/_shared/schedule-emails.js`, `netlify/functions/_shared/approve-variation.js`, `netlify/functions/decline-by-client.js`, one migration (`trg_notify_task`, `trg_notify_schedule`, unread links tidied), `docs/spec/A19-feeds-meetings-job-extras.md`

Overlaps: items 197 (`my-day.html`, `project.html`), 205 (`my-day.html`, `meetings.html`), 206 and 208 (`feed.js`), all Cooper's and building or on the test site. Build after 197.

Kind: feature, into `staging`; migration yes; money, stock, RLS and payroll no.

Size: medium, 1.5 to 2 hours, one PR.

Test on staging: as admin@staging.test give staff@staging.test a task on a job and a booking three weeks out; log in as staff@staging.test and tap each in the bell; send a chat message and tap that. No outside keys needed.

Simpler: nobody hunts down a page for the task or booking they were told about. No new switch or setting.

Best model: Opus 5.6, effort high, because the pattern is built and it only spreads across several pages and two triggers.
