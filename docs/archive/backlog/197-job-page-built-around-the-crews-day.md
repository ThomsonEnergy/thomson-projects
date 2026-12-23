# 197. Job page built around the crew's day: checklist, scope, photos, gear, times

**Status:** Built 24 Dec 2026 and on `staging`, spec A53. Waiting for Cooper's test and his release.

**Stage:** on staging

**By:** Cooper

**Settled before the build (Cooper, 24 Dec 2026, after the plan was checked against `staging`):**
- **Unsaved gear is asked for again.** A quoted job's clock-out opens the Site report once a day, so gear added with Gear used after a Later would have sat on the phone. Clock-out now opens it again when there is unsaved gear on that phone. Every other clock-out is as it was.
- **Nothing booked: everyone chooses on My Day, apprentices included.** This item builds the whole My Day clock-in box; item 205 leaves it alone and keeps Maintenance as the apprentices' start on Timesheets and the Schedule. A booking with no job shows by its own kind ("Maintenance: Clean vehicles") and picks that kind.
- **The migration has his yes for the test site only.** Not on the live database until he says release.
- Slip in the plan: Create PO and Stocktake on Stock are shown to everyone today, only + Add material is office only. That stays as it is.

**From item 201, as built (24 Dec 2026):** the lists are `js/job-tasks.js` (drawn into `#job-tasks-list`), the rows and ticking `js/task-core.js`, the panel `js/task-panel.js`. Left for this build: My Day still shows gear (`task_type` `leaving`) under Prejob / office, so give it its own section, best with the same `teTasks` rows; Sparky (`ai-actions.js`) knows only the four old types, so add `leaving` and a subtask list.

**Build this item alone (Cooper, 24 Dec 2026).** The pile puts it in one batch with 17, 196, 205, 206, 207 and 208 because they share `home.html`, `my-day.html` or `ai-actions.js`. Do not build those with it, and a chat building one of those leaves this out. It goes first, because it moves the most on Home and My Day; 205, 206 and 208 start once it is on `staging`.
- **The Hold for item 165 (Jasper, `my-day.html`) is checked and does not stop this:** his branch `claude/vigilant-cannon-x955i5` changes the project fields My Day reads and the words on the job sheet button for solar install jobs, plus version numbers. Keep that button and that line of code where they can be found; whoever merges second fits the two together.
- **The other Holds on that row (15, 157, 204) belong to the other items,** apart from 15, which changes only a version number on these pages. Item 204 is on `staging` already.

**Check this plan before building (Cooper, 23 Dec 2026).** It was planned on Opus 5.6 at medium effort and is to be built at high or above, so read it as a careful draft, not as settled fact. Before writing any code: read the pages, functions and tables it names on `staging`, and check that the files are right, nothing on the live page is missing, the figures and sums still hold, and the Done means can really be clicked. Look hardest at: the list of everything on the live site (the code will have moved on since), items 165, 169 and 201 as they were really built, and that nobody loses a button. Fix small slips in this file and carry on. If something changes what people see, a price, stock or hours, tell Cooper in plain words and wait for his answer. What he decided stands.

**Summary:** The job page on a phone and a laptop around photos, gear, times, scope and checklists, one card on Home and My Day, and Stock in order on a phone

## Build order for items 197 to 203 (Cooper, 23 Dec 2026)

Cooper: "identify the most efficient and effective way to build it", then "I'll probably beat Jasper and he can build on top of what I've done", and gear entry is his too, as screens only (item 202). What changes stock or job costs is Jasper's on Fable: items 203 and 198. Each big file is opened once, and what others lean on is built first.

| Build | Items | What | Hours |
|---|---|---|---|
| 1 | 199, 200 | Timesheets, and the over 12 hours pop-up | 2 to 3 |
| 2 | 201 | Tasks: the two crew lists, one Add task, the Tasks page | 5 to 6 |
| 3 | 197 | The job page, Home and My Day, Stock's order on a phone | 6 to 8 |
| 4 | 202 | Gear entry, screens only | 2 to 3 |
| Jasper | 203, 198 | Cable by the metre in Stock, and editing a saved Site report | 5 to 6 |

