# 232. Quote button on Cost Centres

**Status:** Waiting on yes.

**Stage:** waiting on you

**By:** Cooper

**Summary:** One button beside Stages on a job's Cost Centres tab: opens the quote PDF, or the scope where there is no PDF

**Where it came from:** Cooper, 26 Dec 2026: does the quote's scope (inclusions and exclusions) reach the cost centres? If so, a little bubble there that shows the quote PDF would be good.

**How it is today (read in the code, counted on the live database, 26 Dec 2026):**

- Approving a quote copies its scope, the Installer summary and each stage (name, description, line items) onto the job (`_shared/create-job-from-quote.js`). The scope is kept once for the whole job, not split by stage.
- The Cost Centres tab shows stage names, line items and money. It shows no scope and no stage description. The scope shows on Summary (Installer summary) and My Day.
- The quote PDF opens only from the Details tab ("Client quote link").
- 146 jobs: all have a scope and an Installer summary. 12 have a quote PDF of their own, 6 more have one only on the quote they came from (the job gets a copy when the client accepts online). The other 128 have no TEops quote PDF, nearly all of them not made from a TEops quote.

**What changes:**

1. A small button beside the "Stages" heading. It picks what to show by itself:
   - Office logins, a quote PDF exists: **Quote PDF**, opens in the app's PDF viewer. The job's own PDF first (it is remade when a variation is signed), else the PDF on the quote it came from.
   - Office logins with no PDF, and crew always: **Scope**, a pop-up with the Installer summary (included, not included, watch for).
   - Neither: no button.
2. Crew never get the PDF from this button, because it has the prices in it.
3. New file `public/js/job-quote-button.js`; `project.html` gets only a mount point and the script line, and must not grow.

**Question for Cooper:** the Details tab's "Client quote link" card (link, Email quote to client, View PDF) has no office-only check in the code, so a crew login gets it, prices included. Hide that card from crew in the same build? Recommended: yes.

Touches: `public/js/job-quote-button.js` (new), `public/project.html`

**Overlaps:** item 227 (ready, `project.html` version number only) and item 192 (Jasper, PR 1420, the Variations panel of `project.html`). Neither changes the Cost Centres or Details tabs. Build off `staging`, where the PDF viewer has changed (item 228).

**Kind:** feature, into `staging`. Migration no. Money, stock, RLS or payroll no (it only opens a PDF that exists).

**Size:** 0.5 to 1 hour, one PR.

**Done means:**

- As office, open a job whose quote was accepted online, Cost Centres: Quote PDF is beside Stages and a tap opens the quote.
- As office, open a job approved by the office whose PDF is only on the quote: the button still opens it.
- As office, open a job with a scope and no PDF: the button says Scope and shows what is included and not included.
- As crew, on the same three jobs: the button always says Scope, with no prices.
- As crew, Details has no Client quote link card (if the answer is yes).

**Test on staging:** Test Admin, a job made from a quote, Cost Centres, tap the button; then the same job as a crew login. The test jobs had no scope or PDF on 26 Dec 2026, so make a quote with a scope and approve it first. Writing a scope or Installer summary by AI needs the AI key; typing the scope does not, but the summary will be blank without it.

**Simpler:** nobody leaves Cost Centres to look for the quote on Details or the scope on Summary. No toggle and no manual step.

**Best model:** Sonnet 5.5, effort high, because it is small and well specified but must never show crew a price.
