# 51. PO from a scanned invoice, paid on the spot, lines movable after close (owner's yes 5 Nov 2026, built the same day, PR into `staging`, see PROJECT_SPEC.md A10)

Built in: `feat/po-from-scan`. Follow-ups to decide: a counter purchase could be received on the spot (the gear is in hand) instead of waiting for Receive; a bill uploaded by hand on the supplier page still flags $0 lines (item 50's known gap).

Owner (5 Nov 2026): paying upfront is normal (card at the counter, a hardware store with no account), so paid must not wait for approval; the PO maker should be able to scan the invoice to fill the PO, say it is paid, and still move lines to stock or another job after the PO is closed or paid.

- **Scan the invoice on every Create PO panel** (job page, Purchase Orders, Stock, vehicle page; any role). Tally reads it (`js/po-scan.js`, loaded on demand, `extract-supplier-invoice`): supplier matched the A11 way or created as "New, check details", lines with quantity supplied, cost and part number, **Lines known now** set. Save makes the PO and saves the bill against it in one step (`supplier_bill_save_review`, `po_mode` new, with the panel's job, stage, vehicle, tools kind, notes and paid fields), lines linked, no red.
- **Paid read off the scan.** The reader returns `paid_status` (paid / unpaid / unknown) and `payment_method` (a PAID stamp, "amount due $0.00", "paid by card", a receipt). Paid: the PO is saved as paid with that method, the bill approved and marked paid with the invoice date and number. Otherwise the person ticks **Paid already** (card, cash, bank transfer) on the panel, or later under More on the PO page. Any role.
- **A bill saved against a paid PO is paid** (reviewed, one tap, emailed, automatic): approved and marked paid with the PO's date, method and reference, "from PO 2015" in the log, never in Pay bills due. `purchase_orders.paid_method`, `paid_on`, `paid_reference`, `paid_by`; `supplier_bills.paid_method`.
- **Paid any time** (supplier page, Bill checks): Admin and Finance can mark any unpaid bill paid, approved or not, with date, method and reference (`supplier_bills_approve_and_mark_paid`).
- **Move after close.** `po_move_line` works on a closed or paid PO for received lines (to another job with stage, the Warehouse or a vehicle), landing straight away; the PO stays closed, the bill untouched; refused as before when the job already invoiced the line or the stock is gone.

Done means:
1. staff@staging.test, job page, Create PO, Scan the invoice with a test receipt marked paid: supplier, lines and Lines known now filled in; Save makes the PO with a "Paid by card" chip and a bill that reads Paid.
2. Same with a receipt not marked paid: no chip; tick Paid already, cash, save; the bill reads Paid, cash.
3. Email a bill for a PO ticked paid: it saves as Paid and is not in Pay bills due.
4. finance@staging.test, supplier page, Paid on an unapproved bill: it reads Paid with the date.
5. On a closed PO, Move a received line to another job: it is costed there, both logs say so, the PO stays closed.

Touches: `public/js/supabase-client.js` (paid tick and chip, scan button hook, line menu), `public/js/po-scan.js` (new), `public/purchase-order.html`, `public/project.html`, `public/purchase-orders.html`, `public/stock.html`, `public/vehicle-stock.html`, `public/supplier-detail.html`, `public/supplier-checks.html`, `netlify/functions/extract-supplier-invoice.js`, `netlify/functions/_shared/supplier-invoice-ai.js`, `netlify/functions/_shared/supplier-bill-intake.js`, `netlify/functions/supplier-bill-inbox.js`, `netlify/functions/run-supplier-payments.js`, `netlify/functions/supplier-checks.js`, one migration, `docs/PROJECT_SPEC.md`. Overlaps item 49 (build 49 after this, same chat). Kind: feature into `staging`; migration yes; money yes.
