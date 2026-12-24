# 217. Task lists on a job: fewer, shorter, and Before you leave written by the AI

**Status:** Built 25 Dec 2026, on `staging` for the next release with items 201 and 197. Two steps are Cooper's before it goes live.

**Stage:** on staging

**By:** Cooper

**Summary:** Before you leave becomes an AI suggestion nobody edits, three lines a list, Handover paperwork on its own card, drag to reorder

**Before it goes live:** Cooper marks what the AI picks from the real open jobs, right or wrong, and says yes to migration 20270227000000 on the live database. What was built is spec A13 and A53.

**What it picks from the real open jobs (24 Dec 2026, for Cooper to mark).** 202 open lines read with the same prompt, by the same kind of model in a chat, not yet by the app itself. Read again on 25 Dec after Cooper said the fan inlet, water pump, smoke detectors and gasket on J7058 are gear: a line that only names a part now counts, a place to work ("House switchboard", "Power points in kitchen") does not. 34 lines picked:
- J7002: 32mm conduit, 2.5mm 3 phase, 1.5 twin, mains cable. J7041: mc4's and dc cable. J7047: ends 40mm and 35mm, Clenergy tilts and rail, more DC.
- J7058: 6.5 mm tile bit, steel plate, led strips and drivers, single gang black x3, GPO usb black x3, 4 gang black, shrouds, right angle bit, fire seal silicone, 92mm hole saw, water pump, extraction fan inlet, smoke detectors, gasket, Iconic face places. J7024: light switches, cable protection (conduits).
- J7098: logger 1000s, omadas. J7099: gear on job shelf, SMA crimper, little bracket or saddle. J7101: Sigenergy inverter. J7103: air con exhaust fan, main switch.
- J7111: wall bracket. J7112: C54 archer modem. J7144: Voltex 1 gang WP light switch.
- **Settled by Cooper, 25 Dec:** "bring back" means bring it to the job on the next trip (J7047), unless the line says it is coming off site (the faulty batteries on J7041). A part the crew fit ("Smoke detectors", "4 gang black") is on the list and its tick still counts as work for the invoice notes.

From Cooper's try of the test site on his phone, 24 Dec 2026. Mock-ups: `docs/mockups/217/tasks-phone.webp` (the lists) and `tasks-detail-phone.webp` (subtasks, descriptions, who it is for; where the two differ, this one wins). **The whole thing on a real job page: `job-page-phone.webp` (morning and afternoon) and `job-page-laptop.webp`; these win over the earlier ones.** The mock-ups still draw a star on each line and every task's subtasks open: both changed with his yes, the words below win.

**His six points**
1. Too many lists. Before you leave is an AI read of the On site checklist and the next visit list: only lines that name something that could be packed at the workshop. "Connect aircon" never becomes a list of tools. Very clear it is an AI suggestion. Nobody can edit it.
2. The On site checklist is not highlighted.
3. A list collapses to three, and is very clear when there is more to do.
4. A completed task shows who and when and drops to the bottom. Once there are a few they fold into Completed.
5. Other tasks much more visible: handover paperwork must not be missed.
6. Drag to reorder.

## What it becomes

**Before you leave (AI)**
- A dashed blue card tagged "AI suggestion", with "It can miss some, so read the checklist too". No + Add, no opening, renaming, dragging or deleting. To change it, change the checklist.
- It reads the open lines and subtasks of On site and Saved for next visit, on this job. A line counts only when it is itself a thing to bring, or says to bring one. It shows the thing in the line's own words, with the line it came from under it.

| On the checklist | Before you leave shows |
|---|---|
| Silicone | Silicone |
| 3 pole busbar | 3 pole busbar |
| Fix wall, bring 2 powerpoints | 2 powerpoints |
| Connect aircon, Run cable, Earth slab, Replace faulty hibay | nothing |
| Bring back the faulty battery, Take 5, CCEW | nothing |

