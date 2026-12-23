# 197. Job page built around the crew's day: checklist, scope, photos, gear, times

**Status:** Planned 23 Dec 2026 (Cooper), mock-ups sent, waiting on yes, with the Before leaving rule below.

**Stage:** waiting on you

**By:** Cooper

## Build order for items 197 to 201 (suggested 23 Dec 2026, waiting on Cooper's yes)

Cooper: "identify the most efficient and effective way to build it". Rule used: open each big file once, build what others lean on first, and never let a money part hold up a crew part. Once agreed, each build below becomes its own item with its own Done means (the lines are already here, they are sorted into the build they belong to).

| Build | What | Files | Hours | Who |
|---|---|---|---|---|
| 1 | Timesheets and the over 12 hours pop-up (199, 200) | `timesheets.html`, clock-out in `supabase-client.js`, `job-time.js`, `ai-actions.js` | 2 to 3 | Cooper, Opus high |
| 2 | Tasks: the two crew lists, one Add task screen, one task panel, next visit with its gear, on the job and the Tasks page (197 tasks part, 201 Tasks) | task code out of `project.html` into `job-tasks.js`, `tasks.html`, `ai-actions.js`, `generate-invoice-notes.js`, one migration | 5 to 6 | Cooper, Opus high, the migration on Fable (Opus max if Fable is not on the account) |
| 3 | The job page, Home and My Day: phone and laptop layout, bottom bar, job notes, the Gear used button opening Jasper's report as it is, the card, the phone notification, today's job already picked at clock in (197 A, B, D and the button from C, 201 My Day), and Stock's order on a phone (201) | `project.html` mounts, `job.css`, `job-tiles.js`, `job-quick-bar.js`, `home.html`, `my-day.html`, `stock.html`, one migration (old copies of a job note) | 6 to 8 | Cooper, Opus high |
| 4 | Gear entry inside the Site report: say it or type it, quick tiles, cable cores, lengths or metres (the rest of 197 C), and Edit a saved report (198) | `site-report.js`, `site-report-read.js`, `gear-tiles.js`, one migration | 6 to 7 | Jasper, Fable xhigh |

- **Why 4 is Jasper's:** the lengths and metres sum sets what comes off stock and what the job is charged, and adding to a line already on the report does too (Cooper, 23 Dec 2026: anything touching financials goes to Jasper on Fable). Builds 1 to 3 do not touch what the report saves.
- **Order:** 1 and 2 can run at the same time in two chats. They share only `ai-actions.js` and `supabase-client.js`, in different parts, so the second to merge takes in the first. 3 starts once 2 is on `staging`, because the job page, Home and My Day all draw the lists build 2 makes. 4 waits for item 169 to be tested and live, and does not hold up 1 to 3.
- **In build 3** the job page (one agent) and Home with My Day (another) share no page, so they are built side by side in one chat.
- **Before build 2 and 3:** mock-ups of the Tasks page, My Day and Stock, not drawn yet.
- **Item 200's Hold on item 15 is not a real clash (checked 23 Dec 2026):** item 15's branch changes one line of `timesheets.html`, the `supabase-client.js` version number. The Hold comes from a list of leftovers in item 15 that nobody has said yes to.
- **Release:** item 169 sits on `staging` untested, and a release takes everything on `staging`. Test it first (it needs the `anthropic` key on the test site), or it has to be held out by hand again.

**The problem (Cooper, 23 Dec 2026):** the job page is busy. On site what matters is photos logged, gear used logged and times right. The scope (installer summary) and the checklists must be easy to see: "you don't want them to be hidden and missed in the morning when they are leaving because they didn't notice it".

**What the app shows today (production, read only, 23 Dec 2026):**
- Last 30 days: 98 days worked on a job (a job on a day), 49 of them with no photo added that day.
- Since the site report went live (17 Dec): 20 of those, 12 with a report, 5 with any gear on it.
- 49 of the 98 had a Prejob task still open that was made before that day (some are office tasks, the app cannot tell them apart).
- On site tasks made in 60 days: 91, 17 ticked. 79 are given to nobody, so they never show under "Your scheduled tasks" on My Day.
- 43 of 230 shifts on jobs were put in more than an hour after they started.
- On a phone the job is 9 (crew) or 11 (office) closed tiles that all look the same. Tasks is one of them, closed. Gear used has no button of its own. Home does not show a job's checklist at all.

