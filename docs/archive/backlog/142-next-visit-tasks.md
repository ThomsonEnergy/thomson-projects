# 142. Next visit tasks: things seen on site go onto the next job there

**Status:** Built and live 15 Dec 2026 (owner: "yes build it, straight to main"). Spec A13.

**Why (owner, 15 Dec 2026):** at Sam Canning's the Ruuvi tags need new batteries. Note it with a photo on today's job, and the next job at that address should get a task to quote or order for it, without anyone remembering.

**Built:**
- Job Tasks tab has a fourth group, "Next visit at this site", and a "Next visit" type in Add task. Photos go on the task as usual. These tasks never count as open on that job (summary line, Tasks page, Home, My Day) and are never "required before scheduling".
- Migration 20270113000000: `job_tasks.for_next_visit`, `job_tasks.source_task_id` (a plain id, not a second key to job_tasks), `site_address_key()`, trigger `projects_carry_next_visit_tasks` and trigger `job_tasks_tick_source`.
- When a job (anything with a job number) is made, or its address or saved site changes, the database copies every open next-visit task at the same saved site or the same address (case, commas, spaces and "Australia" ignored) onto it as a prejob task "From J7122: ...", with the original's notes. Works for every way a job is made.
- No second copy while one is still open on a live job; a copy left open on a job that is complete, archived or merged away lets it carry to the next one.
- Ticking the copy ticks the original (and its subtasks); unticking it opens the original again. The copy shows the original's photos.
- **Added the same day (owner: "also check if there is other jobs already at that address then add it to their visit"), migration 20270114000000:** a next-visit task also goes straight onto every open job already at the site (not archived, complete or merged). Every open and future job there gets one copy; ticking the original or any copy ticks them all, unticking opens them all.
- Clients list shows "N for next visit" on a client with open ones.

Touches: `project.html`, `clients.html`, `tasks.html`, `home.html`, `my-day.html`, `supabase/migrations/20270113000000_next_visit_tasks.sql`, `20270114000000_next_visit_open_jobs.sql`
