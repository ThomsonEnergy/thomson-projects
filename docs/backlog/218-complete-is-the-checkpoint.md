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
- Tasks: nothing at clock-out looks at the job's checklist. Take 5 is a line on 6 jobs and Test results recorded on 5, none ever ticked (live, 24 Dec 2026).
- The last 20 jobs marked Complete at clock-out: 6 have no photo in TEops. Of the 6 marked since the Site report went live on 17 Dec, 2 have parts on a report. At Client Handover or Ready to Invoice today: 20 jobs, 5 with no photo, 16 with no site report (most were finished before it went live).

**Decided (Cooper, 24 Dec 2026):** a missing thing blocks Complete unless they give a reason. **It is a hard lock (same day, replaces "clocking out is never blocked"):** nobody asked can clock out of the job, or switch to another, until each line is filled in or has a reason. No Finish later. **Materials belong in the site report** (same day): a site report with no materials in it asks for the reason why not. **No Materials line of its own** at clock-out (same day): it doubled up with the site report, so the report is the one place. **Tasks and reports required that day** (same day) are asked for too, done or a reason why not, and every answer is kept on the job so the office can follow it up.

**Mock-ups:** `docs/mockups/218/checkpoint-phone.webp` (the crew) and `office-laptop.webp` (the office). Names and jobs in them are made up.

## Plan

**The crew, at clock-out or Switch job**
1. "How's the job?" stays, asked of the same one person, but now **before** the clock-out is saved. The rest of the crew clock out as they do now.
2. **Both answers open the checkpoint**, in place of "Before you go...": Complete, and Not complete (then it asks about today only: a photo and a report from today). A shift that was only Packing or Travelling is not asked. Three lines (Photos, Site report, Tasks), each green, or red with the button that fixes it there:
   - **Photos:** green with at least one photo added to the job, by anyone, since the first on-site shift. Photos from the quote do not count. Button: Add photos.
   - **Site report:** green with a report from anyone for the last day on site. What was done and the materials are both in it, so there is no Materials line. A report with no materials shows its reason here in amber (point 4). An older report with no materials and no reason counts as red until the reason is typed. Button: opens the Site report.
   - **Tasks:** one row for each task that should be done by now, each with **Done** and **Not done**. Not done asks why. No tasks: the line is not there. Which ones works itself out from the job, nobody sets anything up:
     - **Complete:** every open task on the On site checklist, reports like Take 5 and Test results recorded included, because a finished job should have none left.
     - **Not complete:** only open On site tasks due today or earlier, or marked required or urgent. The rest stay on the checklist for next time, not asked.
     - Either way, any other task on this job given to that person and due today or earlier. Office and Handover tasks given to someone else are not asked.
     - A task with subtasks is one row ("Fit off kitchen, 9 of 12 left"), opens to tick them one by one, and one reason covers what is left. With several rows left, "Same reason for the rest" fills them in.
     - Done ticks the task itself, with who and when. One already ticked is not asked. Not done leaves the task open with the reason under it on the checklist.
3. A red Photos or Site report line also has "Give a reason": a short typed reason, at least a few words. The line turns amber and shows it.
4. **In the Site report itself, on every job, quoted ones too:** ticking No parts used opens a box, "Why no materials?", and the report does not save until it is filled in ("Fault find only", "Client supplied the fan"). It is asked every time a report has no parts, not only on the day the job is finished. The reason is kept on the report and shows on the Site reports card in place of "No parts used". The Site report line at clock-out reads it, so nobody types it twice. Parts on a PO or drawn from Stock do not count: they have to be in the report. Parts only written in "What did you do" are not counted: they have to be on the parts list (Sort it out puts them there).
5. The CCEW photo box stays there, optional as now.
6. **The lock:** "Clock out" is grey until no line is red. No Finish later, no Later on the Site report opened from here, no close button except Back to work, which leaves them clocked in. Switch job goes through the same screen, so the next job does not start until this one is done.
7. **Hours stay right.** The clock-out time is the moment they first tapped Clock out (or the time they picked), however long the lines take. It is kept on the server, so closing the app does not lose it: the shift stays open, and opening TEops again on any page or device goes straight back to the checkpoint with that time. Back to work clears it. A photo taken with no signal counts once it is saved on the phone. If a line will not save because something broke, a reason always works, so nobody is stuck. An Admin can still end the shift in Timesheets, and someone who never finishes shows as still clocked in, as now.
8. **Hours typed into Timesheets later** cannot be locked, the shift is already over. They get a red bar on Home and My Day: "Is J7145 finished?", for the one person who would have been asked, when nobody has answered for that day. It opens the same checkpoint and stays until it is done or has reasons.

**The office: where it is saved and seen**
9. **One record per answer:** new table `job_wrapups` (job, day, complete or not complete, who, when, the clock-out time being held), with a row in `job_wrapup_items` for each thing asked: what it was, done or not, the reason, who said so and when, and when the office sorted it. What is missing is always worked out from the job as it is now, never stored, so it cannot go stale.
10. **Home, Needs attention, for Admin, Finance and Sales:** a group "Not done as expected", newest first, one line a job, Complete and Not complete days alike: "J7145 Smith, no photos, 2 tasks not done. Bob, Wed 23 Dec 1:30 pm. Last on site: Bob", with each reason under it in amber. A tap opens the job at that day. Two buttons:
    - **Ask Bob:** a post in the job's Feed that tags them, already written ("Label the switchboard was not done on Wed 23 Dec, you said: ran out of time. What happened?"), sent with one tap or changed first. It waits on their Home until answered (item 206), and the answer stays on the job. The line then says "Asked, waiting" or "Answered".
    - **Sorted:** takes it off the list and keeps who sorted it and when. (A manual tap, because only a person can say the answer is good enough.) It also goes by itself when the missing thing is added.