**Final mock-ups (23 Dec 2026), in `docs/mockups/197/`. Build to these; where an older mock-up number in the text below differs, these win:** `final-0-phone-home.webp` (Home: no job booked, booked, all packed), `final-1-phone-the-job.webp` (before leaving, on site), `final-2-phone-tasks-and-gear.webp` (Add task, a task opened, Gear used), `final-3-laptop-job.webp` and `final-5-laptop-home.webp` (both drawn on the real test site pages, so everything round the new parts is as it is now), `final-4-laptop-add-task.webp` (the same Add task screen as a side panel; its page header is an old drawing, `final-3` wins), and for detail `9-conduit.webp`, `12-cable-3-phase.webp`, `16-job-notes-editing.webp`. The people, tasks and notes in them are made up.

**Plan:**

Part A, the job page on a phone:
1. **Header in three lines:** J number and name, client and address, then Directions, Call and Email. The stage is a small chip for the office. Search and the rest go in "...".
2. **Checklists are never folded while something is open.** "Before you leave" is first, amber with its count, until every box is ticked. Until then "On site checklist" is one closed line with its count (Cooper agreed, 23 Dec 2026); it opens by itself once the leaving list is all ticked, there is no leaving list, or you are clocked in as On site, and then takes the top. A finished leaving list is one green line. If you are On site with something still unticked, the leaving list stays open above it. On a laptop both are open. Ticks right there.
3. **Installer summary** is open under the task lists (Other tasks, one closed line, sits straight under On site checklist, morning and on site), "Read it all" for the rest.
   - **Headings, not ticks and crosses (Cooper, 23 Dec 2026, mock-ups 17 and 18):** the card is called Installer summary and has Included (green heading), Not included (red) and Watch for (amber), with plain dots under them, so a green tick only ever means done on a checklist. The last two show only when the scope mentions them. When a long one is shortened to "Read it all", Not included and Watch for stay in view.
   - **Job notes sit straight under it (Cooper, 23 Dec 2026, mock-ups 15 and 16):** one note per job that stays put and anyone can change, for things like the tenant's wifi, not a list of posts like the Feed. It is the Notes field that is there now (`projects.notes`, Details tab, any active login can already save it), moved to the job page, phone and laptop, and taken off Details so there is one place. An empty one shows "+ Add a job note".
   - Tap the writing or Edit and type; it saves by itself, the way Knowledge entries do (item 186). The cursor starts on a new line at the top, because notes from the lead or ServiceM8 can be long (71 of 143 open jobs have one, about 700 characters on average) and the newest thing must not be folded away. A long one shows its first lines and "Read it all".
   - "Changed by ..." and Old copies, so a note wiped by mistake can be put back. Two people at once: the second save never writes over the first, it shows both. One small migration for the copies.
   - Never shown to the client, the portal or an invoice. Passwords typed here can be read by every staff login: fine for a wifi password, not for bank or email logins. Check in the build that no AI step that writes to the client reads a job's note.
4. **A bar at the bottom under the thumb on every tab:** Photo, Gear used, Post, Clock in or out, with today's counts, and Sparky in its own place so it covers nothing. All six of today's quick buttons stay one tap away (Cooper asked, 23 Dec 2026, mock-ups 19 and 20): Directions (was Map), Call and Email sit under the job name.
5. **Clocked in:** a card with the time so far and Packing, Travelling, On site (today only on Home and My Day).
6. **Closed tiles stay (Cooper, 23 Dec 2026: "I don't want to have to scroll forever again").** Only these are open on a phone: booking notes, the clocked in card, the two crew lists and Installer summary. Everything else is a closed tile, one line high with what is in it, that opens where it is, as item 193 does now: Job notes (its first line), Photos today (how many), Key people, Site reports, CCEW, Labour, Other jobs, Activity log. A new card is a closed tile unless it is on that open list. No Gear used box on the phone (Cooper, 23 Dec 2026, mock-up 20): the button and its count are enough. The laptop keeps its box, it has no bottom bar. The office gets the same page, with what needs attention at the top and its own lines in the list.
7. **Tabs stay exactly as they are now (Cooper, 23 Dec 2026: "just keep them all visible instead of hiding under more").** Same names, same order, same roles, no More. All 15 fit on one row at 1440 wide; on a phone the row slides sideways, crew tabs first, as now. "Job tab" in this plan means Summary.

