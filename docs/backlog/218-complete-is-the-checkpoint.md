# 218. Complete is the checkpoint

**Status:** Planned 24 Dec 2026 (Cooper), waiting on his yes.

**Stage:** waiting on you

**By:** Cooper

**Summary:** A job cannot be marked complete at clock-out with photos, the site report or materials missing unless a reason is given, and the office gets one list of who, when and what is missing

**The problem (Cooper, 24 Dec 2026):** "This is something that I find myself constantly chasing in the office": is the job complete, are the photos taken, are the materials added. He also asked: is there somewhere that says who was last on site, that it was marked complete, and that there are no photos?

**What exists (live, checked 24 Dec 2026)**
- Clock-out and Switch job ask "How's the job?" (one person only, `clockout_asks_me`), then an optional photo box, then the Site report, which has Later and a No parts used tick.
- My Day has a red bar for a do and charge day with no site report, typed hours included (`site_reports_owing`). Nothing like it for photos, or for quoted jobs.
- Who marked it complete and when is one line in the job's Activity log (`activity_log`, action `job_complete`). Last on site is a date on the Jobs list, with no name. Photos are in `project_photos`, reports in `site_reports`. Nothing puts them together and nothing lists the jobs.
- Tasks: nothing at clock-out looks at the job's tasks. Of 526 open On site and Handover tasks, few have a date (30 open tasks of any kind do), so most are never asked. The CCEW is an optional photo box after Complete. A disconnect and reconnect job (`projects.service_price_job`) has its Disconnect and Reconnect sheets (`job-sheet.html`), each with a finished time in `projects.service_state`; nothing asks for them at clock-out.
- The last 20 jobs marked Complete at clock-out: 6 have no photo in TEops. Of the 6 marked since the Site report went live on 17 Dec, 2 have parts on a report. At Client Handover or Ready to Invoice today: 20 jobs, 5 with no photo, 16 with no site report (most were finished before it went live).

**Decided (Cooper, 24 Dec 2026):** a missing thing blocks Complete unless they give a reason. **It is a hard lock (same day, replaces "clocking out is never blocked"):** nobody asked can clock out of the job, or switch to another, until each line is filled in or has a reason. No Finish later. **Materials belong in the site report** (same day): a site report with no materials in it means the reason is asked for. **The Site report itself does not change** (same day): the clock-out screen only reads it, and asks the question itself. **No Materials line of its own** at clock-out (same day): it doubled up with the site report, so the report is the one place. **Tasks and reports required that day** (same day) are asked for too, done or a reason why not, and every answer is kept on the job so the office can follow it up. **Only two kinds of task are asked** (same day): ones dated today or overdue, and what a job must have before it is complete (the CCEW, and the sheets that record the work, like the Disconnect and Reconnect sheets).

**Mock-ups:** `docs/mockups/218/checkpoint-phone.webp` (the crew) and `office-laptop.webp` (the office). Names and jobs in them are made up.

## Plan

