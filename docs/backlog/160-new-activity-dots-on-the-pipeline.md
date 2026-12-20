# 160. New activity dots on the job pipeline

**Status:** Planned 21 Dec 2026 from Cooper's Bugs & Updates idea "Activity indicators on the job pipeline" (record 66cf064a). Waiting on the yes.

**Stage:** waiting on you

**By:** Cooper

**The problem (Cooper, 20 Dec 2026):** a job sits on the pipeline with no sign anything happened; to see a client reply or a change you open every job.

**What exists:** the board is `dashboard.html` (`cardHtml`). `activity_log` already records stage edits, POs, invoices, tasks, documents, variations, timesheets, job client messages and portal writes. Client emails link to jobs through `email_job_links` and `emails.direction`. There is nothing per person that says when they last opened a job.

**Plan:**
1. **Remember when each person opens a job:** new table `job_views` (person, job, when; one row each, fast RLS, own rows only). The job page writes it on open, in one call.
2. **What counts as new** (one database function, `job_new_activity`, given the jobs on the board): since I last opened the job, anything in its activity log done by someone else, a client email in on a thread linked to the job, a feed post on the job by someone else, a payment on its invoice. It reads the tables as they are; no webhook or payment code changes.
3. **The dot on each card:** orange when a client replied (that usually needs action first), blue for anything else. Tap or hover: the newest three, "Client replied 2h ago", "Sam added a task 1d ago". Opening the job clears it, for me only.
4. **"New activity" filter** at the top of the board, with a count.
5. A job I have never opened shows no dot (otherwise every old job lights up on day one).

**Not counted:** schedule changes (not in the activity log today). The same function later feeds the "days sitting" timer ideas (Bugs & Updates, 1 and 9 Dec).

**Done means:**
- As Cooper, open a job, then as another login add a task to it: Cooper's pipeline card shows a blue dot; hover says who and when.
- A client email in on a linked thread makes the dot orange.
- Opening the job clears Cooper's dot but not the other person's.
- "New activity" shows only jobs with a dot.

Touches: `project.html` (one call on open), `dashboard.html`, new `js/pipeline-activity.js`, one migration (`job_views`, `job_new_activity`).

Overlaps: item 123 PR 3 / item 62 (Cooper's, waiting on yes) also changes `dashboard.html` (board moves write an activity line): build 123 PR 3 first or in the same chat. Item 161 also reads "client replied" (each reads `emails` on its own; nothing shared to build).

Kind: feature into `staging`; migration yes (new table with RLS, one function); no money, stock or payroll.

Size: medium to large, 2 to 3 hours, one PR.