Part B, the morning:
8. **Home stays exactly as it is, with one card added (Cooper, 23 Dec 2026: "our plan looks like we lose a lot of functionality", mock-up `final-0-phone-home.webp`).** Under the greeting and the Clock in button (or the clocked in card), and only for someone booked on a job today with something to pack: the J number and time (a tap opens the job) and its "Before you leave" list to tick there. No job booked, or nothing on the list: Home is what it is now. Clock in is the same button, asking the same things. No Directions, Open the job, Next today or Tomorrow cards: the J number and My schedule (which has the Map button) already do that. On a laptop it is one closed line at the top of the first column ("Before you leave, J7130, 3 to do"), opened by a click, so the shortcuts and My schedule are not pushed down (Cooper agreed, 23 Dec 2026). My Day gets the same card, under its Clock card.
   - From the afternoon, when today's jobs are packed, the card shows tomorrow's list as one closed line ("Tomorrow, J7126, 4 to pack"), never open.
9. **One phone notification** half an hour before the booked start, only when something on the list is not ticked.

Part C, gear and clock-out:
10. **Gear used is a second door to Jasper's Site report, nothing more** (Cooper, 23 Dec 2026: "I don't want to change the work flow Jasper has implemented"). The button opens the same Site report screen (built 151, spec A43) at part 2, What did you use. Add the part, tap Save and keep adding. The report already keeps itself on that phone for the day, so at clock-out it opens as it does now with those parts in it. Same screen, same questions, same Save, same stock and costing.
    **Opened from Gear used (Cooper, 23 Dec 2026, mock-up 21):** parts 1 and 3 are folded to one line each, and the two buttons say what they do: **Save and keep adding** (big, blue; what Later does now: kept on this phone, back to the job) and **Save and complete report** (what Save report does now). It says "report" so nobody thinks it completes the job. Completing is a **one second hold** (Cooper, 23 Dec 2026, mock-up 22: "so it can't be accidentally hit"): `holdToConfirm(btn, fn, 1000)` from `js/hold-confirm.js`, reads "Hold to save and complete report", let go early and nothing happens. A quick tap shows "Hold for one second". Hold, not undo: completing takes the stock, costs the job and makes the left-to-do tasks, so an undo would have to reverse all three. Part 1 empty still stops it, as now, and opens part 1. Changing a report after it is saved is item 198. At clock-out the screen keeps Jasper's layout and its own Save report and Later.

    **Typing, voice and photo come first (Cooper, 23 Dec 2026: "I'd like to prioritise the text box and voice entry and photos", mock-ups 8 and 14):** part 2 opens with one text box, then two big buttons, Say it and Photo. The tiles are one closed line underneath, "Or pick from a list".
    - The box takes plain words ("18 metres of 6 mil 4 core, two 20 amp RCBOs and a box of saddles") or a part name, which still lists Stock matches as they type. Say it puts the words in the same box. Both use the report's own voice and sorting (`site-report-read.js`), and come back as separate lines.
    - Only what is not clear is asked (size, cores, how many), as buttons to tap. The buttons are the same choices as the tiles, so there is one list of sizes, not two.
    - Photo is the label photo that is there now. Several labels in a row, one line each.
    - Lengths or metres, cable cores and the Stock unit sum below apply to a typed or spoken line the same as a tile.
    - Two things to change in the sorting for use through the day: it now skips a part already on the report, so "two more RCBOs" at 2 pm would be lost: a new entry adds to the line. And at clock-out, talking through the day must not add gear already logged: that is shown as "already on the report", with one tap to add it as extra. A gear entry never writes over What did you do.
    - No signal: the words stay in the box on the phone and are sorted when there is signal; voice needs signal, typing and the list do not.

    **Quick tiles, the second way in (Cooper, 23 Dec 2026, mock-ups 8 to 11):** closed until tapped, under the box, Say it and Photo. There from Gear used and at clock-out. Places, the drum question and Save stay as they are.
    - Tiles to start with: Conduit, Saddles, Cable, RCBO, Breaker, Isolator, GPO, Switch, Light, Junction box.
    - Tap one, then pick what it is: common sizes (Conduit 20, 25, 32, 40, 50) or Custom, then only the choices that matter for that part (kind, curve, poles, gangs, colour), how many, and from where. The size is never picked for them, so a wrong one is not added by habit.
    - The picks find the real Stock item: one match is used, several are listed to choose from, none goes in as a typed part, the way the report does it now (New, office will price it). It is always named the same way ("25 mm solar conduit"), so the same part is not made twice. Stock today (322 items) has 8 conduit, 7 RCBO, 13 breaker and 27 GPO or socket items but only 25 and 40 mm conduit and one saddle, so some picks start as New.
    - **Cable asks for the kind first, then what fits it (Cooper, 23 Dec 2026, "it can be 3 phase / 4C+E", mock-ups 12 and 13):** Flat TPS: 2C+E or 3C+E. Orange circular: 2C+E, 3C+E or 4C+E (marked "3 phase"). Building wire: colour, no cores. Solar DC: single or twin. Data: Cat 6 or Cat 6A. Then size (1.5 to 35 or Custom) and how much. Custom on cores too. The Stock match must agree on cores as well as size: 6 mm 2C+E and 6 mm 4C+E are never swapped, and Stock's own spellings all count as the same ("4 Core & Earth", "4C&E", "4C+E").
    - Breaker and Isolator ask 1, 2, 3 or 4 pole the same way (3 pole marked "3 phase").
    - **Lengths or metres (Cooper, 23 Dec 2026, mock-ups 9, 12 and 13):** How much has a switch with the units that fit the part: conduit and duct lengths or metres, cable metres or whole roll, saddles and fixings each or box, everything else just a number. It opens on the unit that person last used for that tile, and the other shows underneath ("6 m, same as 1.5 lengths of 4 m"). The report shows what they typed.
    - **The app turns it into the unit Stock counts in, before the save.** Stock is mixed today: 25 mm conduit is counted by the 4 m length, "2.5mm2 flat 100M" by the roll (8), "50mm Aluminium XLPE Per Metre" by the metre (600), and no cable is set to the Cable (by the drum) kind. Typing 18 against a roll item takes 18 rolls and costs the job 18 rolls, which the report allows now. The length is read from the item's name (4 Metre, L4M, 100M, Per Metre); where the name does not say, the line is flagged for the office, never guessed. The part lengths of the matched items are listed for Jasper to check once before it goes live, because they set job costs.
    - Edit tiles: each person drags, removes and adds their own, and changes a tile's sizes. Saved on their login (`profiles.ui_prefs.gear_tiles`, no migration), Back to standard restores the starting set.