**The crew, at clock-out or Switch job**
1. "How's the job?" stays, asked of the same one person, but now **before** the clock-out is saved. The rest of the crew clock out as they do now.
2. **Both answers open the checkpoint**, in place of "Before you go...": Complete, and Not complete (then it asks about today only: a photo and a report from today). A shift that was only Packing or Travelling is not asked. Three lines (Photos, Site report, Tasks), each green, or red with the button that fixes it there:
   - **Photos:** green with at least one photo added to the job, by anyone, since the first on-site shift. Photos from the quote do not count. Button: Add photos.
   - **Site report:** green with a report from anyone for the last day on site that has materials in it. Button: opens the Site report, exactly as it is now. A report with no materials turns the line red with the question on it, "No materials in the report. Why not?" (point 4).
   - **Tasks:** one row for each thing below that is not done, and nothing else. None: the line is not there.
     - **Complete or Not complete:** open tasks on this job dated today or earlier, given to that person or to nobody. Done ticks the task itself, with who and when; Give a reason leaves it open with the reason under it. The button reads "Give a reason" on every line, never "Not done" (Cooper, 24 Dec 2026). A task with no date or a later date is never asked here. Subtasks go with their task, one reason covers what is left.
     - **A task not done gets a new date by itself (Cooper, 24 Dec 2026).** Under the reason, "New date" is already filled in: that person's next booked day on this job, else the next working day (`nextWorkingDayKey`). One tap changes it, to a later day only. Saved with the clock-out, so the task is asked again on that day and nothing sits overdue with nobody on it.
     - **On Complete there is no new date,** because nobody is booked to go back: the reason only. The task stays open with its old date, and it goes on the office's list to send someone back or mark Sorted.
     - **Moved again and again shows:** the office's line and the job's record say "Moved 3 times, first due 14 Dec", counted from the answers kept in `job_wrapup_items` (each keeps the old and the new date).
     - An old job's overdue tasks all come up the first time someone clocks out of it. "Same reason for the rest" fills them in, each with its new date.
     - **Complete only, the CCEW:** needed unless the job has one or is already marked not required. It is done online, so it is a tick, not a photo (Cooper, 24 Dec 2026): **Completed** ticks it, with who and when, and is enough to clock out. **Upload** opens the device's own file picker (Files on a phone, File Explorer on a laptop; PDF or picture), saves it to the job's CCEW card as an upload there does now, and ticks it too. **Give a reason** does not mark it not required, and the office sees it.
     - Ticked with no file: it counts as done and is not on the office's list, and the job's CCEW card reads "Completed online, ticked by Bob, 23 Dec. No copy on the job yet" with its Upload button in place of "No CCEW uploaded yet".
     - **Complete only, the sheets for the work:** on a disconnect and reconnect job, the Disconnect sheet and the Reconnect sheet until each is finished. The button opens the sheet, and it turns green by itself once finished. A sheet added to the app later (the solar install sheet, item 165) joins the same list in code.
     - The checklist's own lines for these ("CCEW", "Reconnect sheet: confirm what went back on") are not asked a second time.
3. A red Photos or Site report line also has "Give a reason": a short typed reason, at least a few words. The line turns amber and shows it.
4. **No materials:** the clock-out screen reads the report's parts list. Empty (No parts used ticked): it asks "Why not?" on the Site report line, with a box for the reason ("Fault find only", "Client supplied the fan"). The line turns amber once it is typed. **The Site report screen, its questions, its Save and Later, its stock and its costing are not touched.** Later closes it as now and lands back on the clock-out screen, still red. The reason is kept with the clock-out record, not on the report. Parts on a PO or drawn from Stock do not count, nor parts only written in "What did you do".
5. The optional CCEW box on "Before you go..." goes: the CCEW row does that job.
6. **The lock:** "Clock out" is grey until no line is red. No Finish later, no close button except Back to work, which leaves them clocked in. Switch job goes through the same screen, so the next job does not start until this one is done. **Except a swap to another job at the same site** (item 219, Cooper, 24 Dec 2026): it asks nothing, and the last clock-out there goes through this screen once for each job worked.
7. **Hours stay right.** The clock-out time is the moment they first tapped Clock out (or the time they picked), however long the lines take. It is kept on the server, so closing the app does not lose it: the shift stays open, and opening TEops again on any page or device goes straight back to the checkpoint with that time. Back to work clears it. A photo taken with no signal counts once it is saved on the phone. If a line will not save because something broke, a reason always works, so nobody is stuck. An Admin can still end the shift in Timesheets, and someone who never finishes shows as still clocked in, as now.
8. **Hours typed into Timesheets later** cannot be locked, the shift is already over. They get a red bar on Home and My Day: "Is J7145 finished?", for the one person who would have been asked, when nobody has answered for that day. It opens the same checkpoint and stays until it is done or has reasons.

**The office: where it is saved and seen**
9. **One record per answer:** new table `job_wrapups` (job, day, complete or not complete, who, when, the clock-out time being held), with a row in `job_wrapup_items` for each thing asked: what it was, done or not, the reason, a task's old and new date, who said so and when, and when the office sorted it. What is missing is always worked out from the job as it is now, never stored, so it cannot go stale.
10. **Home, Needs attention, for Admin, Finance and Sales:** a group "Not done as expected", newest first, one line a job, Complete and Not complete days alike: "J7145 Smith, no photos, 2 tasks not done. Bob, Wed 23 Dec 1:30 pm. Last on site: Bob", with each reason under it in amber. A tap opens the job at that day. Two buttons:
    - **Ask Bob** (the name is whoever gave the reason): opens a draft under the line, already written ("Label the switchboard was not done on Wed 23 Dec, you said: no labels in the van. What happened?"). It is always a draft (Cooper, 24 Dec 2026): the wording can be changed, and nothing goes until Send is tapped. Cancel sends nothing. Ask again opens a new draft the same way.
    - Send posts it in the job's Feed, tagging them (Cooper: keep it in the Feed, where all staff can read it). They get the notification and it waits in Tags to answer on their Home (item 206).
    - **Only a written reply answers it** (Cooper, 24 Dec 2026). A Like does not, though it does for every other tag (items 206 and 208): these posts are marked as a follow-up, and their Like leaves the tag waiting. The line says "Asked, waiting on Bob", then "Answered" with the reply under it. The reply stays in the Feed and on the job's record for that day.
    - **Sorted:** takes it off the list and keeps who sorted it and when. (A manual tap, because only a person can say the answer is good enough.) It also goes by itself when the missing thing is added.
