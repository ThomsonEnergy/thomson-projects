# 165. Subcontract solar install rate card

**Status:** Building in `claude/vigilant-cannon-x955i5` (approved 23 Dec 2026, Jasper).

**Stage:** building

**By:** Jasper

**Note for Jasper from Cooper's chat (24 Dec 2026, item 217):** Cooper asked for 217 (task lists) to be built ahead of this one. Both change `my-day.html`: yours is the `supabase-client.js` number, `service_list` in the project read, and the sheet button's words. 217 leaves those lines as they are, so when you merge `staging` in, keep both sides. 217 also changes the shared task files and adds one migration; nothing in the price list code is touched. **On `staging` now, PR 1374 (migration 20270228100000, so yours needs a higher number).** What else you will meet: `task_type` `leaving` and the star are gone, `project.html` loads `assets.js` only when its card does, `motion.js` is `?v=4`, and dragging a list uses `js/task-drag.js`.

**The ask (owner, 21 Dec 2026):** a rate card for installing solar for other solar companies. They supply panels, inverters, rail and batteries; we use our own cable and conduit. A charge for extra rail, mids and ends when they do not supply enough.

**What it is:** one price list a solar company can read from a link, and the same list prices the job in TEops by itself. It sits on the price list engine built for disconnect and reconnect (built 109, spec `item-109-price-list-jobs.md`): a job billed from a list of prebuilds, counted on the crew's sheet, invoiced at locked prices.

## The rate card (all ex GST)

"Owner" lines are the owner's figures from 21 Dec 2026. "Draft" lines are the chat's first figures, which the owner has read and not changed; they stay the owner's to change. Where a line says "follows the prebuild", the card takes the price from that prebuild on the Prebuilds page, so one change there changes the card.

**They supply:** panels, inverters, the rail kit (rail, mids, ends, feet, joiners), batteries and their gateway or backup box, meters and CTs, optimisers or microinverters, tilt frames, wifi dongles.
**We supply, inside the rates:** DC and AC cable, conduit and fittings, the AC isolator, earthing, MC4 plugs, roof entry flashing, fixings and sealant, labels, and tile feet (charged each).

### 1. The install

| Item | Price | Per | Set by |
|---|---|---|---|
| Panel install: their rail and panels fitted on a tin roof, single storey, pitch to 28 degrees, commissioned and handed over | $99.98 | panel, 16 panel minimum (draft) | Owner, 22 Dec: the labour in the "WST-520NCX54-AW" panel prebuild, no rail or panel |
| Solar DC circuit, our cable in conduit | $24.31, follows the prebuild "Solar DC Circuit (Per Metre)" | metre | Owner: "DC cable per metre stays the same" |
| Inverter install: 4 hours, our 6 m of AC cable, isolator and plugs | $712.73 | each | Owner, 22 Dec |

### 2. Roof extras (on top of the install price)

| Item | Price | Per | Set by |
|---|---|---|---|
| Tile roof: tile feet, supplied and fitted | $80 | each | Owner |
| Roof over 28 degrees | $50 | panel | Owner |
| Edge protection | $26 | metre | Owner, 22 Dec |
| Klip-Lok or standing seam | $10 | panel | Draft |
| Tilt frames | $35 | panel | Draft |
| Double storey | $20 | panel | Draft |
| Each roof face after the second | $120 | each | Draft |
| Three storey, ground mount, anything needing an engineer | by quote | | Draft |
| Not done: asbestos, slate, pressed metal tile, brittle or unsafe roofs | | | Draft |

### 3. Electrical

| Item | Price | Per | Set by |
|---|---|---|---|
| Switchboard: RCBO | $120 | each | Owner |
| Switchboard: 12 pole enclosure | $150 | each | Owner |
| Three phase inverter, on top of the inverter install | $150 | each | Draft |
| Microinverters | $20 | panel | Draft |
| Optimisers | $12 | each | Draft |
| Consumption meter and CTs, single phase | $120 | each | Draft |
| Consumption meter and CTs, three phase | $180 | each | Draft |
| Generation signalling device (Qld, 10 kVA and over) | $150 | each | Draft |
| AC run past the 6 m in the inverter install | $18 | metre | Draft |
| Trench by hand in soil, conduit laid and backfilled | $70 | metre | Draft |
| Main switch replaced | $180 | each | Draft |
| Earth stake and main earth | $180 | each | Draft |
| EV charger, within 10 m of the switchboard | $600 | each | Draft |
| Supply upgrade, service fuse, any Level 2 work | by quote (we are Level 2, so it is one booking) | | Draft |

