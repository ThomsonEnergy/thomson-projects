# 124. Invoice shows the stage name and a description

**Status:** Built 2 Dec 2026, on `staging` (PR 692), waiting for release night.

**Stage:** on staging

**By:** Jasper

**Summary:** The invoice shows the stage name and an invoice description, with a tick to show every line (all invoice kinds, chosen where the invoice is made)

**Status in full (as written 3 Dec 2026):** **Built 2 Dec 2026, on `staging`** (PR 692), waiting for release night (migration 20261229000000 on production then)

**High lead time:** N · **Depends on:** Item 123 B2 works on the same claim panel: build B2 first, then this in the same chat

**Was headed:** The invoice shows the stage name and a description; every line only when ticked (planned 2 Dec 2026, yes given 2 Dec 2026)

**Built 2 Dec 2026 (owner: "Yes to all"), PR 692 into `staging`.** How it works is in `docs/PROJECT_SPEC.md` ("Stage name and description; every line only when ticked"). The claim panel now lives in `js/invoice-claim.js` (moved out of `project.html`, 25 KB lighter), which is the move item 123 B2 planned: **B2 (the payment schedule in that panel) builds on that file.** Proved: 14 checks on a scratch database (an invoice that already had its own lines prints the same after the migration, a mixed older invoice too; hidden lines never leave the database; a second run changes nothing), 18 clicks in a local browser (the claim panel, and the client's invoice with the tick off and on, phone and desktop). An independent review found 10 faults, all fixed: the worst was that editing a do and charge invoice would have wiped its tick and descriptions. Differs from the plan in one way: the description can be changed after the invoice is made on a do and charge invoice (Edit), not yet on a claim against a quote.

Owner, 2 Dec 2026: "when we go to invoice I thought we had the options to show line items or hide them on the invoice? Can't see that. I want to be able to show just the cost center name and invoice description. And if we chose to then see all the line items."

**What is there today (read from the code, 2 Dec 2026):** the tick exists, but only after the invoice is made and only for one kind. On an invoice's own panel (tap the invoice on the job's Invoices tab or the Invoices page), "Quoted lines on the client's invoice" (`invoices.show_quote_lines`, item 67, on by default) switches a claim on a quoted job between every quoted line and one line with the stage name. It is not on the panel where the invoice is made, not on deposits, and not on do and charge invoices, which always print every line. There is no description per stage on an invoice: the only free text is "Work completed" (`invoices.notes`).

**Plan:**
- Where the invoice is made (the claim panel and the do and charge panel) each stage gets an **Invoice description** box, filled in from the stage's description on the quote and editable for this invoice, and one tick for the invoice: **Show every line** (off by default, the owner's ask).
- Off: the client sees the stage name, the description and the amount. On: the lines under it as now. The same tick stays on the invoice's own panel so it can be switched after sending. Lines are always kept for Xero and for us; this only changes what the client's page and PDF print.
- Works for every kind: claims on quoted jobs, do and charge invoices, variations. A deposit stays one line.

Done means: making a claim shows the description box and the tick; the client invoice with the tick off shows stage name, description and amount only; ticking it shows every line; a do and charge invoice can hide its lines; the PDF matches the page.

Touches: `project.html` (wiring only; the claim panel is moving to `js/invoice-claim.js` in item 123 B2), `js/invoice-actions.js`, `js/project-invoice-actuals.js`, `invoice.html`, `create-invoice.js`, `update-invoice-lines.js`, one migration (`invoice_claims.description`, `get_invoice_by_token_v3` returns it and the tick covers an invoice's own lines).
Overlaps: item 123 B2 (the invoice follows the quote's payment schedule) rewrites the same claim panel. Build B2 first, then this in the same chat.
Kind: feature, into `staging`. Migration: yes. Money, stock, RLS or payroll: no (what the client's invoice prints, not its amounts).
Size: medium (a morning).
Test on staging: admin@staging.test: make a claim on a quoted job with the tick off, open the client link; tick it and reload; the same on a do and charge job.
Simpler: nobody has to open the invoice again to find the tick; the description is already filled in from the quote. One tick stays, because only a person knows whether this client should see the lines.
Best model: Opus 5.5, effort high, because it changes what a client sees on an invoice but no amounts.
