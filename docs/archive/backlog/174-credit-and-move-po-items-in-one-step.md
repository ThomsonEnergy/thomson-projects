# 174. Move PO items off a credited invoice, credit and move in one step

**Status:** Built 25 Dec 2026, on `staging` (PR 1413, migration 20270304000000). Live on release night. Spec A10 and A22.

**Stage:** on staging

**By:** Jasper

**The problem (Cooper, 22 Dec 2026):** PO2031 (IDEAL ELECTRICAL SUPPLIERS): the exhaust fan and the 150 to 100 reducer were received to J7073 and billed on SI3034. SI3034 was then credited back in full, and the items belong on J7105. Move (and Send 2 lines to...) stops with "THRU ROOF EXHAUST FAN 4POLE150MM C/W DEKTITE has already been invoiced to the client on J7073, so it cannot come off that job." A credited item should move. Then: "give the option to just credit the materials and leave the labour etc." Today an item billed on the wrong job takes three trips: open the invoice, work out the item's price, issue a credit note with the labour zeroed by hand, push it to Xero, go back to the PO and Move. Cooper, 22 Dec 2026: build it all together, one build (this was items 173 and 174).

**What exists (checked on production 22 Dec 2026):**
- SI3034 claimed $495.00 labour and $611.90 materials (fan $594.50, reducer $17.40). Its credit note of 21 Dec 2026 gave back $495.00 and $611.90 and is in Xero: nothing on it is still billed.
- The block is in one place, the database function `_po_line_take_back` (last written in migration 20261130000000): it refuses whenever any invoice line points at the item's job cost row, and never looks at credit notes. `po_move_line`, `po_lines_send`, `_po_line_unadd`, `po_line_set_tool` and supplier credit notes all go through it.
- Credit notes are dollars per stage (`credit_note_claims`: labour, materials, STC, BSTC), not lines, so the app cannot tell which item a part credit was for. `create-credit-note.js` is Finance and Admin only.
- The credit note form (`js/invoice-actions.js` `openIssueCreditNotePanel`) opens as a full credit of everything left on the invoice. A credit note is made in the app first; it reaches Xero only when Finance or Admin presses **Push to Xero** beside it on the invoice. Nothing pushes credit notes by themselves (only lead reward credits). On 22 Dec 2026 one of 5 credit notes was not in Xero: SI3014 (J7003), made 11 Dec.
- Any logged-in staff can Move PO lines (`po_lines_send`); refusals show in a browser popup ("projects.thomsonenergy.com.au says").
- An invoice not yet in Xero and not paid can still have lines taken off (`update-invoice-lines.js`).