### 4. Battery

| Item | Price | Per | Set by |
|---|---|---|---|
| Battery install, blackout protection included | $1,500 | each | Owner, 22 Dec |
| Battery more than 3 m from the main switchboard | $50 | metre past 3 m | Owner |
| Bollard | $100 | each | Owner |
| FC sheet behind the battery | $250 | each | Owner |
| Each extra module in the stack | $80 | each | Draft |
| Each extra stack or cabinet | $450 | each | Draft |
| Each backup circuit after the fourth | $60 | each | Draft |
| Smoke alarm by the battery, supplied and fitted | $160 | each | Draft |
| Over 40 kWh, three phase or commercial | by quote | | Draft |

### 5. Old system

| Item | Price | Per | Set by |
|---|---|---|---|
| Remove old panels and rail, holes sealed | $35 | panel | Draft |
| Take away and recycle old panels | $20 | panel | Draft |
| Remove old inverter and isolators | $80 | each | Draft |

### 6. Gear short on the day (from our stock, so the job still finishes)

Owner, 21 Dec 2026: a charge for extra rail, mids and ends when they do not supply enough.

| Item | Price | Per | Set by |
|---|---|---|---|
| Rail | $20 | metre | Draft |
| Mid clamp | $6 | each | Draft |
| End clamp | $6 | each | Draft |
| Rail joiner | $12 | each | Draft |
| Roof foot (tin) | $8 | each | Draft |
| Klip-Lok clamp | $12 | each | Draft |
| Anything else from our stock | cost plus 45% | | Draft |
| If we have to leave site to get it | Schedule of Rates for the trip | | Draft |

If our rail does not fit their clamps, the whole run is done in ours and charged from this list.

### 7. Travel and gear

| Item | Price | Per | Set by |
|---|---|---|---|
| Site within 50 km of Fernvale | included | | Draft |
| 50 to 100 km | $180 | visit | Draft |
| 100 to 150 km | $360 | visit | Draft |
| Further | by quote, accommodation at cost | | Draft |
| Gear delivered to site or to our Fernvale shed | free | | Draft |
| We pick the gear up (Tweed or Gold Coast) | $120 | pickup | Draft |
| Gear stored with us past 14 days | $25 | pallet a week | Draft |
| Site check before the job (a check from photos is free) | $180 | visit | Draft |

### 8. When it is not our doing

| Item | Price | Per | Set by |
|---|---|---|---|
| Wasted trip (nobody home, no access, gear missing or wrong, design cannot be built, no grid approval, unsafe roof) | $450 | visit | Draft |
| Cancelled or moved inside 2 business days | $300 | job | Draft |
| Waiting on site past 30 minutes | Schedule of Rates | person hour | Draft |
| Return visit for their gear, the customer's wifi or monitoring | $180 with the first hour, then Schedule of Rates | visit | Draft |
| Saturday at their request | 1.5 times | | Draft |
| Sunday or public holiday at their request | 2 times | | Draft |
| Anything not on this card | Schedule of Rates, materials at cost plus 45%, okayed by text first (up to $300 without asking) | | Draft |

Wet weather or unsafe wind: we rebook, no charge either way. Our own workmanship: fixed free.

### 9. Paperwork

| Item | Price | Per | Set by |
|---|---|---|---|
| STC photos, serial numbers, commissioning sheet, CCEW (NSW) or Qld certificate, installer sign off, sent the day we finish | included | | Draft |
| Design sign off by our accredited designer | $150 | job | Draft |
| Grid application lodged by us | $120 | each | Draft |

They create and claim the STCs.

