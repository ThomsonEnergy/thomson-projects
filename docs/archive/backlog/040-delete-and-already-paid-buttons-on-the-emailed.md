# 40. Delete and Already paid buttons on the Emailed bills page (LIVE 4 Nov 2026, migration 20261128030919)

**Summary:** Delete and Already paid buttons on the Emailed bills page

**Status when moved to the archive:** LIVE 4 Nov 2026 (spec A11), migration 20261128030919

**High lead time:** N · **Depends on:** None

Owner's ask: a Delete button on `supplier-bills.html` for duplicate bills and emails that are not bills, so they stop cluttering the list.

- **Delete** on every emailed bill that is not saved (To check, Could not be read, Duplicate, Not a bill), with a confirm tap. A saved one has no Delete: its bill already sits on the supplier's page.
- The row stays in `supplier_bill_inbox` with status `deleted` (the intake searches the invoice@ label for the last 30 days and would pull the email back in if the row were removed). The stored file is removed from `project-documents` and `file_path` cleared.
- The page hides deleted rows, under All too; the ops digest, Sparky and the ops manager already filter by status so they never see them.
- New `delete` action in `netlify/functions/supplier-bill-inbox.js` (pricing roles, same as the other buttons).
- **Already paid** (owner, same day): a bill that was paid before the email came (card at the counter, paid up front). On a To check bill with the supplier picked it sits next to Save bill; on a Saved bill whose bill is not paid yet it replaces the wait for Pay bills due. Admin and Finance only, like Record as paid. Asks the bill total (as Save bill does), the date paid (today prefilled) and a reference (card, Airwallex, optional). The server saves the bill against the picked PO (or none) exactly as Save bill does, approves it (approved_by, approved_at, pay_on) and records it paid in one database step, `supplier_bills_approve_and_mark_paid` (which calls `supplier_bills_mark_paid`: one `supplier_payments` row, paid_at, paid_by, reference, activity log), so it never appears in Pay bills due. Bill checks still runs on it: a line charged more than the PO still shows red on the PO. New `save_paid` action in `supplier-bill-inbox.js`.

Touches: `public/supplier-bills.html`, `netlify/functions/supplier-bill-inbox.js`, one migration (`deleted` added to `supplier_bill_inbox_status_check`). Overlaps: none (`feat/simpler-purchase-orders` only bumps a `?v=` on the page and is stale). Kind: feature (into `staging`); migration yes (one check constraint); money yes (records a bill as paid), stock, RLS or payroll: no. Size: small. Test on staging: finance@staging.test, Purchases, Emailed bills, Put aside, Delete on one, confirm, it is gone and All does not list it; a Saved one shows no Delete. Then To check, pick a supplier and PO on one, Already paid, confirm the total, today, reference `card`: it moves to Saved, the supplier page shows the bill Paid with that date and reference, and Suppliers, Pay bills due does not list it. Best model: Fable 5.1, effort xhigh, because it records money paid and carries a migration and code in one go.