11. **Clock-out and the rest of the Site report stay exactly as they are.** The one-screen clock-out (mock-up 5) and the new gear screen (mock-up 4) are dropped.

Part D, the laptop:
12. Four columns: all the tasks together (Before you leave, On site checklist, then Other tasks straight under them, each its own card; Cooper, 23 Dec 2026: "keep all the tasks together instead of splitting them on the left and right"), the job (summary, notes, key people), today on site (clock, photos, gear, site reports), the office (needs attention, then one line each for the rest, latest activity). Gear used today fills in when a report is saved: until then the gear is only on that person's phone, and the box says so. Empty groups and explanations go. The tabs do not change. The money strip is not touched.

**What goes in "Before you leave" (Cooper asked, 23 Dec 2026):** not the whole Prejob / office group. About 170 of those were made in 60 days: a big share are "Follow up PO ..." lines, plus ordering, paying and booking. The crew's own ones sit among them, mostly given to nobody ("Bring SMA crimper", "Grab gear on job shelf", "Bring multimeter and IR tester", "contact Tom when going to the job"). Suggested, waiting on Cooper's yes:
- On site hides gear too (Cooper, 23 Dec 2026): "3 pole busbar", "2 x 50A 3 pole cb", "4 gang black", "F connectors and tool" sit beside work like "Label all switchboards". Most have no word like "bring", so a word rule alone would miss them.
- A group of its own, **Before leaving**: gear to bring and things to do before driving off. It is the amber list. Prejob / office stays for the office, On site is only work done there.
- **The person says which it is by where they type** (mock-ups 40 and 41, below), so nothing they add has to be guessed. The app's own tasks and PO follow-ups are never sorted: they stay where they are.
- **Something to bring typed as a task** ("3 pole busbar" on the On site list, with no subtasks) is asked about there and then: "Is this something to bring?", one tap. With no signal or key it is not asked and stays as typed.
- Open tasks in Prejob and On site are sorted once the same way. Cooper sees that list before it runs.
- Needs one small migration (`job_tasks_task_type_check` takes a new `leaving` value), a small function and prompt, and an eval set made from real lines.

