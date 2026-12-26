# 233. Variations: billing and stock in one database step

**Status:** Idea, 26 Dec 2026 (Jasper). Found by the review of item 192 (PR 1420). Needs a plan; money and stock, so Jasper's.

**Stage:** idea

**Summary:** Close the last gaps where a variation's materials, stock count or invoice figure can drift when two people act in the same second or a browser writes a row directly

**The idea:** item 192 moved prices and quantities onto the server. These older paths around them are still open. None has been seen to go wrong; each needs two things at the same moment or a hand-made request.

1. **Billing is several separate writes** (`bill-variations.js`): it reads the lines, then writes the stage, its line items and the stock usage one after the other, without holding the variation. A quantity changed in that second leaves the row at 8 and the invoice at 5. Fix: one database function that locks the variation, prices its stage and writes the rows, all or nothing. (Item 192 added a check that the total billed is the total the panel showed, which catches a change made before Create invoice is pressed, not one made during it.)
2. **A browser can insert or delete a material row directly** (the insert and delete rules of migration 20270104000000). A hand-made insert can say `stock_deducted = true` when nothing left the shelf, and removing it then adds stock that never existed; a direct delete removes a row without putting its stock back. The page only inserts Other items and discounts and never deletes directly. Fix: the insert rule only for those two kinds and pricing roles, no direct delete.
3. **`variation_material_add` accepts a quantity that is not a number** (`'NaN'`). Fix: the same "not (abs(q) <= 1000000)" test the quantity function uses.
4. **Lock order.** `variation_material_delete` locks the row, then the count; `variation_material_set_quantity` and `variation_material_add` lock the Stock item first. Two people on the same Stock item can make the database turn one away (an error, never a wrong count). Fix: delete locks the Stock item first.
5. **Deleting a whole variation** (`delete-variation.js`) reads the quantities, then deletes and puts stock back in separate calls. A quantity changed in between puts the old amount back. Fix: one function for the delete and the stock return.
6. **The client's variation page receives each line's cost and markup** in its data (`get_variation_by_token` hands out `fixed_lines` whole, less the note). Not shown, but readable in the browser. Fix: hand out description, quantity and amount only.
7. **Notes on an approved quoted line** are saved by reading the lines and writing them back (`create-variation.js`, `lineNotes`): two people pressing Save changes on the same approved variation in the same second could put an older set of lines back on the entry (the stage keeps the right price). Fix: do it in the database function.
8. **A prebuild's components cannot be priced for one variation.** The old invoice panel had a box per component; the worksheet prices a prebuild from the Prebuilds page only. If wanted, it needs a key that survives a prebuild being edited (its components get new ids on every save).

Touches: `netlify/functions/bill-variations.js`, `netlify/functions/delete-variation.js`, `netlify/functions/create-variation.js`, `public/js/variations-worksheet.js`, a migration (`variation_material_add`, `variation_material_delete`, `get_variation_by_token`, the rules on `job_variation_materials`, a new billing function).

Kind: bug fix. Migration yes. Money yes, stock yes, RLS yes: a backup before the production migration.
