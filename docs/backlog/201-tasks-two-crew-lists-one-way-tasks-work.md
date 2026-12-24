# 201. Tasks: two crew lists and one way tasks work, on the job and the Tasks page

**Status:** Built, on `staging` (PR 1239), live with item 197. AI parts not run yet (no key on the test site).

**Stage:** on staging

**By:** Cooper

**As built, where it differs from the plan or fills a gap (24 Dec 2026):** how it works is in spec A13.
- A line ticked today stays where it is, crossed out, and folds into Completed (N) the next day (Cooper: nothing jumps around).
- Commas make several lines on Before you leave and in the subtask box. A task typed on On site is kept whole ("Label board, isolator and meter" is one task).
- A subtask chooses between Before you leave and its own task's list, not Other.
- Gear copied to a next visit job always starts unpacked, even if it was packed last time.
- Urgent goes off when a task is given to yourself or to anyone, because it is only ever for someone else.
- Say it, the label photo and "Is this something to bring?" were tested with made-up answers only.
- The Quote type is offered on quotes only (it was on every job).
- The Tasks page's Add task and panel can also change the job, as the old Edit could.

**Item 217 reworked these lists (24 Dec 2026).** Never release this one without it. The one-off sort below was rewritten for it: these lines now go to On site checklist, where the AI finds the gear.

**Going live:** migration 20270216000000 (no table is rewritten, safe to run twice), 20270221000000 and 20270227000000 (item 217), then the one-off sort below. Items 201, 197 and 217 go live in the same release.

**Sort the open tasks once, at the release: Cooper said yes to these lines on 24 Dec 2026.** **The list they go to changed with item 217 (On site, not Before you leave): show Cooper once more before running it.** The release chat runs the SQL under the list on production, straight after migration 20270227000000. It changes the list only, never the words, person or date, and skips any ticked by then. A gear line added since is not on this list: show Cooper first. These 31 move to **On site checklist**, where Before you leave picks the gear out of them:
- J7041 "Prep for job... Bring mc4's and dc cable"; J7087 "contact Tom when going to the job"; J7098 "logger 1000s", "omadas"
- J7099 "Grab gear on job shelf", "Bring SMA crimper...", "You may need a little bracket or saddle..."; J7101 "pack sigenergy inverter"
- J7103 "Air con exhaust fan, main switch for switch board"; J7111 "Bring wall bracket"; J7112 "Bring c54 archer modem"
- J7127 "Bring 2 powerpoints", "Bring multimeter and IR tester", "Bring back a new high bay"; J7144 "grab voltex 1 gang WP light switch on job shelf"
- J7058, under "Jobs to finish": fan inlet, tile bit, steel plate, led strips, single gang black x3, GPO usb black x3, 4 gang black, right angle bit
- To **On site**: the one open "From J..." copy made before this (J7132, from J7084), saved under Office.
- From ServiceM8 checklists, already on On site, so nothing changes: J7002 (32mm conduit, mains cable, 1.5 twin, 2.5mm 3 phase), J7047 (Bring more DC), J7049 (3 phase 50 amp breaker, fresh roll underground data), J7058 "Bring a 92mm hole saw"

Changing a task's list makes the database look at the job's stage again, which would move J7041 and J7047 from Awaiting Our Action to Ready to Book. So that one trigger is off while it runs (tried on staging 24 Dec 2026: the stage stays, nobody is notified). All or nothing, and safe to run twice:

