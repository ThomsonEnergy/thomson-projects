# 167. Photo zoom on job photos

**Status:** Built 24 Dec 2026, on `staging` for the next release. Photo zoom (part C): spec A04. Parts A and B went live with release PR 1001.

**Stage:** on staging
**By:** Cooper

**Title until 23 Dec 2026:** Job page small things: contact roles, photo zoom, invoice sent date (the title now names only what is left; the live parts are below and in `docs/spec/`)

**Only part C is left to build (Cooper's yes, 23 Dec 2026).** It no longer waits for Jasper's PRs 935 and 936: `supabase-client.js` has gone from `?v=172` on their branches to `?v=182` on `staging`, so those lines are already theirs to redo. Leave a note on PR 935 when this merges. `wirePinchZoom` in `supabase-client.js` (the PDF viewer's pinch and wheel) is there to reuse before writing a new helper. No migration in part C.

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

Part C, photo zoom (own PR):
6. In the one viewer, so every photo place gets it. Laptop: the wheel zooms where the pointer is (up to 5 times), double click zooms in or back to fit, drag moves the photo when zoomed, small minus, plus and Fit buttons in a corner. Phone and iPhone app: pinch zooms the photo (not the page), double tap zooms, drag moves; swipe changes photo only when not zoomed. Next photo or close resets. Transform only (smooth in the Capacitor WebView); reduced motion skips the easing.
7. New `js/photo-zoom.js`, loaded by the viewer the first time it opens (`loadJsOnce`), so no page gets heavier (the Pipeline page has 3 KB of budget left). The PDF viewer and Mark up keep their own controls.

(C no longer waits, see the top.)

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

Touches: `public/js/supabase-client.js` (the photo viewer, and its `?v=` line on every page that loads it), new `public/js/photo-zoom.js`

Overlaps: Jasper's PRs 935 (item 157) and 936 (item 116) carry the same `?v=` lines and already have to redo them.

Kind: feature into `staging`; migration no; no money, stock, RLS or payroll.

Size: small, about 1 hour of chat build time, one PR.

Test on staging: admin@staging.test, any job with Site Photos on a laptop; a phone for the pinch. No keys needed.

Simpler: no zooming the whole browser, no saving a photo to look closer. No new setting.

Best model: Opus 5.5, effort high, because it is one small build in the viewer every photo uses, with no money or database change.