### 10. Terms printed under the card

- Prices ex GST, good to 30 June 2027, 30 days' notice of a change.
- Invoiced the day the install is finished, due in 7 days. Not tied to the STC payment, the customer paying them or the meter change. A new company pays for its first three jobs before the install day. Interest on late invoices as in our terms. (Draft: the owner has not changed it.)
- Job pack 3 business days before: address, customer's name and phone, layout, single line diagram, gear list, grid approval, photos of the roof, switchboard and meter. We send the expected price back from the pack; the final price is what is installed on the day, counted on our sheet with photos.
- Their gear is counted when it arrives, anything short or damaged is reported with photos that day, and it stays theirs (their risk and insurance) until installed.
- Gear must be on the CEC approved lists. Our accredited installer can refuse a design or product that does not comply; the wasted trip charge then applies.
- Roof: damage already there is photographed before we start. Brittle tiles that break under normal care are not ours; spare tiles are the customer's to supply.
- Not included: the meter change (the customer's energy retailer), roof repairs, tree trimming, council approval, internet on site.
- **Warranty (owner, 21 Dec 2026): the minimum the New Energy Tech Consumer Code (NETCC) allows.** Printed as "our workmanship is warranted for the minimum period under the New Energy Tech Consumer Code, 5 years today", so the wording follows the code. Five years is from retailer pages describing the code; the code's own clause could not be opened from a cloud chat (23 Dec 2026). It does not hold up the build: the terms are text the owner can edit under the card, and checking the clause before the link goes out is on `docs/OWNER_TODOS.md`. Their gear is under its maker's warranty through them.
- Licences (NSW and Qld contractor, SAA) and insurance certificates on request.

## Where the owner's figures come from (live TEops, 21 Dec 2026)

- **Panel.** Two panel prebuilds exist. "WST-520NCX54-AW": panel $125, Rail and Cable $30, labour $99.98; without the rail and panel it is **$99.98**. "Solar Panel Installation": rail, 2 clamps, 2 tin brackets, 1 hour Licensed Electrical Specialist at $122.73; without the rail kit it is **$122.73** (plus $5.21 if its contingency and sundries lines stay).
- **DC circuit.** "Solar DC Circuit (Per Metre)": saddle, a quarter length of 25 mm solar conduit, 1 m of 4 mm twin solar cable, 0.14 hour labour, with sundries and contingency. Materials $4.91 at 45% markup is $7.13, labour $17.18: **$24.31 a metre**.
- **Inverter.** "Solar Inverter Installation" has 2 hours labour, 6 m of 10 mm AC cable, an isolator and 2 MC4 pairs: $467.27 today. With the labour at 4 hours: labour $490.92 plus our materials $221.81 is **$712.73**. Labour alone is $490.92.
- **Tile feet.** The "Tile feet" prebuild (one hook, screws, half an hour) works out to $70.57 today; the card says $80.
- **Edge protection.** Nothing priced per metre was in prebuilds, materials, products or quote lines on 21 Dec 2026; the owner set $26 a metre on 22 Dec, so the build adds it as a prebuild.

A 20 panel tin roof job with one inverter and a 15 m DC run comes to $3,076.98 (20 x $99.98, $712.73, 15 x $24.31), about 35 cents a watt on 440 W panels. The first draft had the same job at $2,300.

## The owner's answers (22 Dec 2026)

1. Panel: $99.98.
2. Edge protection: $26 a metre.
3. Inverter: $712.73 (the prebuild at 4 hours, with our AC cable, isolator and plugs).
4. Battery: $1,500 with blackout protection included, $50 a metre past 3 m from the main switchboard.

Taken as agreed because the owner did not change them: the 16 panel minimum ($1,599.68); small parts (breaker, labels, flashing) ours inside the rates; payment 7 days from the install day with a new company's first three jobs paid up front; every line marked Draft.

## Plan (the build)

1. **The card is a second price list.** Its rows are prebuilds put on the list "Subcontract solar install" (a row says which list it is on, so a prebuild from any category can be on the card), shown under the card's headings, edited on the Prebuilds page (shown, price, per, minimum) as a second card beside "Disconnect and reconnect price list". A row either has its own price or follows its prebuild's own price (the DC circuit per metre, edge protection per metre), so a price changed on the prebuild changes the card by itself. "Copy the rate card link" gives the page a solar company opens with no login (`service-prices.html`, now told which list): the card in its groups, who supplies what, and the terms (kept in `company_settings`, edited under the card). It prints to a PDF.
2. **Booking.** "+ New job (no quote)" > Kind of work > Subcontract solar install. The office fills a short form from the job pack (panels, roof, pitch, storeys, inverters, DC metres, battery, travel zone, how the gear arrives); a solar company can fill the same in their portal's Request work. The answers set the sheet's starting quantities, so the job shows the expected price straight away, and one click emails it as the booking confirmation.
3. **On the day.** The crew's Install sheet on My Day (the same `job-sheet.html`): quantities already filled, they change only what was different (metres, tile feet, parts short, extras) and take the photo list (a second `job_sheet` photo set: the STC photos). No prices on it. One visit, one cost centre "Installation".
4. **After.** The office gets "check and send the price", and Invoice actual costs offers the sheet's lines locked at the card price (the server sets the price again, as now). Anything off the card is a do and charge variation, as now.
5. **Engine changes.** `_shared/service-jobs.js` reads which list a job is on (`projects.service_list`) instead of one fixed name; a list can be one visit (no disconnect share); starting quantities can come from more booking answers; booking questions, the photo set and the price list page are per list. Disconnect and reconnect jobs keep working exactly as they do.
6. **Migration (one):** `projects.service_list` (filled for today's price list jobs), `service_price_items.list` and `follows_prebuild`, `fills_from` allowed values widened, `company_settings.install_booking_questions` and `install_card_terms`, `inspection_checklist_templates.service_list`, the new prebuilds (panel install, inverter install at 4 hours, battery, edge protection and the rest) and the card's rows and photo set seeded. No new tables.

Built in three parts (owner's rule, 20 Dec 2026): the migration (supabase-builder), the engine and functions (main chat), the pages (ui-builder).

**Done means:**
1. sales@staging.test, Prebuilds: a "Subcontract install rate card" card with the rows; Copy the rate card link, open it logged out: the card in groups with the terms, and it prints to a PDF.
2. + New job (no quote), Kind of work Subcontract solar install, a test solar company: 20 panels on tin, one inverter, 15 m of DC, a battery. The Summary shows the expected price $4,576.98 (20 x $99.98, $712.73, 15 x $24.31, $1,500); Send confirmation shows in the Inbox.
3. staff@staging.test, clock on, My Day, Install sheet: the quantities are already there. Change panels to 18, add 2 mid clamps and 4 m of rail, take the photos, Finish.
4. The Summary shows $4,469.02 and "Check and send price"; Invoice actual costs offers the lines locked, and the invoice shows one block "Subcontract solar install".
5. An 8 panel job is charged the 16 panel minimum ($1,599.68). Change the price on the "Solar DC Circuit (Per Metre)" prebuild: the rate card link shows the new price per metre.
6. A disconnect and reconnect job still goes through its two sheets and bills as before.

Touches: `public/js/supabase-client.js` (the Kind of work option), `public/prebuilds.html`, `public/js/service-prices.js`, `public/js/prebuild-form.js`, `public/service-prices.html`, `public/js/job-type.js`, `public/js/job-service.js`, `public/job-sheet.html`, `public/my-day.html`, `public/js/portal.js`, `public/js/project-invoice-actuals.js`, `public/booking-questions.html`, `netlify/functions/_shared/service-jobs.js`, `netlify/functions/_shared/portal-requests.js`, `netlify/functions/_shared/job-actuals.js`, `netlify/functions/service-job.js`, `netlify/functions/service-prices.js`, `netlify/functions/service-booking.js`, one migration.

Overlaps (checked 23 Dec 2026): item 157 (PR 935, Jasper's, building) adds one line each to `booking-questions.html` and `service-prices.html`, one script tag in each. The owner said build it anyway (23 Dec 2026): the lines do not clash. Not a hold: item 1 (PR 877, draft) changes `supabase-client.js` and only version numbers or a few lines in `job-sheet.html`, `my-day.html` and `prebuilds.html`; item 113 (PR 629, draft) names the same three and `prebuild-form.js`; item 111 (PR 607, draft) changes `portal.js`; item 105 (PR 560, paused) names `prebuilds.html` and `prebuild-form.js`.

Kind: feature into `staging`; migration yes; money yes (what a client is invoiced), so a backup before the production migration; stock no; no new tables or RLS; payroll no.

Size: large, about 4 hours of chat build time, one PR (a commit for the card and its link, then booking, sheet and invoice). The owner's time: about 15 minutes of clicks on staging.

Test on staging: sales@staging.test for the card, the booking and the invoice, staff@staging.test for the sheet; the Gmail key on staging for the confirmation email.

Simpler: nobody prices a subcontract install by hand or has to remember the extras. The booking answers fill the sheet, the crew count only what changed, the invoice builds itself at the card price, a price changed on a prebuild changes the card, and the solar company reads the same card from one link. One hand step stays: the travel zone is picked at booking, because TEops has no distance lookup (that needs a maps key and is its own item).

Best model: Fable 5.2, effort xhigh, because it changes the price list engine that already bills live jobs, with a migration.

## Notes from Cooper's chat, 24 Dec 2026: read before merging 165 into `staging`

Cooper asked for items 205, 206 and 207 to be built without waiting for 165. They come from `claude/amazing-bell-713nkd`, one PR each. This is what to expect when this branch (`claude/vigilant-cannon-x955i5`) next takes `staging`.

1. **Give the migration a new number first.** `20270211000000_subcontract_install_card.sql` uses a number `staging` already has (`20270211000000_knowledge_history.sql`), so the staging database would skip it without a word. `staging` is at 20270221000000 (item 197), item 211 is building with 20270222000000, 205 has 20270223000000 and is on `staging`, 206 has 20270224000000 and is on `staging`, 208 takes 20270225000000: look at `origin/staging` and take one above everything there. If the old number was recorded by hand anywhere, change that too.
2. **What is already on `staging` from item 204** (PR 1278): regular hours and one check before every booking. `supabase-client.js` is at `?v=194` on every page after 205 and `?v=199` after 208; on a clash take the higher number plus one, everywhere. It changed the grey time helpers at the bottom of that file (`scheduleAwayReach`, `clearOfAway`), not the New job box this branch changes.
3. **`my-day.html`:** this branch changes the job query (`service_list`) and the job sheet button. 205 changes one line, the words for time with no job in the schedule list (`labelForAssignment`); the clock-in box is item 197's; 206 adds one line beside the clock heading (`#tags-to-answer`) and four lines in `loadMySchedule` that fill it. Keep both sides.
4. **Item 207 (drag a job into free time)** has no migration and leaves `supabase-client.js` alone (still `?v=199`). In `project.html` it changes one version number, `job-schedule.js?v=12`; in that file, only `openEmailBookingOverlay` (a third argument, `onSent`). The Day side panel on `schedule.html` is gone and the phone's + Add panel is now `js/schedule-add.js`.
5. **`schedule.html`, `meetings.html`, `timesheets.html`, `home.html`:** this branch changes only version numbers there. Take `staging`'s copy, then bump.
6. **Not touched by 204 to 207:** the price list files, `service-*.js`, `job-sheet.html`, `portal-requests.js`, `project.html` beyond version numbers.
7. After the merge: `npm run docs`, `npm run check`.

**Note from item 213 (Jasper, 24 Dec 2026):** a bug fix on `main` lets Finance and Admin change Price each on a price list job's invoice (`_shared/service-invoice-prices.js`, which calls `forceServicePrices` on a copy; `service-jobs.js` itself is not changed). Keep `forceServicePrices` setting `unitPrice` and `description` on a sheet's prebuild lines, or change that file with it. Still open for this item's engine: a price agreed for the whole job (the job's own price), so the second visit's invoice starts from it.