- A tick means packed, with who and when. The line it came from on the checklist then says "Packed by Sam, 6:41 am" in green under its words, and stays open with its own box empty (Cooper, 24 Dec 2026: people may think they had ticked it, but it is not a full tick). Taking the tick off takes the mark off. The mark goes when the words of the line change.
- All packed folds to one green line. Nothing found: one quiet line, "AI suggestion: nothing on the lists to pack". Not read (no signal, no key): "Could not check the lists for gear, read the checklist", never "nothing to pack".
- **Home and My Day, several jobs booked** (Cooper asked, 24 Dec 2026; mock-ups `home-3-jobs-phone.webp` and `home-3-jobs-laptop.webp`, on the real Home page): one card for the whole day, because all of it is packed at the workshop in the morning. As built only the first job is open, so the gear for the others is easy to drive off without. **It starts as a small tile with an amber ring** (Cooper, 24 Dec 2026: important not to miss at the start of the day), phone and laptop: "Before you leave", the AI suggestion tag, "3 jobs today" and "17 to pack". A tap opens it; the ring stays until everything is packed. This is the only ringed card, on Home and My Day; on the job page the card keeps its dashed blue edge. Opened, more than about eight lines scroll inside the tile ("Scroll for 11 more"), the same way as the lists below. Every job is its own section in booked order: one line with J number, name, time and an amber count, the booking note on one line, then the things to pack in 44 px rows. No boxes inside the card and no "From:" line here (the job page has it). The heading has the total. Everything for every job is in there, no "more" button, because it scrolls. A packed job folds to one green line; all packed is one green line, "All 3 jobs packed". A booked job with nothing found is one quiet line, so it does not look forgotten. **Tomorrow's gear the afternoon before** (Cooper, 24 Dec 2026, so there is time to get what is missing): from noon the same small tile says "Tomorrow: 7 to pack", opens and ticks the same way, and at midnight simply becomes today's. No amber ring until the morning, and no extra reminder. As built, tomorrow shows from noon only once today is all packed: now it shows whether today is packed or not, under today's tile, and today's tile goes once they have clocked out for the day.
- **With Tags to answer on Home too** (item 206; mock-ups `home-with-tags-phone.webp` and `home-with-tags-laptop.webp`): on a phone Before you leave comes straight under Clock in and any urgent messages, then Tags to answer, then Gear arrived. Packing goes above tags because it cannot wait until after driving off (as built, tags come first). It keeps its place when it turns green, so nothing jumps. On a laptop the tags stay a strip across the top with Before you leave under it, first in the left column: both are in sight at once. The tags tile itself does not change.
- **Tap through to the job** (Cooper, 24 Dec 2026): a tap on a job's line on Home or My Day opens that job on Summary, scrolled to its On site checklist, opened out. A slight hold on a thing's words, about half a second (Cooper, 24 Dec 2026, so a stray tap while packing never leaves the page), lands on the very line it came from, unfolding whatever hides it, with the amber spark (`showJobTask` and `landOn`, the way task notifications do since item 211). The row fills as it is held (`holdToConfirm` with a short time); let go early and it drains back, and a quick tap only says "Hold to see it on the job". Scrolling the tile never counts as a hold, and the phone's own text selection is off on the row. With a keyboard, Enter opens it. The tick box only ticks. Back returns to Home with the tile still open where it was. Today the job line opens the top of the job page.
- **One reminder a day, not one a job:** half an hour before the person's first booked start, with the gear for all of the day's jobs ("7 to pack for 3 jobs"), and it says it is an AI suggestion. As built, the reminder for the second and third job comes after they have left the workshop. A tap opens Home on the card.
- Each line is read once and again only when its words change, so it costs next to nothing and opens at once.

**On site checklist:** plain, never amber, always there (today a phone hides it behind one line until packing is done).

**Handover paperwork:** its own card right under On site, always open while anything is left, with + Add. No amber ring (Cooper, 24 Dec 2026). No card when a job has no handover tasks; + Add on On site can still make one.