11. **On the job:** the Site reports card becomes one record a day: the report with its materials (or why there were none), then Photos and each task asked about, with a green tick or the reason in amber, who answered and when, and the follow-up under it. Everyone on staff can read it; it is never shown to the client, the portal or an invoice. The latest unsorted one is also a line in Needs attention.
12. **Older jobs** already at Client Handover or Ready to Invoice show from day one for missing photos, with who marked them read from the Activity log. The site report is only counted for work after 17 Dec 2026.
13. The office can still move a job by hand on the board; it then shows on the list with what is missing.

**Ready to invoice, at the top of the job (Cooper, 24 Dec 2026)**
14. **One small pill beside the job number, closed until tapped (Cooper, 24 Dec 2026: "just a little expandable pill", in place of the full width strip first drawn).** It is in the header, so it is in sight on every tab, Invoices included. Closed it reads "Ready to invoice" in green, "Ready, 1 reason" in amber, or "2 missing" in red. A tap drops the list down over the page from the pill (the origin-aware menu in `docs/MOTION.md`), nothing below moves, and a tap outside closes it. One row each: Complete, Photos, Site report, Materials, CCEW, Tasks, and the Disconnect and Reconnect sheets on those jobs. Mock-up `docs/mockups/218/ready-to-invoice.webp`. For Admin, Finance and Sales, on a job with a J number once anyone has worked on it; it goes when the job is fully invoiced or archived. On a phone it is the same pill in the header.
    - **Tick:** done, with the count or who ("Photos 12"). **Amber:** not there but a reason was given; the reason shows under its row. **Cross:** missing with no reason.
    - **Ready** means the job was marked complete and there is no cross. Amber counts as ready, because someone has answered for it, and the pill says so: "Ready, 1 reason".
    - Materials here ticks for parts from anywhere on the job (a site report, a PO or Stock), because all of them can be invoiced. Tasks is a cross for any open task due today or overdue.
    - A tap on a row goes to it: Photos opens Site Photos, CCEW its card, Materials the site reports. A cross also has Ask, the same draft as point 10.
    - It works from what is on the job now (`job_wrapup_state`), so older jobs show it from day one and nobody ticks anything.
    - It only tells: an invoice can still be made when it says not ready. Nothing on the invoice panels changes. It replaces point 1 of item 182's part A.

**Not in this:** the Ask the crew button on the invoice panels and the first time score (item 182, next, reads the same table; check its plan against this first), knowing someone drove off without clocking out (no location tracking, item 6), any change to prices, stock or invoices.

**Migration (number picked at build; SQL shown to Cooper before it runs on production):** tables `job_wrapups` and `job_wrapup_items` (a task row keeps its `job_tasks` id), with an index on every foreign key, RLS (active staff read, no direct writes, "Active staff only"). Functions: `job_wrapup_state(project)` (every line and the tasks to answer), `job_wrapup_sorted(item)` (pricing roles), `job_wrapup_save(project, answer, reasons)` (checks on the server that nothing is missing without a reason, ends the shift, moves the dates of tasks not done, moves the stage and writes the record in one step, all or nothing; only for someone with a shift on the job in the last 18 hours, or whose bar it is), `job_wrapups_owing()` (own bars), `job_wrapups_missing()` (pricing roles). `site_reports` and `site_report_save` are read only here, not changed. The lock is on the server too: a trigger on `time_entries` refuses the asked person ending an on-site shift on a job with a line still open; Admin edits and hours typed in later pass. Safe to run twice.

