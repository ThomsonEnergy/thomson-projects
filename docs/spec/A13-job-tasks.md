# A13. Job tasks

- Tasks page: Edit (reopens the Add task panel, with Delete), due dates as 19 Oct 2026 with Overdue in red and Due today in bold, sorted required first then soonest due (UX 14). Task buttons are full size with a busy state (UX 3, and My Day UX 8).
- Added at quote stage or later; assign to a person, a role or anyone. Tasks page; Home "Needs attention" count.
- **"Required before scheduling" is enforced** on every Schedule entry point and drives awaiting_action (A6).
- **Required on the job card (item 159, 21 Dec 2026):** open a task on the job card: Admin, Finance and Sales get the tick "Required before this job can be scheduled" (the Tasks page's words). Unticking it frees the booking: the database re-checks the stage and the header badge follows. Task titles (job card, its Add task panel, the Tasks page) are one-line boxes that wrap to show every word (`js/grow-box.js`); Enter saves on the job card.
- Take photo on any task (open the task): saved as a site photo captioned "#task <task>" (`project_photos.task_id`), thumbnails and count on the task. Ticked tasks show who ticked them and when.
- A task can only be ticked once all its subtasks are ticked (database trigger, migration 20261025000001); ticking a task no longer ticks its subtasks.
- Move a subtask to another task or out on its own, or put a task (with no subtasks) under another task: "Move to" in the open task.
- **Next visit (backlog 142, migration 20270113000000):** a task in the "Next visit at this site" group (or type Next visit in Add task) is for the next job at that address, not this one, so it never counts as open here. It is copied straight away onto every open job already at the same saved site or address, and onto any job made there later (migration 20270114000000), as "From J<number>: ..." with the original's notes and photos. Ticking it anywhere ticks every copy and the original. Clients list shows "N for next visit".