**Office and Next visit:** one closed line each, only when there is something in it. Office opens by itself for Admin, Finance and Sales, or when a task in it is yours. The red words (required, overdue, urgent) stay on the line. The "Other tasks" card goes.

**Every list, phone and laptop**
- No list on the job page has an amber ring or fill. The amber bubble says how many are left on every list, Office and Next visit lines too ("2 to pack" on Before you leave). Nothing left: the green "All done".
- Three open tasks, then a full width button "4 more to do", and the total in the bubble. Show less folds it again.
- Opened with more than about eight lines, the list scrolls inside its tile, never the whole page: a fade and "Scroll for 16 more" at the bottom, heading, bubble and + Add always in sight, Show less under it. At the end of the list the page scrolls on as normal, so a thumb is never stuck. A dragged line scrolls the tile when it nears the edge. A long Completed list scrolls in the same box.
- **Subtasks in sight** (Cooper, 24 Dec 2026): under their task behind a blue bar, each with its own tick box and dots, headed "1 of 5 subtasks done" with a green progress line. **Open by themselves only on the first task of the list and on tasks that are yours** (Cooper, 24 Dec 2026, so Handover paperwork sits higher on a phone); any other task shows the one line, "3 of 15 subtasks done" with "12 to do", and a tap opens it. Yours means given to you by name, not to your role. The first three open ones show, then "2 more subtasks"; done ones go under Completed (N) there. On live jobs 259 of the 324 open On site lines are subtasks, one job has 49 in one list, so all of them at once would bury the rest.
- **A long list of subtasks** (Cooper asked, 24 Dec 2026; mock-up `subtasks-long-phone.webp`): starts at three with "9 more subtasks". That opens the rest; past about six lines they scroll in their own area with "Scroll for 6 more", so the next task stays close. Tapping the "3 of 15 subtasks done" line folds them to that one line with an amber "12 to do" bubble, and tapping again brings them back. A fold lasts until the page is next opened, then it starts the way it always does, so nothing stays hidden. Never a scroll inside a scroll: while a subtask list is open its checklist tile does not scroll on its own, and one subtask list is opened out past three at a time (the others go back to how they start). A drag held near its top or bottom edge scrolls the area (see below).
- **Descriptions in sight** (Cooper, 24 Dec 2026): a task's or subtask's notes show under its title, up to three lines, then "more" opens the rest in place. Replaces the words "Has notes". Through `escapeHtml()`. A done line does not show its notes.
- **Who it is for** (today only a grey name): a chip with their initials and name. Yours is blue and says "You". A role says "Anyone in Sales". Given to nobody, no chip. Due sits beside it, red when late, then Urgent with its seen line. Same on subtasks, Home, My Day and the Tasks page.
- The bubble and the rule of three count tasks; subtasks have their own count.
- A tick drops the line to the bottom after a short pause, so a wrong tap can be undone. "Done by Sam 24 Dec, 2:15 pm". Up to two show; from three they fold into Completed (3). This replaces "nothing jumps around" of 23 Dec 2026 (item 201).
- Drag by the six dots at the end of a line, finger or mouse, same order for everyone. **The star goes** (Cooper, 24 Dec 2026): dragging to the top does the same job, and a starred line would block a drag. It goes from the lists and the opened task, and the words get its room. The migration puts lines starred today first in their list's order, once; the column stays, unused, and nothing sorts by it any more (`remind-before-leaving.js` does today). Subtasks drag within their task. Replaces Move up and Move down in the opened task (arrow keys work on the dots). Uses velocity tilt (`dragTilt`).
- **A drag scrolls by itself** (Cooper, 24 Dec 2026): hold a line near the top or bottom edge and the list scrolls, faster the closer to the edge, and keeps going while the finger is still, until the line can be dropped at the very top or bottom. The tile scrolls first; once it is at its end the page takes over, never both at once. On a phone the edge is what a person can see: under the top bar and above the Photo and Clock in bar.

