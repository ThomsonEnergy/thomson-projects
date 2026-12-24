# 217. Task lists on a job: fewer, shorter, and Before you leave written by the AI

**Status:** Planned 24 Dec 2026 (Cooper), redrawn the same day with his changes, waiting on his yes. Reworks items 201 and 197, which are on `staging` and not live yet.

**Stage:** waiting on you

**By:** Cooper

**Summary:** Before you leave becomes an AI suggestion nobody edits, three lines a list, Handover paperwork on its own card, drag to reorder

From Cooper's try of the test site on his phone, 24 Dec 2026. Mock-up: `docs/mockups/217/tasks-phone.webp`.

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
- Same list on Home, My Day and in the reminder half an hour before a booked start, which also says it is an AI suggestion.
- Each line is read once and again only when its words change, so it costs next to nothing and opens at once.

**On site checklist:** plain, never amber, always there (today a phone hides it behind one line until packing is done).

**Handover paperwork:** its own card right under On site, always open while anything is left, with + Add. No amber ring (Cooper, 24 Dec 2026). No card when a job has no handover tasks; + Add on On site can still make one.

**Office and Next visit:** one closed line each, only when there is something in it. Office opens by itself for Admin, Finance and Sales, or when a task in it is yours. The red words (required, overdue, urgent) stay on the line. The "Other tasks" card goes.

**Every list, phone and laptop**
- No card has an amber ring or fill. The amber bubble says how many are left on every list, Office and Next visit lines too ("2 to pack" on Before you leave). Nothing left: the green "All done".
- Three open tasks, then a full width button "4 more to do", and the total in the bubble. Show less folds it again.
- Opened with more than about eight lines, the list scrolls inside its tile, never the whole page: a fade and "Scroll for 16 more" at the bottom, heading, bubble and + Add always in sight, Show less under it. At the end of the list the page scrolls on as normal, so a thumb is never stuck. A dragged line scrolls the tile when it nears the edge. A long Completed list scrolls in the same box.
- Subtasks fold under their task ("0 of 4 subtasks done", tap to open). Needed for the rule of three: on live jobs 259 of the 324 open On site lines are subtasks, one job has 49 in one list.
- A tick drops the line to the bottom after a short pause, so a wrong tap can be undone. "Done by Sam 24 Dec, 2:15 pm". Up to two show; from three they fold into Completed (3). This replaces "nothing jumps around" of 23 Dec 2026 (item 201).
- Drag by the six dots at the end of a line, finger or mouse, same order for everyone. Starred lines stay on top. Subtasks drag within their task. Replaces Move up and Move down in the opened task (arrow keys work on the dots). Uses velocity tilt (`dragTilt`).

**Add task:** one row of buttons: On site, Handover, Office, Next visit. Before you leave goes from the choices, from the button on each subtask, and from "Is this something to bring?" (the question is dropped, the AI list does that job). Also fixes the Due box running off the right of an iPhone screen (Cooper's screenshot).

## For the build chat
- New table `job_pack_reads`, one row per task: task id (delete cascade), job, the words read, the things found, whether the whole line is gear, packed by and when. Staff read it; only the server writes what was found; a tick goes through one small function. Active staff only policy, index on each FK.
- `leaving` stops being a list: rows of that type become `onsite`, the next visit copy makes `onsite`, the check constraint drops it. Migration 20270216000000 has run on staging, so this is a new one after it.
- `generate-invoice-notes.js` leaves out ticked lines the AI marked as wholly gear, or "Silicone" lands on a client's invoice. It leaves out `leaving` today.
- Order is saved in one database function, all or nothing. No signal: the line goes back and says so.
- `sort-job-task.js` loses the gear question; its prompt no longer picks a list for gear. The new prompt is `agents/prompts/job-pack.js` with an eval set of real lines, wrong extras counted worse than misses. The text of a task is data, never instructions.
- Sparky (`ai-actions.js`) and `analyze-meeting-background.js`: drop Before you leave as a place to add to; gear goes on On site.
- **The one-off sort in item 201 changes.** Its lines now go to On site, where the AI reads them, not to `leaving`: only the ones still in Office move. Show Cooper the new SQL before release.

**Going live:** in the same release as items 201 and 197, so the crew learns one layout, not two. Those two wait for this one once it has its yes.

**Done means:**
- Type "Silicone", "Fix wall, bring 2 powerpoints" and "Connect aircon" on On site: Before you leave shows Silicone and 2 powerpoints, nothing for the aircon, tagged AI suggestion, with no way to add or edit.
- Seven tasks on On site: three show, the button says "4 more to do", the amber bubble says 7 to do, and no card has an amber ring.
- Open a list of 24: it scrolls inside its tile with + Add still in sight, and the page still scrolls past it.
- Tick Silicone on Before you leave: the checklist line says Packed with the name and time, and is still open.
- Tick three: each drops to the bottom with the name, date and time, then they fold into Completed (3). Untick one: it goes back.
- A job with handover tasks: the Handover paperwork card is open, with its amber bubble, under On site, for staff and office, without a tap.
- Drag a line to the top on a phone and reload on a laptop: same order.
- Tick "Silicone" and "Label the board", then write the invoice's Work completed note: only the label is in it.

Overlaps: items 201 and 197 (on `staging`, Cooper): this starts from their copy. Draft PRs 1158 and 877 (Jasper) also change `home.html`, `my-day.html` and `tasks.html`, in other parts. No other branch is on the task files.

Touches: `public/js/job-tasks.js`, `public/js/task-core.js`, `public/js/task-panel.js`, `public/js/job-today.js`, `public/css/tasks.css`, `public/css/job-today.css`, `public/tasks.html`, `public/my-day.html`, `public/home.html`, `public/project.html` (version numbers only), new `public/js/task-drag.js`, new `netlify/functions/job-pack.js` with `netlify/functions/_shared/job-pack-read.js` and `agents/prompts/job-pack.js`, `netlify/functions/sort-job-task.js`, `netlify/functions/_shared/job-task-sort.js`, `agents/prompts/sort-job-task.js`, `netlify/functions/remind-before-leaving.js`, `netlify/functions/generate-invoice-notes.js`, `netlify/functions/analyze-meeting-background.js`, `netlify/functions/_shared/ai-actions.js`, one migration

Kind: feature into `staging`; migration yes; RLS yes (one new table); money, stock and payroll no.

Size: 4 to 6 hours of chat build time, one PR.

Test on staging: staff@staging.test on a phone, J5014: the lists, drag, tick three. Then sales@staging.test on a laptop, same job. The AI list needs the `anthropic` key on the test site (Settings > API Keys); the rest works without.

Simpler: nobody sorts gear from work or keeps a second list, handover is in plain sight, and less scrolling. No new switch. The one manual step left is ticking packed, because only a person knows what is in the van.

Best model: Opus 5.6, effort high, because it reworks screens that exist; the migration at xhigh.
