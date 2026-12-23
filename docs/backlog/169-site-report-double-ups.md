# 169. Site report double ups

**Status:** Built, on `staging` (PR 1128), held out of the 23 Dec 2026 release: the AI read has never run (no key on the test site). Test it there first.

**Stage:** on staging

**By:** Jasper

**Going live later:** its code is on `staging` only (`main` was released without it on 23 Dec 2026, Cooper). Production already has later migrations, so `supabase db push` needs `--include-all` for 20270210000000 (backup first: stock and job costs), and `supabase-client.js` needs a new `?v=`.

**From the report (Jasper, 21 Dec 2026, record 1395fbd1):** when two crew write a Site report (built 151) on the same job, the same work and parts can be counted twice. Wanted: an AI reads all the reports together and goes by the wording. "I did x" from one and "we did x and y" from another is x and y once. "I did x" from one and "I did x and y" from another is 2 x and y. Anything it is not sure of is flagged for the office to check, and one overview report is written from all of them.

**Plan (2 PRs):**

1. **Combine.** When a second report lands on the same job and day, `site-report-sort` reads every report for that visit together (I, we, us, names) and writes one combined report: work done, parts used (counted by the rule above) and left to do. The separate reports stay underneath as written. Parts from the combined report are the ones that reach costs and invoice lines, so nothing is counted twice by hand.
2. **Flag and show.** A line the AI is unsure of (same part, unclear who did it) is marked "check: possible double up" on the job Summary's Site reports card, with one tap to keep both or count once. The Work completed note (`generate-invoice-notes`) uses the combined report.

**Answers (Jasper, 22 Dec 2026):**

1. The office clears flags (Admin and office roles), not the job lead.
2. The combined report sits above the separate reports on the Site reports card; the separate ones stay below as written.
3. Yes, costs correct themselves: when a later report changes the combined parts, the job's parts already taken into costs from that visit are updated to match (all or nothing, on the server), never added twice. Parts already on a sent invoice are not changed; the office sees a flag instead.

**Done means:**

1. Two techs clock out of one do and charge job; one writes "I ran 20 m of 6 mm", the other "we ran 20 m of 6 mm and fitted 2 RCBOs". The job Summary's Site reports card shows one combined report on top with 20 m of 6 mm and 2 RCBOs, the two reports below.
2. Both write "I ran 20 m of 6 mm": the combined report shows 40 m.
3. The job's Actual cost shows the combined parts once, and changes by itself when the second report lands.
4. An unclear line shows "check: possible double up"; as Admin, Count once or Keep both clears it and costs follow; as a tech the buttons are not there.
5. The Work completed note on the invoice uses the combined report.

Touches: `public/project.html` and `public/my-day.html` (`?v=` only), `public/js/supabase-client.js` (`?v=` of `site-report.js`, so its own `?v=` on all 61 pages), `public/js/site-reports-list.js`, `public/js/site-report.js`, new `netlify/functions/site-report-combine-background.js`, new `netlify/functions/_shared/site-report-combine.js`, `netlify/functions/generate-invoice-notes.js`, new `agents/prompts/site-report-combine.js`, `agents/prompts/site-report-sort.js`, new `agents/evals/site-report-combine/`, migration 20270210000000 (`site_report_days`, `site_report_doubles`, `site_report_save` changed).

Overlaps: none building on these files (checked 22 Dec 2026). Item 154 numbers 4 and 5 read site reports.

Kind: feature into `staging` (from a bug report, but it changes how parts reach costs); migration yes (combined report and flag on `site_reports`, the cost correction in one database function); money or stock yes: parts reach job costs, so a backup before the production migration.

Size: about 2 to 3 hours over 2 PRs (the cost correction added).

Test on staging: two tech logins clock out of the same do and charge job, one writes "I ran 20 m of 6 mm", the other "we ran 20 m of 6 mm and fitted 2 RCBOs"; as admin the job Summary shows one combined report with 20 m and 2 RCBOs, and a flagged line when the wording is unclear. Needs the AI key on the staging site.

Simpler: nobody reads two reports side by side to work out what was really done or used, nobody fixes costs by hand, and parts are not counted twice on the invoice. The one manual step left is the office clearing a flag, because only a person can tell if it was really done twice.

Best model: Fable 5.2, effort xhigh, because it changes job costs from an agent plus a migration in one go.