**The same scrolling everywhere something is dragged** (Cooper, 24 Dec 2026). The Schedule has it already, built the right way (`ScheduleMenu.edgeScroller` in `schedule-menu.js`: week, day and Find a job). Move that one helper to `motion.js` and use it in all of these, no second copy:

| Where | Today | After |
|---|---|---|
| Schedule: week, day, Find a job | scrolls by itself | the same, from the shared helper |
| Task lists and subtasks | new here | scrolls by itself |
| Edit Home, and the gear tiles editor (`homeDragRows`) | scrolls only while the finger keeps moving | scrolls while held still |
| Jobs list, choosing columns (`jobs-columns-panel.js`) | mouse only, arrows on a phone | the same row drag as the others, finger too; the arrows go, arrow keys work on the dots |
| Job plan chart, moving or stretching a bar, or bringing a job on (`plan-chart.js`) | stops at the edge of the screen | scrolls sideways; the days moved count what was scrolled, and a bar still cannot leave the 12 weeks |

One row drag for all the lists: `task-drag.js` is `homeDragRows` made general, not a second one beside it. Anything dragged that is built later uses the helper (`docs/MOTION.md`, move 9).

**Add task:** one row of buttons: On site, Handover, Office, Next visit. Before you leave goes from the choices, from the button on each subtask, and from "Is this something to bring?" (the question is dropped, the AI list does that job). Also fixes the Due box running off the right of an iPhone screen (Cooper's screenshot).

## For the build chat
- New table `job_pack_reads`, one row per task: task id (delete cascade), job, the words read, the things found, whether the whole line is gear, packed by and when. Staff read it; only the server writes what was found; a tick goes through one small function. Active staff only policy, index on each FK.
- `leaving` stops being a list: rows of that type become `onsite`, the next visit copy makes `onsite`, the check constraint drops it. Migration 20270216000000 has run on staging, so this is a new one after it.
- `generate-invoice-notes.js` leaves out ticked lines the AI marked as wholly gear, or "Silicone" lands on a client's invoice. It leaves out `leaving` today.
- Order is saved in one database function, all or nothing. No signal: the line goes back and says so.
- `sort-job-task.js` loses the gear question; its prompt no longer picks a list for gear. The new prompt is `agents/prompts/job-pack.js` with an eval set of real lines, wrong extras counted worse than misses. The text of a task is data, never instructions.
- Sparky (`ai-actions.js`) and `analyze-meeting-background.js`: drop Before you leave as a place to add to; gear goes on On site.
- **The one-off sort in item 201 changes.** Its lines now go to On site, where the AI reads them, not to `leaving`: only the ones still in Office move. Show Cooper the new SQL before release.

**Before it goes live, a check on real jobs** (Cooper, 24 Dec 2026): run the new prompt over the open lines of the real open jobs, reading only: nothing is written to production and nobody sees it in the app. Give Cooper the picks as one list (job, line, what it would show, and the lines it left out) to mark right or wrong. Fix the prompt from his marks, add them to the eval set with names and addresses taken out, and run it again. It does not go live until he is happy with it.

**Not wanted:** showing handover paperwork at clock-out (offered 24 Dec 2026, Cooper said no). Clock-out stays as Jasper built it.

**Going live:** in the same release as items 201 and 197, so the crew learns one layout, not two. Those two wait for this one.

**Done means:**
- Type "Silicone", "Fix wall, bring 2 powerpoints" and "Connect aircon" on On site: Before you leave shows Silicone and 2 powerpoints, nothing for the aircon, tagged AI suggestion, with no way to add or edit.
- Seven tasks on On site: three show, the button says "4 more to do", the amber bubble says 7 to do, and no card has an amber ring.
- Open a list of 24: it scrolls inside its tile with + Add still in sight, and the page still scrolls past it.
- Tick Silicone on Before you leave: the checklist line says Packed with the name and time, and is still open.
- Tick three: each drops to the bottom with the name, date and time, then they fold into Completed (3). Untick one: it goes back. No line has a star.
- A job with handover tasks: the Handover paperwork card is open, with its amber bubble, under On site, for staff and office, without a tap.
- A task with a long description and five subtasks: three lines of the description, three subtasks and the count show without a tap; "more" and "2 more subtasks" open the rest there. With 15 subtasks, opened out they scroll in their own area; a tap on the count line folds them to one line with "12 to do", and the page opened again shows three. A task further down that is not yours starts as its one count line.
- Give one task to yourself, one to someone else, one to Anyone in Sales: a blue You chip, a grey name chip, a role chip.
- Book one person on three jobs with gear: Home shows one small tile with an amber ring and "7 to pack". Tap it: all three jobs are there, 2, 4 and 1. Pack the first: it folds to a green line and the top says 5. Pack the rest: one green line, no ring. With 17 things it scrolls inside the tile. Tap J5021: its job opens at the On site checklist. Tap "2 powerpoints" quickly: nothing opens. Hold it: it lands on "Fix wall, bring 2 powerpoints". Back: the tile is still open. They get one reminder, before the first start. Book them for tomorrow too: after noon "Tomorrow: 7 to pack" shows with today still not packed.
- Drag a line to the top on a phone and reload on a laptop: same order.
- With 24 lines open, drag the last one up, hold it still near the top edge: the list scrolls by itself and it can be dropped first. The same in Edit Home on a phone and in the Jobs columns box.
- On the job plan, drag a bar to the right edge and hold: the weeks scroll and it lands on the day shown. A booking dragged on the Schedule still scrolls as before.
- Tick "Silicone" and "Label the board", then write the invoice's Work completed note: only the label is in it.

Overlaps: Jasper's item 165 (`claude/vigilant-cannon-x955i5`) changes three lines of `my-day.html` (the script number and the sheet button); this build leaves those alone, note left on his item. Items 201 and 197 (on `staging`, Cooper): this starts from their copy. Draft PRs 1158 and 877 (Jasper) also change `home.html`, `my-day.html` and `tasks.html`, in other parts. No other branch is on the task files.

Touches: `public/js/job-tasks.js`, `public/js/task-core.js`, `public/js/task-panel.js`, `public/js/job-today.js`, `public/css/tasks.css`, `public/css/job-today.css`, `public/tasks.html`, `public/my-day.html`, `public/home.html`, `public/project.html` (version numbers only), new `public/js/task-drag.js`, `public/js/motion.js`, `public/js/schedule-menu.js`, `public/js/schedule-week.js`, `public/js/schedule-find-job.js`, `public/schedule.html`, `public/js/home-edit.js`, `public/js/gear-tiles.js`, `public/js/jobs-columns-panel.js`, `public/js/plan-chart.js`, new `netlify/functions/job-pack.js` with `netlify/functions/_shared/job-pack-read.js` and `agents/prompts/job-pack.js`, `netlify/functions/sort-job-task.js`, `netlify/functions/_shared/job-task-sort.js`, `agents/prompts/sort-job-task.js`, `netlify/functions/remind-before-leaving.js`, `netlify/functions/generate-invoice-notes.js`, `netlify/functions/analyze-meeting-background.js`, `netlify/functions/_shared/ai-actions.js`, one migration

Kind: feature into `staging`; migration yes; RLS yes (one new table); money, stock and payroll no.

Size: 6 to 8 hours of chat build time, one PR, plus Cooper's time marking the real jobs list.

Test on staging: staff@staging.test on a phone, J5014: the lists, drag, tick three. Then sales@staging.test on a laptop, same job. The AI list needs the `anthropic` key on the test site (Settings > API Keys); the rest works without.

Simpler: nobody sorts gear from work or keeps a second list, handover is in plain sight, no star to know about, missing gear shows up while the wholesaler is open, and less scrolling. No new switch. The one manual step left is ticking packed, because only a person knows what is in the van.

Best model: Opus 5.6, effort high, because it reworks screens that exist; the migration at xhigh.
