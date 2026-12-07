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

Touches: `public/js/supabase-client.js`, `public/css/style.css`, `public/project.html` (no new inline code: the job's rows come from a helper in `public/js/po-bills.js` or `supabase-client.js`), `public/purchase-order.html`, `public/js/po-send.js`, `public/js/po-delivery.js`, `?v=` bumps on every page. No migration.
