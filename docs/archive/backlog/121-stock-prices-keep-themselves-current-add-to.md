# 121. Stock prices keep themselves current; Add to Stock from every screen

**Status:** Live. Built 2 Dec 2026 (PR 686), migration 20261226000000 on production. Spec A11b.

**Stage:** live

**By:** Jasper

**Summary:** Stock prices follow every supplier bill, price list and typed cost, each supplier's price and the stock on hand show wherever an item is picked, and any item typed onto a PO, bill, invoice, variation or quote can be added to Stock from that screen by anyone

**Status in full (as written 3 Dec 2026):** **On `staging` 2 Dec 2026 (PR 686 merged, owner: "Yes to all"), waiting for release night** (migration 20261226000000 on production then, after the backup)

**High lead time:** Y (migration with a backfill; backup of `materials`, `material_supplier_links`, `price_changes` and `supplier_price_items` before production) · **Depends on:** Items 84 and 87 touch the same bill functions: build them after this merges

**Was headed:** Stock prices that keep themselves current, and Add to Stock from every screen (checked 30 Nov 2026, yes given 30 Nov 2026)

**On `staging` since 2 Dec 2026 (PR 686 merged; owner: "Yes to all"). Waiting for release night: backup of `materials`, `material_supplier_links`, `price_changes` and `supplier_price_items`, then migration 20261226000000 on production.** How it works is in `docs/PROJECT_SPEC.md` A11b ("Prices from every bill, list and typed cost"). Proved: 105 checks on a scratch database built from every migration (the migration is safe to run twice), 41 clicks in a local browser on stand-in data, `npm run check` green. An independent review of the diff found 8 faults, all fixed and each with its own test (wrong item from a supplier's all-digit code, typed steps walking a price, cable divided twice, the office's cost overwritten, a billed variation counted twice, a scanned PO line losing its part number, `supplier_bill_price_lines` callable by a login, field staff unable to read suppliers).

