# 226. Crew cannot add a job

**Status:** Built and live 26 Dec 2026 (migration 20270223100000). Spec A03.

**By:** Cooper

**Summary:** On My Day, "+ New job (no quote)" refuses every crew login, so a callout with no job can only be added by the office. One line in one database rule fixes it

**What happens now.** A crew login fills in the form, taps Create job and reads "Only Admin, Finance or Sales can create a quote. You can add a job with no quote." No crew login has ever made a job this way on the live site.

**Why.** The rule `guard_projects_writes` lets a crew login add only a job with no quote, and one of its tests is that the deposit percent is empty. That column can never be empty: every new row gets 10. So the test always fails.

**The fix.** The test becomes "the deposit is not the standard 10". Everything else in the rule stays: a crew login still cannot add a quote, set its own deposit or fill in STC amounts. Tried on the test database on 25 Dec 2026 in a run that undid itself.

**Found while testing.** A second fault sat behind the first: with "What's this job about" left blank the form sent nothing, and the column refuses that, for the office too. The four places that did it now send blank text: + New job, a warranty job, a job made from an email, and the ServiceM8 import.

## Done means

1. staff@staging.test on a phone, My Day, something else, "+ New job (no quote)": fill in a job name and a client name, Create job. It gets a J number and is picked, ready to clock in.
2. The same job shows in the Pipeline under Ready to Book for the office, with one stage called Labour & Materials.
3. A crew login still cannot make a quote.

Touches: one new migration 20270223100000 (`guard_projects_writes`), `public/js/supabase-client.js`, `public/js/email-compose.js`, `netlify/functions/sm8-import-jobs.js`.

Overlaps: none. Items 218 and 225 name the same function but do not change it.

Kind: bug fix into `main`; migration yes; money, stock and payroll no; RLS no table rule changes, one write rule is corrected.

Size: small, under an hour, 1 PR.

Test on staging: staff@staging.test on a phone, the clicks in Done means 1. No outside keys needed.

Simpler: crew add the job themselves on site instead of ringing the office. No new switch or step.

Best model: Opus 5.6, effort high, because the cause is known and it is one line in a rule on every job.