- **All four are approved (Cooper, 23 Dec 2026).** 1 and 2 are on `staging`, 3 is ready to build (24 Dec 2026). The chat that merges 197 into `staging` marks 202 ready.
- **All four go to `staging` and the test site first (Cooper, 23 Dec 2026),** migrations included, whatever day they are finished, weekends too. Nothing goes to `main` or the live database until Cooper has tested it there and says release.
- **1 and 2 at the same time** in two chats: they share only `supabase-client.js`, in different parts, so the second to merge takes in the first. The small changes build 2 needed on My Day and in Sparky moved to build 3, because Jasper is in `my-day.html` (item 165) and build 1 is in `ai-actions.js`. Builds 2 and 3 go live in the same release.
- **3 starts once 2 is on `staging`:** the job page, Home and My Day all draw the lists build 2 makes. The job page (one agent) and Home with My Day (another) share no page, so they go side by side.
- **4 starts once 3 is on `staging`,** because both change `site-report.js`. Item 169 is already on `staging`, so all four are built on top of it and nothing waits for Jasper.
- **Item 169 has to be tested before anything here can go live:** a release takes everything on `staging`. It needs the `anthropic` key on the test site. Anyone can do its test (its Done means).
- **Keys (checked 23 Dec 2026):** the live site already has `anthropic` and `assemblyai`; the test site has neither. Build 1: none. Build 2: `anthropic` for sorting what is typed and "is this something to bring?", and for reading a label photo; `assemblyai` for Say it. Build 3: none, except the phone notification, which needs the test site's own push keys (`vapid_public_key`, `vapid_private_key`) to be seen on a phone there; the bell shows it without. Build 4: `anthropic` for typed, spoken and photographed gear, `assemblyai` for voice; the tiles need none. Typing and ticking always work without a key.
- **Not a real clash:** item 15's branch changes one line of these pages, the `supabase-client.js` version number.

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
5. **Clocked in:** a card with the time so far and Packing, Travelling, On site (today only on Home and My Day). Added to the job page, kept on Home and My Day (mock-up `my-day-clocked-in-phone.webp`), the same `js/clock-activity.js` in all three.
6. **Closed tiles stay (Cooper, 23 Dec 2026: "I don't want to have to scroll forever again").** Only these are open on a phone: booking notes, the clocked in card, the two crew lists and Installer summary. Everything else is a closed tile, one line high with what is in it, that opens where it is, as item 193 does now: Job notes (its first line), Photos today (how many), Key people, Site reports, CCEW, Labour, Other jobs, Activity log. A new card is a closed tile unless it is on that open list. No Gear used box on the phone (Cooper, 23 Dec 2026, mock-up 20): the button and its count are enough. The laptop keeps its box, it has no bottom bar. The office gets the same page, with what needs attention at the top and its own lines in the list.
7. **Tabs stay exactly as they are now (Cooper, 23 Dec 2026: "just keep them all visible instead of hiding under more").** Same names, same order, same roles, no More. All 15 fit on one row at 1440 wide; on a phone the row slides sideways, crew tabs first, as now. "Job tab" in this plan means Summary.

Part B, the morning:
8. **Home stays exactly as it is, with one card added (Cooper, 23 Dec 2026: "our plan looks like we lose a lot of functionality", mock-up `final-0-phone-home.webp`).** Under the greeting and the Clock in button (or the clocked in card), and only for someone booked on a job today with something to pack: the J number and time (a tap opens the job) and its "Before you leave" list to tick there. No job booked, or nothing on the list: Home is what it is now. Clock in is the same button, asking the same things. No Directions, Open the job, Next today or Tomorrow cards: the J number and My schedule (which has the Map button) already do that. On a laptop it is one closed line at the top of the first column ("Before you leave, J7130, 3 to do"), opened by a click, so the shortcuts and My schedule are not pushed down (Cooper agreed, 23 Dec 2026). My Day gets the same card, under its Clock card.
   - From the afternoon, when today's jobs are packed, the card shows tomorrow's list as one closed line ("Tomorrow, J7126, 4 to pack"), never open.
9. **One phone notification** half an hour before the booked start, only when something on the list is not ticked.