```sql
do $$ begin
  alter table public.job_tasks disable trigger job_tasks_sync_stage;
  update public.job_tasks set task_type = 'onsite' where not completed and task_type = 'prejob' and id in (
    'ad6f8509-36e0-4516-bafb-88bc2ca8b76a', '364124f4-d734-4c6c-8223-527150778a52', 'de37d653-0741-4eaa-87c0-e6bf802a4347',
    '4c5d11fb-c885-4197-b2d9-0432fda2ba6e', '2b9cbdca-7044-4cd9-97fd-760b1ba16640', 'd71bf8d4-400f-41ff-bb84-2872569ab8ba',
    'fe42b0fb-13e2-4c56-a72c-68e7dec54f36', 'bfc10cee-246a-4b78-b49a-f7668bef8ef1', '08e45f82-fe2f-4cc5-a0ec-0e5ad1aa98b4',
    '20221634-8dff-46aa-b008-794d307fcb54', '3aaff30f-ae16-4963-8617-746d055e9d78', 'a27455c8-8c54-4913-8522-11f5bc42fc6a',
    '7270415d-6ad8-4697-99e3-01e423353b26', '2357b8b0-4b3b-43ef-8e38-57ae6e28c271', 'f23e1b70-56c5-4b61-ac09-78f3ca4e4ef2',
    '2b9bceec-2de2-4f52-8821-a188e2bd2826', '2ef89452-4bd4-434f-b2b1-d605f693a5d7', 'e46ce95f-acb8-4f88-9f97-235e1eff03ed',
    'f013766c-85eb-40a8-ae59-aad2fd39c38d', '924e26ab-dd20-4dde-84e5-1a8022fa21a7', 'f45340e0-6bcb-4f3c-a587-54a370b420d8',
    'fdb8609a-9e39-4df8-98c1-cf6f9dd1982f', 'fe580f8f-e7ab-43c1-9a02-a0653fcc9eb0', '53d3eebc-9bc6-4e4d-8f98-e74fe89eaf45',
    'cbcf1797-5454-4794-badd-1ef7ea61324a', '4386a132-6df6-4e9c-aea4-029f4cac7de0', 'a49f3d3e-3088-48be-9922-c617a0c23ad3',
    'e6212821-f050-4477-80f9-c8290c578124', '9a86b8d0-b331-45a4-8755-2b6553091256', '8d6ca15b-25b3-4a39-add4-b6f2a8bb8f87',
    'a55a6aaf-09b3-4b61-bb94-6d7d27bf0b24');
  update public.job_tasks set task_type = 'onsite' where not completed and task_type = 'prejob' and id = '4774d9ee-ab33-4fc4-873e-a6f95342c583';
  alter table public.job_tasks enable trigger job_tasks_sync_stage;
end $$;
```

**Check this plan before building (Cooper, 23 Dec 2026).** It was planned on Opus 5.6 at medium effort and is to be built at high or above, so read it as a careful draft, not as settled fact. Before writing any code: read the pages, functions and tables it names on `staging`, and check that the files are right, nothing on the live page is missing, the figures and sums still hold, and the Done means can really be clicked. Look hardest at: every task feature on the live page today, what reads the task type (invoice words, job stages, reports), and the next visit copy. Fix small slips in this file and carry on. If something changes what people see, a price, stock or hours, tell Cooper in plain words and wait for his answer. What he decided stands.

**Summary:** Before you leave and On site checklist on every job, one Add task screen, one task panel, and the Tasks page one line per task

The part items 197 and 202 lean on, so it is built first: it moves the task code out of `project.html` into `job-tasks.js`. The build order is in item 197. Mock-ups: `docs/mockups/197/` (`final-1`, `final-2`, `final-4`). The job page around the lists stays as it is until item 197: here the two lists and Other tasks take the place of today's Tasks card.

**Rules (Cooper, 23 Dec 2026):** keep all the original functionality; "+ Add" at the top of a list; nothing here changes how hours, prices, rates or stock are worked out.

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

**The Tasks page:** each task takes three buttons today. After: one line per task with a tick box; a tap opens the same panel as on the job; empty groups are one line. Assigned to you, Urgent given by you, your role, up for grabs, Pick up, Edit and Done all stay.

Mock-ups, on the real test site page: `docs/mockups/201/tasks-phone.webp` and `tasks-laptop.webp`. Read from `tasks.html` on 23 Dec 2026:

| Now | After |
|---|---|
| Done | The tick box |
| Edit | Tap the row: the same panel as on the job, with Delete under More |
| Pick up | The same button, on Unassigned only, as now |
| A tap on the words opens the job | The J number opens the job |
| Overdue, due today, due date, Office / General, meeting link, Reminder due, repeats, Required before scheduling, Urgent and who has seen it | All kept on the row |
| "Nothing assigned to you right now" boxes | One line, "None" |
| Add task: job search, words, type, a person or a role, due, repeats, required | All in the one Add task screen; the job box is only there when it is opened from the Tasks page |
| (new) | A count on each group; "2 subtasks open", and ticking follows the same rule as on the job |

**Pick from a list** in the task and subtask boxes arrives with item 202, which makes the tiles. Until then the boxes take typing, Say it and a label photo.