**Done means**
- As crew, clock out of a do and charge job with no photos, tap Complete: Photos is red and Clock out is grey.
- Add a photo and a site report with a part there: Photos and Site report go green, Clock out works, the job is at Client Handover or further.
- Write a site report with No parts used ticked: it saves as it does today. Back on the clock-out screen the Site report line asks why there are no materials, and Clock out stays grey until a reason is typed. The job's record for that day shows it.
- On another job tap Give a reason on Photos, type "Fault find only", mark complete: the office sees the reason on Home and on the job.
- With a line red, there is no way to clock out or switch to a job at another site. Close the app and open it again: the checkpoint is back, still clocked in. Fill the lines ten minutes later: the shift ends at the time first tapped.
- As sales, Home lists that job with who marked it, when, who was last on site and what is missing. As staff, the list is not there and the server refuses it.
- Clock out as Not complete with no photo today: locked the same way. Clock out as the second person on the job: as it is now.
- Type hours in Timesheets for a job nobody answered for: a red bar asks if it is finished.
- A job with one task dated today and three with no date: only the dated one is asked. Done ticks it; without that, Give a reason has to be filled in before Clock out works, and the job's record for that day shows it with the name and time.
- A task due last Monday on a Not complete day: it is asked. Give a reason: the new date is already the next booked day on the job, and after clocking out the task has that date. Do it again the next visit: the office's line says it was moved twice and when it was first due. Tap Complete instead: a reason only, no date.
- Tap Complete with no CCEW on the job: it is asked. Completed turns it green with no file, and the job's CCEW card says who ticked it. On another job Upload opens the file picker, a PDF goes on the job and the row turns green. Tap Not complete: the CCEW is not asked.
- Complete on a disconnect and reconnect job with the Reconnect sheet unfinished: it is asked, the button opens the sheet, and finishing it turns the row green.
- As sales, tap Ask on that line: a draft opens, change a word, Send. It is in the job's Feed and on the crew member's Home. They tap Like: it is still waiting. They write a reply: the line says Answered and the reply is on the job. Tap Sorted: it leaves the list and stays on the job. Ask, then Cancel: nothing was posted.
- As sales, open a job marked complete with photos, a report with parts and a CCEW: the pill beside the job number reads Ready to invoice on the Summary and on the Invoices tab, and a tap opens the list with a tick on each. Open one with no photos and no reason: the pill reads 1 missing, the list has a cross on Photos, and a tap on that row opens Site Photos. As staff: no pill.

Touches: `public/project.html` (two mounts), `public/js/job-ready-pill.js` (new, the ready to invoice pill), `public/js/supabase-client.js` (the clock-out step calls the new file), `public/js/job-wrapup.js` (new, the checkpoint and the bars), `public/js/site-reports-list.js`, `public/js/home-attention.js`, `public/js/home-tags.js`, `public/js/feed.js` (a Like does not answer a follow-up), `public/home.html`, `public/my-day.html`, one migration.

Overlaps: item 219 (Cooper, ready to build: the same clock-out steps, goes first), item 197 (Cooper, building in `claude/optimistic-hopper-t6vejy`: `my-day.html`, `home.html`, the job page, and what opens the Site report at clock-out), items 204 to 208 (Cooper, building in `claude/amazing-bell-713nkd`: `home.html`, `home-attention.js`, `home-tags.js`, `feed.js`), item 165 (Jasper, building: `my-day.html`), item 217 (Cooper: Home and the job page). Items 169, 198 and 202 change the Site report, which this only reads. Start once 197, 206, 208 and 217 are on `staging`.

Kind: feature into `staging`; migration yes; RLS yes (two new tables); no prices or invoices, and pay rules do not change, but it changes when a shift can be ended, so hours are checked closely.

Size: large, 6 to 8 hours of chat build time, two PRs (the lock and the record, then the office list with Ask and Sorted, and the ready to invoice pill).

Test on staging: staff@staging.test on a phone clocks in and out of a do and charge job, taps Complete, then tries a reason, and closing the app part way; sales@staging.test opens Home and the job. No keys needed (typing the report works without AI).

Simpler: the office no longer opens each job to see what is missing or rings around to find who was there or why something was skipped. The crew no longer have to remember photos. Adds one manual step, typing a reason, because the app cannot know why there are no photos or materials or a task was left, and one tap on Sorted.

Best model: Fable 5.2, effort xhigh, because it is new tables with RLS, triggers that move a job's stage and the clock-out everyone uses (Opus at max where the account has no Fable).
