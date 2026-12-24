# 211. Every notification lands on the thing it is about

**Status:** Built 24 Dec 2026, live on `main` (PR 1299). Spec A19.

**Stage:** building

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
| Chat | 90 | right message, old blue flash | right message, spark |
| New lead, lead waiting | 35 | opens the lead, no spark | spark around the lead |
| Booked, or a booking moved | 30 | top of My Day | that booking, spark |
| Task given to you, urgent task, task reminder | 19 | top of the job, Tasks or meeting | that task, spark |
| Variation approved, signed or declined | 3 | the Variations tab | that variation, spark |
| Call request | 0 | Home or Leads | that call request, spark |
| Licence, meeting follow-up done | 0 | the row or the meeting | that row, spark |

**The plan** (simpler than first written: no trigger is copied)
1. **The link, in one place.** Every notification is made by `create_notification`, and its `dedupe_key` already holds the id of the thing. A small function `notification_link(link, key)` adds `task=`, `booking=`, `variation=` or `callback=`, so the triggers and server functions stay as they are and new ones get it for free. Notifications already in the bell get the same link once.
2. **The landing, in one place.** `landOnLink()` in `js/land-on.js` waits for the list to load, unfolds what hides the row, runs the spark and takes the id out of the address. Every page with the top bar gets it.
3. **Gone things say so:** a task ticked off or a booking taken off shows one short line, and the page opens as now.
4. **My Day** lists at most 7 days, so a booking further out adds its own day for that visit.
5. **Weekly repeats and referral leads** land too (found in review): the repeat's next day, and the lead itself.
6. **Leads and chat** already had the right link: they only get the spark. The blue flash is deleted.

Left alone: emails (the conversation fills the screen), supplier quotes and plan reminders (they open on the right tab or job), TAFE sheets (many days at once), and anything about a whole page or a list.

**Done means**
1. Give someone a task on a job: they tap the notification, the job opens at that task with the spark around it, also when its list was folded.
2. The same for a task with no job (Tasks) and one from a meeting.
3. Book someone for tomorrow, and for three weeks away: each notification opens My Day at that booking, spark around it.
4. Tap a lead notification: the lead opens with the spark, on a laptop and a phone.
5. Tap a chat notification for an older message, and one in a thread: the spark runs around that message, no blue flash.
6. Refresh after any of these: the page does not jump or spark again.

Touches: `public/js/land-on.js`, `public/js/supabase-client.js`, `public/js/feed.js`, `public/js/report-replies.js`, `public/js/chat.js`, `public/js/notifications.js`, `public/js/waiting-on-us.js`, `public/css/chat.css`, `public/my-day.html`, `public/leads.html`, `public/tasks.html`, `public/settings.html`, `public/project.html` (the job search's task jump becomes `showJobTask`), one migration (`notification_link`, `create_notification`, links already sent), `docs/spec/A19-feeds-meetings-job-extras.md`

Overlaps: items 197 (`my-day.html`, `project.html`), 205 (`my-day.html`, `meetings.html`), 206 and 208 (`feed.js`), all Cooper's and building or on the test site. 197 had no code yet, so this went first; it adds one attribute and a few lines to My Day.

Kind: feature, straight to `main` on Cooper's word; migration yes; money, stock, RLS and payroll no.

Size: medium, 1.5 to 2 hours, one PR.

Test on staging: as admin@staging.test give staff@staging.test a task on a job and a booking three weeks out; log in as staff@staging.test and tap each in the bell; send a chat message and tap that. No outside keys needed.

Simpler: nobody hunts down a page for the task or booking they were told about. No new switch or setting.

Best model: Opus 5.6, effort high, because the pattern is built and it only spreads across several pages.