**What the new `leaving` value must be added to, or it goes wrong:**
- The invoice's "Work completed" note (`generate-invoice-notes.js`) reads every ticked task: leave `leaving` out, or "Long ladder" can land on a client's invoice.
- **My Day and Sparky are done in item 197, not here (23 Dec 2026):** Jasper is in `my-day.html` (item 165) and item 200 is in `ai-actions.js`, so leaving both to the next build lets this one run beside build 1. Until then a gear line shows on My Day under Prejob / office, and Sparky adds tasks to the old lists. Items 201 and 197 go live in the same release.
- `my-day.html` puts anything that is not onsite or handover under Prejob / office: give it its own Before leaving section. `tasks.html` (Type list, Edit) and `ai-actions.js` (Sparky's task types) only know the four old values: add it, so an edit never changes the list by accident.
- A subtask keeps its parent. Gear under a task is a subtask with the `leaving` value; the steps of the work have the parent's value, and the add and move code that copies the parent's type must leave gear alone. Tasks required before booking, and ServiceM8 checklist lines under a parent, stay where they are. "From J..." tasks carried from an earlier visit are saved as onsite, their gear as `leaving` (they are saved as prejob today, which would put them in Office).
- Sorting only sets the list: it never changes the words, person, date, order or required tick, and sends no notification.

**When this is merged into `staging`:** mark item 197 `ready to build` (once item 165 is on `staging` too).

**Done means:**
- Say "Fix the gutter bracket, need the long ladder and 2 brackets": the task and both pieces are filled in; Add task puts the task on On site and the gear in Before you leave under its name. Tick the gear: the task has not moved and is still open. Tick it on site: done.
- Mark it For next visit on a finished job: a new job at that address has the gear in Before you leave and the task in On site. Ticking the gear there changes nothing on the first job; ticking the task finishes it on both.
- On a job with a task of every kind (subtasks, photo, star, urgent, late, repeating, required, handover, next visit), every line of "Nothing lost" works on a phone and a laptop, before and after screenshots side by side.
- Tick "Long ladder" in Before you leave and "Label the board" on site, then write the invoice's Work completed note: only the label is in it.
- With 20 tasks on a list, "+ Add" is still at the top beside its heading, phone and laptop.
- Add task from Before you leave, "shed key, silicone": two lines there, no heading. Add task from On site, "Fix the gutter bracket", subtasks "long ladder" and "2 gutter brackets": the task is on On site and both are under its name in Before you leave. Stock has not changed. Add task on the Tasks page is the same screen.
- Open the ladder and open the gutter bracket: the same panel, the same boxes in the same order.
- Type "3 pole busbar" as a task with no gear: it asks if it is something to bring; Yes puts it in Before you leave.
- The Tasks page before and after, as staff and as sales: every task and button that was there still is.

Overlaps: items 199 and 200 (`supabase-client.js`, another part: can be built at the same time). `my-day.html` and `ai-actions.js` are left to item 197. Items 197 and 202 come after this one. Draft PRs 936, 935 and 607 change `project.html`.

Touches: `public/project.html` (the task code moves out), new `public/js/job-tasks.js`, `public/js/task-core.js`, `public/js/task-panel.js`, `public/js/say-it.js` and `public/css/tasks.css`, `public/tasks.html`, `public/js/supabase-client.js`, `public/js/urgent.js`, `public/js/job-tiles.js`, `public/css/job-tiles.css`, `public/js/job-quick-bar.js`, `netlify/functions/_shared/job-task-sort.js`, `netlify/functions/generate-invoice-notes.js` (leaves the gear list out of the words), new `netlify/functions/sort-job-task.js` with `agents/prompts/sort-job-task.js` and an eval set, one migration (`job_tasks_task_type_check` takes `leaving`, `offer_next_visit_task` copies the gear)

Kind: feature into `staging`; migration yes; money, stock and payroll no; no new table.

Size: 5 to 6 hours of chat build time, one PR.

Test on staging: staff@staging.test on a phone: a job, + Add on On site with two pieces of gear, tick the gear, then the task. Then Tasks in the menu: the same task opens the same panel. Say it and the "is this something to bring?" question need the AI keys on the test site; typing works without.

Simpler: nobody works out which list or which kind of task to use, and gear is in one place in the morning. Adds no switch.

Best model: Opus 5.6, effort high, because it mostly moves what exists; the migration at xhigh. Cooper's builds stop at `xhigh` (Extra), never `max` (23 Dec 2026), agents included.