Part C, gear and clock-out:
10. **Gear used is a second door to Jasper's Site report, nothing more** (Cooper, 23 Dec 2026: "I don't want to change the work flow Jasper has implemented"). The button opens the same Site report screen (built 151, spec A43) at part 2, What did you use. Add the part, tap Save and keep adding. The report already keeps itself on that phone for the day, so at clock-out it opens as it does now with those parts in it. Same screen, same questions, same Save, same stock and costing.
    **Opened from Gear used (Cooper, 23 Dec 2026, mock-up 21):** parts 1 and 3 are folded to one line each, and the two buttons say what they do: **Save and keep adding** (big, blue; what Later does now: kept on this phone, back to the job) and **Save and complete report** (what Save report does now). It says "report" so nobody thinks it completes the job. Completing is a **one second hold** (Cooper, 23 Dec 2026, mock-up 22: "so it can't be accidentally hit"): `holdToConfirm(btn, fn, 1000)` from `js/hold-confirm.js`, reads "Hold to save and complete report", let go early and nothing happens. A quick tap shows "Hold for one second". Hold, not undo: completing takes the stock, costs the job and makes the left-to-do tasks, so an undo would have to reverse all three. Part 1 empty still stops it, as now, and opens part 1. Changing a report after it is saved is item 198. At clock-out the screen keeps Jasper's layout and its own Save report and Later.

    Typing it, saying it, quick tiles and cable cores are item 202, lengths or metres item 203. Until it is built, part 2 opens as Jasper built it.
11. **Clock-out and the rest of the Site report stay exactly as they are.** The one-screen clock-out (mock-up 5) and the new gear screen (mock-up 4) are dropped.

Part E, from the old item 201:
- **My Day clock in.** With no job picked it is set to Admin today, so a quick tap logs a job day as Admin. Booked today: today's job is already picked. No booking: the person has to choose. Mock-ups `docs/mockups/197/my-day-phone.webp` and `my-day-laptop.webp`:
  - Booked jobs are a list with the first one that has no time on it today already picked, its stages under it, and the button says "Clock in to J5014". The other booked jobs and Something else are one tap. Picking a job never clocks in by itself.
  - Something else, and a day with no booking, show the search with recent jobs, + New job (no quote), and Quoting, Admin, Maintenance, TAFE and Training as buttons with none picked. The button stays grey ("Pick a job, or what this time is for") until one is. TAFE still asks the day and logs 8 hours.
  - Before you leave sits straight under Clock in; job briefs and Report an incident move under it. On a laptop it is the one closed line, as on Home.
  - Stage chips, the "split across" words, General / Office bookings, the red "Site report needed" bars, the clocked in card, schedule, your tasks and free tasks stay as they are. The top words shrink to "Timesheets and leave" on a phone.
- **From item 201:** My Day's task lists get a Before leaving group, and Sparky (`ai-actions.js`) knows the `leaving` list.
- **Stock on a phone.** Scan a part and search first, the office buttons (Suggest restock PO, Upload pricelist) after them. Order on the page only: costs, prices, POs and counts are not touched. The laptop stays exactly as it is. Mock-up `docs/mockups/197/stock-phone.webp`:
  - Each part is one line (name, category, where it is, how many, red when low) in place of a card of eight rows; 121 parts are in stock (production, 23 Dec 2026). A tap opens the same Edit panel, which has supplier, cost, sell and minimum. Needs a price and Count corrected stay as small words on the line. Drum cable still shows metres and each drum.
  - Total cost and below minimum are one line beside the heading. Stock checks (what is low, needs a price, count corrections) and Stock purchase orders move from under the whole list to one closed line each above it.
  - + Create PO, Stocktake and + Add material (office only, as now) stay as buttons; Suggest restock PO and Upload pricelist are one tap away.

Part D, the laptop:
12. Four columns: all the tasks together (Before you leave, On site checklist, then Other tasks straight under them, each its own card; Cooper, 23 Dec 2026: "keep all the tasks together instead of splitting them on the left and right"), the job (summary, notes, key people), today on site (clock, photos, gear, site reports), the office (needs attention, then one line each for the rest, latest activity). Gear used today fills in when a report is saved: until then the gear is only on that person's phone, and the box says so. Empty groups and explanations go. The tabs do not change. The money strip is not touched.

