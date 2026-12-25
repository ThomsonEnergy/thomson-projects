# 127. PO extras: add to an unsent PO, billed not delivered tag, one scan path

**Status:** Three small things left.

**Stage:** planned

The three things left are listed at the foot.

**Title until 23 Dec 2026:** A photo of the delivery note receives the PO (the title now names only what is left; the live parts are below and in `docs/spec/`)

**Summary:** Gear arrives, the apprentice photographs the delivery note: the app finds the PO, receives what came, marks the rest back ordered, files the note and links the invoice named on it. One PO can be for several jobs and Stock. Fixed or open PO, marking back orders by hand and the separate Close step go.

**Owner, 6 Dec 2026** (with a photo of a Tradezone note, "Delivery for Invoice N52559"): "When gear comes into the shed the apprentices need to say the gear has been delivered and assign to stock or PO. We receive these delivery notes with all gear. We should be able to take a pic of a delivery note and attach it to the PO and then it shows what's delivered and what's back ordered. Assigns the matching supplier invoice automatically. Plan how this will work and check the whole PO process and make it user friendly and delete parts that make it more difficult than it needs to be. Note that a PO to a supplier will be made that could be needed at 3 or 4 different jobs and some will go to stock, so a way that does that simply would be good."

## How POs are really used (production, read only, 6 Dec 2026)

- 55 POs in 60 days. Only 6 are closed. 15 have everything received and were never closed (closing is what approves the bill). 34 still say Ordered with nothing received, 46 lines waiting.
- No line has ever been marked back ordered.
- 16 POs have no lines. 25 are Open type, 30 Fixed: the choice is a coin toss.
- 8 POs had lines moved to another job or Stock after the fact.
- 61 emailed bills sit in To check, the oldest from 30 Oct. Bills that save themselves were never switched on.
- A line is received all or nothing: 7 ordered, 2 arrived cannot be recorded.
- The reader already knows a delivery note from a bill, but a note is only put aside: it receives nothing.

## How it will work

**A. Gear arrived (the apprentice, on a phone)**
1. One button, **Gear arrived**, on Home, My Day and the Purchase Orders page. It opens the camera.
2. Photograph the delivery note. The app reads the supplier, our PO number, the invoice number and every line: part number, ordered, back ordered, already supplied, this delivery.
3. It finds the PO: our PO number on the note, or that supplier's open PO whose part numbers match. Sure: goes straight to step 4. Not sure: a short list of that supplier's open POs to tap. No PO at all (ordered online or at the counter): **No PO for this** makes one from the note.
4. One screen: every line that came, ticked, with how many and where it goes (the job, Stock or a van, already set on the PO). What did not come shows amber **Back ordered: 5 of 7**. A wrong count is tapped and changed. One button: **Receive 14 lines**.
5. Done. The PO shows per line "2 of 7 arrived, 5 back ordered", the note's photo sits on the PO under **Deliveries** (date, who, photo), and the office sees the PO as Part received.
6. A second delivery is the same photo again: the app adds only what is new, using the note's own "already supplied" column to stop a double count.

**B. The invoice links itself**
- The note names its invoice (N52559). When that bill arrives by email it is saved on the same PO with nobody tapping, lines paired by part number. If the bill came first, the note joins it.
- A bill with our PO number on it, or matched through a note, saves itself (item 84 point 1). Anything unsure still waits for a person.
- A line billed that no note says arrived shows **Billed, not delivered yet** so we do not pay for gear that is not here.

**C. One PO for several jobs and Stock**
- Every line on Create PO has **For:** a job (with stage), Stock or a van. It starts as whatever the line above was for, so a one-job PO is no extra taps.
- An item needed in two places is typed once with a split: "22: 10 for J7040, 12 for Stock". The supplier's PO shows one line of 22.
- A PO to that supplier that has not been sent yet is offered: **Add to PO2031 (Tradezone, not sent)**, so the day's orders for four jobs go as one PO.
- On delivery the receive screen is grouped by where it goes: "J7040: 6 lines", "Stock: 8 lines", so the apprentice knows which shelf. Each job is costed for its own lines only (as Move does today).

