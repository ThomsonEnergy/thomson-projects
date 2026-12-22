# 173. Move PO items off a job once their invoice is credited back

**Status:** Planned 22 Dec 2026 (Cooper asked, after PO2031). Waiting on Cooper's yes. Item 174 builds the friendlier flow on it.

**Stage:** waiting on you

**The problem (Cooper, 22 Dec 2026):** PO2031 (IDEAL ELECTRICAL SUPPLIERS): the exhaust fan and the 150 to 100 reducer were received to J7073 and billed on SI3034. SI3034 was then credited back in full, and the items belong on J7105. Move (and Send 2 lines to...) stops with "THRU ROOF EXHAUST FAN 4POLE150MM C/W DEKTITE has already been invoiced to the client on J7073, so it cannot come off that job." A credited item should move.

**What exists (checked on production 22 Dec 2026):**
- SI3034 claimed $495.00 labour and $611.90 materials (fan $594.50, reducer $17.40). Credit note of 21 Dec 2026 gave back $495.00 and $611.90: nothing on it is still billed.
- The block is in one place, the database function `_po_line_take_back` (last written in migration 20261130000000): it refuses whenever any invoice line points at the item's job cost row, and never looks at credit notes. `po_move_line`, `po_lines_send`, `_po_line_unadd`, `po_line_set_tool` and supplier credit notes all go through it, so one fix covers every way an item comes off a job.
- Credit notes are dollar amounts per stage (`credit_note_claims`: labour, materials, STC), not lines, so the app cannot tell which item a part credit was for.

**The plan (one migration, no page changes):**
1. New migration `20270203000000_po_move_off_credited_invoice.sql` (next free number on `main`, `staging` and the open PRs on 22 Dec 2026) writes `_po_line_take_back` again, the same as now except the invoiced check.
2. New helper `_invoice_materials_credited(p_invoice)`: true when the credit notes on that invoice have given back all its materials (their Materials amounts add up to the invoice's Materials amount, to the cent; a legacy invoice with no stage claims uses its own Materials figure). A plain function called only from inside the database: `set search_path = public`, execute revoked from public, anon and authenticated, the same as `_po_line_take_back`.
3. The check becomes: the item is still billed only if it is on an invoice whose materials are not all credited back. A fully credited invoice frees it, and the move runs as any other: the cost comes off J7073, lands on J7105 (or stock, a van, tools) and can be billed there.
4. The PO log says so: "THRU ROOF EXHAUST FAN ... came off J7073: SI3034 was credited back."
5. Still blocked when only part of the invoice was credited, with plainer words: "THRU ROOF EXHAUST FAN ... is billed on SI3034 (J7073), which still has $17.40 ex GST of materials not credited back. Credit note the rest of SI3034's materials, then move it." The invoice number and the dollars say exactly what to do next.
6. SI3034 itself is not changed: its lines keep their text and prices (the invoice and its credit note are already in Xero). Its link to the moved cost row clears by itself (the existing `on delete set null`), so a later look at SI3034 shows the lines as plain text.

After the migration is on production, Cooper presses Move on PO2031 again and it goes through: no data fix by hand.

A credit note for the materials only (labour, STC and BSTC left alone) already frees the items under this rule: it never looks at labour. Item 174 adds the button that makes that credit for just the items being moved.

**Done means:**
1. Admin login on staging: a job with a PO line received to it, invoice the job with that material, then Move the PO line to another job: it is refused with the message naming the SI number and the dollars of materials not credited back.
2. Credit note that invoice for all its materials, Move again: it goes through; the item shows on the new job's costs (unbilled, ready to invoice) and is gone from the first job.
3. The PO's Log shows "came off J... : SI... was credited back."
4. A second invoice credited for only part of its materials: Move is still refused, and the message shows what is left to credit.
5. A line on no invoice moves as before.

Touches: new migration `supabase/migrations/20270203000000_po_move_off_credited_invoice.sql` (`_po_line_take_back`, new `_invoice_materials_credited`), spec A10 (the Move rule).

Overlaps: none. No open PR or unmerged branch touches `_po_line_take_back` or the PO move functions (checked 22 Dec 2026: PR 935, Jasper's item 157, only bumps one `?v=` on `purchase-order.html`; PR 475, item 84, is from November and does not change this function). Items 49, 121 and 127 name `purchase-order.html` but are not building.

Kind: bug fix straight into `main`; migration yes (a function only, no table or data change); stock yes (it moves job costs and stock). No table backup needed: no rows are changed by the migration, and the current function is in migration 20261130000000 if it ever has to go back.

Size: small, under an hour of chat build time, 1 PR. Owner time: the yes to the SQL and pressing Move on PO2031 again, about 5 minutes.

Test on staging: admin@staging.test (password in `docs/STAGING.md`), then the Done means clicks. The credit note is made in the app without Xero, so no key is needed.

Simpler: nobody has to ask Claude for a hand data fix when an item was billed to the wrong job: credit the invoice, press Move, done. When the move still cannot happen, the message says which invoice and how much is left to credit. Adds no button or setting.

Best model: Opus 5.5, effort xhigh, because it is a one-function fix with a known cause, but it changes how stock and job costs move.