**Two lists for the crew, and nothing moves (Cooper, 23 Dec 2026: "I don't want items to jump around on lists. People will lose track of it", mock-ups 31, 35 and 40 to 42).** This is the layout; it replaces the five groups of mock-up 28 and the moving tick of an earlier draft.
- **The work is the task, its gear sits under it.** "Fix the gutter bracket" is a task on the **On site checklist** and stays there; "Long ladder" and "2 gutter brackets" are its gear. Gear is ticked in the morning, the task is ticked on site when it is done.
- **Before you leave** is all the job's gear in one list, under "For: Fix the gutter bracket". Gear for no task sits first with no heading at all. The task on On site only says "Gear: 1 of 2 packed", so each line shows in one place with one tick.
- Each list has "+ Add" beside its heading and count, never under the list (Cooper, 23 Dec 2026), opening Add task on that list. In Add task the "Add a subtask" box sits above the subtasks already added. After the lists comes one closed line, **Other tasks (5)**: Office, Handover paperwork, Saved for next visit. Open for Admin, Finance and Sales.
- **One kind of task, one way it works (Cooper, 23 Dec 2026: "I don't want to have two different ways tasks work", mock-ups 40 to 42; the separate gear screens of 33, 34, 38 and 39 are dropped).** Gear is an ordinary task or subtask. The only difference between any two lines is which list they are on.
  - **One Add task screen** everywhere: both lists on the job, and the Tasks page (My Day has no Add task today). It replaces the "+ Add a task and press Enter" boxes and the two Add task panels there are now (`project.html` and `tasks.html` each have their own). List first (Before you leave, On site, Other), already set to the list it was opened from; then the task, subtasks, for, due; the rest of today's panel under More.
  - **Just bringing something** is a task on Before you leave with no subtasks. **A job with its gear** is a task on On site with the gear as subtasks.
  - Each subtask shows its list as a small button. New ones on an On site task start on Before you leave (gear); one tap makes it On site (a step). Subtasks there today, ServiceM8 ones included, keep the list they are on.
  - The task and subtask boxes take typing, Say it, a label photo, or Pick from a list with the Gear used tiles (`gear-tiles.js`). Commas make several lines, on the phone, so typing works with no signal.
  - **Any line opened is the same panel**, a ladder or a day's work: list, for, due, notes, photo, star, subtasks, More.
  - A list only reminds: it never takes stock or costs the job. Only the Site report does.
- **Next visit:** mark a task "For next visit" and it turns up on the next job at that address in the same two places, its gear in Before you leave and the work in On site, marked "From last visit, J...". Today only the main task is copied (`offer_next_visit_task` takes tasks with no parent), so its gear must be copied too. Gear is ticked per job; ticking the work ticks every copy, as now.
- Ticking has one rule, the one there is now: a task is ticked after its subtasks, gear included. An unticked one says "Tick off its 1 open subtask first" and shows it there to tick. When a tick finishes every copy of a next visit task, the subtasks of those copies are closed first, or the same rule would refuse the save (`job_tasks_tick_source`).
- A line can be put on the other list from inside it; it never moves by itself. A task opened shows title, gear, notes, photo, for and due first; the rest is under More.

