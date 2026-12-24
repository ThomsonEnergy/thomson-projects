# 212. Undo a credit note and edit an invoice in Xero

**Status:** Planned 24 Dec 2026 (Jasper), waiting on yes and one answer.

**Stage:** waiting on you

**Summary:** A wrongly billed invoice is fixed in place: Undo on its credit note, Edit amounts while Xero has no payment against it (Xero follows, same SI number), and the same add buttons as a quote

**The problem (Jasper, 24 Dec 2026):** the client accepted quote 4776 in ServiceM8, but J7074 was made by hand as a price list job (Disconnect and reconnect) and never linked to it. SI3070 was built from the price list ($16 a panel off, $64 back on, 24 panels: $1,920.00 + GST), emailed and pushed to Xero, then found wrong and credited in full (CN-20047). Jasper undid the credit in Xero and wants to change the amounts, add a line and send the same invoice again. "For future I'd like to be able to do this again", and "I also want to be able to add stuff on the invoice the same way we do in a quote."

**What exists (checked on production 24 Dec 2026):**
- Edit amounts is off once an invoice is in Xero (`update-invoice-lines.js` and the panel in `js/invoice-actions.js` both refuse); the only correction is a credit note. Edit details (dates, name, bill to) already reaches Xero through `_shared/update-invoice-in-xero.js`, which re-sends the same InvoiceID and never changes money.
- A credit note cannot be taken back in the app. `create-credit-note.js` takes the amounts off each stage's `invoiced_amount`; `push-credit-note-to-xero.js` makes it in Xero and allocates it. Undoing it in Xero by hand leaves the app showing $0 to pay (SI3070 today).
- A claim invoice on a quoted job (stage amounts, no lines) is edited by `openEditInvoicePanel`, which writes `invoice_claims`, the invoice and the stages from the browser, with a best effort undo.
- The Invoice actual costs panel (`js/project-invoice-actuals.js`) already has "+ Add labour", "+ Add from Stock / prebuild" (the same search a quote stage uses, `js/stock-picker.js`) and "+ One-off item", under each stage's rows. On a price list job the sheet's lines arrive with the price each locked, and `forceServicePrices` (`_shared/service-jobs.js`) sets it again on the server.
- Emailing an invoice pushes it to Xero by itself.

## Plan

**A. Undo a credit note.** "Undo" beside each credit note on the invoice panel, Finance and Admin, hold to confirm (`docs/MOTION.md`).
1. New `undo-credit-note.js` (`requireFinanceRole`). If the note is in Xero it takes the allocation off and voids the note there first; a note already voided or deleted in Xero by hand carries on. Xero says no (locked period): nothing changes here and the reason shows.
2. Then one database function `undo_credit_note`, all or nothing: the note and its claims go, each stage's `invoiced_amount` goes back up by what the note took off, one history line ("Credit note CN-20047 undone: $2,112.00 back on SI3070"). Lead rewards that came off the invoice go back on the way a new invoice takes them.
3. Refused, with the reason in plain words: a credit note marked Refunded (the money went back to the client), a lead reward credit, a note whose items item 174 has since moved to another job, or stages that no longer have the room (another invoice billed them since).

**B. Edit amounts while the invoice is in Xero.** The rule changes from "not in Xero" to "Xero shows no payment and no credit note on it" (read from Xero when Edit opens, `readXeroInvoice`).
1. Save changes the invoice here, then sends the new lines to the same Xero invoice (same SI number, same InvoiceID). Xero refuses (a payment arrived, locked period): the invoice here is put back as it was and the reason shows. Never one changed and not the other.
2. Both kinds of invoice: do and charge (`update-invoice-lines.js`, `edit_invoice_lines`) and stage claims on a quoted job. The claim edit moves off the browser into the same server function, because it now has to reach Xero and money changes belong on the server.
3. The PDF is remade. When the invoice was already emailed, Save ends on the Email panel with the corrected invoice attached, so the client is never left holding the old one.
4. A credit note still against it: Edit says "Undo the credit note first" with the Undo button there. Paid: stays locked, a credit note is still the correction.
5. One history line with the old and new totals and who did it.

