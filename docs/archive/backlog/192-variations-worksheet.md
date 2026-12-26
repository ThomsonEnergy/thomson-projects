# 192. Variations tab: full page worksheet

**Status:** Built, on `staging` 25 Dec 2026 (PRs 1414 and 1420, migration 20270306000000). What was built is in spec A17. Approved 24 Dec 2026 (Jasper).

**Stage:** on staging

**By:** Jasper

**The ask (Jasper, 23 Dec 2026):** "Have a look at the variations tab and make it more user friendly. It needs full functionality to put time and pricing in place, it should use the full page too. Allow to change markup, add discounts, change quantities, put a note in etc."

**Today (checked 23 Dec 2026 on staging J9003 and in the code):**
- The tab is three narrow columns: a how-to card with the log form, the list in a column about 330 px wide, and Activity. The middle of a laptop screen is empty.
- A schedule of rates variation: hours and materials can only be added or removed, never changed. No price shows on the tab at all. The markup and any changed rate are typed in the invoice panel at billing (`invoice-claim.js`) and are forgotten when the panel closes. The title and notes cannot be changed after it is logged.
- A quoted price variation is priced in a popup 680 px wide (`variation-fixed-editor.js`): one markup for the materials, discounts and quantities are there, no notes on lines. Once sent it needs Back to draft before Edit shows.
- All of it is inline in `project.html` (about 350 lines, `loadVariationEntries` and the panel markup).

**The plan:**

1. **Two panes, the whole window.** Left, a narrow list (its own scroll): **+ New variation** at the top, then one line per variation (V number, title, badge, hours, and for Admin, Finance and Sales the total). Right, the open variation as a worksheet across the rest of the window (its own scroll). The Activity column is not shown on this tab: it opens from **More** as a side panel. On a phone: the list, tap one to open it, a back arrow returns.
2. **New variation is one box.** Type what the extra work is, press Enter, and it opens in the worksheet. Admin, Finance and Sales pick Schedule of rates or Quoted price in the same row; Staff only log schedule of rates, so they see no choice. The how-to paragraphs, "Hours so far" and the notes box on the old form go: hours and notes are rows on the worksheet.
3. **One worksheet for both kinds**, top to bottom:
   - Title (click and type), the line under it (number, kind, badge, date, who, signed or not), and the buttons in one row: Sign on this device, Email to client, Add to an invoice, and **More** (Mark approved, Mark declined, PDF, Preview as client, Copy link, No charge, Activity, Delete). The sign box stays as it is (`variation-sign.js`, item 147).
   - **Reason (the client reads this)** and **Notes (office only)** side by side, changed any time.
   - **Time:** a row per entry: date, who, hours, rate, amount, note. Change any cell in place. Time clocked on My Day shows as its own rows: the hours are changed on Timesheets (said on the row), the rate can be changed here. **+ Add time** in the heading.
   - **Materials:** a row per item: quantity, item, cost each, markup, sell each, amount, note. Change the quantity in place: Stock moves by the difference in one database step. **+ From Stock or prebuild, + Other item, + Credit, + Discount** in the heading. A discount is a row ($ off or % off).
   - **Totals bar**, always in view at the foot: the variation's markup on materials (one box), labour, materials, discount, total ex GST and inc GST, and for pricing roles cost and margin.
   - It saves as you type, with "Saved" in the totals bar (no Save draft button). Two exceptions, because they change what the client agreed to: an approved quoted price variation keeps **Save changes** (it reprices the stage on the job, as now), and a sent one is locked with one **Change it** button that takes it back to draft (replaces Back to draft then Edit).
4. **A schedule of rates variation keeps its prices.** The markup and any rate typed on the worksheet are saved with the variation, so the tab shows what it is worth so far, and the invoice panel opens with the same figures. The markup box and rate boxes come out of the invoice panel (it shows the figures with a "Change on the Variations tab" link), so there is one place to price. The server prices from the saved figures (`price-variations.js`, `bill-variations.js`): the browser no longer sends rates at billing.
5. **Staff see no dollars**, as now: hours, quantities, items and notes only. The saved prices sit in their own table that only pricing roles can read, so this is locked on the server, not just hidden on the page.
6. **Line notes are office only.** The client's variation page and PDF never get them (the client reads the title, the reason and the lines).

**Settled (Jasper, 24 Dec 2026: yes to the plan as written, with the pick stated):** markup is one box per variation, the same as a quote stage, so the job's stage costing stays simple. A single dear item gets its own price by typing its cost or adding a discount. No markup on each line.

