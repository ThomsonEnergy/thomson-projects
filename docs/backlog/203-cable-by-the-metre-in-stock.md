# 203. Cable by the metre in Stock, and conduit in metres or lengths

**Status:** Planned 23 Dec 2026 (Cooper), handed to Jasper: money and stock, on Fable. Waiting on his yes.

**Stage:** waiting on you

**By:** Jasper

**Summary:** Most cable is priced per metre but counted in rolls, so counts go wrong when metres are used. Set it up as Cable, then let gear entry take metres or lengths

Split from item 202 on 23 Dec 2026. Cooper builds the screens (202); this is the part that changes prices, counts and what a job is charged.

**First, set the cables up as Cable (found 23 Dec 2026, production, read only; replaces the plan to read a roll length from the name).** Most cable is priced per metre but counted in rolls: "2.5mm2 flat L100M" costs $2.31 and the count is 8. So 18 typed today charges the job right but takes 18 rolls off the count, and the first plan (0.18 of a roll) would have charged $0.42 in place of $41.58. Stock already has the answer, the Cable kind (spec A12: counted and priced per metre, each drum tracked), and none of the 322 items is set to it.
- **Do not use the Stock page's own switch for these:** `material_set_kind` divides the price by the drum size, which is wrong for a price that is already per metre. One migration sets each item from a checked list, and logs every change.
- Priced per metre, counted in rolls (count x 100, price kept): 1.5 flat L100M (6), 2.5 flat L100M (8), 6 mm 2C+E flat 100 m (2), RC2C4-100 solar (2).
- Already in metres (price and count kept): 50mm Aluminium XLPE (600), IDEAL-BSG4MMDCTWINSOLAR (142), and the other "Per Metre" items.
- Priced per roll (price divided by the roll): CBL16XLPE ($477 is about $4.77 a metre, near the $4.05 of the same cable from another supplier; today 18 typed would charge $8,586). Its count, 51.3, is not clear: the one job that used it took 0.7 of a roll off it, so it may be 52 metres that lost 0.7 by mistake, or 52 rolls. Counted in the shed. Also, ELNF8TUV4B100 ($171.48 a 100 m roll), APSBEL601 Cat 6 ($305.54 a 305 m box).
- Tonglin 4 mm solar is in Stock twice from one PO received 22 Dec 2026, same part number: 8 rolls at $184, and 800 (metres) at $0. One delivery counted twice: one item, 800 m, $1.84 cost, $2.67 sell.
- 10 mm 2C+E circular L100M says 26: metres, going by the job that took 15 at $12.87. Checked in the shed.
- **Cooper, 23 Dec 2026:** solar cable is 100 m a roll; the rest are worked in metres. "40mm duct with divider" is counted in metres, with no price yet.
- Conduit and duct are priced and counted by the length already, no change.
- The build lists every cable, conduit and duct item, before and after (price, count, unit). Jasper or Cooper checks it against the shed, and nothing changes on production before the yes and a backup.

**Then, lengths or metres (Cooper, 23 Dec 2026):** the How much step in item 202's tiles gets a switch: conduit and duct lengths or metres, cable metres or whole roll, fixings each or box, opening on the unit that person last used, the other shown underneath ("6 m, same as 1.5 lengths of 4 m"). Conduit metres become lengths in one function on the server with its own tests. An item not on the checked list is flagged for the office, never guessed.

**Until this is built:** nobody uses the Stock page's switch to Cable on an item priced per metre. A line for CBL16XLPE, ELNF8TUV4B100 or APSBEL601 is charged by the roll whatever number is typed, as today: item 202 makes them quicker to add, so this is best live before it or with it.

**Done means:**
- Every cable, conduit and duct item in Stock matches the checked list, and total stock cost before and after is explained line by line.
- 18 m of 2.5 flat on a report: 18 m comes off the drum (782 left of 800) and the job is charged 18 x $2.31 = $41.58.
- 18 m of CBL16XLPE is charged about $86, not $8,586.
- Conduit 25 solar, Metres, 6: the report says 6 m and 1.5 comes off a 4 m item.
- A cable not set up, 18 metres: the line says the office will check it, and no stock or cost is guessed.
- Save twice on bad signal: stock comes off once.

Touches: one migration (the cable set-up, from the checked list), `public/js/gear-tiles.js` and `public/js/site-report.js` (the switch), a new shared units file with tests

Overlaps: item 202 (Cooper) for the switch; the cable set-up needs nothing and can go first. Item 198 (same report).

Kind: feature into `staging`; migration yes; stock and job costs yes: backup before production. Payroll no.

Size: 2 to 3 hours of chat build time, one PR.

Test on staging: tech login, a job, Site report, 18 m of a cable; then admin login for the job's cost and the drum. No keys needed.

Simpler: metres are metres everywhere, so nobody has to know how Stock counts a cable. Adds one switch (lengths or metres), because people measure conduit both ways; it remembers the last one used.

Best model: Fable 5.2, effort xhigh, because it changes prices, counts and job costs in one go.
