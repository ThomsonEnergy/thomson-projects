# 169. Site report double ups: read all the day's reports together

**Status:** Planned 22 Dec 2026 (daily plan, from bug record 1395fbd1). 2 PRs. Waiting on three answers and the yes.

**Stage:** waiting on you

**From the report (Jasper, 21 Dec 2026, record 1395fbd1):** when two crew write a Site report (built 151) on the same job, the same work and parts can be counted twice. Wanted: an AI reads all the reports together and goes by the wording. "I did x" from one and "we did x and y" from another is x and y once. "I did x" from one and "I did x and y" from another is 2 x and y. Anything it is not sure of is flagged for the office to check, and one overview report is written from all of them.

**Plan (2 PRs):**

1. **Combine.** When a second report lands on the same job and day, `site-report-sort` reads every report for that visit together (I, we, us, names) and writes one combined report: work done, parts used (counted by the rule above) and left to do. The separate reports stay underneath as written. Parts from the combined report are the ones that reach costs and invoice lines, so nothing is counted twice by hand.
2. **Flag and show.** A line the AI is unsure of (same part, unclear who did it) is marked "check: possible double up" on the job Summary's Site reports card, with one tap to keep both or count once. The Work completed note (`generate-invoice-notes`) uses the combined report.

**Questions for the owner (the planning chat's three questions were not carried over when its push was refused; to be asked again):** who clears a flag (office or job lead), whether the combined report replaces the separate ones on the Summary or sits above them, and whether parts already taken into costs before the second report lands are corrected by themselves.

Touches: `public/project.html` (`?v=` only), `public/js/site-reports-list.js`, `public/js/site-report.js`, `netlify/functions/site-report-read.js`, `netlify/functions/_shared/site-report-sort.js`, `netlify/functions/generate-invoice-notes.js`, a prompt in `agents/prompts/`, likely one migration (a combined report and a flag on `site_reports`).

Overlaps: none building on these files (checked 22 Dec 2026). Item 154 numbers 4 and 5 read site reports.

Kind: bug fix by the report, built as a feature into `staging` (it changes how parts reach costs); migration likely yes; money or stock: parts reach job costs, so a backup before the production migration.

Size: medium, 1.5 to 2 hours over 2 PRs.

Test on staging: two tech logins clock out of the same do and charge job, one writes "I ran 20 m of 6 mm", the other "we ran 20 m of 6 mm and fitted 2 RCBOs"; as admin the job Summary shows one combined report with 20 m and 2 RCBOs, and a flagged line when the wording is unclear. Needs the AI key on the staging site.

Simpler: nobody reads two reports side by side to work out what was really done or used, and parts are not counted twice on the invoice. The one manual step left is clearing a flag, because only a person on the job knows if it was done twice.

Best model: Opus 5.5, effort high, because it is an agent change with a known shape that feeds job costs.
