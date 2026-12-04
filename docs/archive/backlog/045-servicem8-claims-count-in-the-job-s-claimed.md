# 45. ServiceM8 claims count in the job's claimed percentage (bug, LIVE 4 Nov 2026, migration 20261128060000, see PROJECT_SPEC.md A27)

Owner (4 Nov 2026): J7002 has two ServiceM8 partial invoices (4515A and 4515B, about 30% of the job). A new claim should be claim 3 and the panel should only let 0 to 70% be claimed.

Cause: the ServiceM8 import puts the Completed claims into `cost_centres.invoiced_amount` and the job's notes, nothing else. Every "claimed to date" view reads invoice rows instead: the stage claims card ("No claims raised yet", $0 of $78,417.35), the Invoice project panel (offers 100%), the invoice's own Claim summary (`get_invoice_by_token_v3` claimed_before) and the "Progress claim N" counter in `create-invoice.js` (would say claim 1). Only the server's cap reads `invoiced_amount`, so it refuses more than what is left but the page never showed why. The panel's "Claim this % of the total contract value" is also really a % of what is left. Seven live jobs are affected: J7002, J7009, J7018, J7043, J7047, J7048, J7049 (one or two ServiceM8 claims each, listed in each job's notes).

- **Imported claims stored as data:** `cost_centres.imported_claims jsonb` (`[{ number: "4515A", amount: 7841.73, source: "servicem8", date: "2026-07-10" }]`). Migration fills it for the seven jobs from the notes block, and the ServiceM8 import writes it from now on (`sm8-import-jobs.js`, the review screen passes the Completed claims).
- **Claims card:** imported claims listed first ("4515A, ServiceM8" badge, no View or Push to Xero), counted in Claimed to date and Remaining.
- **Invoice project panel:** "Claimed so far: $25,641.73 (32.7%)". "Claim this % of the contract value" is now of the contract value, limited to what is left (67.3% on J7002, the default), and the preview says "This claim $X, taking the job to Y% claimed". Choose per stage is unchanged (it already works off Remaining).
- **Claim number:** `create-invoice.js` counts imported claims, so J7002's next invoice is "Progress claim 3".
- **Invoice page:** `get_invoice_by_token_v3` adds the stage's imported claims to claimed_before, so the Claim summary on the client's invoice reads 32.7% before this claim, and lists them under Previous invoices on this job.

Done means:
1. J7002 Summary tab, the stage's claims card lists 4515A $7,841.73 and 4515B $17,800.00 as ServiceM8 claims, Claimed to date $25,641.73 of $78,417.35, Remaining $52,775.62.
2. Invoice project: shows claimed so far 32.7%, the % box will not go above 67.3, 10% previews $7,841.74 taking the job to 42.7%.
3. Create the invoice: it is "Progress claim 3"; its invoice page Claim summary says claimed to date 42.7% and lists 4515A and 4515B under previous invoices.
4. A fresh ServiceM8 import of a job with a Completed claim shows that claim on the card straight away.

Touches: `public/project.html` (claims card, Invoice project panel), `netlify/functions/create-invoice.js`, `netlify/functions/sm8-import-jobs.js`, `public/sm8-import.html`, one migration (`imported_claims` column, data fix for the seven jobs, `get_invoice_by_token_v3`), `public/invoice.html` only if the previous-invoices list needs the badge. Overlaps: none (`feat/stock-scan` is on other files). Kind: bug fix (straight into `main`); migration yes; money yes (what a claim may be and the figures printed on invoices), stock no, RLS no, payroll no; backup of `cost_centres` and `projects` notes before the production migration. Size: medium. Test on staging: finance@staging.test; I put two fake ServiceM8 claims on a staging job by hand first, then the four clicks above on that job. Best model: Fable 5.1, effort xhigh, because it is a migration plus the claim maths on live invoices (type `/effort xhigh` before yes).
