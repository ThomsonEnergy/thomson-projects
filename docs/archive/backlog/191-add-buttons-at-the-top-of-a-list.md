# 191. Add buttons at the top of a list, not the bottom

**Status:** Built 23 Dec 2026 (Cooper), on `staging`, live at the next release. Spec A10.

**Stage:** on staging
**By:** Cooper

**The problem (Cooper, 23 Dec 2026):** on a job's Purchase Orders tab, Create purchase order is under the last order, so a job with a lot of orders means scrolling to the end every time. Bring it to the top, and do the same wherever else it happens.

**The rule:** a list people read through has its add button in the heading. Rows typed one after another keep the button at the bottom, because the new row opens where the person is typing (quote stages and line items, items on a new PO, client contacts and sites, staff licences and allowances, drums, Overheads costs).

**Checked and already right (23 Dec 2026, read from the code):** Purchase Orders, Stock, Invoices, Clients, Suppliers, Vehicles, Tools, Assets, Tasks, Meetings, Incidents, DNSP, Tech Support, Team, Timesheets, and on a job: Tasks, Contacts, STCs, Schedule, Emails, Supplier quotes, Site reports, Site Photos, Installed equipment. Knowledge is item 186.

**Plan:**
1. **Job, Purchase Orders tab.** Heading row: the title with "12 orders, $10,383.41 on this job" under it (the total leaves the end of the list), then **Suggest from quote** (was "Generate PO suggestions from quote", pricing roles as now) and a blue **+ Create purchase order**. On a laptop the heading stays put while the orders scroll under it; on a phone it sits at the top and scrolls away.
2. **Same tab, the order of the list:** bill needs a decision, all received, part received, ordered, newest first inside each. Closed orders fold into one "Closed (5)" line at the end; a closed order with a bill to decide stays at the top. The fold opens by itself when nothing else is on the list.
3. **PO page, Lines:** + Add an item goes in the heading beside Gear arrived.
4. **Job, Invoices:** + Add a ServiceM8 invoice goes in the "Invoiced in ServiceM8" heading, its form opens right under it.
5. **Settings:** Billable Rates (new tier, new agreement) and Inspection Checklists (new template) have their add row above the list; Onboarding Documents has + Add document in the heading and the blank one opens at the top with the cursor in its title.
6. **Incident, Actions:** + Add action in the heading, as the People tab has; the form opens under it.
7. **Phones only:** on a job's Documents tab Upload comes before the files, and on the Documents page Add a document comes before the library. A laptop already has them side by side.

How: `project.html` takes no new inline code, so `loadPurchaseOrders` and the tab's markup move out into new `public/js/job-pos.js` and the page gets smaller. The sticky heading is a few lines in `public/css/job.css`. `settings.html` only has lines moved. Nothing about how a PO is made, received or costed changes.

**Settled (Cooper, 23 Dec 2026: yes):** a bill with no clear PO is counted today on every open order from that supplier (`billsToMatchNote`), so the same bill shows several times on the tab. One line at the top of the tab, "5 supplier bills need a PO", counts each bill once and opens the list to pick the PO. A bill whose PO is sure keeps its note on that order. How bills are matched, approved or paid does not change.

**Added the same day (Cooper):** the same single line on the main Purchase Orders page (`public/purchase-orders.html`).

**Later, not here:** Save always in view on the client card (`clients.html`, Save client is under every contact and site): after items 179 and 181 are in. The Products list in Settings (`settings-products.js`, its add row is last in the table): with item 171, which changes that card. Overheads: item 100 rebuilds it.

**Mockups (private to Cooper's login, made-up orders):** the page "Add buttons at the top", linked in the chat of 23 Dec 2026.

**Done means:**
- Open a job with ten or more orders, Purchase Orders tab: + Create purchase order is on screen without scrolling. Scroll to the end: it is still there. Tap it: the same Create panel opens.
- On that tab an order whose bill needs a decision is first, and "Closed" at the end opens to show the closed ones. The total by the heading matches the total shown before.
- A supplier with bills TEops cannot place: one line at the top with each bill counted once, no orange note on the orders; tapping it lists them. A bill with our PO number on it keeps its note on that order.
- A job with no orders shows both buttons and "No purchase orders logged yet".
- Open a PO with lines: + Add an item is beside Gear arrived and adds a line.
- Settings, Onboarding Documents, + Add document: a blank one opens at the top. Billable Rates and Inspection Checklists: the add row is above the list and still adds.
- On a phone: the two PO buttons fit on one row, and a job's Documents tab opens on Upload.

Touches: `public/project.html` (the tab's markup and `loadPurchaseOrders` move out), `public/settings.html`, new `public/js/job-pos.js`, `public/css/job.css`, `public/js/sm8-invoiced.js`, `public/purchase-order.html`, `public/incident.html`, `public/documents.html`.

Overlaps: `project.html` and `job.css` with batch 181 (Cooper, PR 1153, building): start once it is on `staging`. `purchase-order.html` with item 174 (Jasper, ready, on hold behind item 15): 174 changes only a version number there, this moves one button, so this can go first on Cooper's yes. Drafts 877, 629 and 475 also name these pages and take `staging` in when they restart.

Kind: feature into `staging`. Migration no. Money, stock, RLS or payroll no (layout only).

Size: Medium, 1.5 to 2 hours of chat build time, one PR.

Test on staging: admin@staging.test, job J9002, Purchase Orders tab: the button is at the top, Create a PO, open it and add an item. Then Settings, Onboarding Documents, + Add document. Same job on a phone. No keys needed.

Simpler: no scrolling to the end of a list to add to it, and the orders that need someone are first. No toggle and no manual step.

Best model: Opus 5.5, effort high, because it is layout across several pages with no database change, but the PO tab's code moves out of the job page and must behave the same.
