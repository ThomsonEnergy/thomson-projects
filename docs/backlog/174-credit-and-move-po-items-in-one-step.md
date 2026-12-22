# 174. Credit and move PO items in one step

**Status:** Planned 22 Dec 2026 (Cooper, after PO2031). Needs item 173 live first. Waiting on Cooper's 2 answers and yes.

**Stage:** waiting on you

**The problem (Cooper, 22 Dec 2026):** "give the option to just credit the materials and leave the labour etc." An item billed on the wrong job takes three trips today: open the invoice, work out the item's price, issue a credit note with the labour zeroed by hand, push it to Xero, go back to the PO and Move. And a credit note is dollars per stage, so the app cannot tell which item a part credit was for (item 173 only frees items once all of an invoice's materials are credited).

**What exists:** the Move and Send buttons on the PO (`js/po-send.js`, `po_lines_send`) show any refusal in a browser popup ("projects.thomsonenergy.com.au says"). The credit note form (`js/invoice-actions.js` `openIssueCreditNotePanel`) opens as a full credit of everything left on the invoice, one amount per stage, and says "push it to Xero separately". `create-credit-note.js` stores dollars per stage (`credit_note_claims`), Finance and Admin only. An invoice not yet in Xero and not paid can still have lines taken off (`update-invoice-lines.js`).

**The plan:**
1. **Credit notes remember their items.** New table `credit_note_lines` (credit note, invoice line, quantity, amount ex GST), RLS like `credit_note_claims` plus the "Active staff only" policy, an index on each FK. `create-credit-note.js` takes an optional list of invoice lines and works the amounts out itself from what the invoice billed for them (never from the page); they go in the stage's Materials figure, labour, STC and BSTC untouched. The Xero credit note lists the item names ("THRU ROOF EXHAUST FAN ... x1") instead of one "Materials credit" line.
2. **The rule learns items.** `_po_line_take_back` (as item 173 leaves it) also frees an item when a credit note names its invoice line, up to the quantity credited.
3. **The credit note form gets three choices** at the top, as a tab pill (`docs/MOTION.md` move 4): Everything (today's default), Materials only (labour, STC and BSTC go to 0), Pick items (the invoice's material lines with ticks; the amount fills itself).
4. **Move on a billed item opens a panel, not the popup.** It names the invoice and the job ("Billed on SI3034 (J7073): fan $594.50, reducer $17.40") and shows one button, the right one by itself:
   - invoice not in Xero and not paid: **Take them off SI3034 and move**: the lines come off the invoice (its total drops, the same edit as Invoice actual costs), then the move. No credit note needed.
   - in Xero or paid: **Credit $611.90 + GST on SI3034 and move**: a credit note for just those items (point 1), sent to Xero by itself, then the move. On a paid invoice the panel says it is left as account credit for the client (refunds stay on the invoice page). If the Xero push fails, the move still happens and the panel says to push the credit note from the invoice.
   - The button is a button to progress (`docs/MOTION.md` move 6): "Crediting... Moving... Done".
   - Not Finance or Admin: the panel says only Finance or Admin can credit it (answer 2 below).
5. **Both jobs say what happened.** J7073's feed: "Fan moved to J7105, credited on SI3034." J7105's feed and its costs list: "Fan from J7073 (credited on SI3034), ready to invoice." It is unbilled on J7105, so the next invoice there picks it up by itself, at J7105's own price.

**Questions for Cooper:**
1. Should every credit note go to Xero by itself, the invoice page's too, dropping the separate Push to Xero step? Suggested: yes, one less thing to remember (it is already shown before it is made). Say no if Jasper wants to check each one before Xero.
2. When a staff login hits a billed item: an **Ask Finance** button that sends Finance and Admin a bell with the PO link? Suggested: yes (otherwise they have to remember to tell someone).

**Done means:**
1. Admin on staging: an invoice not in Xero and not paid with a PO item on it. On the PO, Move the item to another job: a panel (not the popup) names the SI and J numbers and shows Take them off SI... and move. Press it: the invoice total drops by the item's price and the item shows on the new job, ready to invoice.
2. Mark a second such invoice paid, Move its item: the button reads Credit $... + GST on SI... and move. Press it: a credit note for just that item's price, labour untouched, and the item moves. Both job feeds have a line.
3. Invoice page, Issue credit note: Materials only zeroes labour, STC and BSTC; Pick items, tick one item, the amount fills itself.
4. An item credited through Pick items then moves from its PO with no popup.
5. Staff login: Move on a billed item shows Ask Finance; the finance login gets a bell with the PO link (if answer 2 is yes).

Touches: `project.html` (only the `?v=` of `invoice-actions.js`), `supabase-client.js` (only the `?v=` of `po-send.js` in `loadPoSend`), `invoices.html` (`?v=` only), `js/invoice-actions.js`, `js/po-send.js`, `netlify/functions/create-credit-note.js`, `netlify/functions/_shared/build-xero-credit-note-payload.js`, `netlify/functions/push-credit-note-to-xero.js`, `netlify/functions/update-invoice-lines.js` (take named lines off), new migration `supabase/migrations/20270204000000_credit_note_lines.sql` (table, policies, `_po_line_take_back`), spec A10 and A22.

Overlaps: item 173 first (same function, `_po_line_take_back`): this builds on it. Jasper's items 74, 103, 112 and 124 name `invoice-actions.js` but are already on staging, so no hold. Item 150 names it too and is still waiting on a yes. No open PR touches `po-send.js` or the credit note functions (checked 22 Dec 2026).

Kind: feature into `staging`; migration yes (one new table); money yes (credit notes), stock yes (moves), RLS yes (new table): back up `credit_notes` and `credit_note_claims` into `backups` before the production migration.

Size: large, about 4 to 5 hours of chat build time over 2 PRs (PR 1: points 1 to 3; PR 2: points 4 and 5). Owner time: the staging test, about 15 minutes.

Test on staging: admin@staging.test, finance@staging.test and staff@staging.test (password in `docs/STAGING.md`), then the Done means clicks. Staging has no Xero key unless one is entered in its Settings: mark the invoice paid to see the credit path; the Xero push failing there must not stop the move.

Simpler: crediting an item billed to the wrong job and moving it is one button on the PO, not three pages and a sum. Nobody works out an item's price, zeroes the labour by hand or remembers the Xero push, and the app picks between taking the line off and crediting it. Adds the three choices on the credit note form, because a credit note made on the invoice page can be for any reason and the app cannot guess which.

Best model: Fable 5.2, effort xhigh, because it changes credit notes (money), stock moves and a new table with RLS in one go.
