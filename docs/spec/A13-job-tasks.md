# A13. Job tasks

Rebuilt by backlog items 201 (23 Dec 2026) and 217 (24 Dec 2026, migration 20270227000000).

## The lists on a job (`js/job-tasks.js`, rows `js/task-core.js`, look `css/tasks.css`)
- **Before you leave is an AI suggestion nobody edits.** The AI reads the open lines of On site checklist and Saved for next visit and shows only the things a line names or says to bring ("Silicone", "Fix wall, bring 2 powerpoints" gives "2 powerpoints"). A line that only names a part counts ("Smoke detectors"); "bring back" means bring it next trip unless it is coming off site, a place to work does not count ("House switchboard"), and work never becomes a list of tools. A tick there means packed, with who and when; the line it came from says "Packed by Sam, 6:41 am" and stays open. A line it could not read is said ("Could not check the lists for gear, read the checklist"), never called empty or packed. Jobs only, not quotes.
- **On site checklist** is always there. **Handover paperwork** is its own open card when it has tasks. **Office** and **Saved for next visit** are one closed line each when there is something in them, with what is required, overdue or urgent in red. Office opens by itself for Admin, Finance and Sales, either one when a task in it is yours. "+ Add" sits beside each heading.
- **Three open lines, then "4 more to do".** Opened out, more than about eight lines scroll inside the card ("Scroll for 16 more"). An amber "7 to do" counts them all, green "All done". No amber ring on a job, no star.
- **A tick** drops the line to the bottom after a moment with who, date and time. Up to two show; from three they fold into Completed (3). Unticked, it goes back.
- **Dragging by the six dots** sets the order for everyone, all or nothing (`job_tasks_order`). The list and then the page scroll by themselves at an edge (`js/task-drag.js`, `edgeScroller` in `js/motion.js`). Arrow keys do the same.
- **Subtasks** sit under their task behind a blue bar with "1 of 5 subtasks done". They start open on the first task and on yours, and are one line under the others. Three show, then "9 more subtasks"; past six they scroll in their own area, one list at a time, and the card itself does not scroll while one is.
- **A row shows** the first three lines of its notes with "more", whose it is (blue You, a grey name, or "Anyone in Sales"), and when it is due. My Day and the Tasks page show the same.
- A list only reminds: it never takes stock or costs the job.

## What the AI found (`job_pack_reads`)
One row a line: the words it read, the things in them, whether the line is only gear, and who packed it. `job-pack.js` (any active login, 12 jobs at most) reads only lines that are new or whose words changed (`_shared/job-pack-read.js`, prompt `agents/prompts/job-pack.js`); a thing with a word that is not on its line is dropped. Only the server writes what was found (`job_pack_save`); a tick is `job_pack_tick`. Changed words clear the packed mark. Home, My Day and the morning reminder use the same rows (A53).

## Add task and an opened task (`js/task-panel.js`)
- **Add task,** the same on a job and the Tasks page: On site, Handover, Office or Next visit, then the task, subtasks, for (a person, a role or anyone), due, on their Schedule, and under More notes, urgent, repeats, required. Enter adds and stays for the next one. Commas make several subtasks. With no job it is an office task.
- **An opened task:** the same boxes with photo, move under or out of a task, the job (Tasks page) and hold to delete. Each box saves by itself. Its subtasks follow it to another list. With no signal the panel stays open with the words still in it and says so.
- **Say it and a label photo** (`js/say-it.js`, `sort-job-task.js`, prompt `agents/prompts/sort-job-task.js`): what is said is split into the task and its subtasks, or a line each for a list of things. With no key or signal typing works as normal.

## Rules
- **Tasks page:** one line per task with a tick box, in Assigned to you, Urgent given by you, your role, and Unassigned (with Pick up). The J number opens the job, the words open the panel. Overdue in red, Due today in bold, required first then soonest due. Home "Needs attention" count.
- **"Required before scheduling" is enforced** on every Schedule entry point and drives awaiting_action (A6). Admin, Finance and Sales can tick it on an open task (item 159): the database re-checks the stage and the header badge follows.
- Take photo on any task: saved as a site photo captioned "#task <task>" (`project_photos.task_id`).
- A task can only be ticked once all its subtasks are ticked (database trigger, migration 20261025000001): the row says how many are open, with them there to tick. Opening a subtask again opens its task.
- **Next visit (backlog 142, migrations 20270113000000 and 20270114000000):** a task on Next visit is for the next job at that address, not this one, so it never counts as open here. It is copied straight away onto every open job at the same saved site or address, and onto any job made there later, on On site as "From last visit, J<number>", with its subtasks, notes and photos (`offer_next_visit_subtasks`, marked `source_is_subtask`). Subtasks are ticked per job; ticking the task anywhere ticks every copy and the original. Clients list shows "N for next visit".
- **The invoice's Work completed words** leave out lines that are only gear (`generate-invoice-notes.js`).
- **Links:** `project.html?id=..&task=<id>` lands on that line, unfolding whatever hides it; `&list=onsite` opens that list out.
- **Lasting check:** `scripts/steps/keep/job-lists.js`, `job-tasks.js` and `before-you-leave.js`.
