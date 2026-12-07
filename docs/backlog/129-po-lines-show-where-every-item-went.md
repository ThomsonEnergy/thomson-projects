# 129. A PO shows where every item went, and each job carries only its own

**Status:** Plan 8 Dec 2026, waiting on the owner's yes.

Owner, 8 Dec 2026, after PO2075 (2 thermostats, one for J7117 and one for Stock, both showed in the Warehouse): "it needs to be simple and easy to see. When items come in you want the PO to split the costs between jobs and make it simple on the PO showing which items went to what job. If 1 line has 10 items and 6 go to one job and 4 to another then show that simply, and on the job that 6 are on show only the cost for the 6."

What went wrong on PO2075: "Send 1 to..." meant 1 line, not 1 item, so it moved both thermostats each time. The way to send only some (tap the small quantity box) was not findable.

What already works and stays: the database splits a line into pieces, each piece is costed to the job it is received to (`job_material_usage`), and a job's PO list already totals only its own pieces (`poJobShare`). This item is about seeing it and doing it without knowing a trick. No migration.

## The plan

**1. Every line says where its items are, in items and dollars.** One heading per ordered line, one row under it per place:

```
Conduit 25mm    10 × $3.50 = $35.00
   6  J7040 Smith    $21.00   received
   4  J7051 Jones    $14.00   received
```

A line all in one place is one row ("2  Warehouse  $42.00  received"). Not arrived yet reads "for J7040" in place of "received".

**2. The PO's costs by place, at the top.** Under the PO total: "J7040 Smith $21.00 · J7051 Jones $14.00 · Stock $42.00". A PO made for one job whose gear went to Stock shows it at a glance.

**3. One way to split, in plain sight.** Every line with more than 1 on it has a "Split" button beside the "...". It opens the sheet that exists now: pick a place, type how many, the rest is worked out. The small quantity box stops being the hidden way in.

**4. Send asks how many.** "Send 1 line to...". With one line ticked and more than 1 on it, after the place is picked it asks how many, the whole lot filled in. Several lines ticked still go whole.

**5. Splitting as the gear comes in.** On the Gear arrived screen each row gets the same Split, so 10 arriving can be received 6 to one job and 4 to another in the one Receive.

**6. On the job.** The job's Purchase orders list shows, under a shared PO, only this job's rows ("Conduit 25mm  6 of 10  $21.00") and its total is this job's $21.00. The note says where the rest went in items ("4 on J7051 Jones"), not in lines.

## Done means

1. PO with a line of 10 for J7040: press Split, 4 to J7051. The line shows 6 J7040 $21.00 and 4 J7051 $14.00, and the top shows the two job totals.
2. Open J7040's Purchase orders: the PO shows $21.00 and "Conduit 25mm 6 of 10". J7051 shows $14.00 and "4 of 10".
3. Tick one line of 2, press "Send 1 line to...", pick a job: it asks how many; type 1; one stays where it was.
4. Gear arrived on a photo with 10 of one item: Split on the row, 6 and 4, one Receive, both jobs costed.
5. PO2075 put right with it: 1 thermostat on J7117 ($21.00), 1 in Stock.

## 7. The same packing slip cannot be received twice (owner, 8 Dec 2026)

"Make sure the guys can't accidentally take a photo of the same packing slip twice and show double the amount of gear arrived."

Today's guard (item 127) has three holes: it only looks at the same PO (a repeat photo with "No PO for this" makes a second PO; picking another PO gets through), it only runs at the Receive press after everything is ticked, and it needs the reader to read every field the same both times.

The plan, three layers, each catching what the one before can miss:

- **The paper itself, checked when the photo is read, across all that supplier's POs.** Same docket number, or same invoice number with the same "already supplied" figures, is the same paper. So is a paper with no readable number whose lines and quantities match an earlier delivery from that supplier in the last 60 days. The screen then shows no Receive button: "This delivery note was already received on PO 2031 by Sam, 7 Dec 2:10 pm. Nothing was received again." with Open the PO. A second delivery against the same invoice (the "already supplied" column has moved on) is a different paper and goes through.
- **The same photo file** (picked from the phone's library again) is caught by the file's own fingerprint before it is read at all.
- **Never more than was ordered without a deliberate tick.** If a note would take a line past its ordered quantity (the usual shape of a double: 6 of 10 came, the same note read again asks for 6 more), the extra shows as its own red row, unticked: "2 more than the PO ordered". Today the quantity is raised quietly.
- **The database enforces the first one** (`po_receive_delivery` checks the supplier's deliveries, not just the PO's), so no screen or stale page can get round it.

A paper with no number at all that matches an earlier one line for line: field staff are stopped; Admin, Finance or Sales can say "this is a second, identical delivery". That one manual step stays because two identical unnumbered papers cannot be told apart by anything but a person.

Done means (adds to the list above):

6. Photo a note, Receive. Photo the same note again: "already received on PO ..." and no Receive button. Stock and job costs unchanged.
7. Same note, "No PO for this" or another PO picked: still stopped.
8. A second delivery note for the same invoice (different quantities): goes through.
9. A note that would put a line over its ordered quantity: the extra is a red unticked row.

Touches (adds): `netlify/functions/_shared/po-delivery.js`, `netlify/functions/po-delivery.js`, a migration (a `paper_key` and `file_hash` on `po_deliveries`, `po_receive_delivery` changed). Migration yes, stock yes.

Touches: `public/js/supabase-client.js`, `public/css/style.css`, `public/project.html` (no new inline code: the job's rows come from a helper in `public/js/po-bills.js` or `supabase-client.js`), `public/purchase-order.html`, `public/js/po-send.js`, `public/js/po-delivery.js`, `?v=` bumps on every page. Parts 1 to 6 need no migration; part 7 does.
