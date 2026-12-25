# A57. Complete is the checkpoint (backlog item 218, built 25 Dec 2026, migration 20270301000000)

Nobody who is asked "How's the job?" can clock out until the photos, the site report, its materials and the tasks due are done or have a reason. The answers are kept, and the office sees what is missing without chasing. **Live only together with item 220** (the break question).

## The crew: `js/job-wrapup.js`, from `openClockOutModal`

- **Who is asked:** one person a job a day (`job_wrapup_person`: the job's site manager, then the most senior on site, then whoever was there first). Everyone else clocks out as before, with "Before you go...". Packing or Travelling only is never asked. A swap at the same site (A56) asks nothing: the last clock-out covers each job worked there, one after the other ("1 of 2").
- **How's the job?** comes before the clock-out saves: Complete, Not complete back on a day (books them, says if they are already booked), or Not finished, do not book me.
- **Before you clock out:** a line each for Photos, Site report and Tasks. Red until it is done or has a reason of at least a few words; the button stays grey until none is red. The only other way out is Back to work, which leaves them clocked in.
  - Photos: any on the job for Complete, one from today for Not complete. A photo still on the phone counts (`js/photo-outbox.js`).
  - Site report: opens the same Site report as always (A43), nothing in it changed. No materials in it asks "Why not?" on the line.
  - Tasks: due today or overdue, theirs or nobody's. Done ticks it (and its parts), with Undo. A reason moves it to their next day on the job, or a later one they pick. On Complete it keeps its date and goes to the office.
  - Complete on a disconnect and reconnect job asks for both sheets. Anyone can fill them in.
- **The CCEW, only on Complete, only of a tradesman** (`is_tradesman`: a job title with Electrician and not Apprentice, the licence bar's rule). Completed is a tick, Upload keeps a copy on the job, or a reason. When someone else signs off it goes to the last tradesman who was on the job, as a bar on their Home and My Day. A bar never stops a clock-out.
- **The time is safe:** the clock-out time first tapped and every answer are kept on the server (`clock_out_holds`). Close the app and Home, My Day or the job page goes straight back to it, on any device; other pages do on the same phone. If nothing is left to sign by then, it shows the time and asks: it never ends a shift at an old time by itself. Back to work or Cancel lets the time go.
- **Hours typed in later, or a shift forgotten on an earlier day,** cannot be locked: a red bar on Home and My Day, "You missed some questions for J7145 on Wednesday. Answer now", opens the same screen until it is answered. The part of a night shift after midnight belongs to the day it began and is not asked about again.

- **The amber line on My Day** (item 223, `js/signoff-gaps.js`, `my_signoff_gaps`): "1 job needs photos" ("3 jobs need something"), closed until tapped. It opens to the job, the day, their own words and the button: Add photos, Write it now, Completed or Upload, Open sheet. Only for what they gave a reason for and can still add, so nothing shows when all is done. It goes when the thing is added (any photo on the job since that day), the office ticks Happy with that, the job is invoiced, or 2 working days after the sign-off. An Ask keeps it until they reply. Never there: tasks moved to another day, and no materials with a reason. The red bars stay above it.

## The lock

- `clock_out_signoffs(entry)` says which jobs a shift still has to sign off. The page asks it, and the trigger `clock_out_needs_signoff` on `time_entries` refuses the clock-out by the same answer, so an old page or a second phone cannot get round it. The server is never refused.
- `job_wrapups_save` checks every line again, then writes the record, the task dates, the stage, the return booking and the activity line, for all the jobs or none.
- **The office ending someone's shift gives a reason (item 221, migration 20270302000000).** In Timesheets, a finish time put on someone else's running shift (or one they forgot) while they owe a sign-off asks "Why are you clocking them out?", and Save waits for it. `clock_out_override` keeps the reason, and the same trigger refuses the office without one (`TE221`) and writes `clock_out_overrides`. It shows on the job's day record, in Activity, in the pill's list and on Home as "Not signed off" with Ask. The person still gets the red bar: the office's reason never answers for the photos.
- **Off switch, with a reason:** `update company_settings set signoff_lock = false, signoff_lock_reason = 'why' where id = 1`. The database refuses it without one. Clocking out then asks nothing and refuses nothing; the red bar asks afterwards.
- **`signoff_from`** is the first day anything is asked about: the day after the migration runs, so nobody on an older page is refused in between.
- **A finish time typed in Timesheets on your own shift still running today** is sent to Clock out while a sign-off is owed.
- **A save that is refused** asks the server which jobs are still owed. Gone on already (the office moved it, or the last save landed and only the answer was lost): the clock-out carries on. Otherwise back to the first job, saying what is needed.

## The office (Admin, Finance, Sales)

- **Home, Needs attention, "Not done as expected"** (`job_wrapups_missing`, `js/signoff-office.js`): newest first, five then Show more. What is missing, the reasons, who marked it and when, who was last on site, "Moved 3 times, first due 14 Dec". A line goes when the thing is there or a written reply explains it. **✓ Happy with that** (item 222, migration 20270302100000, `job_reasons_ok`) puts every reason on that job away for the whole office, with Undo; nobody loses a point. Left alone, a reason goes from Home by itself after 2 working days. No reason, an unanswered Ask, a CCEW, a Disconnect or Reconnect sheet and a job not signed off stay until they are sorted. "No materials" with a reason is never on Home and is green at clock-out.
- **Ask** opens a draft that can be reworded. Send posts it in the job's Feed, tagged (`job_wrapup_ask`). Only a written reply answers it: a like or No reply needed leaves it waiting.
- **The pill beside the job number** (`js/job-ready-pill.js`, `job_ready_state`): Ready to invoice, Ready with notes (reasons nobody has ticked; each can be ticked there, and "no materials" is noted only when nobody logged any on the whole job), N missing, or Not complete yet. A tap opens the list and each row goes to where it is put right. It only tells, no invoice is stopped. Gone once the job is invoiced. Crew never see it.
- **Site reports card:** one record a day: the report, who signed off, each line, the reasons, and any question and its answer.

## Happy client (item 223, migration 20270302200000): `js/happy-client.js`

A client rings to say they are happy: **+ Happy client** at the top of the job (on a phone, in the "..." menu), type what they said, Save. The date and the name fill in by themselves. It shows green at the top of the Site reports card and on the phone's closed line, and as a post in the job's Feed. Nobody is notified. Any active staff can log one; the person who logged it and Admin can change the words or delete it, and the Feed post follows (`job_happy_clients`, `trg_happy_client_post`).

## The CCEW card: `js/job-ccew.js`

Grey "CCEW due when the job is complete" until it is. Then missing, uploaded, not needed, or "Completed online, ticked by Bob, 23 Dec. No copy on the job yet" with Upload.

## Tables

`job_wrapups` (job, day, person: complete or not), `job_wrapup_items` (each thing asked: done, reason, old and new date, who owes it), `job_wrapup_asks` (the office's questions), `clock_out_holds` (own rows only), `clock_out_overrides` (the office's reasons: read by the office and the person). On `projects`: `ccew_done_at`, `ccew_done_by`. Everything but the hold is written through functions. Merging two jobs carries the sign-offs and questions to the kept job.