**Nothing lost from today's Tasks (Cooper, 23 Dec 2026: "make sure with this plan you don't lose any of that functionality", mock-ups 25 to 29).** Read from the code; the build ticks each line off with a screenshot. In 90 days on jobs: 881 tasks, 546 of them subtasks, 559 from ServiceM8 checklists, 85 given to a person, 71 with a due date, 47 handover, 23 required before booking, 21 repeating.
- **Groups:** Before you leave and On site are open. Office (quote and prejob), Handover paperwork and Saved for next visit are inside Other tasks, with the count on its line. The closed line says in red when something in it is required before booking, overdue or urgent, and opens by itself when a task in it is given to the person looking. For Admin, Finance and Sales they open by themselves when anything is open.
- **On each row:** tick, star, who, due (red when late), subtasks done, who ticked it and when, photo count, Has notes, Repeats, On calendar, Required, Urgent with its seen line. Subtasks sit under their task. Completed (N) per list.
- **Task opened:** title, notes, for, due, urgent, star, photos (take and view), subtasks, move to or out of another task, move up and down, delete, Required (Admin, Finance, Sales only). New: which list it is on, and Repeats.
- **Adding:** Enter adds, as now. The one Add task screen has everything today's two panels have: type, a person or a role, due, on their Schedule, repeats, required, urgent. Other also offers Office, Handover and For next visit.
- **By itself, as now:** a parent cannot be ticked with a subtask open; reopening a subtask reopens its parent; required tasks move the job's stage; Next visit copies onto other jobs at the address and ticks every copy; repeats make the next one; the person given a task is told; ticks go in the activity log and change on screen at once, flipping back if the save fails.
- **Long lists** (11 jobs have more than 10 open lines, the longest 55, ServiceM8 checklists): the first 8 open lines show, then "Show all 55". The count is always the full one.

**Where everything on the live site goes (Cooper, 23 Dec 2026: "confirm we have not lost any functionality").** Read from the live code (`main`, 23 Dec 2026): `project.html`, `home.html`, `my-day.html`, `tasks.html`, `job-quick-bar.js`, `job-tiles.js`, `clock-activity.js`, `site-report.js`. The build ticks each line off on a phone and a laptop, as crew and as office. Anything found on the page that is not listed here stays where it is.

*Was missing from this plan, now in it:*
- **Booking notes banner** ("read before starting", amber) stays first on the Job tab, above the lists, phone and laptop, and never folds. Shown on Home and My Day above the list too.
- **More than one job in a day** (24 of the 89 booked person-days in the last 30): the card on Home and My Day opens the first job that still has something to pack, the other is a line under it ("Then J7098, 12:30 pm, 2 to pack") that opens in place. It goes green only when every job today is packed. The half hour notification goes for each job. Nobody booked: Home as it is now.
- **The clock:** Clock in to another job, quoting, admin, TAFE or training, and Switch when clocked in elsewhere, all stay. The bar's button reads Clock in, Clock out or Switch as now, is grey until the clock is read, tries again on bad signal, and is not on a quote. The clocked in card has the **Stage** picker (21 open jobs have more than one stage) under Packing, Travelling, On site.
- **Who else is on site** shows on the phone too: in the clocked in card, or as one line when you are not clocked in.
- **Photos sending** (item 181): "Uploading 2 of 5", waiting for signal, did not go with Retry and Remove, phone full, then Add more and Post to feed. The line sits just above the bottom bar on every tab. Take photo or camera roll, and photos kept on the phone, as now.
- **Money for the office on a phone:** the closed Money line stays above the tabs, as now. Crew never get it.
- **Installer summary:** Generate, Regenerate, when it was written, and writing itself when there is none, stay, as a button on the card. A summary without the headings (1 of 143 open jobs) shows as plain text, never blank.
- **Adding fast:** Enter in the task box adds it and empties the box for the next one, on the same screen. This is one tap more than today's box on the list itself, the price of one Add task screen.
- **Quotes:** one still being built keeps its Quote tab, five steps and their phone tiles (`quote-tiles.js`), with no Before you leave box while it is empty. Mark approved, Mark declined, Duplicate, Reopen, Extend, Go to job stay as buttons on the quote, never in "...".

*Everything else on the job page:*
- **Header:** on a laptop everything above the tabs stays exactly as it is now (Edit stages, Schedule staff, Go to quote, the search box, stage dropdown, phone, email, Change address, the money figures), nothing goes into a "...". On a phone Search, Go to quote, Edit stages, Schedule staff and Change address are in "...", as now. Q and ServiceM8 numbers, client card link and stage dropdown stay. Call and Email still ask who when there is more than one person.
- **Phone, under the summary, one line each, opening as now:** Key people; Site reports with + Report and possible double ups; CCEW and equipment (certificate, equipment, electrical schedule, NMI and serials, handover check); Costs and labour (crew: hours only); Other jobs, meetings, warranty (Create, Close out); Job settings (rates, job type, merge; crew keep merge as now); Activity log. A warranty job's original scope and the pre-quote answers (9 open jobs) sit under Installer summary.
- **Needs attention (office):** the same checks as now, on phone and laptop: CCEW, required and overdue tasks, purchase orders to receive or decide, double ups, labour over budget. Each line still jumps to the fix.
- **Laptop, office column:** Progress, Estimated vs accrued, Quoted split and Job split open from the Costs and labour line. The Activity log stays on the right of every other tab; the Job tab shows the latest with See it all.
- **Tabs:** all of them, unchanged, so every `?tab=` link in notifications, emails and other pages still works.
- **Details keeps** Needs a site visit, the client quote link and PDF, LAHA, and changes to stages. Only Notes moves.
- **Back** returns to the same place on the page, and reading a card's failure still says so, never "none".