**The plan (one branch, one PR):**
1. **A fully credited invoice frees its items.** New helper `_invoice_materials_credited(p_invoice)`: true when the credit notes on that invoice have given back all its materials (their Materials amounts add up to the invoice's Materials amount, to the cent; a legacy invoice with no stage claims uses its own Materials figure). Labour is never looked at, so a materials-only credit frees them. A plain function called only from inside the database: `set search_path = public`, execute revoked from public, anon and authenticated, the same as `_po_line_take_back`. PO2031 moves once this is live.
2. **Credit notes remember their items.** New table `credit_note_lines` (credit note, invoice line, quantity, amount ex GST), RLS like `credit_note_claims` plus the "Active staff only" policy, an index on each FK. `create-credit-note.js` takes an optional list of invoice lines and works the amounts out itself from what the invoice billed for them (never from the page); they go in the stage's Materials figure, labour, STC and BSTC untouched. When pushed, the Xero credit note lists the item names ("THRU ROOF EXHAUST FAN ... x1") instead of one "Materials credit" line.
3. **`_po_line_take_back` learns both rules:** an item is free when its invoice's materials are all credited (point 1) or a credit note names its invoice line, up to the quantity credited (point 2). The PO log says so: "THRU ROOF EXHAUST FAN ... came off J7073: SI3034 was credited back."
4. **The credit note form gets three choices** at the top, as a tab pill (`docs/MOTION.md` move 4): Everything (today's default), Materials only (labour, STC and BSTC go to 0), Pick items (the invoice's material lines with ticks; the amount fills itself).
5. **Move on a billed item opens a panel, not the popup.** It names the invoice and the job ("Billed on SI3034 (J7073): fan $594.50, reducer $17.40") and shows one button, the right one by itself:
   - invoice not in Xero and not paid: **Take them off SI3034 and move**: the lines come off the invoice (its total drops, the same edit as Invoice actual costs), then the move. No credit note needed.
   - in Xero or paid: **Credit $611.90 + GST on SI3034 and move**: a credit note for just those items (point 2), then the move. It reaches Xero the same way as today (Cooper, 22 Dec 2026: keep the push as it is): it waits on the invoice with its Push to Xero button, and the panel ends on "Credit note made: push it to Xero from SI3034" with a link to the invoice. On a paid invoice the panel says it is left as account credit for the client (refunds stay on the invoice page).
   - invoice only part credited the old way and no item named: the panel shows the dollars of materials still billed and the Credit button for these items.
   - The button is a button to progress (`docs/MOTION.md` move 6): "Crediting... Moving... Done".
6. **Ask Finance** (Cooper, 22 Dec 2026: yes): a login that is not Finance or Admin sees the panel with "Only Finance or Admin can credit SI3034" and an **Ask Finance** button. Nobody is locked out: the item stays on J7073 until it is done, and the rest of the PO (other lines, receiving, bills) works as normal. The ask is saved on the PO line (where it is going, who asked, when; one column, cleared by the move) so the PO shows "Waiting on Finance: credit SI3034 to move the fan to J7105" and nobody asks twice. Finance and Admin get a bell with the PO link; it opens the panel with the job already picked, so it is one press. The asker gets a bell when it has moved. Any Finance or Admin login can do it, whoever was asked.
7. **Both jobs say what happened.** J7073's feed: "Fan moved to J7105, credited on SI3034." J7105's feed and its costs list: "Fan from J7073 (credited on SI3034), ready to invoice." It is unbilled on J7105, so the next invoice there picks it up by itself, at J7105's own price.
8. SI3034 itself is not changed: its lines keep their text and prices. Its link to the moved cost row clears by itself (the existing `on delete set null`).

**Done means:**
1. Admin on staging: a job with a PO item on an invoice, credit note the invoice's materials only (Materials only choice: labour, STC and BSTC go to 0). Move the PO item to another job: it goes through and lands on the new job, ready to invoice; the PO Log says it came off after the credit.
2. An invoice not in Xero and not paid with a PO item on it: Move opens the panel (not the popup) with Take them off SI... and move. Press it: the invoice total drops by the item's price and the item moves.
3. Mark a second such invoice paid, Move its item: Credit $... + GST on SI... and move. Press it: a credit note for just that item, labour untouched, waiting on the invoice with Push to Xero; the item moves; both job feeds have a line.
4. Invoice page, Issue credit note, Pick items: tick one item, the amount fills itself; that item then moves from its PO with no popup.
5. Staff login: Move on a billed item shows Ask Finance; the PO shows Waiting on Finance; the finance login gets a bell, presses the one button, and the staff login gets a bell that it moved.
6. A line on no invoice moves as before.

Touches: `project.html` (only the `?v=` of `invoice-actions.js`), `supabase-client.js` (only the `?v=` of `po-send.js` in `loadPoSend`), `invoices.html` and `purchase-order.html` (`?v=` only), `js/invoice-actions.js`, `js/po-send.js`, `netlify/functions/create-credit-note.js`, `netlify/functions/_shared/build-xero-credit-note-payload.js`, `netlify/functions/update-invoice-lines.js` (take named lines off), new migration `supabase/migrations/20270304000000_po_move_off_credited_invoice.sql` (`_invoice_materials_credited`, `credit_note_lines`, the ask column on `purchase_order_line_items`, `_po_line_take_back`), spec A10 and A22.

Overlaps: none that hold it. Migration number 20270205000000 (22 Dec 2026): 168 holds 20270203000000 and 171 holds 20270204000000; check again at build time (`CLAUDE.md` Migrations 7). No file shared with batches 158, 161 or 170. No open PR or unmerged branch touches `_po_line_take_back`, `po-send.js` or the credit note functions (checked 22 Dec 2026: PR 935, Jasper's item 157, only bumps one `?v=` on `purchase-order.html`). Jasper's items 74, 103, 112 and 124 name `invoice-actions.js` but are already on staging. Item 150 names it too and is waiting on a yes.

Kind: feature into `staging` (built together, Cooper 22 Dec 2026), so PO2031 moves after release night unless Cooper says "upload this straight to the site". Migration yes (one new table, one new column, two functions); money yes (credit notes), stock yes (moves), RLS yes (new table): back up `credit_notes` and `credit_note_claims` into `backups` before the production migration.

Size: large, about 5 hours of chat build time, 1 PR. Owner time: the staging test, about 15 minutes.

Test on staging: admin@staging.test, finance@staging.test and staff@staging.test (password in `docs/STAGING.md`), then the Done means clicks. No Xero key is needed: credit notes are made in the app and wait for Push to Xero.

Simpler: moving an item billed to the wrong job is one button on the PO, not three pages and a sum, and a credit note made for any reason no longer traps the items on the job. Nobody works out an item's price or zeroes the labour by hand, and the app picks between taking the line off and crediting it. Adds the three choices on the credit note form, because a credit note made on the invoice page can be for any reason and the app cannot guess which; the Push to Xero step stays by Cooper's choice.

Best model: Fable 5.2, effort xhigh, because it changes credit notes (money), stock moves and a new table with RLS in one go.

**As built (25 Dec 2026, Jasper's chat), where it differs from the plan:**
- Migration is 20270304000000 (20270205000000 was behind what staging had already run).
- Take them off and move goes through `update-invoice-lines.js` as planned, but by its own database function (`invoice_take_lines_off`) so the invoice's other lines are not priced again. It is offered only for whole lines on an invoice with no credit note, when something is left on the invoice; otherwise the button is the credit one.
- The credited rule is checked stage by stage, not only invoice wide, so an item on a fully credited stage is free even when another stage of the invoice is not.
- A named credit is capped at what the stage still has billed after earlier dollar-only credit notes.
- In Xero the item names go on the stage's one Materials credit line (not a line an item), so Xero's GST matches the app to the cent.
- The note "from J7073 (credited on SI3034), ready to invoice" is in the new job's feed, not also on its costs list (no change to the costs list).
- Two more functions than the plan listed: `po_lines_billed` (what the panel shows) and `po_lines_ask_finance`. `supabase-client.js` gained 5 lines (the Waiting on Finance note on a PO line and the bell link).
- Button to progress (`docs/MOTION.md` move 6) had no code yet: written once as `btnProgress` in `motion.js`.
- Asked for one place at a time: a billed line split between two places in one send asks Finance for the first place only.
- From the fresh review (25 Dec 2026): `po_lines_billed` tries the move before any credit is offered and puts it back, so no credit note is made for a move that cannot happen; a trigger on `credit_note_lines` stops two presses crediting one item twice; an invoice line that bills more than the job was costed is credited whole.
- Known and left: an item billed at $0 on an invoice in Xero still cannot move; Edit amounts on an invoice not in Xero that carries a named credit note forgets which items it named.