**C. Add to an invoice the same way as a quote (one question open).**
1. The invoice panel's stage gets the quote stage's two buttons, in the same words and at the top beside the stage heading (Add buttons go at the top): "+ Search material / prebuild" and "+ Add custom line", with "+ Add labour" kept. They replace "+ Add from Stock / prebuild" and "+ One-off item" (same things, two names today).
2. Answered 24 Dec 2026 (Jasper): it was the price. "I can't edit the rates in the invoice, they are the price list ones but I want to edit them to suit the SM8 quote." A price list job keeps its own price for each line (`job_service_lines.unit_price` and `disconnect_share`, copied from the price list when the line is first counted; saving the sheet again only changes the quantity). So: on a price list job the Price each box on the invoice panel is open to Finance and Admin. Changing it saves that job's own price for the line (the two visits still add up to it), so the invoice, the sheet's prices and Left to invoice all follow, and `forceServicePrices` keeps pricing from the job. Everyone else sees it locked as now. One history line on the job with the old and new price. The price list itself is not changed.
3. Question 2: should a claim invoice on a quoted job take extra lines too? Proposed: no. An extra on a quoted job stays a variation, so the job's quoted total and costing stay right.

**SI3070 itself (done by hand 24 Dec 2026, on Jasper's yes, after he voided it in Xero):** the credit note and its two claims removed; $384.00 back on Disconnection and $1,536.00 back on Reconnection; the Xero link cleared so Edit amounts opens; one history line. Backup in `backups.r20261224_si3070_*` (four tables). Jasper edits it on J7074, and emailing it pushes it up again as SI3070 (not yet seen: Xero taking a number a voided invoice holds).

**Done means:**
1. Finance login, an invoice in Xero with a credit note: hold Undo. The note goes, the amount to pay is back, the stage's invoiced figure is back, the history says who.
2. The same as staff or sales: no Undo button.
3. An invoice in Xero with no payment: Edit amounts opens, change a price and add a custom line, Save. The total changes here and on the Xero invoice with the same SI number, and the PDF shows the new lines.
4. That invoice had been emailed: Save ends on the Email panel with the corrected PDF.
5. An invoice with a payment on it in Xero: Edit amounts says why it is locked.
6. A stage on the invoice panel shows "+ Search material / prebuild" and "+ Add custom line" at the top, and both add a line.

Touches: `project.html`, `supabase-client.js`, `invoices.html` (all three `?v=` only), `public/js/invoice-actions.js`, `public/js/project-invoice-actuals.js`, `netlify/functions/undo-credit-note.js` (new), `netlify/functions/update-invoice-lines.js`, `netlify/functions/update-invoice-details.js`, `netlify/functions/_shared/update-invoice-in-xero.js`, `netlify/functions/_shared/build-xero-invoice-payload.js`, `netlify/functions/_shared/service-jobs.js` and `netlify/functions/service-job.js` (part C2: a job's own price), one migration (`undo_credit_note`, the claim edit as a function).

Overlaps: item 174 (ready to build, Jasper on Fable) changes `js/invoice-actions.js`, `create-credit-note.js` and `update-invoice-lines.js`: build 212 in the same chat, after 174. Item 165 (Jasper, building in `claude/vigilant-cannon-x955i5`) changes `js/project-invoice-actuals.js`: wait until it is on `staging`. Item 195 (planned) names `js/invoice-actions.js`. No open PR touches these files (24 Dec 2026). Migration number: take the next free one at build time (`CLAUDE.md` Migrations 7).

Kind: feature into `staging`. Migration yes. Money yes: a backup before the production migration.

Size: large, about 4 hours of chat build time, 1 PR. Owner time: the staging test, about 15 minutes.

Test on staging: finance@staging.test and staff@staging.test (password in `docs/STAGING.md`), then the Done means clicks. Checks 3 to 5 need the Xero key on the staging site (Xero's demo company); the build proves the three Xero calls there first (change the lines of an approved invoice, take a credit note's allocation off, void a credit note).

Simpler: a wrong invoice is fixed where it is, with its own number, in two buttons. Nobody undoes anything in Xero by hand, asks a chat to unlock it, or raises a second invoice and explains two numbers to the client. No toggle added.

Best model: Fable 5.2, effort xhigh, because it changes invoices and credit notes (money) here and in Xero with a migration in one go.
