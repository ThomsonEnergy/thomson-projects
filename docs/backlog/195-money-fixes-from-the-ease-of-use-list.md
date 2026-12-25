# 195. Money fixes from the ease of use list

**Status:** For Jasper, on Fable. From item 17, not planned yet.

**Stage:** planned

**Summary:** Ten small fixes to invoices, credit notes, payroll push, warranty close, STC payments and Overheads, left over from the October ease of use review

Cooper, 23 Dec 2026: "I'm not going to work on anything related to money. That is left to Jasper and fable." Each was checked against the code that day and is still there. Full wording under the same number in `docs/UX_REVIEW.md` (its line numbers are from October).

- **114. Credit notes do not show the amount credited** (`invoiceCreditNotesHtml` in `js/invoice-actions.js`).
- **115. Edit and credit note panels:** the STC column has two names, "STC credit" and "STC". Check whether the two totals still disagree.
- **116. Create invoice can be pressed before the logged variations have loaded,** so they can be left off (`js/invoice-claim.js`).
- **117. Closing a warranty job starts on "Absorbed, no bill"** and cannot be reopened (`project.html`).
- **118. The payroll push picks the new, empty week on payday** (`timesheets.html`). The "why nothing was pushed" half is done.
- **119. The payroll push does not name who went across,** and warnings and skips are both red.
- **127. A Formbay payment line with no matching job can be saved and never matched later** (`stcs.html`). The list does show "check" beside it now.
- **138. A blank STC sale price saves as $0** (`stcs.html`).
- **145. The Overheads people table redraws while you type** (`overheads.html`). Item 100 rebuilds that page: do it there.
- **From 149:** the Push rates to Xero result shows in a pop-up that an iPhone cuts short: show it in the page (`settings.html`).
- **From item 224 (25 Dec 2026): Home counts overdue invoices from the wrong date** (`js/home-attention.js`): over 14 days since sent, not past `due_date`. That day 1 of the 16 shown was not due yet, and 5 past due were not shown. The Invoices page has its own overdue rule: use that one in both.
- **From 165:** once item 196 is live, swap the dates on the money screens to its shared date functions.

Overlaps: item 108 (payroll in one push) for 118 and 119; item 100 for 145; items 106 and 107 for the STCs page.

Touches: `public/project.html`, `public/timesheets.html`, `public/stcs.html`, `public/overheads.html`, `public/js/invoice-actions.js`, `public/js/invoice-claim.js`, `public/js/home-attention.js`, `netlify/functions/push-timesheets-to-xero.js`

Kind: feature into `staging`; migration not expected; money and payroll yes.

Size: medium, 1 to 2 hours of chat build time, one PR (a guess until it is planned).