11. **On the job:** the Site reports card becomes one record a day: the report with its materials (or why there were none), then Photos and each task asked about, with a green tick or the reason in amber, who answered and when, and the follow-up under it. Everyone on staff can read it; it is never shown to the client, the portal or an invoice. The latest unsorted one is also a line in Needs attention.
12. **Older jobs** already at Client Handover or Ready to Invoice show from day one for missing photos, with who marked them read from the Activity log. The site report is only counted for work after 17 Dec 2026.
13. The office can still move a job by hand on the board; it then shows on the list with what is missing.

**Not in this:** the Ask the crew button on the invoice panels and the first time score (item 182, next, reads the same table; check its plan against this first), knowing someone drove off without clocking out (no location tracking, item 6), any change to prices, stock or invoices.

**Migration (number picked at build; SQL shown to Cooper before it runs on production):** tables `job_wrapups` and `job_wrapup_items` (a task row keeps its `job_tasks` id), with an index on every foreign key, RLS (active staff read, no direct writes, "Active staff only"). Functions: `job_wrapup_state(project)` (every line and the tasks to answer), `job_wrapup_sorted(item)` (pricing roles), `job_wrapup_save(project, answer, reasons)` (checks on the server that nothing is missing without a reason, ends the shift, moves the stage and writes the record in one step, all or nothing; only for someone with a shift on the job in the last 18 hours, or whose bar it is), `job_wrapups_owing()` (own bars), `job_wrapups_missing()` (pricing roles). New column `site_reports.no_parts_reason`, saved in the same step as the report by `site_report_save`, which refuses a report with no parts and no reason. That function also takes stock and costs the job: only the reason is added, the stock and costing lines are not touched, and a page left open from before still gets a plain message, not a lost report. The lock is on the server too: a trigger on `time_entries` refuses the asked person ending an on-site shift on a job with a line still open; Admin edits and hours typed in later pass. Safe to run twice.

**Done means**
- As crew, clock out of a do and charge job with no photos, tap Complete: Photos is red and Clock out is grey.
- Add a photo and a site report with a part there: Photos and Site report go green, Clock out works, the job is at Client Handover or further.
- Write a site report with No parts used ticked and no reason: it does not save and asks why. Type a reason: it saves, and the job's Site reports card shows it.
- On another job tap Give a reason on Photos, type "Fault find only", mark complete: the office sees the reason on Home and on the job.
- With a line red, there is no way to clock out or switch job. Close the app and open it again: the checkpoint is back, still clocked in. Fill the lines ten minutes later: the shift ends at the time first tapped.
- As sales, Home lists that job with who marked it, when, who was last on site and what is missing. As staff, the list is not there and the server refuses it.
- Clock out as Not complete with no photo today: locked the same way. Clock out as the second person on the job: as it is now.
- Type hours in Timesheets for a job nobody answered for: a red bar asks if it is finished.
- A job with two open On site tasks, tap Complete: both are asked. Done ticks one on the checklist; Not done on the other needs a reason before Clock out works, and the job's record for that day shows it with the name and time. Tap Not complete instead: only a task due today or marked required is asked.
- As sales, tap Ask on that line: the crew member has it on Home, answers, and the answer is on the job. Tap Sorted: it leaves the list and stays on the job.

Touches: `public/project.html` (one line), `public/js/supabase-client.js` (the clock-out step calls the new file), `public/js/job-wrapup.js` (new, the checkpoint and the bars), `public/js/site-report.js`, `public/js/site-reports-list.js`, `public/js/home-attention.js`, `public/home.html`, `public/my-day.html`, one migration.

Overlaps: items 197 and 202 (Cooper, building in `claude/optimistic-hopper-t6vejy`: `site-report.js`, `my-day.html`, `home.html`, the job page), items 204 to 208 (Cooper, building in `claude/amazing-bell-713nkd`: `home.html`, `home-attention.js`), item 165 (Jasper, building: `my-day.html`), item 169 (Jasper, on `staging`: `site-report.js`), item 198 (Jasper, not started: `site-report.js`), item 217 (Cooper: Home and the job page). Start once 197, 202, 206 and 217 are on `staging`.

Kind: feature into `staging`; migration yes; RLS yes (two new tables); no prices or invoices, and pay rules do not change, but it changes when a shift can be ended, so hours are checked closely. The function that saves a site report also takes stock, so a backup before the production migration even though its stock lines do not change.

Size: large, 6 to 8 hours of chat build time, two PRs (the lock and the record, then the office list with Ask and Sorted).

Test on staging: staff@staging.test on a phone clocks in and out of a do and charge job, taps Complete, then tries a reason, and closing the app part way; sales@staging.test opens Home and the job. No keys needed (typing the report works without AI).

Simpler: the office no longer opens each job to see what is missing or rings around to find who was there or why something was skipped. The crew no longer have to remember photos. Adds one manual step, typing a reason, because the app cannot know why there are no photos or materials or a task was left, and one tap on Sorted.

Best model: Fable 5.2, effort xhigh, because it is new tables with RLS, triggers that move a job's stage and the clock-out everyone uses (Opus at max where the account has no Fable).
