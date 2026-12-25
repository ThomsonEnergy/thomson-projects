# 232. Quote PDF on the job

**Status:** Mocked up.

**Stage:** waiting on you

**By:** Cooper

**Summary:** A View client quote PDF button on the Installer summary, greyed and crossed out when the job has no quote; crew get it without prices

**Where it came from:** Cooper, 26 Dec 2026: crew need to go deeper when the summary is not enough, or check what the AI pulled from the scope. This replaces the first idea (a button on Cost Centres).

**Mock-up:** `docs/mockups/232/installer-summary-quote-button.webp`

**How it is today (code on `staging`, counts on the live database, 26 Dec 2026):**

- The quote PDF opens only from the Details tab, Client quote link card. That card has no office-only check, so a crew login gets the link and the PDF, prices included (read in the code, not tried on a crew login).
- 146 jobs: 18 have a quote (10 made from a TEops quote, 8 with a quote PDF of their own). The other 128 would show the greyed button. 6 of the 10 have their PDF only on the quote they came from.
- Prices are on the quote's Investment summary, Investment breakdown, options, savings and rates pages. Everything else is scope, system and photos.

**What changes:**

1. **The button** sits under the text on the Installer summary card, phone and laptop: "View client quote PDF". It opens in the app's PDF viewer.
2. **No quote:** same place, greyed and crossed out, "No quote on this job", and a tap does nothing. A job has a quote when it came from one or has a quote PDF.
3. **Office** (pricing roles) open the full quote: the job's own PDF (remade when a variation is signed), else the PDF on the quote it came from, else it is made on the tap.
4. **Crew** open a copy with no prices: cover, project, scope, system and photos. The investment summary and payment schedule, options, savings, rates and terms pages are left out. On the breakdown, items and quantities stay and prices go. Signed fixed-price variations show by name only. The viewer title says "no prices".
5. **The crew copy makes itself:** `generate-client-document-pdf` gets a type `quote_crew` that prints `quote.html` with `&crew=1` to its own file beside the full one. It is made the first time a crew login opens a job that has a quote (about 15 seconds, in the background), and again when the full PDF is newer. If it fails, the tap says so in plain words and tries again; it never falls back to the full PDF.
6. **The server picks the copy by who is asking,** not the page.
7. **Details:** the Client quote link card is hidden from crew.

**Watch for:** a scope with a dollar figure typed into it (1 of the 18 today): the crew copy blanks dollar amounts in the text. The My Day card shows the same summary but the whole card is a link to the job, so the button is on the job page only.

**Not in this build:** the storage rule lets any active staff login read files in `project-documents`, so the full PDF is hidden from crew in the app, not locked on the server. Locking it needs a migration that touches RLS: its own item if wanted.

Touches: `public/js/job-summary.js`, `public/css/job-tiles.css`, `public/js/job-quick-bar.js` (version numbers), `public/quote.html`, `netlify/functions/generate-client-document-pdf.js`, `public/project.html`

**Overlaps:** item 227 (on `staging`) changed `job-tiles.css`; build on top of it. Items 171 and 172 (ready) and item 157 (Jasper, PR 935) name `quote.html`: different parts, check at the start. Item 192 (Jasper, PR 1420) changes the Variations panel of `project.html` only.

**Kind:** feature, into `staging`. Migration no. Money, stock, RLS or payroll no (no figure changes, prices are only left out).

**Size:** 1.5 to 2 hours, one PR.

**Done means:**

- As crew, open a job made from a quote, Summary: View client quote PDF is under the Installer summary. Tap it: the scope opens and no page has a dollar figure.
- As office, the same button opens the full quote with prices.
- Open a job with no quote: the button is greyed and crossed out, says No quote on this job, and a tap does nothing.
- A job approved by the office, with the PDF only on its quote, still opens it.
- Sign a variation, then open it as crew: the copy is the new one, still with no prices.
- As crew, Details has no Client quote link card.

**Test on staging:** as Test Admin make a quote with a scope, a price and a photo, approve it, open the job, tap the button. Then the same job as a crew login, and any job with no quote. No keys needed to test the PDF; the AI summary itself needs the AI key.

**Simpler:** crew check the real scope with one tap instead of ringing the office. The right copy is picked by itself. No toggle and no manual step.

**Best model:** Opus 5.5, effort high, because it crosses the page, the quote document and the PDF function, and crew must never see a price.
