# 232. Quote PDF button

**Status:** Approved 26 Dec 2026 (Cooper). Ready to build.

**Stage:** ready to build

**By:** Cooper

**Summary:** A small View client quote button beside Regenerate on the Installer summary for everyone, greyed and crossed out when the job has no quote

**Where it came from:** Cooper, 26 Dec 2026: crew need to go deeper when the summary is not enough, or check what the AI pulled from the scope. It replaces the first idea (a button on Cost Centres).

**Settled (Cooper, 26 Dec 2026):** everyone sees the same quote the client sees, prices included. No separate crew copy.

**Mock-up:** `docs/mockups/232/installer-summary-quote-button.webp`

**How it is today (code on `staging`, counts on the live database, 26 Dec 2026):**

- The quote PDF opens only from the Details tab, Client quote link card, which has no office-only check: crew get the link, the PDF and Email quote to client.
- 146 jobs: 18 have a quote (10 made from a TEops quote, 8 with a quote PDF of their own). The other 128 will show the greyed button. 6 of the 10 have their PDF only on the quote they came from.

**What changes:**

1. **The button** is small and sits beside Regenerate in the Installer summary heading (Cooper, 26 Dec 2026). A laptop says "View client quote"; a phone says "Quote", so the heading stays on one line. It opens in the app's PDF viewer (`openPdfViewer`), the same document for crew and office.
2. **Which PDF:** the job's own (remade when a variation is signed), else the one on the quote it came from. A job made from a quote with neither: the PDF is made on the tap (`generateClientPdf`), the button says so while it works, and a failure shows in plain words.
3. **No quote:** same place, greyed and crossed out, and a tap does nothing ("No quote on this job" is its hover and screen reader text). A job has a quote when it came from one or has a quote PDF.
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
- A job whose PDF is only on its quote still opens it.
- As crew, Details has no Email quote to client button.

**Test on staging:** as Test Admin make a quote with a scope and a price, approve it, open the job, tap the button. Then the same job as a crew login, and any job with no quote. No keys needed for the PDF; the AI summary itself needs the AI key.

**Simpler:** crew check the real scope with one tap instead of ringing the office. No toggle and no manual step.

**Best model:** Sonnet 5.5, effort high, because it is one small button on an existing card, using the PDF viewer and PDF maker that are already there.
