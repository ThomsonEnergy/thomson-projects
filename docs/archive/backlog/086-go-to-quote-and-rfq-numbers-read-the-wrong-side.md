# 86. Go to quote and RFQ numbers read the wrong side of the quote link (found, fixed and LIVE 13 Nov 2026: PR 450, release PR 456)

**Summary:** Go to quote on a job and RFQ numbers read the wrong side of the quote link (found 13 Nov 2026 while building item 85): `projects!source_quote_id` returns the jobs made from a row, not the quote a job came from

**Status when moved to the archive:** Confirmed from the live query log and fixed 13 Nov 2026, LIVE the same day (PR 450, release PR 456; spec A17)

**High lead time:** N · **Depends on:** None

**Found while building item 85** (a fresh reviewer, then the PostgREST rule checked): a job is linked to its quote by `projects.source_quote_id`. Three places ask for the quote with `source_quote:projects!source_quote_id(...)`. On a table that points at itself, that form returns the rows that point AT this row (the jobs made from it, a list), not the quote this job came from. So on a job `project.source_quote` is an empty list and:
1. `public/project.html`: the **Go to quote** button on a job never shows (`project.source_quote?.quote_token`).
2. `public/js/supplier-quotes.js` and `netlify/functions/_shared/supplier-quote-intake.js`: a job's price request is numbered from the J number, not its quote's Q number (`RFQ7081` instead of `RFQ1017`).

**Confirmed 13 Nov 2026 (owner: "you check the bug and fix it")** from the live database's own query log: the job page's read runs `json_agg(...) FROM projects AS projects_1 WHERE projects_1.source_quote_id = projects.id`, a list of the jobs made from the row. Four live jobs came from a quote (J7006 from Q1001, J7057 from Q1006, J7075 from Q1012, J7081 from Q1017): none of them could show Go to quote. No supplier price request has been sent yet, so no RFQ number went out wrong.

**Fix as built:** the quote is read by its id with a plain second read (`.eq('id', source_quote_id)`), not an embed: the cloud session could not reach the staging API to try another embed form, and an untested query shape does not go on the job page. `public/project.html` (the embed removed, one read added beside the others, `project.source_quote` set from it, which also fixes the quote number in the email subject and `rfqNumber` in `js/supplier-quotes.js`), `netlify/functions/_shared/supplier-quote-intake.js` (`projectRfq`). Tested: the job page in the offline browser run (a job made from a quote shows Go to quote with the quote's link, a job with none does not), `projectRfq` with stubbed reads (RFQ1017 for J7081, the J number when there is no quote). Rides with PR 450 into `staging` and goes live at release (the session's one branch holds that PR, so it could not go to `main` on its own).

Touches: `public/project.html` (one select), `public/js/supplier-quotes.js`, `netlify/functions/_shared/supplier-quote-intake.js`. Overlaps: none. Kind: bug fix into `main`; migration no; money no. Size: small. Test on staging: sales@staging.test, a job made from a quote shows Go to quote; its price request reads RFQ and the quote's number. Simpler: one tap from a job back to its quote, as intended. Best model: Sonnet 5.5, effort medium, because it is three one-line reads with a known cause.