*Home, My Day and Tasks:*
- **Home:** nothing is moved, renamed or removed; the one card is added under the clock. The greeting, Clock in, Switch job, the clocked in card, urgent strip, Gear arrived, shortcuts, Waiting on us, My schedule, Needs attention, Company feed, My link, the quote and Edit Home stay, in the person's own order.
- **My Day:** Site report button and its red "Site report needed" bars, incident report, day and week schedule, job briefs, your tasks, free tasks with search and I can do this, meeting links and reminders all stay.
- **Tasks page:** Assigned to you, Urgent given by you, your role, up for grabs, Pick up, Edit, Done all stay.

*Changed on purpose:* on a phone Tasks and the Installer summary come out of their closed tiles and are open, the rest stay closed and get slimmer; the quick buttons move from the top to the bottom; Notes is edited on the Job tab only; the type-and-Enter box on each list becomes Add task.

**What the new `leaving` value must be added to, or it goes wrong:**
- The invoice's "Work completed" note (`generate-invoice-notes.js`) reads every ticked task: leave `leaving` out, or "Long ladder" can land on a client's invoice.
- `my-day.html` puts anything that is not onsite or handover under Prejob / office: give it its own Before leaving section. `tasks.html` (Type list, Edit) and `ai-actions.js` (Sparky's task types) only know the four old values: add it, so an edit never changes the list by accident.
- A subtask keeps its parent. Gear under a task is a subtask with the `leaving` value; the steps of the work have the parent's value, and the add and move code that copies the parent's type must leave gear alone. Tasks required before booking, and ServiceM8 checklist lines under a parent, stay where they are. "From J..." tasks carried from an earlier visit are saved as onsite, their gear as `leaving` (they are saved as prejob today, which would put them in Office).
- Sorting only sets the list: it never changes the words, person, date, order or required tick, and sends no notification.

**Done means:**
- Go down "Where everything on the live site goes" on a phone and a laptop, as staff and as sales, before and after side by side: every line is there and works.
- As staff booked on two jobs today: Home shows both lists, and ticking one does not touch the other. A booking note shows at the top of the job.
- Clocked in to another job, open this one: the bar says Switch. Turn signal off, take two photos: the line above the bar says they are waiting, and they go when signal is back.
- Open an old link ending `&tab=variations` and one ending `&tab=time`: each opens that tab.
- Say "Fix the gutter bracket, need the long ladder and 2 brackets": the task and both pieces are filled in; Add task puts the task on On site and the gear in Before you leave under its name. Tick the gear: the task has not moved and is still open. Tick it on site: done.
- Mark it For next visit on a finished job: a new job at that address has the gear in Before you leave and the task in On site. Ticking the gear there changes nothing on the first job; ticking the task finishes it on both.
- On a job with a task of every kind (subtasks, photo, star, urgent, late, repeating, required, handover, next visit), every line of "Nothing lost" works on a phone and a laptop, before and after screenshots side by side.
- Tick "Long ladder" in Before you leave and "Label the board" on site, then write the invoice's Work completed note: only the label is in it.
- From Gear used, tap Save and complete report quickly: nothing saves and it says to hold. Hold it one second: it saves once.
- As staff on a phone, add "Wifi: ..." to Job notes: it shows on the job page for another login, on top, and stays there after ten feed posts. Delete it all, open Old copies, put it back.
- Gear used, Say it: "18 metres of 6 mil 4 core and two 20 amp RCBOs": two lines come back, 18 m and 2. Later type "two more 20 amp RCBOs": the line says 4. At clock-out say "used four RCBOs": it still says 4.
- Cable, Orange circular, 4C+E, 6: only 4 core items are offered from Stock, never the 2 core one.
- Conduit 25 solar, Metres, 6: the report says 6 m and 1.5 comes off a 4 m item in Stock. Cable 2.5 flat, Metres, 18: 0.18 of a 100 m roll is taken and costed, not 18 rolls.
- Gear used, Conduit, 25, Solar, 2, Add: the Stock item is on the report. Conduit, Custom, 63: "63 mm conduit" is on it as New. Remove a tile on the phone: it is gone on the laptop too, and only for that person.
- With 20 tasks on a list, "+ Add" is still at the top beside its heading, phone and laptop.
- Add task from Before you leave, "shed key, silicone": two lines there, no heading. Add task from On site, "Fix the gutter bracket", subtasks "long ladder" and Conduit, 25, 6 metres from the list: the task is on On site and both are under its name in Before you leave. Stock has not changed. Add task on the Tasks page is the same screen.
- Open the ladder and open the gutter bracket: the same panel, the same boxes in the same order.
- Type "3 pole busbar" as a task with no gear: it asks if it is something to bring; Yes puts it in Before you leave.
- As staff on a phone at a job with "Before leaving" tasks: the list is open and amber at the top; tick them all and it is one green line with On site checklist on top.
- With no booking today: a screenshot of Home before and after is the same. As staff with a booking and gear to pack: the only difference is the one card, and ticking there ticks it on the job.
- Tap Gear used at 10 am, add a part, tap Save and keep adding, close the app, clock out on the same phone: the Site report opens as today with the part in it, and it is costed to the job once.
- Clock out without touching Gear used: every screen is the same as before this build, apart from the tiles in part 2.
- A shift over 6 hours saves the same hours and break as it does today.
- On a laptop at 1440 wide the checklist, scope, photos, gear and needs attention are all on screen without scrolling on a job with short lists.

Touches: `public/project.html` (mounts only), `public/js/supabase-client.js` (`?v=` of `site-report.js`), `public/css/job.css`, `public/css/job-tiles.css`, `public/js/job-quick-bar.js`, `public/js/job-tiles.js`, `public/js/site-report.js`, `public/home.html`, `public/js/home-tiles.js`, `public/css/home.css`, `public/my-day.html`, `public/js/job-tasks.js` (new, the task code moves out of `project.html`), `public/tasks.html`, `public/js/project-money.js`, `public/js/quote-tiles.js`, `public/js/clock-activity.js`, `public/js/booking-notes-banner.js`, `public/js/job-activity.js`, `scripts/steps/keep/job-tiles-phone.js`, `scripts/steps/keep/home-phone.js`, `netlify/functions/_shared/ai-actions.js`, `netlify/functions/generate-invoice-notes.js`, `public/js/job-note.js` (new), `public/js/gear-tiles.js` (new), `netlify/functions/site-report-read.js`, `netlify/functions/_shared/site-report-sort.js`, `agents/prompts/site-report-sort.js`, `agents/evals/site-report/`, `public/js/job-today.js` (new), `netlify/functions/sort-job-task.js` (new), `agents/prompts/sort-job-task.js` (new), one scheduled function for the notification, one migration

Overlaps: item 169 (Jasper, on `staging`) changes `site-report.js`: this only adds the tiles and an option to open it at part 2, so build on top of 169's copy. Draft PRs 1158, 877 and 629 also change `home.html`, `my-day.html` and `supabase-client.js`; 936, 935 and 607 change `project.html`. Item 182 (paperwork follow-ups) is the office side of the same problem and is best built after this one.

Kind: feature into `staging`; migration yes (one check constraint, the next visit copy with its subtasks, and a table for a note's old copies with RLS). Stock and job costs yes, through the lengths and metres sum (the Site report's own save is untouched): backup before release. No payroll, clock-out is untouched.

Size: large, about 14 hours of chat build time (12 before the live site was compared line by line) over 2 PRs (A, B and C, then D).

Test on staging: staff@staging.test on a phone: Home, tick the list, open the job, Gear used, clock out. Then sales@staging.test on a laptop: the same job. Say it needs an AI key on the staging site; typing works without.

Simpler: nobody has to remember to look for the checklist, scroll for the scope, or remember at the end of the day what they used in the morning. Adds no switch.

Best model: Opus 5.5, effort high, because it is mostly moving what exists; xhigh for the lengths and metres sum, it sets stock and job costs.
