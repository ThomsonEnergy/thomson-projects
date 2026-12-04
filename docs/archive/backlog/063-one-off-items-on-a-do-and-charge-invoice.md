# 63. One-off items on a do-and-charge invoice (owner's yes 9 Nov 2026, built the same day straight to `main`; spec A22)

**Summary:** One-off items on a do-and-charge invoice: a material typed in (not in Stock, not added to Stock) as its own line

**Status when moved to the archive:** LIVE 9 Nov 2026 (spec A22), migration 20261130040000

**High lead time:** N · **Depends on:** None

Owner, 9 Nov 2026: when creating an invoice, something used on the job is sometimes not in Stock and does not need adding to Stock (bought for this job only). Today the only ways onto the invoice are a Stock material, a prebuild or a PO line received to the job.

1. **"+ One-off item"** in each cost centre's materials section of the Invoice actual costs panel (`js/project-invoice-actuals.js`), beside "+ Add from Stock" and "+ Add prebuild": description (required), quantity (1 by default), price each ex GST (typed), and an optional cost each so the job's margin stays right. The row sits with the other material rows, editable, with the same Bill tick, and prints on the client's invoice as its own line (description, quantity, price) like any item. It posts to Xero inside the stage's Materials total. Nothing moves in Stock and nothing is added to Stock.
2. **Server** (`_shared/invoice-items.js`, `create-invoice.js`): a new line kind `custom`: priced from the typed price (no Stock or prebuild lookup), `unit_cost` from the typed cost or 0, `material_amount` = quantity x price. Description required, price and quantity not negative. Recorded in `invoice_line_items` like the rest, so the next invoice does not offer it again and item 64 can edit it.
3. **Migration:** widen the `invoice_line_items.kind` check to `material, prebuild, labour, custom`. Nothing else.

Done means (staging, admin@staging.test, a do-and-charge job): (1) Invoice actual costs > + One-off item, "Hire of scissor lift", 1, $350: the row shows with the Bill tick, the panel total goes up by $350; (2) Create invoice: the client's invoice page prints "Hire of scissor lift 1 x $350.00"; (3) Stock is unchanged (no draw, no new material); (4) the Xero breakdown on the invoice shows $350 more under Materials.

Touches: `public/js/project-invoice-actuals.js` (the button, the row, the payload; `?v=` bump in `project.html`), `netlify/functions/_shared/invoice-items.js` (kind `custom`), `netlify/functions/create-invoice.js` (accepts it), one migration (the kind check), `docs/PROJECT_SPEC.md` A22. Overlaps: item 64 (same panel, build 63 first in the same chat); item 62 touches `create-invoice.js` too (its stage move), different lines. Kind: feature (into `staging`, a weekday); migration yes (a check constraint); money yes (what the client is charged, typed by a person, checked on the server), stock no, RLS no, payroll no. Size: small (under a morning). Test on staging: admin@staging.test, J9002 or a new no-quote job, the four clicks above. Best model: Opus 5.5, effort high, because it is a known shape (one more item kind through the same pricing path) with a one-line migration.
