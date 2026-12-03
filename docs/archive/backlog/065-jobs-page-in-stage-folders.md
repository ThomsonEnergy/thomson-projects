# 65. Jobs page in stage folders (owner's yes 9 Nov 2026, "build straight to main", LIVE the same day, spec A6)

**Summary:** Jobs page in stage folders: a tab per pipeline stage above the jobs table, counts on each, All and Archived, like the Quotes page tabs

**Status when moved to the archive:** LIVE 9 Nov 2026 (spec A6), PR into `main`

**High lead time:** N · **Depends on:** None

Owner, 9 Nov 2026: "On the job page have sub folders like quote do with the stage the job is in." The Quotes page sorts quotes into tabs (Active, Sent to Client, Approved, Declined, Archived) with a count on each. The Jobs page (`projects.html`) is one flat table of every job except archived, with a search box. On 9 Nov 2026 live has 69 jobs: 37 at Ready to Book, 12 at Job Not Complete, 8 at Client Handover, 5 at Awaiting Our Action, 2 at Awaiting Payment, 2 archived, and one each at Lead, Quote Sent, Awaiting Client Action, Job Booked and Ready to Invoice.

1. **A row of folder tabs** above the jobs table, the same tabs as the Quotes page (`settings-tabs`): **All** first and open by default, then one tab per pipeline stage in board order (`PIPELINE_STAGES`, the labels the board uses), then **Archived** last. Every tab shows its count. A stage with no jobs is left out so the row stays short; on a phone the row scrolls sideways as on Quotes.
2. **The table, the search box and the four money cards follow the open folder:** click Ready to Book and the table shows those 37 jobs and the cards total them; type in the search and it narrows within the folder. Dev Mode select-all and delete work on the rows shown, as today.
3. **Archived jobs come back into view** in their own folder (they are hidden from the page entirely today; the board's "(Archived ->)" link is the only way to see them). They stay out of All and out of the money cards unless the Archived folder is open. The query drops its `neq archived` filter and the grouping happens in the browser; no second query.
4. **The folder you were on is remembered** on the device (`localStorage`, `te-jobs-folder`), so an accounts person who lives in Awaiting Payment lands there next time. A remembered stage that has no jobs any more falls back to All.
5. The row of counts refreshes with the list after a delete, and the stage label on each tab comes from `pipelineStageLabel()` so a renamed stage renames the folder.

**Done means** (staging, admin@staging.test, Jobs page): (1) a row of tabs sits above the table: All (n), then the stages that have jobs in board order, then Archived; (2) click Ready to Book: only those jobs show and the four cards total them; (3) type a client name in the search: the list narrows within that folder; (4) click Archived: the archived jobs show, and they are not in All; (5) reload the page: it opens on the folder you left; (6) Dev Mode on, tick two jobs in a folder, Delete selected: the counts on the tabs drop.

Touches: `public/projects.html` only (the tab row, the filter, the remembered folder; no new inline code elsewhere), `docs/PROJECT_SPEC.md` (the Jobs page paragraph). Overlaps: PR 319 (job PO share) bumps the `supabase-client.js?v=` line in `projects.html`, one line, merges clean; no other unmerged branch on `staging` and nothing waiting on yes touches `projects.html` (item 47, job merge, hides merged rows there, not yet yes). Kind: feature (into `staging`, a weekday); migration no; money no (display only), stock no, RLS no, payroll no. Size: small (under an hour). Test on staging: admin@staging.test, Jobs page, the six clicks above; no keys needed. Best model: Sonnet 5.5, effort medium, because it is a one-file front-end change copying a pattern the Quotes page already has.
