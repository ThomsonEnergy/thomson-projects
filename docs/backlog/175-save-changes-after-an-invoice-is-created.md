# 175. Save changes on an invoice straight after creating it

**Status:** Building in `claude/sharp-sagan-z0ozfc`. Approved 22 Dec 2026 (Cooper). Bug fix, straight to `main`.

**Stage:** building

**By:** Cooper

**The problem (Cooper, 22 Dec 2026):** "When I create an invoice and then hit the show every line on a client's invoice it doesn't update the invoice. There needs to be a refresh or save button that pops up if edits are made on the invoice once it has already been created."

**What exists (checked in the code, and read only on production, 22 Dec 2026):**
- After Create invoice, the Invoice actual costs panel (`js/project-invoice-actuals.js`) hides its only save button but leaves every box editable. Anything changed after that (the tick, notes, dates, hours, prices, lines) is thrown away without a word. SI3063 was made with the tick off and is still off.
- Invoice project, the quoted form (`js/invoice-claim.js`), has the same gap.
- Saving already exists: the same panel opened in edit mode saves through `update-invoice-lines.js` (item 64), which checks everything on the server, saves the tick and drops the old PDF. The invoice's own panel (`openInvoicePanel`) saves the tick the moment it is pressed. Neither is reached from the form after creating.

**The plan (one branch, one PR, no migration, no server change):**
1. **Invoice actual costs, one invoice made:** the panel reloads in place as that invoice in edit mode, keeping "Created SI3063", the link and the Email button. Reloading matters: Stock items added to the invoice then come back as lines already on it, so a save never takes them out of Stock twice.
2. **Save changes to SI3063** shows as soon as anything differs from what is saved, and hides again if the change is undone. It sits in a bar fixed to the bottom of the panel, so it is on screen without scrolling. After saving, the panel stays open and says "SI3063 updated". It uses the button to progress move (`docs/MOTION.md` move 6).
3. **Email saves first.** Pressing Email with unsaved changes saves them, then opens the email with a fresh PDF. If the save fails, no email opens and the reason shows. An invoice already emailed from the panel offers "Email updated SI3063" after a save.
4. **Close with unsaved changes** asks: Save and close, or Discard.
5. **Separate invoices (one per cost centre):** the form is replaced by the list of invoices made, each with Open and Email. Open is the invoice's own panel. No dead boxes are left on screen, including when one of them failed part way.
6. **Invoice project (quoted form):** after creating, it opens the new invoice's own panel, where the tick saves itself and Email, PDF, Edit amounts and Edit details already work.
7. The same Save bar shows when the panel is opened from Edit amounts. There, lines that have arrived on the job since count as a change, as they do now.

**Done means:**
1. Do and charge job, create an invoice with the tick off, then tick Show every line: Save changes to SI... appears. Press it, open the link: every line shows.
2. Change the notes and a price, press Email without saving: the attached PDF and the link both have the new notes and price.
3. Untick what was just ticked: the Save button goes away. Change something and press Close: it asks Save and close or Discard.
4. Create an invoice with a Stock item added, change the notes and save: the warehouse count dropped once only.
5. Two cost centres as separate invoices: the form becomes a list of two, each opens and emails.
6. Quoted job, Invoice project, create: the invoice's own panel opens; tick Show every line, open the link: every line shows.

Touches: `project.html` (`?v=` only, if needed), `supabase-client.js` (`?v=` of the two loaders only), `js/project-invoice-actuals.js`, `js/invoice-claim.js`, `docs/spec/A22-quote-and-invoice-documents.md`.

Overlaps: none that hold it. Item 165 (subcontract solar rate card, not started) also names `js/project-invoice-actuals.js`. Item 174 (ready, Jasper builds) changes `update-invoice-lines.js` and `invoice-actions.js`; this uses both and changes neither.

Kind: bug fix (straight into `main`). Migration no. Money yes and stock yes, but only through the save that exists today (`update-invoice-lines.js`), with no new rule. RLS no, payroll no.

Size: small to medium, 1 to 1.5 hours of chat build time, 1 PR. Owner time: about 5 minutes to try it.

Test on staging: on the PR preview (staging database), admin@staging.test, then the Done means clicks. No key is needed for 1, 3, 4, 5 and 6; sending the email in 2 needs Gmail, but the PDF can be opened from the email window without sending.

Simpler: nobody has to know that a new invoice must be closed and reopened to change it, and an email can never go out without the change just made. The Save button is still a press, because saving moves Stock and money and should not happen on every keystroke; Email presses it by itself.

Best model: Opus 5.5, effort high, because the cause is known and the server save already exists.