**Database (one migration, number taken at build time by rule 7):**
- New table `job_variation_pricing` (variation id as the key, `markup_percent`, `overrides` jsonb keyed the way `bill-variations.js` keys lines today, updated by, updated at). RLS: pricing roles read; no writes from the browser; the "Active staff only" policy; FK index.
- `job_variation_materials.note` (text). `job_variation_hours.note` exists.
- Function `variation_set_pricing(variation, markup, overrides)`: pricing roles only, open variations only.
- Function `variation_material_set_quantity(row, quantity)`: the same checks as `variation_material_add` (open variation or a pricing role, a credit only for pricing roles), moves Warehouse stock by the difference, all or nothing.
- `get_variation_by_token` leaves line notes out of what the client's page reads.
- Safe to run twice. A backup of `job_variation_entries`, `job_variation_materials` and `job_variation_hours` before production.

**Server:** `_shared/variation-lines.js` reads the saved markup and overrides; `price-variations.js` also answers for one variation (the worksheet's amounts); `bill-variations.js` ignores a markup or rate sent by the browser; `create-variation.js` and `_shared/fixed-variation-lines.js` keep a note on a quoted line and take a changed title, reason and notes for a schedule of rates one.

**Code:** the tab moves out of `project.html` into a new `public/js/variations-tab.js` (downloaded when the tab is first opened), so `project.html` loses about 350 lines and takes no new inline code. `variation-fixed-editor.js` is deleted: the worksheet replaces the popup, and the estimate on a schedule of rates variation (item 147) opens the same worksheet. `sendFixedVariationEmail`, `makeVariationPdf`, the approval and extend panels stay in `project.html` (quotes share them), which keeps this clear of item 172. Motion from `docs/MOTION.md`: skeleton handoff on the list, origin-aware menu on More, button to progress on Save changes, hold to confirm on Delete.

**PRs:** PR 1 (about 3 hours, no migration): the two panes, the worksheet for both kinds with what the database already allows (title, reason, notes, hours changed in place, quoted lines with markup, discounts and quantities in the page). PR 2 (about 2.5 to 3 hours, the migration): saved prices on a schedule of rates variation, the invoice panel reading them, quantity changes that move Stock, line notes.

**Mockup:** sent in Jasper's chat of 23 Dec 2026 (the staging job J9003 with the new layout drawn on it, made-up figures).

**Done means:**
1. admin@staging.test, job J9003, Variations: the tab fills the window, the list on the left and the open variation on the right, no empty middle and no Activity column.
2. Type a title in + New variation, press Enter: it opens in the worksheet. Add time for a person, then change the hours: the amount and the total change and "Saved" shows; reload and it is still there.
3. Add a Stock item, change its quantity from 2 to 5: the Warehouse count on the Stock page drops by 3 more. Change the markup to 30: every material's sell price and the total change.
4. Add a 10% discount and a note on a line. Add to an invoice: the invoice panel shows the same total as the worksheet, with no markup box.
5. A quoted price variation: Preview as client shows the lines and the total, and no line note.
6. staff@staging.test on the same job: can add time, materials and notes, sees no dollar figure anywhere on the tab.
7. On a phone width: the list first, tap a variation, the worksheet opens with a back arrow.

Touches: `public/project.html` (the Variations panel markup and `loadVariationEntries` move out, `openFixedVariationEditor` goes), `public/css/job.css`, new `public/js/variations-tab.js`, `public/js/variation-fixed-editor.js` (deleted), `public/js/invoice-claim.js` (the variations section), `netlify/functions/_shared/variation-lines.js`, `netlify/functions/_shared/fixed-variation-lines.js`, `netlify/functions/price-variations.js`, `netlify/functions/bill-variations.js`, `netlify/functions/create-variation.js`, one new migration, `scripts/page-budgets.json` (a budget for the new script), `docs/spec/A17-job-page.md`.

Overlaps: no branch is building on the variation code (checked 23 Dec 2026 against every branch not in `staging`). Item 172 (ready to build, batch 171) touches `variation-sign.js` and `sendFixedVariationEmail` in `project.html`: this plan leaves both alone, so either can go first. Items 121 (`variation-fixed-editor.js`) and 124 (`invoice-claim.js`) are on `staging` already: build this from `staging` after them. Item 182 (idea) names `invoice-claim.js`: nothing to do yet. `project.html` and `job.css` with batch 181 (Cooper, building): start once it is on `staging`.

Kind: feature into `staging`. Migration yes. Money yes (prices that go onto invoices), stock yes (quantity changes), RLS yes (one new table), payroll no: a backup before the production migration.

Size: Large, about 5.5 to 6 hours of chat build time over 2 PRs. Owner time: the staging test, about 20 minutes.

Test on staging: admin@staging.test for steps 1 to 5 (job J9003, Variations), staff@staging.test for step 6. No keys needed.

Simpler: nobody removes and re-adds a row to fix a quantity or hours, re-types the markup at billing, opens a popup to price, or scrolls a narrow column; one place prices a variation and the invoice follows it. Adds no toggle. Save changes stays on an approved variation only, because it changes a price the client has signed.

Best model: Fable 5.2, effort xhigh, because it changes pricing that feeds invoices, moves stock and adds a table with RLS, along with the page.
