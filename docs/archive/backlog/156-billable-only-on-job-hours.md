# 156. Billable tick only on job hours

**Status:** Built and live 21 Dec 2026 (bug fix, migration 20270122000000, run on production the same day). Detail in spec A01.

**Stage:** built

**By:** Jasper

**The bug:** `time_entries.billable` (added 27 Nov 2026 for item 41, migration `20261127145316_invoice_billable_rows.sql`) defaults to true on every entry. So admin, maintenance, TAFE and quoting time (no job, never invoiced) all read as billable: on 17 Dec 2026 every one of the 1,146 entries on production was billable, about 350 of them not job time. Nothing reads the flag for non-job time today (`_shared/job-actuals.js` only loads a job's own entries), so no invoice or overhead figure is wrong, but any report or KPI that counts billable hours (item 154, crew scorecard) would count shed time.

**The rule (owner, 17 Dec 2026):** billable means job hours only. An entry with no job, or a `time_category` other than `job`, is never billable. Job time stays billable unless someone unticks it on the invoice (item 41 keeps working).

**Plan:**
- One migration: a `before insert or update` trigger on `time_entries` (`set search_path = public`) that sets `billable = false` when `project_id is null` or `time_category <> 'job'`, and sets it back to true when an entry is moved from non-job time onto a job. Nobody has to remember anything: whatever screen or import writes the entry, the flag follows the category.
- The same migration fixes the old rows: `update time_entries set billable = false where (project_id is null or time_category <> 'job') and billable`. Safe to run twice.
- No page changes. The invoice Bill tick only shows a job's own entries, so it is unchanged.

**Touches:** `supabase/migrations/20270122000000_billable_job_hours_only.sql`. Read only: `netlify/functions/_shared/job-actuals.js`, `netlify/functions/create-invoice.js`, `netlify/functions/update-invoice-lines.js`.

**Done means:**
- Clock some admin time in Timesheets: the entry saves with billable off.
- Clock job time: it saves billable, and still shows on the job's invoice actual costs with the Bill tick on.
- Change a shift from admin to a job: it becomes billable.
- On production, `select count(*) from time_entries where billable and (project_id is null or time_category <> 'job')` returns 0.
