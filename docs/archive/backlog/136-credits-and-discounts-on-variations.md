# 136. Credits and discounts on variations

**Status:** Live 10 Dec 2026 (owner: "push it to main"), PR 782, production migration 20270104000000 after a backup (`backup_20261210_variation_materials`, `backup_20261210_variation_entries`). Not clicked through on staging first.

**Summary:** A variation can carry a credit (a material at a minus quantity), a dollar discount or a percentage off its total, and can come out negative overall as long as the job still has that much left to invoice.

**Asked by the owner (9 Dec 2026):** "In variations we need to be able to add negative amounts of material for credits and discounts", "allow us to discount a percentage of the total", and a variation may be negative overall: "as long as the invoice hasn't been fully sent, if they've only had a deposit invoice, then it wouldn't need credit from zero".

**What stops it now.** The fixed-price editor (`min="0"`, lines at or below 0 dropped), `_shared/fixed-variation-lines.js` (drops any line with amount at or below $0), `approve-variation.js` (total must be above 0), the `job_variation_materials` check `quantity > 0`, `variation_material_add` ("Enter the quantity"), `bill-variations.js` (total at or below 0 refused), `create-invoice.js` (no negative claim parts), the claim panel (lists only stages with something left above 0) and the Xero payload (lines only when above 0).

**Plan.**
1. Credit lines. A Materials line on a fixed-price variation, and a Stock, prebuild or other item on a do-and-charge variation, takes a minus quantity. Priced like the charge it reverses (cost x markup). Money only: a credit never moves Warehouse stock, adding or removing it (owner's yes).
2. Discounts. "+ Discount" on both kinds (pricing roles): a description and either dollars ex GST or a percent of the variation's total. No markup on a discount. A percent is worked out on the server from the other lines every time the variation is priced, and comes off labour and materials in proportion.
3. A variation may total less than $0 (a credit variation). It is saved, sent, signed and approved like any other and becomes a stage with a minus amount. The server refuses it when the credit is more than what the job has left to invoice (then it needs a credit note, as now).
4. Invoicing a credit stage. Nothing to tick: the credit comes off, in full, the first invoice on the job big enough to hold it, and always off the final one. An invoice still never totals $0 or less. Xero gets it as a minus line on that invoice.
5. Minus lines show in red with a minus sign in the editor, the Variations tab, the client's variation page, the PDFs and the invoice.

**Migration** `20270104000000_variation_credits.sql`: `job_variation_materials` quantity check becomes `<> 0`, kind gains `discount`, new column `discount_percent` with a check; added during the build and waiting on the owner's yes: the insert, update and delete policies let staff outside the pricing roles write Stock and prebuild rows at a quantity above zero only (a discount or a credit is Admin, Finance or Sales only), a check that a credit row never counts as having taken stock, and `job_material_costs` leaves credit lines out of the job's cost; `variation_material_add` allows a minus quantity and skips the stock step for it. Money and stock: backup before production.

**How it was built (differences from the plan):** the minus is a line type, not a typed minus sign (a phone's number pad has none): "Credit" in the fixed-price editor, a "Credit" tick in the Stock picker. A credit stage always comes off whole. Tested 9 Dec 2026 with 12 unit checks on the sums, 18 database checks on a scratch Postgres with every migration applied, and the editor in a real browser; not yet clicked through on staging.

**Done means**
1. Fixed-price variation with 10 x cable and -2 x isolator: the total drops by the isolators' sell price and the client page shows the minus line.
2. "+ Discount" of $200, and of 10%, each take exactly that off the total.
3. A variation of -$1,000 on a job with only its deposit invoiced saves, is approved, and the next invoice is $1,000 (ex GST) lighter with a minus line.
4. The same variation on a job with less than $1,000 left to invoice is refused with a plain message.
5. Do-and-charge: add -1 of a Stock item, the Warehouse count does not move; remove it, still no move. A plus quantity takes stock out as today.

Touches: `project.html`, `quote.html`, `invoice.html`, `js/supabase-client.js` (version numbers only), `js/variation-fixed-editor.js`, `js/invoice-claim.js`, `js/stock-picker.js`, `_shared/fixed-variation-lines.js`, `_shared/variation-lines.js`, `_shared/approve-variation.js`, `_shared/build-xero-invoice-payload.js`, `_shared/variation-discount.js` (new), `_shared/credit-room.js` (new), `_shared/job-plan.js`, `accept-variation.js`, `price-variations.js`, `create-variation.js`, `bill-variations.js`, `create-invoice.js`, migration `20270104000000_variation_credits.sql`.
