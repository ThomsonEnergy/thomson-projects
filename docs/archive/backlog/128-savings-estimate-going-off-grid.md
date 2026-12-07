# 128. Savings estimate: going off-grid

**Status:** Built 7 Dec 2026, live (owner: "Push to main", PR 720 then straight to `main`). No migration.

**Summary:** A quote can say the home goes off-grid after the job: no supply charge, the hot water runs from the solar and battery, the bill is $0, and the page says how often the battery would run short

Owner, 7 Dec 2026, on Q1047 (27 kWh battery, 6.6 kW solar already on the roof, staying): "doesn't look right the calculation.. it should easily run Offgrid and have no cost at all".

**What the estimate does today (run on Q1047's own bill, 7 Dec 2026):** the battery already takes the general power bought to 0 kWh a year. Three things are left, and no answer on a quote can remove them:
- the daily supply charge ($540 a year on this bill), always charged (`roiRunStage`, `supplyCost`);
- the controlled load (hot water, 1,351 kWh, $215 a year), always bought from the grid whatever is on the roof (`controlledKwh` is never served by solar or battery);
- less the feed-in credit ($188 a year at 3 c).
So the page shows about $611 a year still to pay and a saving of $497, where off-grid is $0 and a saving of $1,108. The home still exports 6,260 kWh a year after the battery, more than four times the hot water.

**Built 7 Dec 2026 (owner: "Allow us to toggle going Offgrid and also allow us to toggle hot water to be take off the offpeak since we will do that").** John is not going off-grid, so it is two separate ticks, not a step 1 answer: they sit at the top of the Savings assumptions page and are saved with the assumed values (`roi_inputs.assumptions`), which the proposal already receives, so no migration and no change to `template-questions.js` (no clash with item 113). How it works is in spec A03. On Q1047's bill: as before $611 a year left and $497 saved; hot water ticked $447 left and $661 saved; off-grid ticked no bill and $1,108 saved, 46 kWh a year (0.9%) short.

**Added 7 Dec 2026 (owner: "Can't see where to tick this on a quote", "allow us to remove switchboard upgrades from the ROI since they are necessary without the battery").** The ticks moved out of the Savings assumptions panel onto the bill card ("Savings options", under What we are quoting, no Save button), and the box gained a tick per stage to leave it out of the payback price. Detail in spec A03.

**Plan as first written (step 1 answer, replaced by the ticks above):**
- Step 1 of a Battery quote, and a Solar quote with a battery, gets one answer: "After this job" with "Stays on the grid" (the default) or "Goes off-grid". It cannot be automatic: cutting the connection is the customer's choice.
- Goes off-grid: in the after stage the controlled load joins the home's own use (spread over the daylight hours, a hot water timer), the supply charge and the feed-in credit are nil, and nothing is bought. Any hour the solar and battery cannot cover is counted as kWh short, not as a cost.
- The proposal says "Off-grid: no electricity bill" with the full bill as the saving, and "What we assumed" says the hot water moves to daytime and how many kWh a year (and in which season) the battery runs short, so a generator is talked about when it is needed. The staff check list warns when the shortfall is over a set share of the year's use.
- Stays on the grid: nothing changes (hot water savings for a home that stays connected are item 113).
- The plan finder and the second plan are hidden on an off-grid quote (no retailer).

Done means: Q1047 with "Goes off-grid" shows $0 a year and a saving equal to the bill; switched back to "Stays on the grid" it shows today's figures; a quote with a small battery and "Goes off-grid" shows the kWh short and the staff warning; the client's proposal shows the same figures as the quote page; the plan finder is not shown on an off-grid quote.

Touches: `public/js/solar-roi.js`, `public/js/quote-savings-assumptions.js`, `public/js/solar-roi-staff.js`, `project.html` and `quote.html` (`?v=` bumps only)
Overlaps: item 113 (Hot Water quote type, branch `claude/sleepy-carson-kpbe9s`, draft PR 629) edits `template-questions.js` and the hot water saving. Different questions, but merge 113 first or build this on top of it.
Kind: feature, into `staging`. Migration: no. Money, stock, RLS or payroll: no (an estimate on the proposal).
Size: medium (a morning).
Test on staging: admin@staging.test: copy a battery quote with a bill, set "Goes off-grid" on step 1, open the savings card, then the client link.
Simpler: nobody explains to the customer why an off-grid quote still shows a bill. Adds one answer on step 1 (the customer's choice, so it cannot be automatic).
Best model: Opus 5.5, effort high, because it changes the shared savings maths but touches no money, stock or migration.
