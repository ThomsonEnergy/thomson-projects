# 232. Quote PDF button

**Status:** Built 26 Dec 2026, on `staging` (PR 1467). Specs A53, A17.

**By:** Cooper

**Summary:** A small View client quote button beside Regenerate on the Installer summary for everyone, greyed and crossed out when the job has no quote

**Where it came from:** Cooper, 26 Dec 2026: crew need to go deeper when the summary is not enough, or check what the AI pulled from the scope. It replaces the first idea (a button on Cost Centres).

**Settled (Cooper, 26 Dec 2026):** everyone sees the same quote the client sees, prices included. No separate crew copy.

**Mock-up:** `docs/mockups/232/installer-summary-quote-button.webp`

**How it is today (code on `staging`, counts on the live database, 26 Dec 2026):**

- The quote PDF opens only from the Details tab, Client quote link card, which has no office-only check: crew get the link, the PDF and Email quote to client.
- 146 jobs: 10 were made from a TEops quote. The other 136 will show the greyed button (8 of those have a PDF that Edit stages made, not a quote). 6 of the 10 have their PDF only on the quote they came from.

**What changes:**

1. **The button** is small and sits beside Regenerate in the Installer summary heading (Cooper, 26 Dec 2026). A laptop says "View client quote"; a phone says "Quote", so the heading stays on one line. It opens in the app's PDF viewer (`openPdfViewer`), the same document for crew and office.
2. **Which PDF (Cooper, 26 Dec 2026):** only ever the one already on the quote the job came from, the one the client has. Nothing is made from the button. The job's own `quote_pdf_path` is never used: Edit stages remakes it with figures the client may not have seen. Signed variations are their own PDFs in Documents, Variations.
3. **No quote PDF:** same place, greyed and crossed out, and a tap does nothing ("No quote PDF on this job" is its hover and screen reader text). A PDF on the job alone does not count: 8 live jobs have one that Edit stages made, never numbered or sent.
4. **Details:** Email quote to client is hidden from crew, so nobody sends a quote by accident. The link and View PDF stay.

**Watch for:** the My Day card shows the same summary, but the whole card is a link to the job, so the button is on the job page only. `project.html` must not grow.

Touches: `public/js/job-summary.js`, `public/css/job-tiles.css`, `public/js/job-quick-bar.js` (version numbers), `public/project.html`

**Overlaps:** item 227 (on `staging`) changed `job-tiles.css`: build off `staging`, on top of it. Item 192 (Jasper, PR 1420) changes the Variations panel of `project.html` only.

**Kind:** feature, into `staging`. Migration no. Money, stock, RLS or payroll no (it opens a PDF that exists).

**Size:** 0.5 to 1 hour, one PR.

**Done means:**

- As crew, open a job made from a quote, Summary: Quote is beside Regenerate on the Installer summary, all on one line on a phone. A tap opens the client's quote, prices included.
- As office, the same button opens the same PDF.
- Open a job with no quote: the button is greyed and crossed out, and a tap does nothing.
- A job whose quote has no PDF shows it crossed out, and nothing makes one.
- As crew, Details has no Email quote to client button.

**Test on staging:** open J5007 or J5016 as admin and as staff, tap Quote. J5010 has no quote. Only those two test quotes have a PDF.

**Simpler:** crew check the real scope with one tap instead of ringing the office. No toggle and no manual step.

**Best model:** Sonnet 5.5, effort high, because it is one small button on an existing card, using the PDF viewer and PDF maker that are already there.
