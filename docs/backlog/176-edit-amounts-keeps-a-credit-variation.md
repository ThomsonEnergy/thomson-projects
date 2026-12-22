# 176. Edit amounts keeps a credit variation on the invoice

**Status:** Building in `claude/sharp-sagan-z0ozfc`. Approved 22 Dec 2026 (Cooper). Bug fix, straight to `main`.

**Stage:** building

**By:** Cooper

**The problem (found while building item 175):** a credit variation (say -$200) comes off a do and charge invoice by itself when the invoice is made (item 136). Edit amounts on that invoice then drops it: the total goes up by $200, the credit goes back to waiting on its stage, and the variation still says it was billed on this invoice.

**What exists (checked in the code, and read only on production, 22 Dec 2026):**
- `create-invoice.js` adds the credit as a stage on the invoice (`invoice_claims`, a minus amount) with no lines of its own.
- The edit form (`js/project-invoice-actuals.js`) is built from lines, so it neither shows the credit nor sends it. `update-invoice-lines.js` and the database function `edit_invoice_lines` (migration 20261130040000) then replace every stage with what was sent, and refuse any stage below zero.
- No invoice on production carries a credit stage, and no billed credit variation is missing from its invoice: nobody has been overcharged and there is no data to repair.
- Item 175 sends a newly made invoice with a credit to its own panel, away from this form. Edit amounts still has the fault.
- On a quoted invoice, Edit amounts refuses to save anything while a credit is on it ("Amounts cannot be negative"). Safe, but it blocks the edit.

**The plan (one branch, one PR, one migration):**
1. **The database keeps the credit.** `edit_invoice_lines` leaves a stage that is below zero with no lines exactly where it is, and counts it in the new total. It works this out itself, so no page can drop one. It refuses a save that would leave the invoice at zero or less: "This invoice carries a $200.00 credit, so it needs more than $200.00 of work on it." A stage sent from the page still cannot be below zero.
2. **`update-invoice-lines.js`** counts the credit in the same way, so the total in the history line and the message is right.
3. **The edit form shows it:** a line above the total, "Less credit: <stage name> -$200.00", which cannot be typed over, and the total includes it.
4. **After Create,** an invoice with a credit stays in the form like any other, and the detour from item 175 is deleted.
5. **Quoted invoices:** in Edit amounts the credit row is shown but locked, and the other rows can be saved.

**Done means:**
1. Do and charge job with a -$200 credit variation: create an invoice. The form shows Less credit -$200.00 and the total has it off.
2. Change the notes and press Save: the total has not moved and the credit is still on the client's page.
3. Invoices page, open it, Edit amounts, change a price, Save: the total moves by that price only. The variation still says billed on this invoice, and the credit is not offered on the next one.
4. Take lines off until the work is under $200: Save is refused with the reason, and nothing changes.
5. An invoice with no credit edits as before, and a Stock item still comes out of the warehouse once.
6. Quoted invoice with a credit: Edit amounts saves a change to another stage, and the credit row is locked.

Touches: `supabase-client.js` (`?v=` of the loaders only), `js/project-invoice-actuals.js`, `js/invoice-actions.js`, `netlify/functions/update-invoice-lines.js`, one migration (`edit_invoice_lines` replaced, no table change; number picked at build time), `docs/spec/A22-quote-and-invoice-documents.md`.

Overlaps: item 174 (ready, Jasper builds, not started) also changes `update-invoice-lines.js` and `js/invoice-actions.js`, and its "take them off the invoice" button uses this same save. Build 176 first, so 174 starts from the fixed save.

Kind: bug fix (straight into `main`). Migration yes (one function). Money yes; stock is in the same function but its rules do not change. RLS no, payroll no. Back up `invoices`, `invoice_claims` and `invoice_line_items` into `backups` before the production migration. Cooper sees the SQL and says yes before it runs on production.

Size: small to medium, 1 to 1.5 hours of chat build time, 1 PR. Owner time: about 5 minutes.

Test on staging: admin@staging.test, then the Done means clicks. No key is needed.

Simpler: nobody has to know that an invoice with a credit must not be edited. No toggle and no new step.

Best model: Opus 5.5, effort xhigh, because the cause is known but it changes the database function that saves invoice money and stock.
