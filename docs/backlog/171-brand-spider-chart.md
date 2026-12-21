# 171. Brand spider chart on Brand pros and cons

**Status:** Planned 22 Dec 2026 (Cooper asked). Waiting on Cooper's answers and yes.

**Stage:** waiting on you

**The ask (Cooper, 22 Dec 2026):** a spider diagram on the section that compares the inverters we use, to see each one's strengths and weaknesses. Each inverter its own colour, toggled on and off, see-through so they overlay and compare directly. Plan only, ideas welcome.

**What exists:**
- Settings > Company Details > **Brand pros and cons** (`js/settings-products.js`, table `brand_points`, spec A39): one brand at a time, its pros beside its cons, each point tagged with when it matters (the nine tags in `BRAND_POINT_TAGS`, `js/product-sheets.js`: Whole-home backup, Off-grid, Generator on site, Three-phase, EV charging, Adding more later, A lot of solar, VPP, Tight budget). Company Details is Admin only, behind the Dev mode unlock.
- Live and staging on 22 Dec 2026: Fox ESS (3 pros, 4 cons), Sigenergy (10, 1), Sungrow (3, 0), Victron (5, 2), none ticked Checked. The `products` table is empty on live, so there is no per model list yet.
- No chart library in the app: charts are drawn as plain SVG (`js/plan-chart.js`, `js/project-money.js`).
- Pros and cons are words, not numbers, so a chart needs a score. Counting points was looked at and dropped: Sigenergy has 10 pros because more was written about it, not because it is 3 times better.

**The plan:**
1. **Spokes are the nine "Matters for" tags**, so the chart and the pros and cons speak one language: a point tagged Three-phase explains the Three-phase spoke.
2. **A score of 0 to 5 per brand per spoke.** On the right of the card, above the open brand's pros and cons, nine short rows (spoke name, five dots): tap a dot, it saves itself like the rest of the card. A brand not fully scored shows "(3 to score)" on its button, the way "(2 to check)" works now. Admin sets them, as with pros and cons.
3. **The chart** (new `js/brand-radar.js`, plain SVG, no library): rings 1 to 5, the nine spokes, one shape per brand filled about 20% see-through with a solid outline and dots, so overlaps read clearly. Colours from the dataviz palette, fixed per brand (a brand keeps its colour in the order it was first scored; a new brand takes the next free one; no colour picker), readable in light and dark.
4. **Toggles:** one chip per brand in its colour above the chart, all on at the start, tap to hide or show (toggle squash, `docs/MOTION.md` move 1). The choice is remembered on that device. Hover a chip or shape: that brand comes to the front and the rest fade.
5. **Tap a spoke name:** under the chart, each shown brand's score on that spoke with its pros and cons tagged that spoke, so the number and the reason sit together. Tap a shape: that brand opens on the right.
6. **Whole screen:** on a laptop the card becomes two columns, the chart and chips on the left staying in view, the open brand's scores and pros and cons on the right scrolling on their own. A phone stacks them, chart first. Skeleton handoff (move 5) while it loads.
7. **Table** `brand_scores` (migration `20270204000000_brand_scores.sql`): brand, spoke, score 0 to 5, who and when; one row per brand and spoke (unique on lower brand and spoke), index on the who column. Staff read, Admin adds, changes and removes (the same policies as `brand_points`), plus the restrictive "Active staff only" policy. New table, no existing rows touched.

**Questions for Cooper:**
1. One shape per **brand** (recommended: matches the pros and cons, the products list is empty on live), or per **inverter model** (needs the products list filled first, and Sungrow single phase and three-phase become two shapes)?
2. Spokes: the **nine tags** (recommended: one list), or add **Reliability and support** and **Warranty** as two more (11 spokes is busier, and those two then also become tags on pros and cons)?
3. Also show it **read only on a quote with options** (idea 1 below, about 1 hour more, same PR), or Settings only for now?

**Ideas (not in the plan unless picked):**
1. **On the quote's options strip** (`js/quote-options.js`): the same chart, only the brands on that quote switched on, and the spokes that matter for that job (backup, three-phase, EV) drawn bold. Sales see the trade off while choosing. Staff only.
2. **Best fit for this job:** from the job's tags, one line under the chart, "Sigenergy fits this job best (backup 5, three-phase 5)". Automatic, no extra step.
3. **AI first fill:** the scores arrive filled from the pros and cons and the maker documents in the Knowledge base, marked unchecked, a person adjusts them. Saves scoring by hand.
4. **On the client's proposal:** only once a brand's scores are ticked Checked, the same rule as pros and cons (a claim about a brand we compare against has to be right first).
5. **Batteries too:** the same brands make the batteries, so the chart covers the pairing; a battery only brand (if one is ever added) just gets its own shape.

**Done means:**
1. admin@staging.test, Settings, unlock Dev mode, Company Details, Brand pros and cons: the chart shows on the left, the open brand's nine score rows and pros and cons on the right.
2. Open Sigenergy, tap dots on a few spokes: its shape grows to match, and after a reload the scores are still there.
3. Tap the Fox ESS chip: its shape hides and the chip greys; tap again and it comes back. The other shapes stay see-through where they overlap.
4. Tap the Three-phase spoke name: under the chart, each shown brand's Three-phase score and its points tagged Three-phase.
5. On a phone width: chart first, then the scores and pros and cons.

Touches: `settings.html` (only the `?v=` of `settings-products.js`), `js/settings-products.js` (two column card, score rows, mounts the chart), new `js/brand-radar.js`, migration `20270204000000_brand_scores.sql`, spec A39. With idea 1: `js/quote-options.js` and the `?v=` in `project.html`.

Overlaps: none that clash. Item 137 (STC credits, waiting on yes) also edits `js/settings-products.js` (the products half; this is the pros and cons half): whichever builds second takes the other's change. Four unmerged branches touch `settings.html` (PR 877 and three others); this changes only one `?v=` line there.

Kind: feature into `staging`; migration yes (one new table); money, stock and payroll no; RLS yes but a copy of the `brand_points` policies on a new table, no backup needed.

Size: medium, about 1.5 to 2 hours of chat build time, 1 PR (plus about 1 hour with idea 1). Owner time: scoring the four brands (about 10 minutes, on live after release) and the staging test.

Test on staging: admin@staging.test, the Done means clicks. No keys needed.

Simpler: the strengths and weaknesses of every brand on one picture instead of opening each brand and reading its points. Adds the score dots: a person sets them because the app cannot judge a brand on its own (idea 3 would fill them first).

Best model: Opus 5.5, effort high, because it is mostly front-end drawing on one card; the one small table goes to the `supabase-builder` agent (Fable), as every database part does.