**C2. Tick and send, with quantities (owner, 6 Dec 2026: "tick the ones you want to move and move to another job, also quantities too. If one line is 20 items and I want 2 on this job 5 on another and rest in stock make it super simple")**
- **Tick and send.** Every line has a tick box. Tick the lines, and a bar appears at the bottom: **Send 4 lines to...**, then pick a job (search, then stage), Stock or a van. All ticked lines go in one step, all or nothing.
- **Split a quantity.** Tap the number on a line (20). A small sheet opens with one row per place: "J7040 (this job): 2", **+ Another place**, "J7068: 5", and the last row is always **The rest: 13 to Stock**, which fills itself. Type 2 and 5, the 13 is worked out, so the numbers can never fail to add up. Change where the rest goes with one tap. Save.
- After a split the line reads "20: 2 for J7040, 5 for J7068, 13 for Stock" on one row. The supplier still sees one line of 20.
- **The same two controls everywhere:** on Create PO (before ordering), on the Gear arrived screen (while unpacking) and on the PO page afterwards (received or not, as Move works today: comes off where it was, refused if that job already invoiced it or the stock has gone). They replace today's one line at a time Move panel.
- Runs on the server as one step (`po_lines_send`), each job costed for its own share, logged on the PO and every job touched.

**D. What goes, so there is less to know**
1. **Fixed or open PO: gone.** A bill's or note's lines always land on the PO. If lines were typed when ordering, anything extra is flagged "Not ordered". Nobody picks a type.
2. **Marking a back order by hand: gone.** It comes from the note. What has not arrived after a delivery is back ordered by itself.
3. **Close as a job to remember: gone when everything agrees** (needs the owner's yes, question 1). Everything arrived and the bill matches the PO: the PO closes and the bill is approved by itself. Anything red (extra line, dearer price, freight) still waits for Admin, Finance or Sales, as now.
4. **Three ways to scan become one.** Gear arrived takes any paper: a delivery note receives, an invoice saves as the bill, a counter receipt makes a paid PO. "Scan the invoice or receipt" on Create PO and Upload invoice on the supplier page go through the same step.
5. **The "..." menu on a line shrinks** to Move, Undo, Delete. Back order and "receive somewhere else" go (the For on the line covers it).
6. **Purchase Orders tabs:** Open, Waiting on delivery, Needs a decision, Closed. Ready to close goes with point 3.

Not changed: tick to receive on the PO page stays for gear with no paperwork; Move, Undo received, Add to Stock, paid on the spot, supplier quotes, emailing the PO, who can do what (staff do everything except decide on a bill).

## Questions for the owner

1. **Close by itself?** When all of a PO has arrived and its bill matches to the cent (no extras, no dearer line, no freight), may the PO close and the bill be approved for payment with nobody tapping? It still waits in Pay bills due for you to pay. Recommended: yes. Today 15 POs sit waiting for that tap.
2. **A note with no PO:** make the PO from the note by itself, everything to Stock unless the person picks a job? Recommended: yes.
3. **Bills that save themselves:** switch on for sure matches (our PO number, or the invoice named on a delivery note)? Recommended: yes. 61 are waiting today.

A tip that makes every match sure: on Tradezone and other web orders, type the PO number in the Order Reference box. It was blank on N52559.

## Done means

1. staff@staging.test on a phone: Gear arrived, photo of a note for an open PO. The right PO opens with the delivered lines ticked and the short ones amber. Receive: the PO says Part received, "2 of 7 arrived, 5 back ordered" on the short line.
2. The note's photo is under Deliveries on the PO page.
3. A test bill with the note's invoice number arrives: it is on that PO within 5 minutes, no tap, lines green.
4. The second note for the back order: only the 5 are added, the PO says All received and (if question 1 is yes) closes itself, the bill Approved.
5. Create PO with lines for J7040, J7068 and Stock: one PO, one PDF. On a line of 20, tap the number, type 2 for this job and 5 for J7068: the rest shows 13 to Stock by itself. Tick three other lines, Send 3 lines to J7068: all three move in one tap. Receive by photo: each job's Purchase orders tab shows only its share and its cost; the Stock count went up.
6. A note from a supplier with no open PO: No PO for this makes the PO, received to Stock.

Touches: `public/js/supabase-client.js` (Create PO panels lose the type choice, gain For per line; tick lines show counts), `public/js/po-lines.js` (For and split on the item row), `public/purchase-order.html`, `public/purchase-orders.html`, `public/home.html`, `public/my-day.html` (the button), `public/js/po-delivery.js` (new: Gear arrived, the receive screen, Deliveries fold), `public/js/po-scan.js` (folds into the one scan), `public/js/po-bills.js`, `public/js/po-bills-match.js`, `public/supplier-detail.html` (upload goes the same way), `netlify/functions/_shared/supplier-invoice-ai.js` (the note's columns), `netlify/functions/_shared/supplier-bill-intake.js` (note to PO, invoice by note number, save by itself), `netlify/functions/_shared/bill-check.js` (billed not delivered), `netlify/functions/po-delivery.js` (new), `netlify/functions/po-from-scan.js`, `po.html` (lines merged for the supplier), one migration (`po_deliveries` and `po_delivery_lines` with RLS and FK indexes, `purchase_order_line_items.quantity_received`, `po_receive_delivery` all or nothing, `po_receive_line` and `po_undo_receive` by quantity, `po_lines_send` (tick and send, splits; replaces `po_move_line` one at a time), the status trigger, close by itself, `po_type` no longer asked), `api_keys` `supplier_bill_auto_save`, spec A10, A11a, A12.
Overlaps: PR 475 (item 84 first slice) and items 49, 84, 87 change the same bill files; item 123 B5 ("Open PO the default") is replaced by D1; item 121 (on `staging`) put part numbers on PO lines, which the matching needs. Build this in this chat on `claude/delivery-note-po-workflow-e16r3x`, item 87's pairing first, and close PR 475 into it.
Kind: feature (into `staging`); migration yes; money yes (bills approved, job costs), stock yes (counts by quantity), RLS yes (two new tables), payroll no: backup before the production migration.
Size: large (two days). One branch, one delivery.
Test on staging: staff@staging.test for the photo and receive, finance@staging.test for the bill; needs the AI key on the staging site (reading the photo).
Simpler: nobody marks a back order, picks a PO type, remembers to close a PO, matches the bill to the PO, or moves lines one at a time (tick, send; a split is two numbers and the rest fills itself); the apprentice takes one photo and taps one button. Still by hand: tapping the PO when the note has no PO number and two POs fit (the app cannot know), and deciding on a red bill line (money).
Best model: Fable 5.2 (this chat), effort xhigh, because it is a migration that changes stock counts, job costs and bill approval plus code in one go.

## Built (6 Dec 2026, PR 717)

Everything in A, B, C, C2 and D above, written up in spec A10 ("Gear arrived and one PO for several jobs"). Proved in a browser on a local copy with sample PO data at phone and desktop size (this cloud session could not reach the preview or staging site), and the database functions on a scratch database (33 checks). Not yet proved: a real photo read end to end on staging (needs the AI key there).

## Not built yet

- "Add to PO 2031 (not sent)" when making a PO for a supplier who already has an unsent one.
- The other two scan paths (Create PO "Scan the invoice or receipt", the supplier page's Upload) still run their own code; Gear arrived takes a note or an invoice itself.
- A "Billed, not delivered yet" chip on the PO list (the PO page's next step says it).
