# 167. Photo zoom on job photos

**Status:** Part C to build, after Jasper's PRs 935 and 936.

**Stage:** planned

**Title until 23 Dec 2026:** Job page small things: contact roles, photo zoom, invoice sent date (the title now names only what is left; the live parts are below and in `docs/spec/`)

**By:** Cooper

Parts A and B: release PR 1001, migration 20270202000000, spec A17 and A06.

**The problem (Cooper, 2 to 6 Dec 2026; records 33947059, e00de6fb, 2bd64d67):** contacts: "choose custom and fill in my own description of the persons role. i also want the option to choose tenant". Photos: "on the computer give the option to zoom into the image". Invoice sent tab: "another column with the date the invoice was sent to the client. also when scrolling down the page, make the column title stay visible".

**What exists:**
- Contacts: `js/job-contacts.js` lists roles per group (`SIDES`); On site has Owner, Renter, Builder, Other trade, Real estate agent, Strata, Other. `job_contacts.role` is a key (`renter`) checked by `job_contacts_side_role`. Every group has Other, with nowhere to say what it means. `_shared/create-job-from-quote.js` copies the rows column by column from quote to job.
- Photos: every photo opens in one viewer, `openPhotoLightbox` in `js/supabase-client.js` (Site Photos, task and inspection photos, feed, chat, email attachments, quote pictures, incidents, HR files). No zoom: pinch is left to the browser, which zooms the whole page, and a laptop has nothing. Photos are kept up to 1920 px, so zooming shows real detail.
- Invoice sent: the Jobs page (`projects.html`) has a tab per pipeline stage (item 65), one called "Invoice Sent - Awaiting Payment"; columns are `js/jobs-columns.js` (item 85). When an invoice went out is in its history (`invoice_events` `emailed` or `sent_elsewhere`, what the Invoices page calls sent); `invoices.sent_at` is the invoice's own date. The table sits in a sideways scroller, so a sticky title row cannot stick today.

**Plan:**
Part A, contacts (`js/job-contacts.js`):
1. "Renter" reads "Tenant". The key stays `renter`, so old contacts show Tenant and no data moves.
2. Picking Other shows a "Their role" box (e.g. "Neighbour with the key", 40 characters). The badge, the Summary's Key people card and the activity line show it instead of "Other". Saved in new `job_contacts.role_label`, carried to the job by `create-job-from-quote.js`.
3. Remove, being touched: hold to remove (`js/hold-confirm.js`, MOTION move 2), no popup.

Part B, Jobs page (`js/jobs-columns.js`, `projects.html`):
4. New column "Invoice sent": the day the job's latest invoice was emailed or marked "Sent another way"; hover gives the SI number and days since. No send on record (older or ServiceM8 invoices): the invoice's own date in grey, hover "invoice date, no send recorded". No invoice: a dash. Joins everyone's columns once, after Partial invoiced (`JOBS_COLUMNS_ADDED`); can be unticked in Columns. Read only while it shows, 100 jobs a request, like the Quote column. Invoices stay pricing roles only, so others see a dash, as with the money columns.
5. Titles stay put: on a laptop the table box fills the rest of the window and scrolls on its own both ways, the title row stuck to its top and the J number to its left. A phone already shows each job as a card with labels. CSS in `projects.html`, not `style.css`.

Part C, photo zoom (own PR, after Jasper's PRs 935 and 936 reach staging):
6. In the one viewer, so every photo place gets it. Laptop: the wheel zooms where the pointer is (up to 5 times), double click zooms in or back to fit, drag moves the photo when zoomed, small minus, plus and Fit buttons in a corner. Phone and iPhone app: pinch zooms the photo (not the page), double tap zooms, drag moves; swipe changes photo only when not zoomed. Next photo or close resets. Transform only (smooth in the Capacitor WebView); reduced motion skips the easing.
7. New `js/photo-zoom.js`, loaded by the viewer the first time it opens (`loadJsOnce`), so no page gets heavier (the Pipeline page has 3 KB of budget left). The PDF viewer and Mark up keep their own controls.

Why C waits: the viewer is in `supabase-client.js`, whose `?v=` line is on 61 pages, 12 of them in PR 935 or 936. In `assets.html`, `purchase-order.html` and `purchase-orders.html` it sits next to PR 935's own change: a real merge clash (`git merge-file`). None once both are on staging.

**Migration (part A, next free number above 20270131000000):** `job_contacts.role_label text`, 40 character check, safe to run twice. No RLS change.

**Done means:**
- Contacts tab, On site, + Add: Role lists Tenant, not Renter; an old Renter contact reads Tenant.
- Pick Other, type "Neighbour with the key", Save: the row and Key people say it. Same on a quote, approve it: the job keeps it.
- Jobs page, Invoice Sent - Awaiting Payment tab: Invoice sent shows the day the demo invoice was emailed. On All, scroll down: the titles stay at the top.
- (C) Laptop, Site Photos: open a photo, roll the wheel over a corner: it zooms there; drag to look round; double click: back to fit.
- (C) Phone: pinch zooms the photo, not the page; swipe still moves to the next photo when not zoomed.

**Answered (Cooper, 21 Dec 2026):**
1. Which "invoice sent tab": taken as the Jobs page's "Invoice Sent - Awaiting Payment" tab, since Cooper's report was filed against "job page invoice sent tab". Explained in chat 21 Dec; Cooper to confirm.
2. Rename Renter to Tenant: yes (old contacts follow, no data moves).

Touches: `public/project.html` (`?v=` only: `job-contacts.js` line 57; part C `supabase-client.js` line 34), `public/js/supabase-client.js` (part C), the `supabase-client.js` `?v=` line on all 61 pages (part C), `public/js/job-contacts.js`, `public/projects.html`, `public/js/jobs-columns.js`, new `public/js/photo-zoom.js`, `netlify/functions/_shared/create-job-from-quote.js`, one migration.

Overlaps: Jasper's PRs 935 (item 157) and 936 (item 116) change `project.html`; parts A and B change one line there (line 57, `job-contacts.js?v=7` to `v=8`), which merges with both cleanly (checked); part C clashes as above. `projects.html`, `jobs-columns.js`: item 100 (waiting on yes), item 113 (draft PR 629), item 1 (draft PR 877, a `?v=` line). `create-job-from-quote.js`: item 150 (waiting on yes), PR 629. None building.

Kind: feature into `staging`; migration yes (one column); no money, stock, RLS or payroll.

Size: medium, about 2 hours of chat build time, two PRs: PR 1 parts A and B (about 1 hour), PR 2 part C (about 1 hour, after PRs 935 and 936).

Test on staging: admin@staging.test (the `scripts/staging-demo/` jobs put two at Invoice Sent with emailed invoices); a phone for the pinch. No keys needed.

Simpler: one word for a tenant; the real role instead of "Other" plus Notes; no opening each job to see when its invoice went; no scrolling back up to read a column; no zooming the whole browser. No new setting.

Best model: Opus 5.5, effort high, because it is three small builds of known shape with a one-column migration (no money or stock).
