# A13. Job tasks

- Tasks page: Edit (reopens the Add task panel, with Delete), due dates as 19 Oct 2026 with Overdue in red and Due today in bold, sorted required first then soonest due (UX 14). Task buttons are full size with a busy state (UX 3, and My Day UX 8).
- Added at quote stage or later; assign to a person, a role or anyone. Tasks page; Home "Needs attention" count.
- **"Required before scheduling" is enforced** on every Schedule entry point and drives awaiting_action (A6).
- Take photo on any task (open the task): saved as a site photo captioned "#task <task>" (`project_photos.task_id`), thumbnails and count on the task. Ticked tasks show who ticked them and when.
- A task can only be ticked once all its subtasks are ticked (database trigger, migration 20261025000001); ticking a task no longer ticks its subtasks.
- Move a subtask to another task or out on its own, or put a task (with no subtasks) under another task: "Move to" in the open task.