What differs from the plan below, so nobody is surprised:
- **Add to Stock on a quote is in the "Add material or prebuild" picker** ("+ Add ... to Stock" under the search), not a control on every typed quote line: a quote line has no link to a Stock item, and `project.html` takes no new inline code. The quote, variation and invoice pickers are now one picker (`js/stock-picker.js`).
- **Emailed bills, Save bill (one tap)**: no per-line control was added. Every part on the bill that is not in Stock is remembered for that supplier, and the price lands when the item is added later (from the PO line's menu, or anywhere with that part number). The bill review screen keeps its "+ Create as new material".
- **Uploading the supplier's invoice against a PO stays with the office** (it is the bill review screen, where bill lines are decided). Staff have the scan on Create PO.
- **A supplier's own all-digit stock code never becomes the item's own part number** (13350 was how BAT 8.0 took another product's price). It stays on that supplier's link.
- **All materials on a variation now count in the job's cost**, not only the one-off item: a Stock item taken for a variation wrote no usage row either.
- **Found and fixed on the way**: the Price lists page counted waiting changes that came from a bill but never drew them; typing the same big price twice would have listed two waiting changes; **a field staff login could not pick a supplier on Create PO at all** (the suppliers table is the office's), so supplier POs from staff never worked: they now read supplier names and can name a new one, which is marked for the office to check.
- **Field staff now see each supplier's last price in the PO picker** (they already read every item's cost price). Say if the picker should show staff only the price of the supplier the PO is going to.
- **Upload pricelist** asks whose list it is (Stock and Suppliers pages) and takes a spreadsheet. The 1 Dec 2026 uploads failed because the old button could only read a PDF or photo and was given a spreadsheet; the PDF that did read gave 1,899 rows in a panel nobody could use.
- **The 1 Dec list of 7 missed bill lines is backfilled by the migration** through the same 20% rule (a big move waits under Price lists, To check).

Still the owner's, after release: the 48 emailed bills waiting in To check (item 84 is the fix), and part numbers on the roughly 210 older Stock items, which now fill in by themselves as bills and typed PO lines arrive.

Original plan, kept for the record. Building in: `claude/invoiced-jobs-profit-display-v25ng0`, after item 120 has merged (owner, 30 Nov 2026: "Yes build all"). Added by the owner the same day: "I want staff to be able to do everything with pos", so every purchase order step (create, add, edit the lines, Add to Stock, scan a receipt, receive, undo, close) is open to field staff, not only Admin, Finance and Sales. And: "Batt 8 is discontinued so delete it we are using the batt 10 now", so the wrong price in point 1 is settled by removing the Stock item, not by Undo.

**Staff and purchase orders (owner, 1 Dec 2026: "So everything except close").** Field staff do every purchase order step, prices included, except closing one, because closing a PO is what approves its bills for payment. Where each step stands today (read from the live functions and the PO page, 1 Dec 2026):
- Already open to everyone: create a PO, + Add an item, receive a line, move a line, mark a back order, paid on the spot, a stock PO from the Warehouse or a van, scan a part.
- Office only today, opened to staff by this build: **Edit the lines** (names, quantities, unit costs: the PO page shows it to Admin, Finance and Sales), **delete a line** (`po_line_delete`), **Add to Stock** (`po_line_add_to_stock`), **mark a line as a tool** (`po_line_set_tool`), **Undo received** on an open PO (already allowed there by the function; the menu hint is the only gate), and saving a PO from a **scanned receipt** (`supplier_bill_save_review` allows it, `supplier_bill_price_lines` then refuses: the fault in point 8).
- **Closing changes the other way.** `po_set_closed` has no role check when closing today, so a field staff login can close a PO now and approve its bills. After this build closing is Admin, Finance and Sales only (reopening stays Admin and Finance), on the page and in the function.
- Not purchase order steps, so they stay with the office: deciding on a bill's lines, moving or removing a bill, approving and paying bills, setting which supplier an item is bought from.

Owner, 30 Nov 2026: "Can you confirm that when a new invoice comes in or a pricelist is scanned that it updates those prices (part numbers match) also stocked items show different price for each supplier that supplies the item and if we have any stock etc. make sure it's always checking 1. Invoices to update to. 2. Pricelists to update to 3. Us putting their cost into an invoice. Also from any point that someone can put an item in a po or invoice allow them to add that item to stock clock out page, new po, editing po, wherever else. Check the whole app and ensure it's possible."

**Checked read only on production and in the code, 30 Nov 2026. Short answer: the rule is built (A11b, `material_supplier_price_set`) and works when it has something to match on, but almost nothing is feeding it.**

What works:
- A saved bill sets that supplier's price on every line linked to a Stock item (bill DD350171, 5 Nov: 4 of 4 lines). Every bill save goes through it: reviewed, one tap, automatic, scan to PO (`supplier_bill_price_lines`).
- An emailed price list is kept line by line per supplier (`supplier_price_items`: 1,105 lines from 4 suppliers, newest 17 Nov) and updates linked items (under 20% now, 20% or more waits).
- Each supplier's last price, part number, date and source show on the Stock item's edit panel, the cheapest marked.

What does not, worst first:
1. **A wrong price is live.** `[SigenStor BAT 8.0]` was matched by a person on 17 Nov to Energy Spurt's "Sigen Battery 5 kWh" line, so its cost went from $3,632 to $1,879. It also carries a Solar Juice price of $6,999 (bill part 13350) that looks like a different product. Fix: Price lists, Changes made, Undo on that row. Waiting on the owner.
2. **No bill has updated a price since 5 Nov.** 19 bills saved since then, 64 lines, 43 with a part number, none linked to a Stock item at the moment of saving, so nothing was priced. 7 of those lines are items in Stock today (added from the PO line when it was received): the bill's part number and that supplier's price were never put on them (`_po_line_autolink` and `po_line_add_to_stock` copy the name and cost only; `supplier_bill_price_lines` skips a bill line whose PO line is the Stock item).
3. **48 emailed bills are waiting in To check** (oldest 30 Oct: Ideal 11, MM Electrical 10, Tradezone 9, supplier not recognised 10, others 8). Nothing on them reaches a price until they are saved. Item 84 (bills that save themselves) is the fix.
4. **Price lists reach 5 items.** A list line updates only an item it is linked to. 210 of 265 Stock items have no part number (everything made before November), only 8 have any supplier link, and none of the 1,105 list lines matches a Stock part number. A bill or list line for an item not in Stock is not remembered against the part number for later.
5. **The old "Upload pricelist" button on a supplier's page** writes the cost straight onto the item (`supplier-detail.html`): no part number, no supplier price row, no 20% check, no undo.
6. **A cost we type goes nowhere.** A one-off item on a customer invoice (cost each) is not in Stock and sets no price. A cost typed on a PO line reaches Stock only when that line makes a new Stock item; it never updates an existing item or a supplier's price. A PO line has no part number column at all, so a typed or scanned part number is dropped.
7. **Each supplier's price shows in one place only** (the Stock edit panel). The pickers on a PO, quote and invoice show one cost and the total on hand: no price per supplier, no count per place. A PO to supplier X fills the item's general cost, not X's price. Only one item has two suppliers priced today.
8. **A field staff member's "Scan the invoice or receipt" on Create PO fails at Save** (read from the live functions, not run): `supplier_bill_save_review` lets anyone save a scan-made PO, then calls `supplier_bill_price_lines`, which refuses anyone who is not Admin, Finance or Sales. Only admins have made a PO from a scan so far.

**Add to Stock, screen by screen (every place an item can be typed in):**
- Yes, anyone: clock-out and Used stock on My Day ("Not in Stock? + Add it", photo of the label); Scan a part on the Stock page and a van page.
- Yes, Admin, Finance and Sales only: + Add material on the Stock page; "Add to Stock" in a PO line's menu (no part number saved); "+ Create as new material" on the supplier bill review; the old Upload pricelist.
- Automatic: a PO line received to the Warehouse or a van is linked to the Stock item with exactly that name or added to Stock. Not when it is received to a job.
- No: the Create PO panels (job, Purchase orders, Stock, van), + Add an item and Edit the lines on a PO, Scan the invoice or receipt, Save bill on Emailed bills, the one-off item on an invoice, "+ Other item (not in Stock)" on a variation, quote and Edit stages lines (the picker copies the name and cost only), supplier quote (RFQ) lines, prebuild components.

**Plan (one build, waiting on yes):**
- A one-off item typed onto a variation ("+ Other item (not in Stock)") counts in the job's cost the way a one-off invoice item now does (left over from item 120: `job_material_costs` does not read `job_variation_materials` yet).
- One rule for every price: a supplier's price lands on the item, with its part number, from a bill line (through the PO line when that is the Stock item, and when the item is added to Stock after the bill), a price list line, and a cost we type on a PO line or a one-off invoice item (typed costs treated like a list price: a $0 item or a move under 20% now, 20% or more waits under Changes made). The 7 missed lines are backfilled.
- Bill and list lines for parts not in Stock are remembered per supplier by part number, so an item added to Stock later has every supplier's price beside it from the start.
- The old Upload pricelist goes through the same reader and rule as an emailed list; its own code is deleted.
- Wherever an item is picked (PO, quote, invoice, variation, used stock): on hand and where, each supplier's price and date, the cheapest marked. A PO to a supplier uses that supplier's price.
- One "Add to Stock" control, the same panel in its own file, on every line that is not a Stock item, on every screen in the No list above, for every role (a person who cannot see prices makes it at $0, Needs a price, as clock-out does today), with a part number box and the photo of the label. PO lines keep the part number.
- Fixes: field staff can save a scan-made PO; a confirm that would move a price 20% or more shows both names and both prices in full before it applies.

Done means: saving a bill whose line is a typed PO line that is a Stock item puts the bill's part number and that supplier's price on the item; an emailed list with that part number then updates it with no question; a one-off item on an invoice can be ticked into Stock and its cost shows as that supplier's price; a staff login adds a typed item to Stock from Create PO and from Edit stages; the picker on a PO shows two suppliers' prices and the count in each place; a staff login saves a PO from a scanned receipt.

Touches: `js/supabase-client.js` (the PO line row, the Add to Stock panel, the picker: moved out to their own files as they are touched), `project.html` (wiring only), `purchase-order.html`, `purchase-orders.html`, `stock.html`, `vehicle-stock.html`, `supplier-bills.html`, `supplier-detail.html`, `js/stock-picker.js`, `js/po-scan.js`, `js/project-invoice-actuals.js`, `js/supplier-quotes.js`, `js/prebuild-form.js`, `js/variation-fixed-editor.js`, a new `js/add-to-stock.js`, `_shared/invoice-items.js`, `create-invoice.js`, `update-invoice-lines.js`, `_shared/supplier-bill-intake.js`, `_shared/price-list-intake.js`, one migration (`purchase_order_line_items.part_number`, `supplier_bill_price_lines`, `_po_line_autolink`, `po_line_add_to_stock`, a new add function for any role, the backfill).
Overlaps: item 84 (bills that save themselves) and item 87 (a bill line takes over the typed PO line) work on the same bill functions: build them in the same chat as this. Item 120 changes the same one-off invoice lines (their cost into the job). `claude/sleepy-carson-kpbe9s` (item 109) touches `project.html`.
Kind: feature, into `staging`. Three fixes can go to `main` first on the owner's word: the BAT 8.0 price, staff scan to PO, and bill part numbers onto Stock items. Migration: yes. Money, stock, RLS or payroll: yes, stock and prices (backup of `materials` and `material_supplier_links` before the production migration).
Size: large (two to three days).
Test on staging: admin@staging.test for bills, lists and the picker; a staff login for Add to Stock from Create PO and the scan; needs the AI key on staging for the bill and list readers.
Simpler: nobody has to remember to put a part number on a Stock item, re-key a price from a bill, or go to the Stock page to add something they just typed on a PO; the price and the part number arrive with the paperwork. No toggle added.
Best model: the top model in CLAUDE.md's list, effort xhigh, because it changes stock and price functions with a migration and a backfill.

**Added 2 Dec 2026 (owner, B9 from the walkthrough): the bill reader looks harder for our PO.** MM Electrical bills carry "Customer PO" and "Customer job number" boxes; the counter staff type "PO2XXX" or the job number (45) instead of the PO number, so the bill matches nothing. The reader (`supplier-invoice-ai.js`) reads one field, `our_order_reference`. Change: it also reads the customer job or site reference and every other place a reference is printed (header boxes, delivery notes, line comments), a placeholder such as "2XXX" counts as no PO number, and `matchPurchaseOrder` (`supplier-bill-intake.js`) uses a J number on the bill: one open PO for that supplier on that job is a sure match, more than one are listed first. Same files as items 84 and 87, so it is built with this item.
