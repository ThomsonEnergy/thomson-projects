# 47. Merge a client's jobs into one job with separate cost centres (planned, yes and LIVE 4 Nov 2026, see PROJECT_SPEC.md A13e)

**Summary:** Merge a client's jobs into one job, each old job a cost centre, old J numbers still work

**Status when moved to the archive:** LIVE 4 Nov 2026 (spec A13e), migration 20261128080000

**High lead time:** N · **Depends on:** None

Owner's ask (4 Nov 2026): when a client has more than one job, merge them into one job, each old job becoming its own cost centre (stage) on the one job.

- **Where:** the job page Summary, **Merge another job into this one** (Admin only). It lists the client's other jobs with a J number that are not complete or archived; tick one or more. A confirm screen says what will move from each: its stages, shifts, POs, bills, invoices and claims, variations, tasks, documents and photos, bookings, notes, materials used, STCs, assets, inspections and emails (counts), and that the old J number keeps working.
- **One server step** `project_merge(p_into uuid, p_from uuid[])` (Admin, all or nothing): every table with a job id (about 25, listed in the migration) is re-pointed to the one job; each old job's cost centres come across as they are (their line items, claims, invoice lines, shifts and PO lines follow because they point at the cost centre, so nothing is re-costed and no invoice changes), renamed "J7010: <stage name>" so you can see where they came from; the old job's row stays as a pointer (`projects.merged_into_project_id`, pipeline stage archived, status merged) so its J number, its ServiceM8 id and any link already sent or printed still land on the merged job (the job page and global search follow the pointer and say "J7010 was merged into J7006 on 4 Nov 2026"). Every move is written to the activity log of both jobs and to a `project_merges` row (what moved, with the ids) so a merge can be unwound by hand if ever needed; no Undo button in this first build.
- **Checks on the server:** same client on every job; none of them a quote (Q number only), already merged, or the same job; nobody clocked in on a job being merged; the merged job's claimed amounts, time totals and PO totals are the sum of the parts afterwards (recomputed by the existing triggers).
- **Not merged:** the client's quotes (approve a quote onto the merged job instead: a later step if wanted) and jobs that are complete or archived (they can be merged by reopening first).

Done means:
1. admin@staging.test, a client with two jobs J1 and J2 (each with a stage, a shift, a PO and an invoice): open J1, Summary, Merge another job into this one, tick J2, the confirm screen lists J2's counts, Merge.
2. J1 now shows J2's stage as "J2: <name>" with its line items, the shift under Time, the PO under POs and the invoice under Invoices, totals adding up; the activity log says what moved.
3. Opening J2's old link lands on J1 with the "was merged into" note; global search for J2 finds J1.
4. staff@staging.test on My Day: clock in on J1 and the stage list offers both stages; J2 is gone from the job list.

Touches: `public/project.html` (one button, loads the new script), `public/js/job-merge.js` (new: the picker, counts and confirm), `public/js/supabase-client.js` (job lookup follows the pointer), `public/js/global-search.js`, `public/projects.html` (merged rows hidden or badged), one migration (`projects.merged_into_project_id`, `project_merges`, `project_merge` function, the pointer on the lookups). Overlaps: none today; build after item 46 if both are yes (both touch `project.html`, one chat, one after the other). Kind: feature (into `staging`); migration yes; money yes (invoices, claims and POs change job), stock no (counts untouched), RLS yes (`project_merges` admin read), payroll no: backup before the production migration. Size: medium to large (most of a day, the long part is the table list and the tests). Test on staging: admin@staging.test and staff@staging.test, the four clicks above; the two seed jobs on staging will do. Best model: Fable 5.1, effort xhigh, because it moves invoices, claims and time across jobs in one step with a migration.