**The task lists themselves** (what goes on which list, Add task, the task panel, everything kept from today's Tasks) are item 201, built before this. This item puts them in their place on the page.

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

**Done means:**
- Clocked in to a job, Packing, Travelling, On site and Stage are on Home, My Day and the job page. Tap Travelling, then On site: Timesheets and the job's Time tab show the tag and the three totals as they do today, and a travel shift is still its own row when invoicing from actuals (`scripts/steps/shift-activity.js` passes).
- Go down "Where everything on the live site goes" on a phone and a laptop, as staff and as sales, before and after side by side: every line is there and works.
- As staff booked on two jobs today: Home shows both lists, and ticking one does not touch the other. A booking note shows at the top of the job.
- Clocked in to another job, open this one: the bar says Switch. Turn signal off, take two photos: the line above the bar says they are waiting, and they go when signal is back.
- Open an old link ending `&tab=variations` and one ending `&tab=time`: each opens that tab.
- From Gear used, tap Save and complete report quickly: nothing saves and it says to hold. Hold it one second: it saves once.
- As staff on a phone, add "Wifi: ..." to Job notes: it shows on the job page for another login, on top, and stays there after ten feed posts. Delete it all, open Old copies, put it back.
- As staff on a phone at a job with "Before leaving" tasks: the list is open and amber at the top; tick them all and it is one green line with On site checklist on top.
- With no booking today: a screenshot of Home before and after is the same. As staff with a booking and gear to pack: the only difference is the one card, and ticking there ticks it on the job.
- Tap Gear used at 10 am, add a part, tap Save and keep adding, close the app, clock out on the same phone: the Site report opens as today with the part in it, and it is costed to the job once.
- Clock out without touching Gear used: every screen is the same as before this build.
- On My Day with a booking today, today's job is already picked; with none, Clock in asks what the time is for instead of saving Admin.
- Stock on a phone: every button that was there still is, with search and Scan a part first.
- A shift over 6 hours saves the same hours and break as it does today.
- On a laptop at 1440 wide the checklist, scope, photos, gear and needs attention are all on screen without scrolling on a job with short lists.

Touches: `public/project.html` (mounts only), `public/css/job.css`, `public/css/job-tiles.css`, `public/js/job-quick-bar.js`, `public/js/job-tiles.js`, `public/js/job-tasks.js` (from item 201), `public/js/site-report.js` (opens at part 2, its two buttons), `public/js/supabase-client.js` (`?v=` of `site-report.js`), `public/home.html`, `public/js/home-tiles.js`, `public/css/home.css`, `public/my-day.html`, `public/stock.html`, `public/js/project-money.js`, `public/js/quote-tiles.js`, `public/js/clock-activity.js`, `public/js/booking-notes-banner.js`, `public/js/job-activity.js`, `netlify/functions/_shared/ai-actions.js` (Sparky knows the new list), new `public/js/job-note.js`, new `public/js/job-today.js` (the card on Home and My Day), a new scheduled function for the phone notification, `scripts/steps/keep/job-tiles-phone.js`, `scripts/steps/keep/home-phone.js`, one migration (old copies of a job note, with RLS)

Overlaps: item 201 first. Item 165 (Jasper, building) changes two lines of `my-day.html`: no need to wait (see the top). Items 205, 206 and 208 (Cooper, ready) change Home or My Day: after this one. Item 169 (Jasper, on `staging`) changes `site-report.js`: this adds a way to open it at part 2, on top of 169's copy. Items 202 and 198 come after. Draft PRs 1158, 877 and 629 also change `home.html`, `my-day.html` and `supabase-client.js`; 936, 935 and 607 change `project.html`. Item 182 (paperwork follow-ups) is best built after this one.

Kind: feature into `staging`; migration yes (one new table with RLS). Money, stock and payroll no: clock-out and the report's own save are untouched.

Size: 6 to 8 hours of chat build time, one PR.

Test on staging: staff@staging.test on a phone: Home, tick the list, open the job, Gear used, clock out. Then sales@staging.test on a laptop: the same job.

Simpler: nobody has to remember to look for the checklist, scroll for the scope, or remember at the end of the day what they used in the morning. Adds no switch.

Best model: Opus 5.6, effort high, because it is mostly moving what exists.
