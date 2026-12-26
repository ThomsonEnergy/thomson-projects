# Code map

Written by `npm run docs` (`scripts/code-map.js`) from the code. Never edit it by hand; `npm run check` fails when it is out of date. If a merge clashes in this file, take either side and run `npm run docs`.

**Search this file, do not read it top to bottom.** Look up a page, script, function, table or RPC by name: `grep -n "purchase_orders" docs/MAP.md`. Each script and function carries what its own header comment says it is for, so this is also the place to check whether something already exists before writing it. A description that reads badly is fixed in the file's header comment.

Sections: Pages, Browser scripts, Netlify functions, Shared function code, Tables, RPCs. Names: `fn x` is `netlify/functions/x.js`, `_shared/x` is under it, `js/x.js` is `public/js/x.js`, a bare `x.html` is that page's own inline code.

Two things are worked out from the shape of the code and are strong hints, not proof: "writes" in Tables (the call after `.from(...)`: insert, update, upsert, delete) and a page or browser script calling a function (its address, or its name in quotes). A table whose name is held in a variable is not seen, and database functions that write a table are not shown: search `supabase/migrations/` for those.

## Pages (`public/*.html`)

### assets.html: Customer equipment - TEops

- Loads: `supabase-client.js`, `assets.js`, `theme.js`

### booking-questions.html: Booking questions - Thomson Energy

- Calls functions: `service-booking`

### bugs.html: Updates and ideas - TEops

- Loads: `supabase-client.js`, `urgent.js`, `report-replies.js`, `theme.js`
- Calls functions: `sync-bugs-to-repo`

### build-board.html: Build board - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`, `motion.js`, `build-map-list.js`, `build-map.js`
- Calls functions: `get-build-board`

### chat.html: Chat - TEops

- Loads: `supabase-client.js`, `theme.js`, `urgent.js`, `chat-search.js`, `chat.js`

### clients.html: Clients - TEops

- Loads: `supabase-client.js`, `rate-cards.js`, `clients-agreement.js`, `abn-search.js`, `client-cleanup.js`, `clients-jobs.js`, `theme.js`
- Loads when needed: `clients-portal.js`, `client-statement.js`
- Calls functions: `analyze-csv-columns`

### dashboard.html: Pipeline - TEops

- Loads: `supabase-client.js`, `job-activity.js`, `theme.js`, `pipeline-plan.js`

### dnsp.html: DNSP - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`

### documents.html: Documents - TEops

- Loads: `supabase-client.js`, `schedule-of-rates.js`

### fleet.html: Vehicles - TEops

- Loads: `supabase-client.js`, `theme.js`

### home.html: Home - Thomson Energy

- Loads: `tiles.js`, `home-tiles.js`, `home-size.js`, `supabase-client.js`, `home-attention.js`, `home-steps.js`, `tag-light.js`, `home-tags.js`, `home-feed.js`, `inbox-mine.js`, `urgent.js`, `waiting-on-us.js`, `clock-activity.js`, `theme.js`, `circuit-background.js`
- Loads when needed: `motion.js`, `task-drag.js`, `home-edit.js`, `job-today.js`, `daily-quote.js`, `my-link.js`, `app-tour.js`

### inbox.html: Inbox - TEops

- Loads: `supabase-client.js`, `theme.js`, `email-view.js`, `email-compose.js`, `inbox-mine.js`, `inbox-mine-list.js`
- Loads when needed: `inbox-reply-draft.js`, `inbox-labels.js`, `inbox-connect.js`, `inbox-cleanup.js`
- Calls functions: `sync-gmail-now`

### incident.html: Incident - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`, `licence-share.js`, `hr-templates.js`, `hr-shared.js`, `incident-details.js`

### incidents.html: Incidents - TEops

- Loads: `supabase-client.js`, `theme.js`, `hr-templates.js`, `hr-shared.js`

### index.html: TEops

- Loads: `supabase-client.js`

### invoice.html: Your invoice

- Loads: `supabase-client.js`
- Calls functions: `get-or-create-payment-link`

### invoices.html: Invoices - TEops

- Loads: `supabase-client.js`, `theme.js`

### job-sheet.html: Job sheet - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`
- Calls functions: `service-job`

### join.html: Welcome - TEops

- Loads: `show-password.js`, `supabase-client.js`
- Calls functions: `join-claim`, `join-lookup`

### knowledge.html: Knowledge - TEops

- Loads: `supabase-client.js`, `theme.js`, `hold-confirm.js`, `knowledge-drafts.js`, `knowledge-note.js`, `knowledge-list.js`
- Calls functions: `extract-knowledge-content-background`

### leads.html: Leads - TEops

- Loads: `supabase-client.js`, `theme.js`, `leads-staff.js`, `lead-client.js`
- Calls functions: `generate-lead-summary`

### leave-guide.html: How leave works - Thomson Energy

- Loads: `supabase-client.js`, `leave-hours.js`, `theme.js`

### letter.html: Letter - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`, `hr-templates.js`

### login.html: Log in - TEops

- Loads: `show-password.js`, `supabase-client.js`, `circuit-background.js`
- Calls functions: `record-login`

### logs.html: Logs - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`

### meetings.html: Meetings - TEops

- Loads: `supabase-client.js`, `urgent.js`, `theme.js`, `meeting-recorder.js`, `meeting-today.js`

### my-day.html: My Day - Thomson Energy

- Loads: `supabase-client.js`, `leave-hours.js`, `task-core.js`, `clock-activity.js`, `tafe-day.js`, `site-reports-list.js`, `template-questions.js`, `theme.js`
- Loads when needed: `my-day-clock.js`, `job-today.js`, `home-tags.js`

### new-project.html: New quote - TEops

- Loads: `supabase-client.js`, `template-questions.js`, `email-compose.js`, `theme.js`, `lead-client.js`
- Loads when needed: `assigned-to.js`

### onboarding.html: Welcome - Thomson Energy

- Loads: `supabase-client.js`, `document-signing.js`, `save-app-step.js`, `theme.js`

### ops.html: Ops manager - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`
- Calls functions: `ops-digest`, `sync-gmail`

### overheads.html: Overheads - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`
- Calls functions: `get-overhead-xero-accounts`, `sync-overheads`

### pick-time.html: Pick a time - Thomson Energy

- Calls functions: `get-time-offer`, `pick-time`

### po.html: Purchase order

- Loads: `supabase-client.js`

### policy-update.html: Policy update - Thomson Energy

- Loads: `supabase-client.js`, `document-signing.js`, `theme.js`

### portal.html: Your jobs - Thomson Energy

- Loads: `show-password.js`, `address-box.js`, `photo-zoom.js`, `portal.js`

### prebuilds.html: Prebuilds - Thomson Energy

- Loads: `supabase-client.js`, `prebuild-form.js`, `service-prices.js`, `theme.js`

### price-lists.html: Price lists - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`
- Calls functions: `price-list-inbox`

### project.html: Job - TEops

- Loads: `supabase-client.js`, `job-seen.js`, `template-questions.js`, `solar-roi.js`, `solar-roi-staff.js`, `solar-sizing.js`, `quote-plan-list.js`, `left-to-invoice.js`, `project-money.js`, `prebuild-form.js`, `email-view.js`, `email-compose.js`, `po-bills-match.js`, `job-pos.js`, `job-schedule.js`, `job-contacts.js`, `task-core.js`, `job-ccew.js`, `job-tasks.js`, `job-quick-bar.js`, `share-with-client.js`, `rate-cards.js`, `stage-order.js`, `electrical-symbols.js`, `card-fold.js`, `variation-sign.js`, `theme.js`
- Loads when needed: `job-time.js`, `quote-system-products.js`, `quote-savings-assumptions.js`, `site-sun.js`, `quote-autosave.js`, `quote-pictures.js`, `assigned-to.js`, `supplier-quotes.js`, `sm8-invoiced.js`, `photo-tags.js`, `job-address-email.js`, `variations-tab.js`, `job-merge.js`, `job-type.js`, `job-stage.js`, `client-due.js`, `referral-chip.js`, `site-reports-list.js`, `job-ready-pill.js`, `booking-notes-banner.js`, `job-window.js`, `quote-duplicate.js`, `quote-options.js`, `feed-client.js`, `formbay-card.js`, `assets.js`
- Calls functions: `approval-actions`, `create-invoice`, `generate-client-document-pdf`, `generate-scope`, `generate-sow`, `get-accrued-labour-cost`, `get-invoiceable-actuals`, `manually-approve-quote`, `push-to-pylon`, `pylon-sync`, `read-electricity-bill`, `sync-sm8-deposits-to-xero`
- Landmarks in its inline code, in order (search the page for the words): Full quote editor · payment milestones · shared wiring for the quote editor and the quote steps · Electricity bill on step 1 · the quote in steps · Valid until / Extend · Emails tab: conversations tagged to this job, and emailing from the job · STCs · Search within a job

### projects.html: Jobs - TEops

- Loads: `supabase-client.js`, `job-activity.js`, `jobs-columns.js`, `left-to-invoice.js`, `theme.js`
- Loads when needed: `motion.js`, `task-drag.js`, `jobs-columns-panel.js`
- Calls functions: `get-accrued-labour-cost`

### purchase-order.html: Purchase Order - TEops

- Loads: `supabase-client.js`, `email-compose.js`, `po-bills.js`, `po-bills-match.js`, `supplier-bill-actions.js`, `theme.js`

### purchase-orders.html: Purchase Orders - TEops

- Loads: `supabase-client.js`, `email-compose.js`, `po-bills-match.js`, `theme.js`

### quote.html: Your proposal

- Loads: `supabase-client.js`, `schedule-of-rates.js`, `solar-roi.js`, `product-sheets.js`
- Loads when needed: `proposal-options.js`
- Calls functions: `accept-quote`, `accept-variation`, `decline-by-client`

### quotes.html: Quotes - Thomson Energy

- Loads: `supabase-client.js`, `job-activity.js`, `theme.js`
- Loads when needed: `assigned-to.js`

### rates.html: Schedule of Rates - Thomson Energy

- Loads: `supabase-client.js`, `schedule-of-rates.js`

### refer.html: Send us a job - Thomson Energy

- Loads: `template-questions.js`, `address-box.js`, `refer.js`

### review.html: Thank you - Thomson Energy

- Calls functions: `get-review-request`, `submit-review`

### reviews.html: Reviews - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`

### sales.html: Sales - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`

### schedule.html: Schedule - TEops

- Loads: `supabase-client.js`, `leave-hours.js`, `time-list.js`, `schedule-menu.js`, `motion.js`, `schedule-week.js`, `theme.js`
- Loads when needed: `schedule-add.js`, `regular-hours.js`, `schedule-meeting.js`, `schedule-repeat.js`, `time-kind.js`, `schedule-find-job.js`, `plan-calc.js`, `plan-chart.js`

### service-prices.html: Price list - Thomson Energy

- Calls functions: `service-prices`

### settings.html: Settings - TEops

- Loads: `show-password.js`, `page-tiles.js`, `supabase-client.js`, `settings-rate-cards.js`, `new-hire.js`, `staff-xero-link.js`, `my-details.js`, `theme.js`
- Loads when needed: `settings-proposal-pictures.js`, `settings-photo-tags.js`, `settings-rewards.js`, `settings-product-pictures.js`, `settings-products.js`, `set-password.js`, `settings-email-rules.js`, `settings-bookings.js`, `settings-inbox.js`, `inspection-templates.js`
- Calls functions: `check-api-keys-status`, `email-actions`, `get-xero-chart-of-accounts`, `google-oauth-start`, `learn-writing-style`, `link-employee-to-xero`, `list-users`, `lookup-xero-ids`, `push-pay-rates-to-xero`, `save-api-keys`, `sync-gmail-now`, `toggle-user-active`, `verify-dev-mode`

### share-licences.html: Licences and insurance - Thomson Energy

- Loads when needed: `licence-share.js`
- Calls functions: `get-licence-share`

### site-inspection.html: Site Inspection - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`, `site-inspection.js`

### sm8-import.html: ServiceM8 Import - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`
- Calls functions: `sm8-copy-attachments-background`, `sm8-import-jobs`, `sm8-import-lines`, `sm8-import-preview`, `sm8-staff`, `sync-sm8-deposits-to-xero`

### staff.html: Staff profile - TEops

- Loads: `supabase-client.js`, `theme.js`, `hr-templates.js`, `hr-shared.js`, `staff-editor.js`, `staff-xero-link.js`
- Loads when needed: `tafe-days.js`, `regular-hours.js`, `signoff-record.js`
- Calls functions: `list-staff-emails`, `sync-leave-balances-now`

### statement.html: Your statement

- Loads: `supabase-client.js`, `statement-page.js`

### stcs.html: STCs - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`, `formbay-advice-parser.js`

### stock.html: Stock - Thomson Energy

- Loads: `page-tiles.js`, `supabase-client.js`, `theme.js`

### supplier-bills.html: Emailed bills - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`, `po-bills-match.js`
- Calls functions: `supplier-bill-inbox`

### supplier-checks.html: Bill checks - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`
- Calls functions: `supplier-checks`

### supplier-detail.html: Supplier - TEops

- Loads: `supabase-client.js`, `supplier-bill-actions.js`, `theme.js`
- Calls functions: `extract-statement`, `extract-supplier-invoice`, `push-bill-to-xero`, `run-supplier-payments`, `supplier-bill-inbox`, `supplier-checks`

### suppliers.html: Suppliers - TEops

- Loads: `supabase-client.js`, `theme.js`
- Calls functions: `extract-statement-background`, `extract-supplier-invoice`, `run-supplier-payments`

### support.html: Tech Support - TEops

- Loads: `supabase-client.js`, `theme.js`

### tasks.html: Tasks - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`, `task-core.js`

### team.html: Team - TEops

- Loads: `supabase-client.js`, `theme.js`, `licence-share.js`, `new-hire.js`
- Calls functions: `list-staff-emails`

### timesheets.html: Timesheets - TEops

- Loads: `page-tiles.js`, `supabase-client.js`, `clock-activity.js`, `tafe-day.js`, `split-sliders.js`, `leave-hours.js`, `leave-form.js`, `my-week.js`, `theme.js`
- Loads when needed: `time-kind.js`
- Calls functions: `push-timesheets-to-xero`, `sync-leave-balances-now`

### tools.html: Tools - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`

### vehicle-stock.html: Vehicle Stock - Thomson Energy

- Loads: `supabase-client.js`, `theme.js`

## Browser scripts (`public/js/`)

- **abn-search.js**: The ABN register search on the Clients page (moved out of supabase-client.js, 24 Nov 2026, so every other page stops carrying it): wireAbnNameSearch ... Loaded by: clients.html. Calls: `abn-lookup`.
- **address-box.js**: The one address box for the whole app (item 103). Any page that takes a street address calls wireAddressBox(input) Google's Australian address ... Loaded by: portal.html, refer.html, supabase-client.js.
- **app-tour.js**: The "how to use TEops" tour (backlog item 134): seven short cards a new hire sees once, on the first Home page after onboarding, so nobody has to ... Loaded by: home.html.
- **assets.js**: Customer assets (customer_assets / asset_reminder_log): what we've installed for whom, with warranty and servicing dates. Loaded by: assets.html, project.html. Calls: `send-gmail`.
- **assigned-to.js**: Assigned to (item 225): who has the next step on a quote or job, and handing it to someone else. Loaded by: home-steps.js, new-project.html, project.html, quotes.html.
- **book-people.js**: Book people: the panel that books staff onto a job (work) or a quote (a site visit) from the job page, moved out of project.html on 15 Dec 2026 (bug ... Loaded by: supabase-client.js.
- **booking-check.js**: The check before anyone is booked (items 145, 204 and 205). Loaded by clearOfAway (js/supabase-client.js), which every screen that makes or moves a ... Loaded by: supabase-client.js.
- **booking-notes-banner.js**: Booking notes on the job Summary (bug fix 15 Dec 2026, Bugs & Updates "make booking notes obvious"): a note typed when someone is booked to a job ... Loaded by: project.html.
- **build-map-list.js**: Build board list, cards, search and phone switch (backlog item 164). Loaded by: build-board.html.
- **build-map.js**: Build board map (backlog item 164). Draws every build item, every report with no plan yet and every page, script, function and table on one canvas ... Loaded by: build-board.html.
- **card-fold.js**: Long text on a card shows its first lines with a "Show all" button under it, so one wordy card does not push the rest of the page down (owner, 7 Dec ... Loaded by: project.html.
- **chat-search.js**: Finds messages from the "Search chats and messages" box on the Chat page (item 17): with 3 or more letters typed, the newest 30 messages and voice ... Loaded by: chat.html.
- **chat.js**: Team chat (chat.html). Channels and DMs, threads, photos, files, voice messages, @mentions, job tags (type #) and Sparky (@Sparky answers, job tags ... Loaded by: chat.html. Calls: `chat-after-send`.
- **circuit-background.js**: Faint wiring diagram behind a page, fixed to the viewport at z-index -1 so it sits under all the page content and never takes clicks. Loaded by: home.html, login.html, supabase-client.js.
- **client-cleanup.js**: The clean-up buttons above the list on the Clients page (backlog item 110): Find ABNs and "ABNs to review (n)" for pricing roles; Find duplicates and ... Loaded by: clients.html. Calls: `client-cleanup`, `client-cleanup-background`.
- **client-due.js**: Quote step 1, a quote the client asked for in the portal (backlog item 74 point 9): who asked, when they need it, and Extend (Admin, Finance, Sales) ... Loaded by: project.html. Calls: `job-client-message`.
- **client-merge.js**: Client clean-up panels on the Clients page (backlog item 110), loaded on first use by js/client-cleanup.js: openClientMergePanel(keep, { getClients ... Loaded by: client-cleanup.js. Calls: `client-cleanup`.
- **client-statement.js**: A client's statement, from staff pages (owner, 15 and 16 Nov 2026): what the client owes across all their jobs, with Open statement ... Loaded by: clients.html, invoice-actions.js. Calls: `generate-client-document-pdf`.
- **clients-agreement.js**: The commercial agreement on a client (item 48, spec D1a), under the agreement dropdown on the Clients page: when it was sent or withdrawn, "Send ... Loaded by: clients.html. Calls: `generate-client-document-pdf`.
- **clients-jobs.js**: Every job on the client card (item 179, spec A47): the Jobs tile at the top of the open client on the Clients page, the counts on the client list and ... Loaded by: clients.html.
- **clients-portal.js**: The client portal card on the Clients page (backlog item 74): who can log in (the client's own email plus every contact with the Portal tick), when ... Loaded by: clients.html, job-contacts.js. Calls: `client-referral`, `lead-reward`, `portal-invite`.
- **clock-activity.js**: Packing, Travelling or On site: what a shift on a job was spent on (time_entries.activity, backlog item 141). Loaded by: home.html, job-quick-bar.js, job-time.js, my-day.html, supabase-client.js, timesheets.html.
- **daily-quote.js**: The daily quote on Home: the same one for everybody, a new one each day (by day of the year, Sydney date). Loaded by: home.html.
- **document-signing.js**: Shared "review and sign" panel for onboarding documents, used by onboarding.html and policy-update.html. Loaded by: onboarding.html, policy-update.html. Calls: `generate-signed-document`.
- **electrical-symbols.js**: Electrical plan symbols, cable types and the symbol/cable schedule for the markup editor (openPhotoMarkup in supabase-client.js). Loaded by: project.html.
- **email-compose.js**: Sending email from the Sales inbox (sales@) or your own My inbox - used by the Inbox page and by the job page. Loaded by: client-statement.js, clients-agreement.js, inbox.html, new-project.html, project.html, purchase-order.html, purchase-orders.html, supabase-client.js. Calls: `email-actions`, `extract-email-job`, `get-email-attachment`, `send-gmail`.
- **email-job-files.js**: Email and the job's files (backlog item 53). In: Save to job on the attachments of a conversation tagged to a job (job Emails tab and the Inbox): a ... Loaded by: email-compose.js. Calls: `save-email-attachment`.
- **email-view.js**: Shows an email from the shared inbox the way it was meant to look: the formatted (HTML) version in a locked-down box, inline pictures filled in ... Loaded by: inbox.html, project.html.
- **feed-client.js**: The job Emails tab's "Client messages" card (moved off the Feed 16 Dec 2026 so nobody writes to the client by mistake) (backlog item 74 point 8): the ... Loaded by: project.html. Calls: `job-client-message`.
- **feed.js**: The company feed, shared by the Home page (everyone's posts, plus any job post ticked "also show on Home") and each job/quote's Feed tab (just that ... Loaded by: supabase-client.js.
- **formbay-advice-parser.js**: Reads the text of Formbay's two PDFs for a payment: the "Payment Advice" (Reference No, one line per Formbay job sold) and the fee "TAX INVOICE" ... Loaded by: stcs.html.
- **formbay-card.js**: The Formbay card on a job's STCs tab (item 101). Loaded by project.html when the tab opens. Loaded by: project.html. Calls: `formbay-create-form`, `formbay-sync`.
- **formbay-note.js**: The Formbay accredited installer, shown to whoever books a job (item 101d). Loaded by: supabase-client.js.
- **gear-tiles.js**: The gear tiles (item 202): tap a part, pick only what matters for it, and it is added. Loaded by: site-report.js, task-panel.js.
- **gear-words.js**: What a gear part is (item 202): reads plain words ("18 metres of 6 mil 4 core") and Stock's own names into the same few choices (size, cores ... Loaded by: gear-tiles.js.
- **global-search.js**: Search box in the top bar that looks across the whole database (jobs, quotes, clients, leads, suppliers, POs, invoices, stock, staff, vehicles ... Loaded by: supabase-client.js.
- **grow-box.js**: One-line text boxes that wrap to show all of their text (item 159, 21 Dec 2026): a <textarea class="grow-box" rows="1"> grows to fit, never a cut-off ... Loaded by: task-core.js.
- **happy-client.js**: Happy client (item 223, spec A57): a client rang to say they are happy, logged against the job. Loaded by: job-quick-bar.js, site-reports-list.js.
- **hold-confirm.js**: Hold to confirm (docs/MOTION.md move 2): a delete button that only fires after it is held down, in place of an "Are you sure?" popup. Loaded by: 15 pages, scripts and functions.
- **home-attention.js**: Home > Needs attention (items 180 and 225): what is read and what counts as this person's own. Loaded by: home.html.
- **home-edit.js**: The Edit Home panel (item 180), opened by the pencil on Home: the order of the sections (on a phone only: a laptop shows them all side by side) and ... Loaded by: home.html.
- **home-feed.js**: Home > Company feed (item 180). On a laptop the feed shows straight away. Loaded by: home.html.
- **home-size.js**: Home on a computer (item 225): a small grip between two tiles in a column. Loaded by: home.html.
- **home-steps.js**: Home > Needs attention (item 225): how the lines look and what their buttons do. Loaded by: home.html.
- **home-tags.js**: "Tags to answer" (item 206): the yellow tile at the top of Home, there only while a tag is waiting for this person's answer. Loaded by: home.html, my-day.html.
- **home-tiles.js**: Home on a phone (item 180): each section is a slim tile that opens, one at a time (js/tiles.js, where what a tile is and does lives). Loaded by: home.html.
- **hr-shared.js**: Shared HR workflow for admin/finance pages (staff.html, incident.html, incidents.html): written warnings and letters of counselling (create, sign and ... Loaded by: incident.html, incidents.html, staff.html.
- **hr-templates.js**: HR documents: written warnings, letters of counselling, resolution letters, the incident and injury report (SafeWork NSW WHS Form 10), and the full ... Loaded by: incident.html, incidents.html, letter.html, staff.html.
- **inbox-cleanup.js**: Clean up (Inbox > Tools): scans the whole Gmail inbox by sender and archives, marks read or unsubscribes a sender in one tap. Loaded by: inbox.html.
- **inbox-connect.js**: My inbox: connect (the Workplace Surveillance Act notice, the Google sign-in) and disconnect. Loaded by: inbox.html. Calls: `google-oauth-start`.
- **inbox-labels.js**: Labels in the Inbox: the New label and Edit label box, and a label's right-click (or hold) menu. Loaded by: inbox.html.
- **inbox-mine-list.js**: Inbox > Mine (items 161 and 177): the conversations the signed-in person is handling (email_threads.assigned_to, "I've got this"), in every inbox ... Loaded by: inbox.html.
- **inbox-mine.js**: Inbox > Mine (items 161 and 177): which conversations are the signed-in person's, and how many of their clients have replied. Loaded by: home.html, inbox.html.
- **inbox-reply-draft.js**: The Inbox reply box: what is typed is kept, and Draft reply asks Postie for one. Loaded by: inbox.html.
- **incident-details.js**: The Details tab of one incident (the Form 10 boxes), which saves itself (item 17). Loaded by: incident.html.
- **inspection-templates.js**: Settings > Inspection Checklists (settings.html, pricing roles). Loaded by: settings.html.
- **invoice-actions.js**: The invoice panel and every action on an invoice after it is made (item 61): email to the client, send a reminder, push to Xero, edit amounts (while ... Loaded by: supabase-client.js. Calls: `create-credit-note`, `push-credit-note-to-xero`, `push-invoice-to-xero`, `raise-interest-invoice`, `update-invoice-details`.
- **invoice-claim.js**: The claim panel on a quoted job: "Invoice project" and each stage's "Invoice next claim" on the job page, and the Variations tab's invoice button ... Loaded by: supabase-client.js. Calls: `bill-variations`, `create-invoice`, `price-variations`.
- **invoice-notes.js**: Invoice notes (item 59): the "Work completed" note printed on the client's invoice and PDF above the terms (invoices.notes). Loaded by: invoice-actions.js, project-invoice-actuals.js. Calls: `generate-invoice-notes`.
- **invoice-status.js**: Invoice status in plain words (item 61): the same words on the Invoices page and on the job's Invoices tab, worked out from the invoice row, its ... Loaded by: jobs-columns.js, supabase-client.js.
- **job-activity.js**: Item 160 (spec A44): new activity dots and days quiet badges on the Pipeline board, the Jobs list (js/jobs-columns.js) and the Quotes list. Loaded by: dashboard.html, projects.html, quotes.html.
- **job-address-email.js**: Change a job's site address, client phone and client email (owner, 16 Dec 2026). Loaded by: project.html.
- **job-ccew.js**: The job's CCEW card, and what the CCEW is up to (item 218). The certificate is done online on the Building and Energy Commission's own site: here it ... Loaded by: project.html.
- **job-contacts.js**: The job page's Contacts tab (docs/PROJECT_SPEC.md A17, backlog item 33): who to call on a job, in three groups. Loaded by: project.html.
- **job-merge.js**: Merge a client's jobs into one job (docs/IDEAS_BACKLOG.md item 47, spec A13e). Loaded by: project.html.
- **job-note.js**: Job notes (item 197): one note per job that stays put and anyone on staff can change (the tenant's wifi, where the key is). Loaded by: job-quick-bar.js.
- **job-onsite.js**: Today on this job (item 197): the photos added today and the gear used today, on the job page. Loaded by: job-quick-bar.js.
- **job-pack.js**: Before you leave (item 217): the gear the AI finds on a job's checklists, the parts the job page (js/job-tasks.js) and Home and My Day ... Loaded by: job-tasks.js, job-today.js. Calls: `job-pack`.
- **job-pos.js**: The Purchase Orders tab on a job (backlog item 191): the heading with the count, the total and the two buttons, one line for supplier bills with no ... Loaded by: project.html.
- **job-quick-bar.js**: The buttons a job has under the thumb (items 181 and 197). On a phone: Directions, Call and Email under the job's name; a bar at the bottom of the ... Loaded by: project.html.
- **job-ready-pill.js**: "Ready to invoice" (item 218): the small pill beside the job number, in sight on every tab. Loaded by: project.html.
- **job-schedule.js**: The job page's Schedule tab (docs/PROJECT_SPEC.md A34): bookings by day with "Client informed" badges, Move and Cancel per day, Email client booking ... Loaded by: project.html, schedule-find-job.js. Calls: `schedule-client`.
- **job-seen.js**: Item 160: remembers that this person has looked at this job, so the new activity dot on the Pipeline board and the Jobs and Quotes lists ... Loaded by: project.html.
- **job-service.js**: The card on a disconnect and reconnect job's Summary (backlog item 109), under Job type: the roofer's booking answers, the two sheets, what the job ... Loaded by: job-type.js. Calls: `service-job`.
- **job-stage.js**: Pipeline stage picker in the job page header (20 Nov 2026): for pricing roles the read-only stage badge becomes a dropdown, so a job is moved along ... Loaded by: project.html.
- **job-summary.js**: The Installer summary on the job page (item 197): what is and is not included, in plain words for whoever is on site, in #installer-summary-card. Loaded by: job-quick-bar.js.
- **job-tasks.js**: The tasks on a job (items 201 and 217), in #job-tasks-list on project.html, phone and laptop the same: Before you leave the gear the AI finds on the ... Loaded by: project.html.
- **job-tiles.js**: The job Summary's closed lines (items 193 and 197): one line per thing with what is in it, that opens where it is on a tap. Loaded by: job-quick-bar.js.
- **job-time.js**: The job page's Time tab and its accrued cost pop-up (backlog item 42, docs/PROJECT_SPEC.md A13d). Loaded by: project.html. Calls: `admin-update-time-entry`, `get-itemised-labour-cost`.
- **job-today.js**: "Before you leave" on Home and My Day (items 197 and 217): the gear for every job a person is booked on today, in one tile, because all of it is ... Loaded by: home.html, my-day.html.
- **job-type.js**: Job type switch on the job page Summary (5 Nov 2026): a job that did not come from a TEops quote (brought across from ServiceM8, or made with "+ New ... Loaded by: project.html. Calls: `service-job`.
- **job-window.js**: The "When" card on a quote (backlog item 92), in step 3 of the quote steps on project.html. Loaded by: project.html.
- **job-wrapup.js**: The sign-off (item 218, "Complete is the checkpoint"): the one person asked "How's the job?" answers it before their clock-out saves, then fills in ... Loaded by: supabase-client.js.
- **jobs-columns-panel.js**: The Jobs list's Columns panel (backlog item 85): tick, untick and reorder the columns. Loaded by: projects.html.
- **jobs-columns.js**: The Jobs list's columns (backlog item 85): what each column shows, and which ones a person has switched on and in what order. Loaded by: clients-jobs.js, projects.html.
- **knowledge-drafts.js**: Knowledge entries: saving without losing anything (item 186, spec A32). Loaded by: knowledge.html.
- **knowledge-list.js**: The Knowledge page's list (item 186, spec A32): search, favourites, one entry open at a time, reading PDFs on the server, and Recently deleted. Loaded by: knowledge.html. Calls: `read-knowledge-background`.
- **knowledge-note.js**: The open Knowledge entry (item 186, spec A32): tap the writing and type, it saves by itself. Loaded by: knowledge.html.
- **land-on.js**: Landing on the thing a notification is about (items 209, 210 and 211). Loaded by: supabase-client.js.
- **lead-client.js**: A website lead read the same way everywhere: its labels, the text it puts in Notes, and the client it already belongs to. Loaded by: job-type.js, leads.html, new-project.html.
- **leads-staff.js**: Leads page: who a lead came from, and the link bonuses (backlog item 74b, point 7a). Loaded by: leads.html.
- **leave-form.js**: The leave forms on Timesheets (item 143): as the dates are picked, say what the request comes to before it is sent: days away, days and hours of ... Loaded by: timesheets.html.
- **leave-hours.js**: Leave by the hour (item 118): the rules for a part day of leave, in one place. Loaded by: _shared/leave-hours-in-xero, fn push-timesheets-to-xero, fn remind-before-leaving, leave-guide.html, my-day.html, schedule.html, timesheets.html.
- **left-to-invoice.js**: Left to invoice on do and charge jobs (backlog item 85): the work done and not yet on an invoice, at the price the next invoice would carry, less ... Loaded by: project.html, projects.html. Calls: `jobs-left-to-invoice`.
- **licence-share.js**: Zip download for shared licences / insurance (team.html and the public share-licences.html page). Loaded by: incident.html, share-licences.html, team.html.
- **long-day-check.js**: "Is that right?" before more than 12 hours is saved for a day (backlog item 200, spec A01), so a forgotten clock-out or a wrong time is caught by the ... Loaded by: _shared/ai-actions, job-time.js, supabase-client.js.
- **meeting-recorder.js**: Meeting recording + AI write-up (used by meetings.html). Loaded by: meetings.html. Calls: `analyze-meeting-background`, `transcribe-meeting`.
- **meeting-today.js**: Today's meetings from the Schedule, ready at the top of the Meetings page (backlog item 205): the name, time, place and people are already there, so ... Loaded by: meetings.html.
- **motion.js**: Shared motion moves (docs/MOTION.md), the JS half of public/css/motion.css. Loaded by: 14 pages, scripts and functions.
- **my-day-clock.js**: The Clock in box on My Day (item 197). Booked today: the bookings as a list, the first one with no time on it today already picked (all have time ... Loaded by: my-day.html.
- **my-details.js**: Settings, My Profile (item 17): a person's own details with one Save. Loaded by: settings.html. Calls: `preview-email-signature`.
- **my-link.js**: Home > My link (backlog item 74b, point 7a): a staff member's personal link to send to people they bring in. Loaded by: home.html.
- **my-week.js**: "Your timesheet this week" on Timesheets (backlog item 199, spec A01): a person's own pay week, one block a day, with the week's hours at the top. Loaded by: timesheets.html.
- **native.js**: Only runs inside the TEgo iPhone app (Capacitor, see capacitor.config.json and docs/IOS_APP.md). Loaded by: notifications.js.
- **new-hire.js**: New hire join link (backlog item 131): the one way to add a person to TEops. Loaded by: settings.html, team.html. Calls: `create-staff-invite`.
- **notifications.js**: Notification bell in the top bar + phone push setup. Loaded on every page by renderMainNav() in supabase-client.js. Loaded by: supabase-client.js. Calls: `notify-test`.
- **offer-check.js**: Which dates offered to a client are taken (spec A34 and A37). Loaded by: job-schedule.js.
- **page-tiles.js**: Slim tiles on a phone for a page whose cards are already in its HTML (item 193): folds each card marked data-in="<key>" into a closed tile ... Loaded by: settings.html, stock.html, timesheets.html.
- **pdf-sharp.js**: Keeps a PDF page sharp when it is zoomed in. The viewer (openPdfViewer in supabase-client.js) shows each page as a picture; past that picture's own ... Loaded by: pdf-viewer.js.
- **pdf-versions.js**: Earlier versions of a PDF on a job (item 231): look at one, or put it back. Loaded by: pdf-viewer.js.
- **pdf-viewer.js**: The PDF viewer: one place quotes, invoices, documents and signed papers all open (openPdfViewer in supabase-client.js fetches it). Loaded by: supabase-client.js.
- **photo-compose.js**: The picture editor on step 4 of a quote (backlog item 73c): shows the equipment on the client's own wall. Loaded by: quote-pictures.js. Calls: `cut-out-picture`.
- **photo-markup.js**: The Mark up editor, for a photo or a PDF page. Fetched the first time something is marked up (openPhotoMarkup in supabase-client.js). Loaded by: supabase-client.js.
- **photo-outbox.js**: Site photos that never get lost (item 181). A photo is kept on the phone the moment it is taken or picked (IndexedDB, squashed first, with its job ... Loaded by: supabase-client.js.
- **photo-tags.js**: Picture tags in the browser (backlog item 73b): the tags the picture tagger put on a job picture (project_photos.tags: brands, what it shows, models ... Loaded by: project.html, quote-pictures.js.
- **photo-zoom.js**: Zoom in the photo viewer (item 167). openPhotoLightbox in supabase-client.js loads this the first time a photo is opened, so every place that shows a ... Loaded by: portal.html, supabase-client.js.
- **pipeline-plan.js**: The Plan under the Pipeline (backlog item 122): the same chart as the Schedule's Plan view (js/plan-chart.js), drawn under the board on ... Loaded by: dashboard.html.
- **plan-calc.js**: The job plan's maths (backlog item 92), one copy for the browser and the server: working days, on-site days from labour hours, the crew and its load ... Loaded by: _shared/job-plan, _shared/tafe-sheet, fn remind-client-bookings, job-window.js, pipeline-plan.js, schedule.html.
- **plan-chart.js**: The job plan (backlog items 92 and 122): a Gantt chart of every job with site work ahead, the quotes marked likely to go ahead, and every sent quote. Loaded by: pipeline-plan.js, schedule.html.
- **plan-panels.js**: The job plan's popups (backlog items 92 and 122), opened from the chart in js/plan-chart.js, which loads this file: one job or quote (dates, on hold ... Loaded by: plan-chart.js. Calls: `plan-email`.
- **po-bills-match.js**: Emailed bills waiting to be matched to a PO, shown where the people who know the job are: on the PO page (item 83, owner 13 Nov 2026: sales staff ... Loaded by: project.html, purchase-order.html, purchase-orders.html, supplier-bills.html. Calls: `supplier-bill-inbox`.
- **po-bills.js**: The Bills fold on the PO page (purchase-order.html only, item 31; moved out of supabase-client.js 13 Nov 2026 to keep every page under its weight ... Loaded by: purchase-order.html.
- **po-delivery.js**: Gear arrived (backlog item 127): the apprentice in the shed takes one photo of the delivery note (or the invoice that came with the gear) and presses ... Loaded by: supabase-client.js. Calls: `po-delivery`.
- **po-lines.js**: Purchase order lines (backlog item 121): the item row every Create PO panel and "+ Add an item" use, saving a PO's lines, Edit the lines, and Add to ... Loaded by: supabase-client.js.
- **po-scan.js**: Paid on the spot and the scanned invoice on a Create PO panel (backlog item 51). Loaded by: supabase-client.js. Calls: `extract-supplier-invoice`, `po-from-scan`, `run-supplier-payments`.
- **po-send.js**: Tick and send, and splitting a quantity (backlog item 127, owner 6 Dec 2026: "tick the ones you want to move and move to another job, also quantities. Loaded by: supabase-client.js. Calls: `create-credit-note`, `update-invoice-lines`.
- **portal.js**: The client portal page (backlog item 74): login by email code, then the lists (needs you, jobs, quotes), one job (?job=<id>) and the work so far on a ... Loaded by: portal.html. Calls: `portal-login`, `portal-read`, `portal-write`.
- **prebuild-form.js**: The prebuild form, shared by the Prebuilds page (inline, with the library below it) and the quote pages (a popup from the stage's "+ Search material ... Loaded by: prebuilds.html, project.html. Calls: `cleanup-text`, `generate-prebuild-description`, `suggest-prebuild-components`.
- **product-sheets.js**: Product sheets (backlog item 133): the sums and words every screen shares about the exact parts on a quote. Loaded by: _shared/solar-compliance-rules, fn suggest-quote-option, quote-option-advice.js, quote-system-products.js, quote.html, settings-products.js.
- **profile-tiles.js**: Settings, My Profile on a phone as slim tiles (item 193): what each closed tile says, read off the cards once settings.html has filled them. Loaded by: nothing found.
- **project-invoice-actuals.js**: "Invoice actual costs" panel on a job with no quote behind it (project.html, Direct Job: dashboard.html's "+ New job (no quote)"). Loaded by: supabase-client.js. Calls: `create-invoice`, `get-invoiceable-actuals`, `update-invoice-lines`.
- **project-money.js**: The job page's money figures (backlog item 120): the sums behind the money strip, the cost bars, the Quoted split and Job split charts, the labour ... Loaded by: project.html.
- **proposal-options.js**: The options on a client's proposal (backlog item 133). A quote can carry the system we recommend and one or more alternatives, each a quote of its ... Loaded by: quote.html.
- **quote-autosave.js**: The quote steps save themselves (backlog item 99, owner 18 and 20 Nov 2026). Loaded by: project.html.
- **quote-duplicate.js**: Copies a quote (moved out of project.html, backlog item 133). Loaded by: project.html, quote-options.js.
- **quote-option-advice.js**: The option pick's review panel (backlog item 133 part 3): under the options strip on a quote with an alternative. Loaded by: quote-options.js. Calls: `suggest-quote-option`.
- **quote-option-pick.js**: The shared rules for a quote's options (backlog item 133): what an option costs the client, which options the client sees and which carries the ... Loaded by: fn suggest-quote-option, quote-option-advice.js, quote-options.js.
- **quote-options.js**: Options on a proposal (backlog item 133): the strip at the top of a quote that shows the system we recommend and its alternatives, each a quote of ... Loaded by: project.html.
- **quote-pictures.js**: Step 4 of a quote: Pictures of your system (backlog item 73a). Loaded by: project.html.
- **quote-plan-list.js**: The rows of the plan finder's list on a quote's bill card (project.html, "Other plans in this area"): one row per retailer, its cheapest plan for ... Loaded by: project.html.
- **quote-savings-assumptions.js**: The Savings assumptions page of a quote (backlog item 72): one panel, opened from the bill card on step 1 (step 5 lists what is held back and links ... Loaded by: project.html.
- **quote-system-products.js**: The exact parts on a quote (backlog item 133): a small table under "What we are quoting" on the bill card where staff pick the parts from the product ... Loaded by: project.html.
- **quote-tiles.js**: Building a quote on a phone (item 193): the client card and the five steps are slim tiles, each with a green tick when it is done and one line of ... Loaded by: job-quick-bar.js.
- **rate-cards.js**: Charge rate levels and commercial agreements in the browser (items 46 and 48, spec D1a): a quote or job is charged at its level, a percent of the ... Loaded by: clients.html, project.html.
- **refer.js**: The referral link page (backlog item 74b, step 3a): refer.html?r=<token>. Loaded by: refer.html. Calls: `refer`.
- **referral-chip.js**: Quote step 3, a quote from a referred lead (item 74b): "Referred by ABC Homes: $200 credit to them if won". Loaded by: project.html.
- **regular-hours.js**: Regular hours (backlog item 204; Cooper, 23 Dec 2026): a person's late starts and early finishes, set once with the reason and grey on the Schedule ... Loaded by: schedule.html, staff.html.
- **report-replies.js**: The reply box under each report on Updates and ideas (item 187): who the reply is for, and the Urgent tick (js/urgent.js). Loaded by: bugs.html.
- **save-app-step.js**: "Save the app" step at the start of first-time onboarding (backlog item 131), so a new hire has TEops on their home screen from day one. Loaded by: onboarding.html.
- **say-it.js**: Say it (item 201): one tap records, the next stops it and turns it into words. Loaded by: site-report.js, task-panel.js. Calls: `site-report-read`.
- **schedule-add.js**: + Add on a person's day, on a phone (the Schedule's Day view): a job at typed times, or time with no job, once or every week. Loaded by: schedule.html.
- **schedule-find-job.js**: Find a job on the Schedule (item 207; Cooper, 24 Dec 2026: "a box that we can search jobs then drag them onto the schedule. Loaded by: schedule.html.
- **schedule-meeting.js**: A group booked on the Schedule at once (backlog item 205; Cooper, 23 Dec 2026: "a standing Wednesday morning meeting and a Friday morning toolbox. Loaded by: schedule.html.
- **schedule-menu.js**: What you can do to one booking on the Schedule (owner, 4 Dec 2026: "Right click on it to have some options; delete, clock in, open the job in a new ... Loaded by: schedule.html.
- **schedule-of-rates.js**: Thomson Energy's Schedule of Rates: the one copy of its wording, shared by the estimate page (quote.html, estimates only) and the standalone document ... Loaded by: documents.html, quote.html, rates.html.
- **schedule-repeat.js**: Weekly repeats and meetings on the Schedule (backlog item 125; owner, 2 Dec 2026: "schedule someone to admin without it being a job. Loaded by: schedule.html.
- **schedule-week.js**: The Week view on the Schedule page (owner, 4 Dec 2026: "schedule needs a week view"): one row per person, Monday to Friday across the top (Saturday ... Loaded by: schedule.html.
- **service-prices.js**: The disconnect and reconnect price list, on the Prebuilds page (backlog item 109). Loaded by: prebuilds.html. Calls: `service-job`.
- **set-password.js**: Settings, Users & Roles: Set password (item 17). Opens a line under the person in the list with the new password in a box and Save; once saved it ... Loaded by: settings.html. Calls: `set-user-password`.
- **settings-bookings.js**: Settings > Quoting Defaults > Bookings (item 225): who books jobs, and who covers when they are on leave. Loaded by: settings.html.
- **settings-email-rules.js**: Settings > Email Agent > Rules Postie learned (item 81). One rule per sender and inbox, taught by a person's label corrections in the Inbox: "sender ... Loaded by: settings.html.
- **settings-inbox.js**: Settings > Email Agent > Follow up on clients (item 161): how many working days a client can be quiet before their row in Inbox > Mine turns orange ... Loaded by: settings.html.
- **settings-photo-tags.js**: Settings > Company Details > Picture tags (backlog item 73b): the picture tagger's switch. Loaded by: settings.html. Calls: `tag-photos`.
- **settings-product-pictures.js**: Settings > Company Details > Product pictures (backlog item 73c): a picture of each inverter and battery the business quotes, best with a clear ... Loaded by: settings.html.
- **settings-products.js**: Settings > Company Details > Products, and Brand pros and cons (backlog item 133). Loaded by: settings.html.
- **settings-proposal-pictures.js**: Settings > Company Details > Proposal pictures (backlog item 73a): the front page picture for each proposal type and the one picture beside "About ... Loaded by: settings.html.
- **settings-rate-cards.js**: Settings > Billable Rates > Commercial agreements (items 46 and 48, spec D1a): the levels a client or a job can be charged at, each a percent off the ... Loaded by: settings.html.
- **settings-rewards.js**: Settings > Company Details > Lead rewards (backlog item 74b): what a client earns for a job they send us through their referral link. Loaded by: settings.html.
- **share-with-client.js**: The "Hold to share" button on every photo and document of a job (backlog item 74). Loaded by: project.html.
- **show-password.js**: Show password eye (backlog item 194): puts an eye inside the right end of every password box on the page, including boxes drawn later (the client ... Loaded by: join.html, login.html, portal.html, settings.html.
- **signoff-gaps.js**: The amber line on My Day (item 223, spec A57): what this person gave a reason for at a sign-off that can still be added. Loaded by: supabase-client.js.
- **signoff-office.js**: The office's half of the sign-off (item 218): what is not there on a job, in words, and Ask. Loaded by: home-attention.js, job-ready-pill.js.
- **signoff-record.js**: Each person's own job sign-off record, on the KPIs tab of their card (item 182, spec A58): what they were asked at clock-out (item 218), what was not ... Loaded by: site-reports-list.js, staff.html.
- **site-inspection.js**: The site inspection page (site-inspection.html?id=, item 112). Loaded by: site-inspection.html.
- **site-report.js**: The Site report (backlog item 151): what I did, what I used and what is left to do, asked once at clock-out on a job and from the Site report buttons ... Loaded by: supabase-client.js. Calls: `site-report-combine-background`, `site-report-read`.
- **site-reports-list.js**: Site reports on show (backlog item 151). The report itself is written in js/site-report.js. Loaded by: my-day.html, project.html.
- **site-sun.js**: The site's own sun figures for a quote (backlog item 75). The savings estimate normally runs on an area figure (3.9 kWh a day from each kW around ... Loaded by: project.html. Calls: `site-sun`.
- **site-swap.js**: Several jobs for one client at one address (backlog item 219, spec A56). Loaded by: supabase-client.js.
- **sm8-invoiced.js**: "Invoiced in ServiceM8" on a job that came across from ServiceM8 (backlog item 120; owner, 30 Nov 2026: J7077 and J7031 were invoiced in ServiceM8 ... Loaded by: project.html.
- **solar-roi-staff.js**: The staff-only side of the savings estimate (public/js/solar-roi.js), loaded by project.html after it and never by the client's proposal: the mistake ... Loaded by: project.html.
- **solar-roi.js**: The savings estimate shown on a proposal. One file shared by the browser (the quote page's preview, the client's proposal) and the functions, so the ... Loaded by: _shared/energy-plans, _shared/solar-compliance-rules, _shared/sun-climate, fn read-electricity-bill, fn site-sun, fn suggest-quote-option, project.html, quote.html.
- **solar-sizing.js**: Suggested solar and battery sizes from an electricity bill and the pre-quote answers: the bill card's "Recommended from the bill" on a quote ... Loaded by: fn read-electricity-bill, project.html.
- **split-sliders.js**: Waterfall sliders that split time across a few rows: the stages at clock-out (My Day, Home, the job page), the stages inside one Timesheets block ... Loaded by: supabase-client.js, timesheets.html.
- **staff-editor.js**: The full employee editor (details, photo, licences, rates, allowances, employment terms, sensitive details, onboarding re-issue and the employment ... Loaded by: staff.html. Calls: `push-pay-rates-to-xero`.
- **staff-xero-link.js**: "Ready for Xero" banner on a staff profile (backlog item 131). Loaded by: settings.html, staff.html. Calls: `link-employee-to-xero`.
- **stage-order.js**: Move up and Move down on a stage in the stage editor, so the order of a quote's or job's stages can be changed without removing a stage and building ... Loaded by: project.html.
- **statement-page.js**: The client's statement page (statement.html?token=, owner 15 Nov 2026). Loaded by: statement.html.
- **stock-kinds.js**: Stock kinds and cable drums (docs/IDEAS_BACKLOG.md item 57, spec A12). Loaded by: supabase-client.js.
- **stock-panels.js**: Stocktake and Move stock panels (spec A12). Loaded on demand by supabase-client.js (loadStockPanels) from the Stock page (Stocktake (Warehouse)) and ... Loaded by: supabase-client.js.
- **stock-phone.js**: Stock on a phone (item 197), up to 900 px: search and Scan a part first, Suggest restock PO and Upload pricelist one tap away, Stock checks and Stock ... Loaded by: nothing found.
- **stock-picker.js**: Picking or adding a Stock item, the same on every screen (backlog item 121). Loaded by: supabase-client.js.
- **stock-scan.js**: Scan a part into Stock (docs/IDEAS_BACKLOG.md item 44, spec A12). Loaded by: supabase-client.js. Calls: `read-part-label`.
- **supabase-client.js**: Fill these in with your own Supabase project values (Settings > API in Supabase). Loaded by: 61 pages, scripts and functions. Calls: `ai-chat`, `ai-chat-status`, `ai-run-action`, `check-solar-compliance`, `extract-credential-doc`, `extract-supplier-invoice`, `generate-client-document-pdf`, `generate-installer-summary`, `generate-solar-tasks`, `price-list-inbox`, `service-job`, `suggest-stage-prebuilds`, `supplier-checks`, `tag-photos-background`.
  - Its top-level functions, in order (one a line, so two branches adding one each do not clash):
    - goToLogin
    - checkSessionAlive
    - requireLogin
    - policyLaterMarker
    - deferPolicyUpdate
    - policyUpdateDeferred
    - missingLicences
    - missingLicenceTags
    - myLicenceAlerts
    - showLicenceUpdateBar
    - showPolicyUpdateBanner
    - onboardingLaterMarker
    - deferOnboarding
    - onboardingDeferred
    - showOnboardingBanner
    - money
    - uploadPrivateFile
    - getSignedDocUrl
    - openSignedDocInNewTab
    - expiryBadge
    - licenceNoteHtml
    - saveLicenceRows
    - runCredentialExtraction
    - viewStoredFile
    - loadPdfJs
    - loadPdfLib
    - renderPdfPageToDataUrl
    - pdfPageMatrix
    - renderPdfThumbnail
    - wirePinchZoom
    - keepMiddle
    - loadCssOnce
    - openPdfViewer
    - shareOrigin
    - smallLogoUrl
    - generateClientPdf
    - autoGenerateQuotePdf
    - compressImage
    - uploadPhotosBatch
    - uploadPhotos
    - requestPhotoTags
    - wireSitePhotoInput
    - isVideoUrl
    - supaImageVariant
    - ensureDarkOverlayStyles
    - openPhotoLightbox
    - openPhotoMarkup
    - renderPhotoThumbs
    - getMyRole
    - getMyProfile
    - saveCachedProfile
    - getCachedProfile
    - patchMyProfile
    - isFinanceRole
    - isPricingRole
    - costCentreColumns
    - lineItemColumns
    - moneyOrHidden
    - mapsLink
    - sameAddress
    - loadClientSites
    - resolveClientSite
    - attachSitePicker
    - isDevModeActive
    - devModeMinutesRemaining
    - setDevModeExpiry
    - clearDevMode
    - fileToBase64
    - fuzzyMatchScore
    - supplierNameScore
    - findMatchingSupplier
    - setPageTitle
    - navItemsForRole
    - effectiveHomeShortcuts
    - homeShortcutsFromProfile
    - getMyHomeShortcuts
    - setMyHomeShortcuts
    - toggleHomeShortcut
    - navOpenGroup
    - setNavOpenGroup
    - addPipelineTopbarIcon
    - markActiveTopbarIcon
    - renderMainNav
    - labelTopbarIcons
    - fitTopbar
    - watchTopbarFit
    - loadGlobalSearch
    - topbarIconLink
    - loadChatBadge
    - setTopbarBadge
    - refreshChatBadge
    - openMessagesPanel
    - closeMessagesPanel
    - msgAgo
    - renderMessagesPanel
    - onMessagesPanelClick
    - loadNotificationBell
    - keepColumnScroll
    - escapeHtml
    - isNetworkError
    - friendlyError
    - showToast
    - initNoSignalBanner
    - flagRequiredField
    - clearFieldFlags
    - _aiChatLoadHistory
    - _aiChatSaveHistory
    - aiRobotSvg
    - aiAssistantName
    - applyAiName
    - renderAIChatWidget
    - aiProposalCardHtml
    - aiSafeLink
    - aiPrefillRead
    - aiPrefillClear
    - aiMessageForApi
    - requiredTasksBlockingSchedule
    - searchProjects
    - gmailComposeUrl
    - costCentreNumber
    - sydneyOffsetMinutesAt
    - sydneyDateKey
    - sydneyMidnightUtc
    - nextWorkingDayKey
    - dayKeyLabel
    - splitAtSydneyMidnight
    - findTimesheetProblems
    - roundToQuarterHour
    - insertTimeEntriesOnce
    - longDayOk
    - clockOutActiveEntry
    - openClockOutModal
    - resumeHeldClockOut
    - jobSignOffBars
    - signoffGapsLine
    - fetchActiveClockIns
    - clockElapsedText
    - clockSinceText
    - renderClockedInNowCard
    - loadClockableCostCentres
    - openJobClockInModal
    - openQuickJobPanel
    - findLinkedSiteInspection
    - openScheduleInspectionPanel
    - openWarrantyJobPanel
    - stcDeemingYears
    - calculateStcQuantity
    - stcCountForStage
    - stcFigures
    - contractHoursFields
    - contractPayFields
    - money2
    - buildRemunerationClause
    - buildSuperannuationClause
    - buildTerminationClause
    - generateContractDraft
    - pylonSystemSummary
    - runBackgroundExtraction
    - supplierPickerHtml
    - wireSupplierPicker
    - decorateLineItemRow
    - matchesAllWords
    - getPrebuilds
    - getMaterials
    - prebuildOwnStageName
    - addPrebuildToStage
    - runComplianceCheck
    - quoteSendGate
    - renderPrebuildGroup
    - markPrebuildGroupAi
    - suggestStagePrebuilds
    - renderStageLineItems
    - wireUploadInvoiceButton
    - resolveSupplierAndHandoff
    - poQty
    - poPlaceLabel
    - poLineIsTool
    - openModal
    - poOverlay
    - stockVehicles
    - wirePanelJobSearch
    - poJobLabel
    - openUndoReceivePanel
    - poShowPricesHtml
    - poPaidLabel
    - openGearArrived
    - poStatusLabel
    - renderPoBadges
    - renderPoNotes
    - poNotesFieldsHtml
    - readPoNotesFields
    - openPoNotesPanel
    - closePurchaseOrder
    - poShortDay
    - loadBillsForPos
    - supplierChecksCall
    - openSupplierEmail
    - poLineCounts
    - poTotalAmount
    - poJobRef
    - poLinePlace
    - poLineFor
    - poLineWhere
    - poJobShare
    - poWhereLabel
    - poWhereShort
    - poToolsWhereShort
    - poWhereHref
    - poBillNeedsDecision
    - renderPoRow
    - renderPoTickLines
    - poLineUnallocated
    - poLinePlaceOf
    - poPlaceTotals
    - renderPoPlaceTotals
    - openActionSheet
    - togglePoLineTool
    - openPoLineMenu
    - wirePoTickLines
    - openPoMoreMenu
    - showPoCreatedPanel
    - loadPurchaseOrderFull
    - startGuidedTour
    - guidedTourSeen
    - offerGuidedTour
    - lsGet
    - lsSet
    - loadJsOnce
    - addressColumnsFor
    - renderStockPlaceButtons
    - loadPlaceCounts
    - uploadPriceList
    - emailPurchaseOrder
    - openStockPullPanel
    - poSourceOptionsHtml
    - drawNextPoNumber
    - uploadInvoiceForPo
    - logActivity
    - requestInstallerSummary
    - logStageChanges
    - createPoFollowUpTask
    - activityEntryHtml
    - renderActivityLog
    - jobActivityGroupOf
    - jobActivityTab
    - poNumberFromLog
    - groupJobActivity
    - renderJobActivityLog
    - checkProjectHasActivity
    - checkCostCentreHasActivity
    - deleteProject
    - setStockCount
    - timeCategoryLabel
    - timeCategoryOptionsHtml
    - scheduleAwayReach
    - scheduleAwayLabel
    - noJobLabel
    - scheduleAwayOn
    - scheduleAwayOverlaps
    - pipelineStageLabel
    - projectRef
    - projectNumberOnly
    - invoiceDueKey
    - wireInvoiceDueDate
    - invoiceClaimRows
    - xeroCategoryGroups
    - xeroBreakdownHtml
    - logoutQuestion
    - markUpFiles
    - loadSiteSwap
    - loadSplitSliders
    - loadJobWrapup
    - openJobSwitchModal
    - stcStatusLabel
    - loadPoLines
    - loadPoScan
    - loadPoSend
    - loadPoDelivery
    - loadUrgent
    - loadLandOn
    - loadFeed
    - loadPhotoOutbox
    - loadAddressBox
    - loadBookPeople
    - loadFormbayNote
    - loadSiteReport
    - loadStockScan
    - loadStockKinds
    - loadStockPanels
    - loadInvoiceActuals
    - loadStockPicker
    - loadInvoiceClaim
    - loadInvoiceActions
    - isNoJobTime
    - scheduleAwayLower
    - clearOfAway
- **supplier-bill-actions.js**: Move to another PO, Remove bill and Refunded on a supplier bill or credit note (items 82 and 83 part B). Loaded by: purchase-order.html, supplier-detail.html. Calls: `run-supplier-payments`, `supplier-bill-inbox`, `supplier-bill-move`, `supplier-checks`.
- **supplier-quotes.js**: Supplier quotes tab on a quote or a job (backlog item 81). Loaded by: project.html. Calls: `generate-client-document-pdf`, `read-supplier-quote`.
- **switch-job.js**: Switch job (My Day and Home): search for another job and move the clock onto it. Loaded by: supabase-client.js.
- **tafe-day.js**: A TAFE day is always 8 paid hours: 7:00am to 3:30pm with a 30 minute unpaid break at 12:00, saved as ONE entry with break_minutes on it (paid hours ... Loaded by: my-day.html, timesheets.html.
- **tafe-days.js**: TAFE days from TAFE's own spreadsheet (backlog item 122). The "TAFE days" button on a team member's page (staff.html) calls openTafeDays(person) ... Loaded by: staff.html. Calls: `read-tafe-sheet`.
- **tag-light.js**: The traffic light on a tag (item 206): green today, yellow after 1 working day, red from 2. Loaded by: feed.js, home.html.
- **task-core.js**: Tasks, the parts the job page and the Tasks page share (item 201): which list a task is on, how one row looks, and the one way a task is ticked and ... Loaded by: _shared/job-pack-read, home-steps.js, job-today.js, my-day.html, project.html, tasks.html.
- **task-drag.js**: Drag to reorder, the one row drag for every list (item 217): task lists and their subtasks, Edit Home and its shortcuts, the gear tiles editor, the ... Loaded by: gear-tiles.js, home.html, projects.html, task-core.js.
- **task-panel.js**: The one Add task screen and the one panel any task opens in (item 201), on the job and on the Tasks page: full screen under the top bar on a phone ... Loaded by: task-core.js. Calls: `sort-job-task`.
- **template-questions.js**: Pre-quote information asked while building a quote: where it came from (phone, site visit, email) plus the questions for the proposal type. Loaded by: 10 pages, scripts and functions.
- **theme.js**: Theme handling for Navy Pro / Dark Trade. Loaded by: 52 pages, scripts and functions.
- **tiles.js**: Slim tiles on a phone (items 180 and 193): a section shows as one closed row (title, count, one line, a button at the side) that opens on a tap. Loaded by: home.html, job-quick-bar.js, page-tiles.js.
- **time-kind.js**: The kind of time picked before anyone has chosen (backlog item 205; Cooper, 24 Dec 2026: "I don't want the apprentices getting clocked to admin"). Loaded by: schedule.html, timesheets.html.
- **time-list.js**: Times as am and pm (Cooper, 24 Dec 2026: "use am and pm not 24hr time"). Loaded by: booking-check.js, meeting-today.js, offer-check.js, regular-hours.js, schedule-meeting.js, schedule.html.
- **timesheet-tiles.js**: Timesheets on a phone as slim tiles (item 193): the person's own week and anything that needs fixing stay open at the top; the rest is one closed row ... Loaded by: nothing found.
- **urgent.js**: Urgent messages (items 162 and 187): the Urgent tick on a feed post or comment, a chat message, a task, a meeting action or a reply on Updates and ... Loaded by: bugs.html, chat.html, home.html, meetings.html, supabase-client.js.
- **variation-sign.js**: Variations signed by the client (backlog item 147, docs/spec "Variations"): the signing part of each card on the job page's Variations tab. Loaded by: project.html. Calls: `variation-sign`.
- **variations-tab.js**: The Variations tab of a job (backlog item 192, docs/spec "Variations"): work outside the scope, the whole window in two panes. Loaded by: project.html. Calls: `approval-actions`, `create-variation`, `delete-variation`, `price-variations`.
- **variations-worksheet.js**: The parts of the worksheet on the job page's Variations tab (backlog item 192, docs/spec "Variations"): timeSection a schedule of rates variation's ... Loaded by: variations-tab.js.
- **waiting-on-us.js**: Home > Waiting on us (item 123 B3 and B4): one card at the top of Home with every customer who is waiting on us, there until it is done. Loaded by: home.html.
- **writing-help.js**: Spell check and Polish on every multi-line text box (docs/PROJECT_SPEC.md A33). Loaded by: supabase-client.js. Calls: `polish-text`.

## Netlify functions (`netlify/functions/`)

In square brackets: the caller checks the file names (none means it is public by design, a webhook or a scheduled job: check before trusting it). In round brackets: its schedule from `netlify.toml`. "Called by: nothing found" is normal for a webhook, a scheduled job or a link in an email.

- **abn-lookup** [requireActiveUser]: Any active logged-in user. Proxies the free ABN Lookup web service (abr.business.gov.au) so the registered GUID stays server-side. Called by: js/abn-search.js. Shared: abr, require-active-user.
- **accept-quote**: Public - no staff login, called straight from the client-facing quote page. Security comes from the same random token model already used to view the ... Called by: quote.html. Shared: create-job-from-quote, require-admin, start-finalize-documents.
- **accept-variation**: Public - no staff login, called from the client-facing variation page. Security comes from the random token, the same model as accept-quote.js. Called by: quote.html. Shared: approve-variation, require-admin.
- **admin-update-time-entry** [requireAdmin]: Lets an admin correct which cost centre(s) a logged time_entry is attributed to, or reclassify it as office/training/other time - for ANY staff ... Called by: js/job-time.js. Shared: require-admin, time-entry-moves.
- **ai-chat-background** [requireInternal]: The actual "Ask AI" tool-calling loop, run as a Netlify background function (up to 15 minutes) instead of inline in the request the browser made. Called by: fn ai-chat. Shared: ai-actions, claude-json, get-integration-key, polyfill-websocket, require-internal, sparky-tools.
- **ai-chat-status**: Polled by the "Ask AI" chat widget after ai-chat.js hands back a job id, until status is 'done' or 'error'. Called by: js/supabase-client.js. Shared: polyfill-websocket.
- **ai-chat**: Starts an "Ask AI" chat turn and returns immediately with a job id - the actual tool-calling loop (often several chained Claude calls: search the ... Called by: js/supabase-client.js. Calls: `ai-chat-background`. Shared: polyfill-websocket, require-internal, site-url.
- **ai-run-action**: carries out ONE change the AI assistant proposed, after the person pressed Confirm in the chat. Called by: js/supabase-client.js. Shared: ai-actions, polyfill-websocket.
- **airwallex-webhook**: Configured in Airwallex web app > Settings > Developer > Webhooks, subscribed to the single event payment_link.paid. Called by: nothing found. Shared: advance-job-stage, get-integration-key, interest-invoice, invoice-events, regenerate-invoice-pdf, require-admin, same-text.
- **analyze-csv-columns** [requirePricingRole]: Uses the Anthropic API to work out which CSV column is which (name, email, phone, address) - handles arbitrary, oddly-named, or combined columns ... Called by: clients.html. Shared: claude-json, get-integration-key, require-pricing-role.
- **analyze-meeting-background** [requireActiveUser]: background function (up to 15 minutes), so the page does not wait on it: it sets meetings.ai_status to 'analyzing', and to 'ready' (with the draft in ... Called by: js/meeting-recorder.js. Shared: claude-json, get-integration-key, meeting-ai, require-active-user.
- **approval-actions** [requirePricingRole]: Pricing roles only. Records what the client said outside the app: approve a fixed-price variation approved by email, phone or in person (quotes are ... Called by: js/variations-tab.js, project.html. Shared: approve-variation, require-pricing-role.
- **archive-completed-jobs** (@daily): Scheduled function (see netlify.toml - runs @daily, no manual trigger or UI step needed, Netlify enables scheduled functions by default). This app's ... Called by: nothing found. Shared: agent-log, require-admin.
- **bill-variations** [requirePricingRole]: Pricing roles only. Prices each chosen do-and-charge variation onto its own stage (cost centre, created when the variation was logged - it is what ... Called by: js/invoice-claim.js. Shared: credit-room, require-pricing-role, variation-discount, variation-lines.
- **chat-after-send** [requireActiveUser]: called by chat.html right after it sends 1. Pushes the notifications for those messages straight away, instead of waiting up to a minute for ... Called by: js/chat.js. Calls: `chat-ai-background`. Shared: polyfill-websocket, push, require-active-user, require-internal, site-url.
- **chat-ai-background** [requireInternal]: Background (up to 15 minutes). Started by chat-after-send.js with the sender's login and their new message ids, or by chat-ai-sweep.js with { sweep ... Called by: fn chat-after-send, fn chat-ai-sweep. Shared: chat-ai, polyfill-websocket, require-admin, require-internal.
- **chat-ai-sweep** (*/2 * * * *): Every 2 minutes (netlify.toml): makes sure no chat message is missed by Sparky's job tagging and voice transcripts, for example when a phone sent it ... Called by: nothing found. Calls: `chat-ai-background`. Shared: require-internal, site-url.
- **check-api-keys-status** [requireAdmin]: Admin-only. Returns which keys have a value saved, without ever returning the values themselves - the point is that the raw secret never has to reach ... Called by: settings.html. Shared: require-admin.
- **check-solar-compliance** [requirePricingRole]: Pricing-role gated, same as other quote-adjacent functions. Runs the project against the deterministic rule set in _shared/solar-compliance-rules.js ... Called by: js/supabase-client.js. Shared: require-pricing-role, solar-compliance-rules.
- **cleanup-text** [requireActiveUser]: Shared "clean this up" pass for any AI-generated text a staff member has since hand-edited (added, removed, or reworded parts of an AI draft, or ... Called by: js/prebuild-form.js. Shared: claude-json, get-integration-key, require-active-user.
- **client-cleanup-background** [requirePricingRole]: Background: the two clean-up scans on the Clients page (backlog item 110), started by a button and left to run while the person carries on (a scan ... Called by: js/client-cleanup.js. Shared: agent-log, client-abns, client-duplicates, require-pricing-role.
- **client-cleanup** [requirePricingRole]: The review lists behind the Clients page's clean-up buttons (backlog item 110). Called by: js/client-cleanup.js, js/client-merge.js. Shared: client-abns, client-duplicates, require-pricing-role.
- **client-referral** [requirePricingRole]: The lead reward and referral link on the Clients page: { action: 'set_kind', clientId, kind: 'off'  'credit' } a credit off our work, never a payout ... Called by: js/clients-portal.js. Shared: portal-mail, require-pricing-role, site-url.
- **create-credit-note** [requireFinanceRole]: Records a credit note against an already-raised invoice - reduces what's still owed on it (account credit, the default) or, if refund is true, just ... Called by: js/invoice-actions.js, js/po-send.js. Shared: build-xero-credit-note-payload, invoice-events, lead-rewards, require-finance-role.
- **create-invoice** [requirePricingRole]: items (do-and-charge invoice builder): Stock materials, prebuilds and labour lines (item 41: hours x $/hr per clocked shift, naming the shifts ... Called by: js/invoice-claim.js, js/project-invoice-actuals.js, project.html. Shared: compute-due-date, credit-room, invoice-events, invoice-items, lead-rewards, rate-cards, require-pricing-role, service-invoice-prices.
- **create-staff-invite** [requireAdmin]: The office side of the new hire join link (backlog item 131, see _shared/staff-invites.js). Called by: js/new-hire.js. Shared: require-admin, staff-invites.
- **create-variation** [requireActiveUser]: Answers { ok, id, number, lines? } (lines: the priced lines of a fixed-price one or an estimate). Called by: js/variations-tab.js. Shared: credit-room, fixed-variation-lines, job-plan, rate-cards, require-active-user.
- **cut-out-picture** [requirePricingRole]: Pricing roles (the picture editor on a quote, js/photo-compose.js). Cuts the equipment out of a picture: sends the picture to the cut-out service and ... Called by: js/photo-compose.js. Shared: get-integration-key, require-pricing-role.
- **decline-by-client**: Public, called from the client's own quote or variation page (the "Decline" button). Security is the random token, the same as accept-quote.js / ... Called by: quote.html. Shared: require-admin.
- **delete-variation** [requireActiveUser]: Deletes a logged variation along with its stage (cost centre). Called by: js/variations-tab.js. Shared: require-active-user.
- **draft-reply-background** [requireInternal]: Background: Draft reply pressed in the Inbox (item 55). Postie drafts one conversation the same way it drafts Priority mail, in the mailbox's voice ... Called by: fn email-actions. Shared: agent-log, email-agent, mailboxes, require-admin, require-internal.
- **email-actions** [requireActiveUser]: Everything on the Inbox page that also has to change Gmail, or that staff cannot write directly. Called by: js/email-compose.js, settings.html. Calls: `draft-reply-background`. Shared: check-caller, get-integration-key, gmail-sync, mailboxes, require-active-user, require-internal, site-url.
- **extract-credential-doc** [requireActiveUser]: Any active logged-in user - covers both an admin adding a company insurance policy and a staff member uploading their own licence certificate from ... Called by: js/supabase-client.js. Shared: claude-json, get-integration-key, require-active-user.
- **extract-email-job** [requireActiveUser]: Reads a shared-inbox conversation and pulls out what is needed to start a quote or a job from it: who the real client is (not always the sender - an ... Called by: js/email-compose.js. Shared: claude-json, get-integration-key, mailboxes, require-active-user.
- **extract-knowledge-content-background** [requireActiveUser]: Reads whatever a staff member added to the Knowledge Base - a pasted website URL, or an uploaded PDF/image/spreadsheet - into plain searchable text. Called by: knowledge.html. Shared: claude-json, get-integration-key, require-active-user.
- **extract-statement-background** [requirePricingRole]: Same background-job pattern as extract-pricelist-background.js - a multi-page statement can take longer than a normal function allows. Called by: suppliers.html. Shared: require-pricing-role, statement-ai.
- **extract-statement** [requirePricingRole]: Pricing roles only. A supplier statement lists their invoices and a running balance - this extracts that list so it can be reconciled against our own ... Called by: supplier-detail.html. Shared: require-pricing-role, statement-ai.
- **extract-supplier-invoice** [requireActiveUser]: Any active user (item 51: the person at the counter scans the receipt into a Create PO panel; before that it was pricing roles only). Sends the ... Called by: js/po-scan.js, js/supabase-client.js, supplier-detail.html, suppliers.html. Shared: require-active-user, supplier-invoice-ai.
- **finalize-quote-documents-background** [requireInternal]: Background function (the PDFs take a while). It only does bookkeeping; the PDFs themselves are made by generate-client-document-pdf.js, which it ... Called by: _shared/start-finalize-documents. Calls: `generate-client-document-pdf`. Shared: require-admin, require-internal, site-url.
- **formbay-create-form** [requirePricingRole]: Create is the only thing in the app that writes to Formbay. It signs and submits nothing: those stay in Formbay's app, as they are the installer's ... Called by: js/formbay-card.js. Shared: formbay, formbay-sync, require-pricing-role.
- **formbay-poll-background** (*/15 * * * *): Scheduled every 15 minutes (netlify.toml). Keeps every job's Formbay form up to date by itself (item 101): the stage, what it is waiting on, the NMI ... Called by: nothing found. Shared: formbay, formbay-sync, require-admin.
- **formbay-sync** [requirePricingRole]: Reads from Formbay only. The how is in _shared/formbay-sync.js. Called by: js/formbay-card.js. Shared: formbay, formbay-sync, require-pricing-role.
- **formbay-webhook**: Configured in Formbay > Settings > Webhooks, subscribed to job.created, job.updated, job.deleted and doc.updated. Formbay sends a webhook.test ping ... Called by: nothing found. Shared: get-integration-key, require-admin, same-text.
- **generate-client-document-pdf** [requireActiveUser, requireInternal, requirePricingRole]: Renders the actual client-facing quote.html / invoice.html page (via headless Chromium) into a real PDF. Called by: _shared/regenerate-invoice-pdf, fn finalize-quote-documents-background, fn warm-pdf, js/client-statement.js, js/clients-agreement.js, js/supabase-client.js, js/supplier-quotes.js, project.html. Shared: require-active-user, require-admin, require-internal, require-pricing-role, site-url.
- **generate-installer-summary** [requireActiveUser]: Cooper's suggestion (Bugs & Updates board, "Installer job card quote summary"): once a quote's scope of works is written, the installer on site ... Called by: js/supabase-client.js. Shared: claude-json, get-integration-key, require-active-user.
- **generate-invoice-notes** [requirePricingRole]: Writes the "Work completed" note for an invoice (item 59) from what the installers wrote on the job: site reports (site_reports, item 151; a day with ... Called by: js/invoice-notes.js. Shared: claude-json, get-integration-key, require-pricing-role.
- **generate-lead-summary** [requirePricingRole]: Turns a lead's raw source + details JSON (see WEBSITE_LEAD_CAPTURE.md for the shape each source sends) into a short, plain-English "what does this ... Called by: leads.html. Shared: claude-json, get-integration-key, require-pricing-role.
- **generate-prebuild-description** [requirePricingRole]: Drafts a prebuild's client-facing description in the house format: an ALL CAPS "SUPPLY AND INSTALL NEW ..." title line, then a short trade- language ... Called by: js/prebuild-form.js. Shared: claude-json, get-integration-key, require-pricing-role.
- **generate-scope** [requirePricingRole]: Uses your Anthropic API key (set in Settings > API Keys, falls back to the ANTHROPIC_API_KEY environment variable if that hasn't been set yet) to ... Called by: project.html. Shared: claude-json, get-integration-key, require-pricing-role.
- **generate-signed-document** [requireActiveUser, requireInternal]: Turns one onboarding_document_signatures row into a real, saved PDF - the plain-text snapshot of what was agreed to, the signer's name and the date ... Called by: js/document-signing.js. Shared: pdf-cover-page, require-active-user, require-admin, require-internal.
- **generate-solar-tasks** [requireActiveUser]: Client-facing wrapper around _shared/word-solar-tasks.js, used from the quote page's compliance checklist panel to turn the missing items from ... Called by: js/supabase-client.js. Shared: require-active-user, word-solar-tasks.
- **generate-sow** [requirePricingRole]: Drafts a full scope-of-works document from a brief, the stage names/ descriptions already generated, and optionally the actual content of uploaded ... Called by: project.html. Shared: claude-json, get-integration-key, require-pricing-role.
- **get-accrued-labour-cost** [requireActiveUser]: Any active logged-in user (the labour-budget %, shown to every role, is derived from this even though the $ figure itself is only ever displayed to ... Called by: project.html, projects.html. Shared: compute-labour-cost, require-active-user.
- **get-build-board** [requireAdmin]: Admin only. The Build board page (build-board.html, backlog items 149, 163 and 164): every item on one track by where it is at (reported, planned ... Called by: build-board.html. Shared: build-board, build-map, github-docs, require-admin.
- **get-email-attachment** [requireActiveUser]: returns one attachment (or inline image) of an email in the Sales inbox or a My inbox as base64, fetched from Gmail on demand. Called by: js/email-compose.js. Shared: google-client, mailboxes, require-active-user.
- **get-invoiceable-actuals** [requirePricingRole]: Pricing roles only - same audience as raising any invoice. A job with no quote behind it (proposal_template 'direct_job', see dashboard.html's "+ New ... Called by: js/project-invoice-actuals.js, project.html. Shared: job-actuals, require-pricing-role.
- **get-itemised-labour-cost** [requireFinanceRole]: Admin/Finance only - narrower than the pricing-role gate used for aggregate cost figures elsewhere. Returns cost per individual time_entries row ... Called by: js/job-time.js. Shared: compute-labour-cost, require-finance-role.
- **get-licence-share**: Public (no login) - this is what the share-licences.html page calls. The secret is the unguessable token in the link. Called by: share-licences.html. Shared: build-email-signature, require-admin.
- **get-or-create-payment-link**: Public - no staff login involved, this is called by the client from the invoice page itself. Security comes from the same random-UUID token model ... Called by: invoice.html. Shared: airwallex-client, require-admin.
- **get-overhead-xero-accounts** [requireFinanceRole]: Finance and admin only. Lists every expense account on the last N months of the Xero Profit and Loss (N from overhead_settings.xero_months) with its ... Called by: overheads.html. Shared: overheads-xero, require-finance-role.
- **get-review-request**: an emailed "Ask for a review" link a staff member's own review link (Home > My link). Called by: review.html. Shared: require-admin.
- **get-time-offer**: What the client's pick-a-time page shows: the job, the site, who would come, each option and whether it is still free, and the offer's state. Called by: pick-time.html. Shared: require-admin, schedule-emails.
- **get-xero-chart-of-accounts** [requirePricingRole]: Pricing roles only (same guard as every other Xero-touching function). Returns the real chart of accounts and tax rates straight from Xero, so ... Called by: settings.html. Shared: require-pricing-role, xero-client.
- **google-oauth-callback**: The redirect target Google sends the browser back to after the consent screen. Called by: fn google-oauth-start. Shared: get-integration-key, gmail-sync, google-client, mailboxes, require-admin, site-url.
- **google-oauth-start** [requireActiveUser, requireAdmin]: sales@ (admin only, Settings) your own work Gmail (any staff, Inbox > My inbox) Returns the Google consent-screen URL to send the browser to; the ... Called by: js/inbox-connect.js, settings.html. Calls: `google-oauth-callback`. Shared: require-active-user, require-admin, site-url.
- **job-client-message** [requireActiveUser]: Staff side of the client portal: { action: 'reply', projectId, body, email } a message on the job's thread with the client (the Emails tab's Client ... Called by: js/client-due.js, js/feed-client.js. Shared: check-caller, portal-mail, require-active-user, schedule-emails, send-recorded-email.
- **job-pack** [requireActiveUser]: Reads the checklist lines of these jobs that the AI has not seen yet, for Before you leave on the job, Home and My Day (backlog item 217 ... Called by: js/job-pack.js. Shared: get-integration-key, job-pack-read, require-active-user.
- **jobs-left-to-invoice** [requirePricingRole]: Pricing roles only (it answers in sell prices). Called by public/js/left-to-invoice.js for the Jobs list's Left to invoice column and the job page's ... Called by: js/left-to-invoice.js. Shared: job-actuals, require-pricing-role.
- **join-claim**: A new hire sets their password on the join page (join.html, backlog item 131). Called by: join.html. Shared: require-admin, staff-invites.
- **join-lookup**: What the join page (join.html, backlog item 131) shows a new hire before they set a password. Called by: join.html. Shared: require-admin, staff-invites.
- **lead-reward** [requirePricingRole]: The two things a person does to a lead reward, from the Clients page: { action: 'cancel', rewardId, reason } cancel a reward not yet on an invoice ... Called by: js/clients-portal.js. Shared: lead-rewards, require-pricing-role.
- **lead-rewards-background** (*/15 * * * *): Scheduled every 15 minutes (netlify.toml): lead rewards that are owed become Xero credit notes, come off the referrer's oldest unpaid invoice and are ... Called by: nothing found. Shared: agent-log, lead-rewards, require-admin.
- **learn-writing-style** [requireActiveUser]: Any active staff member, for their own My inbox; Admin, Finance or Sales for sales@. { mailbox: 'mine'  'sales', action: 'learn' } asks Postie to ... Called by: settings.html. Shared: gmail-sync, require-active-user.
- **link-employee-to-xero** [requireFinanceRole]: Admin/finance-only. Links app staff to their EXISTING Xero Payroll AU employee record. Called by: js/staff-xero-link.js, settings.html. Shared: require-finance-role, xero-client.
- **list-staff-emails** [requireActiveUser]: Any active logged-in user - the Team page needs everyone's email as a clickable mailto: link, but email only lives in Supabase Auth, not the profiles ... Called by: staff.html, team.html. Shared: auth-users, require-active-user.
- **list-users** [requireAdmin]: Admin-only. Combines Supabase Auth's user list (for email, invite status) with the profiles table (for role, active, full_name), since that split ... Called by: settings.html. Shared: auth-users, require-admin.
- **lookup-xero-ids** [requireAdmin]: Admin-only. Fetches the two Xero-side IDs the "Xero connection" panel needs - the Job tracking category and the Ordinary Hours earnings rate - since ... Called by: settings.html. Shared: require-admin, xero-client.
- **mailbox-work-background** [requireInternal]: Background function (up to 15 minutes). Started by the Gmail sync (_shared/gmail-sync.js) when new mail came in or work is waiting, by a new Gmail ... Called by: _shared/gmail-sync. Shared: agent-log, email-agent, gmail-sync, google-client, mailbox-cleanup, require-admin, require-internal, supplier-quote-intake, writing-style.
- **manually-approve-quote** [requirePricingRole]: Pricing roles only. For approvals that didn't happen through the client clicking "Approve" on their own quote page - a phone call, an email, a ... Called by: project.html. Shared: create-job-from-quote, require-pricing-role.
- **notify-test** [requireActiveUser]: sends the signed-in person a test notification right now (the "Send a test" button in the notifications panel), so they can see phone notifications ... Called by: js/notifications.js. Shared: push, require-active-user.
- **ops-digest** (0 18,19 * * *): Scheduled (netlify.toml): the ops manager's morning digest, 5am Sydney time. Called by: ops.html. Shared: agent-log, require-admin, statement-intake.
- **pick-time**: Replies: { ok: true, booked: [...] }, { ok: true, declined: true }, or { ok: false, error, taken: true } when someone was booked in the meantime (the ... Called by: pick-time.html. Shared: agent-log, require-admin, schedule-emails, send-recorded-email.
- **plan-email** [requirePricingRole]: Admin, Finance and Sales only. Telling the client a job's dates from the Plan view: { action: 'draft', projectId } the editable email: a first ... Called by: js/plan-panels.js. Shared: job-plan, require-pricing-role, schedule-emails, send-recorded-email.
- **po-delivery** [requireActiveUser]: Any active user (the apprentice in the shed). Two actions: { action: 'read', fileBase64, mediaType, po_id? } reads the photo of the delivery note (or ... Called by: js/po-delivery.js. Shared: bill-check, po-delivery, require-active-user, require-admin, supplier-bill-intake.
- **po-from-scan** [requireActiveUser]: The person at the counter scans the receipt into a Create PO panel. Called by: js/po-scan.js. Shared: bill-check, require-active-user, require-admin.
- **polish-text** [requireActiveUser]: Returns { ok, text, changed }. Called by js/writing-help.js on every multi-line text box. Called by: js/writing-help.js. Shared: claude-json, get-integration-key, require-active-user, writing-style.
- **portal-invite** [requireActiveUser]: Sends a client their portal login (backlog item 74; the work is _shared/portal-invite.js): makes the portal account with a temporary password if ... Called by: js/clients-portal.js. Shared: portal-invite, portal-session, require-active-user.
- **portal-login** [requirePortalSession]: The client portal's login (backlog item 74). Body { action, email, password, code, request, device }: password email and password. Called by: js/portal.js. Shared: client-ip, portal-mail, portal-session, portal-tries, require-admin.
- **portal-read** [requirePortalSession]: Everything the client portal reads (backlog item 74), body { action, projectId }: Every call writes its usage row (portal_events) through auth.log ... Called by: js/portal.js. Shared: portal-data, portal-session, schedule-emails.
- **portal-write** [requirePortalSession]: What a client may change from the portal (backlog item 74): Per login an hour (counted from the usage log, each try once, refused tries too): 5 ... Called by: js/portal.js. Shared: portal-data, portal-requests, portal-session, schedule-emails.
- **preview-email-signature** [requireActiveUser]: Any active staff member. Returns the HTML of their own signature, built by exactly the same code send-gmail.js uses, so the preview in Settings > My ... Called by: js/my-details.js. Shared: build-email-signature, require-active-user.
- **price-list-inbox** [requirePricingRole]: Pricing roles only (Admin, Finance, Sales). The work lives in _shared/price-list-intake.js. Called by: js/supabase-client.js, price-lists.html. Shared: price-list-intake, require-pricing-role.
- **price-variations** [requirePricingRole]: Pricing roles only. What each logged variation that is still "to bill" is worth right now (labour at each person's sell rate, Stock materials at cost ... Called by: js/invoice-claim.js, js/variations-tab.js. Shared: require-pricing-role, variation-lines.
- **process-price-lists-background** [requireInternal]: Background function: reads supplier price lists emailed to sales@ or invoice@ and keeps material cost prices up to date ... Called by: _shared/price-list-intake. Shared: agent-log, gmail-sync, price-list-intake, require-internal.
- **process-statements-background** [requireInternal]: Background function: checks new supplier bills against their POs (_shared/bill-check.js) and reads and reconciles supplier statements emailed to ... Called by: _shared/statement-intake. Shared: agent-log, gmail-sync, require-internal, statement-intake.
- **process-supplier-bills-background** [requireInternal]: Background function (reading a PDF with Claude takes longer than a normal function gets). Started by the Gmail sync (_shared/gmail-sync.js) when an ... Called by: _shared/supplier-bill-intake. Shared: agent-log, gmail-sync, require-internal, supplier-bill-intake.
- **push-bill-to-xero** [requirePricingRole]: credit note to Xero now, as _shared/push-bill-to-xero.js does for the worker. Called by: supplier-detail.html. Shared: push-bill-to-xero, require-pricing-role.
- **push-bills-to-xero-background** (*/15 * * * *): Scheduled every 15 minutes (netlify.toml): every approved supplier bill or credit note not yet in Xero goes up as a Bill (ACCPAY) or supplier credit ... Called by: nothing found. Shared: agent-log, push-bill-to-xero, require-admin.
- **push-credit-note-to-xero** [requireFinanceRole]: Finance/Admin only. Two separate Xero calls, both required - Xero's own rule, not ours: (1) create the credit note (Type ACCRECCREDIT, must be Status ... Called by: js/invoice-actions.js. Shared: build-xero-credit-note-payload, invoice-events, require-finance-role, xero-client.
- **push-emailed-invoice-background** [requireInternal]: Body: { invoiceId } An invoice goes to Xero by itself once it is emailed to the client (owner, 20 Nov 2026). Called by: _shared/push-invoice-to-xero. Shared: push-invoice-to-xero, require-admin, require-internal.
- **push-invoice-to-xero** [requirePricingRole]: Pricing roles only. Copies an already-created, already-sent invoice across to Xero as AUTHORISED (Xero's "Approved"), for the bookkeeper's records - ... Called by: js/invoice-actions.js. Shared: push-invoice-to-xero, require-pricing-role.
- **push-pay-rates-to-xero** [requireFinanceRole]: Admin/finance-only. Pushes each employee's 4 contract pay rates from the app into their EXISTING Xero Payroll AU pay template, so a pay rise is ... Called by: js/staff-editor.js, settings.html. Shared: require-finance-role, xero-client.
- **push-timesheets-to-xero** [requireFinanceRole]: Pushes each staff member's clocked hours in the range as one DRAFT timesheet per employee (the owner approves them in Xero; 26 Oct 2026). Called by: timesheets.html. Shared: compute-labour-cost, leave-hours-in-xero, require-finance-role, xero-client, xero-tracking.
- **push-to-pylon** [requirePricingRole]: "Create job in Pylon" used to just open a blank Pylon tab, meaning staff retyped the client's name/phone/email/site address a second time. Called by: project.html. Shared: address-parts, get-integration-key, require-pricing-role.
- **pylon-sync** [requirePricingRole]: Pulls a hardware summary (panel/inverter/battery counts) from Pylon's documented solar_designs API (https://app.getpylon.com/docs/api) so it can be ... Called by: project.html. Shared: get-integration-key, require-pricing-role.
- **raise-interest-invoice** [requirePricingRole]: Late payment interest (item 66). Charges the interest that has accrued on an overdue invoice (its "Charge interest" toggle on) as a separate GST free ... Called by: js/invoice-actions.js. Shared: interest-invoice, require-pricing-role.
- **read-electricity-bill** [requirePricingRole]: Reads every page of the customer's electricity bill filed on the quote (project_documents in the "Electricity bill" folder, private project-documents ... Called by: project.html. Shared: claude-json, get-integration-key, image-size, require-pricing-role.
- **read-knowledge-background** [requireActiveUser, requireInternal]: Background function (up to 15 minutes). The queue (knowledge_read_jobs) is the only way in: a job is queued by a logged-in person on the Knowledge ... Called by: _shared/knowledge-reader, fn read-knowledge-sweep, js/knowledge-list.js. Shared: knowledge-reader, require-active-user, require-admin, require-internal.
- **read-knowledge-sweep** (*/2 * * * *): Every 2 minutes (netlify.toml): starts the Knowledge Base reader if a read is queued, or a run died and left a job locked past its time. The reading ... Called by: nothing found. Calls: `read-knowledge-background`. Shared: agent-log, require-admin, require-internal, site-url.
- **read-part-label** [requireActiveUser]: Any active logged-in user (the guys scan parts on site). Reads the label with _shared/part-label-ai.js and answers { ok, label }. Called by: js/stock-scan.js. Shared: part-label-ai, require-active-user.
- **read-supplier-quote** [requirePricingRole]: Body: { quote_id } Pricing roles. Reads a supplier's quote on file (Tally, _shared/supplier-quote-intake.js readSupplierQuote) now: the Supplier ... Called by: js/supplier-quotes.js. Shared: require-pricing-role, supplier-quote-intake.
- **read-tafe-sheet** [requirePricingRole]: Admin, Finance and Sales only. Body: { file: the .xlsx or .xls as base64 }. Called by: js/tafe-days.js. Shared: require-pricing-role, tafe-sheet.
- **record-login** [requireActiveUser]: Records staff sign-ins and wrong passwords on the server (backlog item 15). Called by: login.html. Shared: auth-users, client-ip, require-active-user, require-admin.
- **refer**: The referral link's server side (backlog item 74b, step 3a). Body { r: <token>, action }: info -> { client: first word of the company name, rewards ... Called by: js/refer.js. Shared: referrals, require-admin.
- **remind-before-leaving** (*/15 0-8,17-23 * * *): Every 15 minutes from 4am to 7pm Sydney (netlify.toml): half an hour before a person's first booked start on a job today, one notification (bell and ... Called by: nothing found. Shared: agent-log, get-integration-key, job-pack-read, require-admin.
- **remind-client-bookings** (5 20,21 * * *): 7am Sydney, every day (netlify.toml runs it at 20:05 and 21:05 UTC; only the 7am one works): a phone notification about a booking that starts within ... Called by: nothing found. Shared: agent-log, job-plan, require-admin, schedule-emails.
- **remind-leads** (20 20,21 * * *): 7am Sydney, every day (netlify.toml runs it at 20:20 and 21:20 UTC; only the 7am one works): backlog item 39, so no lead gets lost. Called by: nothing found. Shared: agent-log, require-admin.
- **run-supplier-payments** [requireFinanceRole]: Supplier payments (docs/PO_REVIEW.md Delivery 1). Admin / Finance only. Called by: js/po-scan.js, js/supplier-bill-actions.js, supplier-detail.html, suppliers.html. Shared: require-finance-role.
- **save-api-keys** [requireAdmin]: Admin-only. Saves the integration keys typed on Settings > API Keys. Called by: settings.html. Shared: require-admin.
- **save-email-attachment** [requireActiveUser]: Saves one attachment of a received email onto a job it is tagged to (backlog item 53): photos -> site-photos/<job id>/<ts>-<name> + a project_photos ... Called by: js/email-job-files.js. Shared: email-attachment-files, gmail-sync, google-client, mailboxes, require-active-user, require-admin, require-pricing-role, supplier-quote-intake.
- **schedule-client** [requireActiveUser]: The job Schedule tab's server side. Any active staff member may read; Admin, Finance and Sales (the roles that may book, same as the ... Called by: js/job-schedule.js. Shared: portal-mail, require-active-user, schedule-emails, send-recorded-email, site-url.
- **send-gmail** [requireActiveUser]: Any active staff member. Sends as sales@thomsonenergy.com.au (or, for a reply in your own My inbox or with your own mailboxId, as your own address) ... Called by: js/assets.js, js/email-compose.js. Shared: build-email-signature, check-caller, google-client, invoice-events, mailboxes, push-invoice-to-xero, require-active-user, require-finance-role, require-pricing-role, send-recorded-email.
- **send-notifications** (* * * * *): Runs every minute (netlify.toml). Four jobs: 1. Timed reminders: a meeting action (job_tasks.remind_at) whose reminder time has come becomes a ... Called by: nothing found. Shared: agent-log, push, require-admin.
- **service-booking**: the booking questions for one job The roofer's link to the booking questions on a disconnect and reconnect job (backlog item 109). Called by: booking-questions.html. Shared: require-admin, service-jobs.
- **service-job** [requireActiveUser]: Price list jobs (disconnect and reconnect, backlog item 109). Called by: job-sheet.html, js/job-service.js, js/job-type.js, js/service-prices.js, js/supabase-client.js. Shared: require-active-user, service-jobs, site-url.
- **service-prices**: The disconnect and reconnect price list page (service-prices.html, backlog item 109). Called by: service-prices.html. Shared: require-admin, service-jobs.
- **set-user-password** [requireAdmin]: Admin-only. Directly sets a password for an existing user - for when invite/reset emails aren't arriving reliably. Called by: js/set-password.js. Shared: require-admin.
- **site-report-combine-background** [requireActiveUser]: Background: answers 202 at once. Called by: js/site-report.js. Shared: get-integration-key, require-active-user, site-report-combine.
- **site-report-read** [requireActiveUser]: The Site report's helper (backlog item 151, js/site-report.js). Called by: js/say-it.js, js/site-report.js. Shared: get-integration-key, require-active-user, site-report-sort.
- **site-sun** [requirePricingRole]: Pricing roles (the quote page's bill card calls it by itself, js/site-sun.js). Works out the sun figures for a quote's own site from ten years of ... Called by: js/site-sun.js. Shared: pylon-location, require-pricing-role, sun-climate.
- **sm8-copy-attachments-background** [requireAdmin]: Admin only. Second step of the ServiceM8 move, after sm8-import-jobs.js (the import screen starts it on its own once jobs are imported). Called by: sm8-import.html. Shared: get-integration-key, require-admin, sm8-import, sm8-labour.
- **sm8-import-jobs** [requireAdmin]: Admin only. Writes the rows the admin ticked on the review screen (sm8-import-preview.js + sm8-import-lines.js) as jobs, a few at a time - the page ... Called by: sm8-import.html. Shared: client-sites, require-admin, sm8-import.
- **sm8-import-lines** [requireAdmin]: Admin only. Second half of the ServiceM8 import dry run: after sm8-import-preview.js lists the open jobs, the review screen sends them here a few at ... Called by: sm8-import.html. Shared: get-integration-key, require-admin, sm8-import.
- **sm8-import-preview** [requireAdmin]: Admin only. The dry run for the ServiceM8 open-jobs import: reads every active Work Order job (and recent open quotes) from ServiceM8 and shows how ... Called by: sm8-import.html. Shared: require-admin, sm8-import.
- **sm8-staff** [requireAdmin]: Admin only. Matches each ServiceM8 staff member to a TEops person, so the ServiceM8 import (sm8-copy-attachments-background.js) can put their ... Called by: sm8-import.html. Shared: auth-users, get-integration-key, require-admin, sm8-import.
- **sort-job-task** [requireActiveUser]: The Add task screen's helper (backlog item 201, js/task-panel.js): what was said, sorted into the task, its subtasks and things to bring. Called by: js/task-panel.js. Shared: get-integration-key, job-task-sort, require-active-user.
- **submit-review**: an emailed "Ask for a review" link. Called by: review.html. Shared: require-admin.
- **suggest-prebuild-components** [requirePricingRole]: Pricing roles only (spends the Anthropic key). Guesses the labour and material components a prebuild needs from its name and client description ... Called by: js/prebuild-form.js. Shared: claude-json, get-integration-key, require-pricing-role.
- **suggest-quote-option** [requirePricingRole]: The option pick (backlog item 133 part 3): drafts which option on a quote's proposal suits this job and why. Called by: js/quote-option-advice.js. Shared: agent-log, claude-json, get-integration-key, meeting-ai, require-pricing-role.
- **suggest-stage-prebuilds** [requirePricingRole]: Pricing roles only (spends the Anthropic key). Reads the scope of works, the pre-quote answers and the stage names, and picks prebuilds from the ... Called by: js/supabase-client.js. Shared: claude-json, get-integration-key, require-pricing-role.
- **supplier-bill-inbox** [requirePricingRole]: Pricing roles only (the same people who can save supplier bills). Called by: js/po-bills-match.js, js/supplier-bill-actions.js, supplier-bills.html, supplier-detail.html. Shared: bill-check, require-finance-role, require-pricing-role, supplier-bill-intake.
- **supplier-bill-move** [requirePricingRole]: move { bill_id, po_id, note } move the bill to that PO (po_id null = no PO): supplier_bill_relocate, then the bill check runs again on the bill and ... Called by: js/supplier-bill-actions.js. Shared: bill-check, require-pricing-role.
- **supplier-checks** [requirePricingRole]: supplier page. Pricing roles only (Admin, Finance, Sales). See spec A11c. Called by: js/supabase-client.js, js/supplier-bill-actions.js, supplier-checks.html, supplier-detail.html. Shared: bill-check, require-pricing-role, statement-intake, supplier-email.
- **sweep-job-booked** (5 13,14 * * *): Scheduled function (see netlify.toml): just after midnight Sydney time. A job is only Job Booked while someone is scheduled to it (today or later) or ... Called by: nothing found. Shared: agent-log, require-admin.
- **sweep-licence-expiry** (15 13,14 * * *): Scheduled function (see netlify.toml): just after midnight Sydney time. Licence expiry agent (migration 20261103000000): 1. Called by: nothing found. Shared: agent-log, require-admin.
- **sweep-policy-emails** (*/5 * * * *): Scheduled function (see netlify.toml): every 5 minutes. Emails each staff member the required policies they have not signed and have not been emailed ... Called by: nothing found. Shared: agent-log, policy-emails, require-admin.
- **sweep-quote-expiry** (10 13,14 * * *): Scheduled function (see netlify.toml): just after midnight Sydney time. Quotes and fixed-price variations are valid until a date set when they are ... Called by: nothing found. Shared: agent-log, require-admin.
- **sweep-schedule-repeats** (20 13,14 * * *): Scheduled function (see netlify.toml): just after midnight Sydney time. A weekly repeat on the Schedule (TAFE every Tuesday, the Monday meeting, an ... Called by: nothing found. Shared: agent-log, require-admin.
- **sync-bugs-to-repo** [requireActiveUser]: Any active logged-in user. Called after every bug/update-idea submission, status change, or comment on the Bugs & Updates page. Called by: bugs.html. Shared: require-active-user.
- **sync-energy-plans-background** [requireInternal]: Downloads every retailer's current electricity market plans on the NSW and QLD networks from the AER's Consumer Data Right product data into ... Called by: fn sync-energy-plans. Shared: energy-plans, require-admin, require-internal.
- **sync-energy-plans** (*/15 * * * *): Every 15 minutes (netlify.toml): starts the retail plan download (sync-energy-plans-background.js) when the last good one is over 20 hours old and ... Called by: nothing found. Calls: `sync-energy-plans-background`. Shared: agent-log, require-admin, require-internal, site-url.
- **sync-gmail-now** [requireActiveUser]: the "Sync now" button (Settings and Inbox). Same work as the scheduled sync-gmail.js, but callable over HTTP and limited to signed-in staff. Called by: inbox.html, settings.html. Shared: gmail-sync, require-active-user.
- **sync-gmail** (*/5 * * * *): Scheduled (every 5 minutes, see netlify.toml): pulls new mail for sales@thomsonenergy.com.au into email_threads / emails. The "Sync now" buttons use ... Called by: ops.html. Shared: agent-log, gmail-sync.
- **sync-leave-balances-now** [requireFinanceRole]: the Staff page's "Refresh from Xero" button. Same work as the daily sync-leave-balances.js, but callable over HTTP (Netlify does not route HTTP calls ... Called by: staff.html, timesheets.html. Shared: require-finance-role.
- **sync-leave-balances** [requireFinanceRole] (30 17 * * *): Scheduled (daily, see netlify.toml) and POST from a finance role: copies each linked employee's leave balances from Xero Payroll AU into ... Called by: nothing found. Shared: agent-log, require-admin, require-finance-role, xero-client.
- **sync-overheads-nightly** (@daily): Scheduled (see netlify.toml): once a day, refreshes the Xero-sourced overhead lines from the Profit and Loss report so the overhead rates stay live ... Called by: nothing found. Shared: agent-log, overheads-xero, require-admin.
- **sync-overheads** [requireFinanceRole]: Finance and admin only. Saves which Xero expense account belongs to which overhead bucket (employee / company / ignore), then rewrites the ... Called by: overheads.html. Shared: overheads-xero, require-finance-role.
- **sync-sm8-deposits-to-xero** [requirePricingRole]: Pricing roles only. A deposit taken in ServiceM8 (a paid claim on the job's stage, cost_centres.imported_claims with paid and method, item 71) lands ... Called by: project.html, sm8-import.html. Shared: build-xero-invoice-payload, require-pricing-role, xero-client.
- **tag-photos-background** [requireActiveUser]: Background: tags the pictures just added to a job (backlog item 73b). Called by the browser right after job pictures upload (js/photo-tags.js ... Called by: js/supabase-client.js. Shared: agent-log, photo-tagger, require-active-user.
- **tag-photos** [requireAdmin]: Admin only (Settings > Company Details > Picture tags, js/settings-photo-tags.js). Reads one job picture with _shared/photo-tagger.js and answers { ... Called by: js/settings-photo-tags.js. Shared: photo-tagger, require-admin.
- **toggle-user-active** [requireAdmin]: Admin-only. Deactivating both bans the account (so they truly can't log in, not just a cosmetic flag) and flips profiles.active for the UI. Called by: settings.html. Shared: require-admin.
- **transcribe-meeting** [requireActiveUser]: Turns a meeting's uploaded recording (meetings.audio_path, in the private meeting-audio bucket) into a speaker-by-speaker transcript using AssemblyAI. Called by: js/meeting-recorder.js. Shared: get-integration-key, require-active-user.
- **update-invoice-details** [requirePricingRole]: Pricing roles. Edit details on an invoice that is not paid, whether or not it is in Xero: the invoice date, due date and name, who it is billed to ... Called by: js/invoice-actions.js. Shared: address-parts, invoice-events, lead-rewards, regenerate-invoice-pdf, require-pricing-role, update-invoice-in-xero.
- **update-invoice-lines** [requirePricingRole]: Edits a do-and-charge invoice before it reaches Xero (item 64): the Invoice actual costs panel (js/project-invoice-actuals.js) sends the whole new ... Called by: js/po-send.js, js/project-invoice-actuals.js. Shared: invoice-events, invoice-items, rate-cards, require-pricing-role, service-invoice-prices.
- **variation-sign** [requireActiveUser]: Item 147: puts a variation up for the client to sign. on_site any active staff member, on the job: the variation moves to Sent with this person as ... Called by: js/variation-sign.js. Shared: require-active-user.
- **verify-dev-mode** [requireAdmin]: Admin only. Checks the submitted password against the DEV_MODE_PASSWORD environment variable (never shipped to the browser, unlike a hardcoded ... Called by: settings.html. Shared: require-admin.
- **warm-pdf** (*/4 * * * *): Scheduled every 4 minutes (see netlify.toml): pings the PDF function so it stays loaded and the Chromium it needs is already unpacked. A PDF asked ... Called by: nothing found. Calls: `generate-client-document-pdf`. Shared: require-internal, site-url.
- **xero-webhook**: Configured in the Xero Developer Portal against this URL, subscribed to the "Invoices" topic. No auth header from Xero - instead every request is ... Called by: nothing found. Shared: advance-job-stage, get-integration-key, invoice-events, regenerate-invoice-pdf, require-admin, same-text, xero-client.

## Shared function code (`netlify/functions/_shared/`)

- **abr**: The ABN Lookup web service (abr.business.gov.au), used by abn-lookup.js (staff lookups in the browser) and the supplier bill reader (checking the ... Used by: _shared/client-abns, _shared/supplier-verify, abn-lookup.
- **address-parts**: An address in parts as a browser sent it (public/js/address-box.js, item 103), made safe to save. Used by: _shared/portal-requests, _shared/referrals, push-to-pylon, update-invoice-details.
- **advance-job-stage**: Shared by create-job-from-quote.js (when no deposit is required at all, so there's nothing for a payment webhook to advance later) and the payment ... Used by: _shared/create-job-from-quote, airwallex-webhook, xero-webhook.
- **agent-log**: How workers report to the ops manager (docs/AI_AGENTS_PLAN.md, migration 20261019010000). Used by: 27 files.
- **ai-actions**: Things the AI assistant can do for staff: create / change tasks and book / move / remove people on the Schedule. Used by: ai-chat-background, ai-run-action.
- **airwallex-client**: Shared Airwallex API client. Used by: get-or-create-payment-link.
- **apns**: Apple push (APNs) for the TEgo iPhone app. Web push (push.js) cannot reach the app, so push.js sends to iPhone devices through this instead. Used by: _shared/push.
- **approve-variation**: Shared by accept-variation.js (the client signs on the variation page) and variation-approval.js (staff record an approval by email, phone or in ... Used by: accept-variation, approval-actions.
- **auth-users**: Every login in Supabase Auth (email lives only there, not on profiles), paged: listUsers gives 50 a page by default, so past 50 accounts people ... Used by: _shared/policy-emails, _shared/portal-session, list-staff-emails, list-users, record-login, sm8-staff.
- **bill-check**: Checks a supplier bill against its PO, line by line (spec A11c, migration 20261019030000). Used by: 8 files.
- **build-board**: The Build board (backlog items 149 and 163): turns the docs every chat already keeps (the backlog index, the built list, the owner to-dos, the ... Used by: _shared/build-map, _shared/github-docs, get-build-board.
- **build-email-signature**: Builds the HTML (and plain-text fallback) email signature appended to everything sent from the shared inbox. Used by: 7 files.
- **build-map**: The Build board's map (backlog item 164): every item on one track by where it is at, joined to the pages, scripts, functions and tables it touches ... Used by: get-build-board.
- **build-mime-message**: Builds an RFC 2822 message for Gmail's users.messages.send. With bodyHtml it is multipart/alternative (plain text + HTML, so clients that can't or ... Used by: 7 files.
- **build-xero-credit-note-payload**: Shared by push-credit-note-to-xero.js - builds a Xero CreditNotes (ACCRECCREDIT) payload from a credit_notes row. Used by: create-credit-note, push-credit-note-to-xero.
- **build-xero-invoice-payload**: Shared by push-invoice-to-xero.js (creates a new Xero DRAFT invoice) and update-invoice-in-xero.js (re-sends the same InvoiceID to update its line ... Used by: _shared/build-xero-credit-note-payload, _shared/lead-rewards, _shared/push-bill-to-xero, _shared/push-invoice-to-xero, _shared/update-invoice-in-xero, sync-sm8-deposits-to-xero.
- **calc**: A small, safe calculator for the AI assistant. It parses the expression itself (no eval / Function), so all it can ever do is arithmetic. Used by: _shared/sparky-tools.
- **chat-ai**: Sparky in team chat (docs/AI_AGENTS_PLAN.md "Chat agents"): - Tagger: every new message is matched to a job. Used by: chat-ai-background.
- **check-caller**: Is the person calling a Netlify function a real, active staff member, and what is their role? The one staff check behind requireActiveUser ... Used by: 7 files.
- **claude-json**: The request body for every Claude call. Text cut by character count (clip, slice) can end on half an emoji: JavaScript strings are UTF-16, an emoji ... Used by: 31 files.
- **client-abns**: The background ABN search for clients (backlog item 110 point 8). Used by: client-cleanup, client-cleanup-background.
- **client-duplicates**: The client duplicate scan (backlog item 110). Rules first put likely pairs side by side (same ABN, email, phone or name, or one name inside the ... Used by: client-cleanup, client-cleanup-background.
- **client-ip**: The caller's address as Netlify reports it (its own header first, which a visitor cannot set, then the forwarded-for list). Used by: portal-login, record-login.
- **client-sites**: Server-side twin of resolveClientSite() in public/js/supabase-client.js. Used by: sm8-import-jobs.
- **compute-due-date**: Turns a client's payment_terms ('cod'  'net_7'  'net_14'  'net_30') into a due date, N days after the invoice date - COD (cash/card on delivery) is ... Used by: _shared/create-job-from-quote, _shared/interest-invoice, create-invoice.
- **compute-labour-cost**: Computes real accrued labour cost per stage (and per project) from time_entries, using each employee's actual pay rates. Used by: 8 files.
- **create-default-job-tasks**: Called from create-job-from-quote.js right after a job's cost centres are copied over from its source quote. Used by: _shared/create-job-from-quote.
- **create-job-from-quote**: Shared by accept-quote.js (client approves online) and manually-approve-quote.js (staff records a verbal/email/phone approval) - both need to do ... Used by: accept-quote, manually-approve-quote.
- **credit-room**: A variation that comes out below $0 is a credit (item 136). It comes off an invoice, so it can only be as big as what the job still has to invoice ... Used by: _shared/approve-variation, bill-variations, create-invoice, create-variation.
- **email-agent**: The email agent (docs/AI_AGENTS_PLAN.md "Email"): sorts every conversation in the Sales inbox and each connected My inbox into a section, labels it ... Used by: _shared/email-matters, draft-reply-background, mailbox-work-background.
- **email-attachment-files**: A received email's attachment as a file on a job (backlog items 53 and 81): the file name it gets, and the mark on emails.attachments[].saved_to so ... Used by: _shared/supplier-quote-intake, save-email-attachment.
- **email-matters**: Postie's older-conversations pass (item 56): a label for every conversation with no job. Used by: _shared/email-agent.
- **energy-plans**: Retail electricity plans from the AER's Consumer Data Right product reference data (the data behind Energy Made Easy), for the plan suggestions on a ... Used by: sync-energy-plans-background.
- **fixed-variation-lines**: A fixed-price variation's lines (job_variation_entries.fixed_lines), priced the way a quote stage is (backlog item 43, 4 Nov 2026): labour hours x ... Used by: _shared/approve-variation, create-variation.
- **formbay-sync**: Formbay forms (solar PV, battery BSTC, and the two together) and the job they belong to (item 101). Used by: formbay-create-form, formbay-poll-background, formbay-sync.
- **formbay**: Formbay (STC forms): the one place that talks to Formbay's Server API (trading.formbay.com.au). Used by: _shared/formbay-sync, formbay-create-form, formbay-poll-background, formbay-sync.
- **get-integration-key**: Fetches a third-party integration key (ServiceM8, Anthropic, Pylon, ...) from the api_keys table instead of a baked-in environment variable, so an ... Used by: 53 files.
- **github-docs**: Reads this repo on GitHub for the Build board (backlog items 149, 155 and 164): one file on a branch, and the open pull requests with their "check" ... Used by: get-build-board.
- **gmail-sync**: Gmail -> email_threads / emails sync, shared by sync-gmail.js (the every-5-minutes schedule) and sync-gmail-now.js (the "Sync now" buttons). Used by: 11 files. Calls: `mailbox-work-background`.
- **google-client**: Gmail API client. sales@thomsonenergy.com.au (the shared Sales inbox) is connected via a normal Google OAuth consent screen (log into sales@ once ... Used by: 18 files.
- **image-size**: The width and height of a JPEG, PNG or GIF from its bytes, without decoding it. Used by: read-electricity-bill.
- **interest-invoice**: Late payment interest invoices (items 66 and 68). One place that turns the interest accrued on an overdue invoice (its "Charge interest" toggle on) ... Used by: airwallex-webhook, raise-interest-invoice.
- **invoice-events**: Invoice history (item 61): one line in invoice_events for each thing the server does to an invoice, so the Invoices page can show who did what and ... Used by: 15 files.
- **invoice-items**: Stock materials and prebuilds added straight onto an invoice while it's being built (do-and-charge jobs, see openInvoiceActualCostsPanel in ... Used by: _shared/service-invoice-prices, create-invoice, update-invoice-lines.
- **job-actuals**: What a job has actually cost and what it should be invoiced for, per cost centre: the hours clocked (at each person's sell rate, split into Schedule ... Used by: _shared/portal-data, get-invoiceable-actuals, jobs-left-to-invoice.
- **job-pack-read**: Before you leave (backlog item 217): the gear the AI finds on a job's checklists. Used by: job-pack, remind-before-leaving.
- **job-plan**: The job plan's server side (backlog item 92). One place for: placeJobWindow a quote was approved: the job goes in the first gap that fits and the ... Used by: _shared/approve-variation, _shared/create-job-from-quote, create-variation, plan-email, remind-client-bookings.
- **job-task-sort**: The Add task helper (backlog item 201). sortJobTask(apiKey, { said, list }) what a person said or typed on the Add task screen, sorted into { task ... Used by: _shared/job-pack-read, sort-job-task.
- **knowledge-reader**: Knowledge Base background reader (docs/PROJECT_SPEC.md A26, migration 20261104010000). Used by: read-knowledge-background. Calls: `read-knowledge-background`.
- **labour-bands**: Schedule of Rates bands for billing a clocked shift to a client on a no-quote job (not wages: that is compute-labour-cost.js). Used by: _shared/job-actuals, _shared/portal-data.
- **lead-rewards**: Lead rewards as Xero credit notes (backlog item 74b, step 3b part 2; credits only, owner 20 Nov 2026). Used by: 7 files.
- **leave-hours-in-xero**: Leave hours in Xero match the app's count (item 143). Xero works out a leave application's hours from its dates and can count a public holiday as a ... Used by: push-timesheets-to-xero.
- **mailbox-cleanup**: Clean up: for a mailbox with years of unread mail. Instead of loading and reading every email, the whole inbox is scanned for who sent what (sender ... Used by: mailbox-work-background.
- **mailboxes**: Mailboxes: sales@ (shared) and each person's own Gmail (personal, private to them). Used by: 17 files.
- **meeting-ai**: Prompt building and answer checking for the meeting AI pass (analyze-meeting-background.js). Used by: analyze-meeting-background, suggest-quote-option.
- **ops-actions**: Ops manager actions for the AI assistant (docs/AI_AGENTS_PLAN.md): save an emailed bill against its PO, put one aside, and close a "Needs me" task. Used by: _shared/ai-actions.
- **overheads-xero**: Keeps the overhead lines live from Xero's Profit and Loss report. Used by: get-overhead-xero-accounts, sync-overheads, sync-overheads-nightly.
- **part-label-ai**: Reads a photo of a part's label (on the box, the bag or the item itself) with Claude and returns what is printed on it: the barcode digits, the part ... Used by: read-part-label.
- **pdf-cover-page**: One shared title/cover page, drawn identically for every document type this app turns into a real PDF (employment contracts, quotes, invoices) so ... Used by: generate-signed-document.
- **photo-tagger**: The picture tagger (backlog item 73b): reads one job photo with Claude and returns the tags it is found by (brands, what it shows, models read off a ... Used by: tag-photos, tag-photos-background.
- **po-delivery**: Delivery notes (backlog item 127): reads the photo taken when gear arrives and works out which PO it is for and which of that PO's lines came. Used by: po-delivery.
- **policy-emails**: Emails each staff member the required policies they have not signed yet (item 157 part G), so a policy reaches people who are not opening TEops: a ... Used by: sweep-policy-emails.
- **polyfill-websocket**: @supabase/supabase-js's createClient() eagerly builds a Realtime client (via @supabase/realtime-js) even when nothing here ever subscribes to a ... Used by: 7 files.
- **portal-data**: What the client portal shows (backlog item 74): the lists, one job, and the work so far on a do and charge job. Used by: portal-read, portal-write.
- **portal-invite**: Sends one email address its client portal login (backlog item 74). Used by: _shared/portal-requests, portal-invite.
- **portal-mail**: The portal's own emails (backlog item 74): the login code and the welcome with a temporary password. Used by: 7 files.
- **portal-requests**: Client portal requests and messages (backlog item 74 points 1, 8 and 9). Used by: _shared/portal-data, _shared/referrals, _shared/service-jobs, portal-write.
- **portal-session**: The client portal's one door (backlog item 74). Every portal function calls requirePortalSession first: it reads the device's token from the ... Used by: 7 files.
- **portal-tries**: The limits on the client portal's login (portal-login.js): how many passwords may be tried and how many codes asked for. Used by: portal-login.
- **price-list-ai**: Reads supplier price lists with Claude for the emailed price list reader (_shared/price-list-intake.js). Used by: _shared/client-duplicates, _shared/part-label-ai, _shared/photo-tagger, _shared/price-list-intake.
- **price-list-intake**: Emailed price lists (backlog item 8, spec A11b, migration 20261019020000). Used by: _shared/gmail-sync, price-list-inbox, process-price-lists-background. Calls: `process-price-lists-background`.
- **push-bill-to-xero**: Supplier bills to Xero (H4, item 83 part C). Pushes one approved supplier bill as an AUTHORISED Xero Bill (ACCPAY), or a credit note (item 82) as a ... Used by: push-bill-to-xero, push-bills-to-xero-background.
- **push-invoice-to-xero**: Pushes one TEops invoice to Xero as an AUTHORISED sales invoice and records the Xero id on it, with a "pushed to Xero" history line. Used by: _shared/interest-invoice, push-emailed-invoice-background, push-invoice-to-xero, send-gmail. Calls: `push-emailed-invoice-background`.
- **push**: Phone / browser push for the notifications table. Used by the scheduled send-notifications function (every minute) and by notify-test (instant). Used by: chat-after-send, notify-test, send-notifications.
- **pylon-location**: Where a quote's Pylon site is (backlog item 75): Pylon's API has no production or roof pitch figures for a design, but its solar project carries the ... Used by: site-sun.
- **rate-cards**: Charge rate levels and commercial agreements (items 46 and 48): a quote or job has a level (rate_cards, projects.rate_card_id), a percent of the ... Used by: 7 files.
- **referrals**: The referral link (backlog item 74b, step 3a: no money). A client's private link refer.html?r=<clients.referral_token> sends us work with no login ... Used by: _shared/portal-data, refer.
- **regenerate-invoice-pdf**: Asks generate-client-document-pdf to remake an invoice's PDF, so a PDF that was made while the invoice was unpaid gets its PAID stamp as soon as the ... Used by: _shared/lead-rewards, airwallex-webhook, update-invoice-details, xero-webhook. Calls: `generate-client-document-pdf`.
- **require-active-user**: Like requireAdmin/requirePricingRole, but for actions any active logged-in staff member should be able to trigger - e.g. running AI extraction on a ... Used by: 43 files.
- **require-admin**: Shared helper for admin-only Netlify functions. Used by: 76 files.
- **require-finance-role**: Like requirePricingRole, but narrower - Admin/Finance only, no Sales. Used by: 14 files.
- **require-internal**: Server-to-server calls between this site's own functions (a sync starting a background worker, the PDF warmer, the chat sweep, the invoice PDF ... Used by: 28 files.
- **require-pricing-role**: Like requireAdmin, but for actions that any pricing role (Admin/Finance/ Sales) should be able to trigger - pushing an invoice or timesheets to Xero ... Used by: 47 files.
- **routing-replies**: Auto replies that point a sender to the right mailbox (migration 20261103010000): Postie (the email agent, sales@): a supplier emailed an invoice to ... Used by: _shared/email-agent, _shared/supplier-bill-intake.
- **same-text**: Compares two secrets or signatures without giving away, by how long the answer takes, how much of a guess was right. Used by: _shared/require-internal, airwallex-webhook, formbay-webhook, xero-webhook.
- **schedule-emails**: Booking emails to the client and the bits every schedule function shares. Used by: 13 files.
- **send-recorded-email**: Sends an email through Gmail and records it in TEops (email_threads, emails, email_job_links), so it shows in the Inbox and on the job's Emails tab. Used by: 8 files.
- **service-invoice-prices**: The price of a price list line on an invoice (backlog item 213, 24 Dec 2026: SI3070 on J7074 was sold at the ServiceM8 quote's rates, not the price ... Used by: create-invoice, update-invoice-lines.
- **service-jobs**: Price list jobs: disconnect and reconnect at fixed prices (backlog item 109). Used by: _shared/job-actuals, _shared/portal-requests, _shared/service-invoice-prices, service-booking, service-job, service-prices.
- **site-report-combine**: The site report combiner (backlog item 169): when two or more people write a Site report on the same job and day, reads them together and returns one ... Used by: site-report-combine-background.
- **site-report-sort**: The site report sorter (backlog item 151): turns what an electrician said or typed at clock-out into the three parts of the Site report: work done ... Used by: site-report-read.
- **site-url**: The app's addresses. Used by: 26 files.
- **sm8-import**: Read-only ServiceM8 loader for the one-time open-jobs import (Settings > ServiceM8 Import). Used by: _shared/sm8-labour, sm8-copy-attachments-background, sm8-import-jobs, sm8-import-lines, sm8-import-preview, sm8-staff.
- **sm8-labour**: ServiceM8 import, labour and checklists: run by sm8-copy-attachments-background.js before the docs and photos, for every job already imported ... Used by: sm8-copy-attachments-background.
- **solar-compliance-rules**: The deterministic rule set behind the ready-to-send check and the handover checklist: distilled from docs/SOLAR_QUOTE_COMPLIANCE_REQUIREMENTS.md ... Used by: _shared/create-default-job-tasks, check-solar-compliance.
- **sparky-tools**: Sparky's read-only lookup tools (database, Knowledge Base, calculator, web search), shared by the Ask AI widget (ai-chat-background.js) and Sparky in ... Used by: _shared/chat-ai, ai-chat-background.
- **staff-invites**: New hire join links (backlog item 131): the rules shared by create-staff-invite (admin side) and join-lookup / join-claim (the public page a new hire ... Used by: create-staff-invite, join-claim, join-lookup.
- **start-finalize-documents**: Starts finalize-quote-documents-background.js (it replies 202 straight away and carries on in the background). Used by: _shared/approve-variation, accept-quote. Calls: `finalize-quote-documents-background`.
- **statement-ai**: Reads a supplier account statement (PDF or photo) with Claude. Used by: _shared/statement-intake, extract-statement, extract-statement-background.
- **statement-intake**: Supplier statements: emailed or uploaded, read and reconciled (spec A11c, migration 20261019030000). Used by: _shared/gmail-sync, ops-digest, process-statements-background, supplier-checks. Calls: `process-statements-background`.
- **storage-image**: A picture in the app's own storage, resized by Supabase on the way out (the render endpoint), so a page, a PDF or a model never downloads the original. Used by: _shared/pdf-cover-page, _shared/photo-tagger, _shared/portal-data.
- **sun-climate**: Long-run sun records for a place (backlog item 75): ten years of daily sun from NASA's POWER service (free, no key, the whole world on a grid of ... Used by: site-sun.
- **supplier-bill-intake**: invoice@ supplier bill intake (backlog item 8). Used by: 11 files. Calls: `process-supplier-bills-background`.
- **supplier-email**: Emails to suppliers about bills and statements (spec A11c): a query about a bill that does not match its PO, a query about statement issues, a ... Used by: supplier-checks.
- **supplier-invoice-ai**: Reads a supplier invoice or bill (PDF or photo) with Claude and returns the structured fields. Used by: _shared/po-delivery, _shared/supplier-bill-intake, _shared/supplier-quote-intake, extract-supplier-invoice.
- **supplier-quote-intake**: The quotes suppliers send back to a request for quote (backlog item 81), filed and read by themselves. Used by: mailbox-work-background, read-supplier-quote, save-email-attachment.
- **supplier-verify**: Checks the supplier details read off a bill against the ABN Lookup (_shared/abr.js), and creates a supplier from a bill when nobody matches (spec ... Used by: _shared/supplier-bill-intake.
- **tafe-sheet**: Reads the yearly timetable TAFE sends for one apprentice (backlog item 122) into a list of TAFE days. Used by: read-tafe-sheet.
- **template-job-tasks**: Default job tasks for the renovation, service work, solar and battery quote templates, built from the answers saved on the quote ... Used by: _shared/create-default-job-tasks, _shared/formbay-sync.
- **time-entry-moves**: Moving clocked shifts (time_entries) to the right job, stage or non-job category (backlog item 42). Used by: admin-update-time-entry.
- **update-invoice-in-xero**: Sends an invoice's details to the Xero invoice it was pushed as (owner, 16 Nov 2026): the date, due date, reference and contact (who it is billed ... Used by: update-invoice-details.
- **variation-discount**: A discount on a variation (item 136): dollars ex GST, or a percent of what the variation's other lines add up to. Used by: _shared/fixed-variation-lines, _shared/variation-lines, bill-variations.
- **variation-lines**: Works out what a job's "do and charge" variations are worth, line by line - shared by price-variations.js (the preview in the invoice panel) and ... Used by: bill-variations, price-variations.
- **word-solar-tasks**: Shared by generate-solar-tasks.js (the client-facing endpoint used from the quote page) and create-default-job-tasks.js (called server-side at job ... Used by: _shared/create-default-job-tasks, generate-solar-tasks.
- **writing-style**: Postie's writing style: learned from the replies already sent from a mailbox. Used by: _shared/email-agent, mailbox-work-background, polish-text.
- **xero-client**: Shared Xero API client for Custom Connections (client_credentials grant). Used by: 16 files.
- **xero-tracking**: Finds (or creates) a Tracking Option under the company's configured Xero tracking category (Settings > Xero connection > Xero Tracking Category ID) ... Used by: push-timesheets-to-xero.

## Tables

- **activity_log**: writes: _shared/ai-actions, _shared/approve-variation, _shared/client-abns, _shared/create-job-from-quote, _shared/job-plan, _shared/lead-rewards, _shared/portal-invite, _shared/portal-requests, _shared/portal-session, _shared/price-list-intake, _shared/push-bill-to-xero, _shared/referrals, _shared/service-jobs, _shared/supplier-bill-intake, _shared/supplier-quote-intake, _shared/supplier-verify, _shared/time-entry-moves, fn approval-actions, fn client-referral, fn create-variation, fn decline-by-client, fn job-client-message, fn pick-time, fn portal-login, fn portal-write, fn price-list-inbox, fn read-electricity-bill, fn record-login, fn run-supplier-payments, fn schedule-client, fn suggest-stage-prebuilds, fn supplier-checks, fn sweep-quote-expiry, fn sync-sm8-deposits-to-xero, fn variation-sign, js/supabase-client.js; reads: js/client-statement.js, logs.html, project.html, stock.html
- **agent_heartbeats**: writes: _shared/agent-log; reads: _shared/gmail-sync, fn ops-digest, ops.html
- **agent_runs**: writes: _shared/agent-log, fn ops-digest; reads: ops.html
- **agent_tasks**: writes: _shared/agent-log, _shared/ops-actions, fn ops-digest, ops.html
- **ai_chat_jobs**: writes: fn ai-chat, fn ai-chat-background; reads: fn ai-chat-status
- **ai_extraction_jobs**: writes: fn extract-statement-background, js/supabase-client.js
- **api_keys**: writes: _shared/gmail-sync, fn google-oauth-callback, fn google-oauth-start, fn save-api-keys; reads: _shared/get-integration-key, _shared/push-bill-to-xero, _shared/supplier-bill-intake, fn check-api-keys-status
- **asset_reminder_log**: writes: js/assets.js; reads: assets.html, js/home-attention.js
- **billable_rate_tiers**: writes: settings.html; reads: _shared/compute-labour-cost, _shared/fixed-variation-lines, _shared/invoice-items, _shared/job-actuals, _shared/variation-lines, fn sm8-import-jobs, fn sm8-import-lines, js/rate-cards.js, js/staff-editor.js
- **brand_points**: writes: js/settings-products.js; reads: fn suggest-quote-option, js/quote-option-advice.js
- **bug_report_comments**: writes: js/report-replies.js; reads: bugs.html, fn sync-bugs-to-repo
- **bug_reports**: writes: bugs.html; reads: fn sync-bugs-to-repo
- **callback_requests**: writes: js/waiting-on-us.js, leads.html; reads: fn remind-leads, fn send-notifications, quotes.html
- **chat_channels**: reads: _shared/chat-ai, js/chat.js
- **chat_members**: reads: js/chat.js
- **chat_messages**: writes: _shared/chat-ai, js/chat.js; reads: fn chat-after-send, js/chat-search.js, js/feed.js
- **client_abn_suggestions**: writes: _shared/client-abns
- **client_contacts**: writes: _shared/portal-requests, clients.html, js/job-contacts.js; reads: _shared/client-duplicates, _shared/gmail-sync, _shared/mailbox-cleanup, _shared/portal-session, _shared/schedule-emails, js/job-address-email.js
- **client_merge_suggestions**: writes: _shared/client-duplicates; reads: fn client-cleanup
- **client_merges**: reads: _shared/referrals, _shared/sm8-import
- **client_sites**: writes: _shared/client-sites, _shared/portal-requests, clients.html, fn update-invoice-details, js/supabase-client.js; reads: _shared/client-duplicates
- **clients**: writes: _shared/client-abns, _shared/lead-rewards, _shared/service-jobs, clients.html, fn client-referral, fn generate-client-document-pdf, fn portal-login, fn sm8-import-jobs, js/clients-agreement.js, js/clients-portal.js, js/email-compose.js, js/quote-autosave.js, js/supabase-client.js, leads.html, new-project.html, project.html; reads: _shared/client-duplicates, _shared/client-sites, _shared/create-job-from-quote, _shared/gmail-sync, _shared/interest-invoice, _shared/mailbox-cleanup, _shared/portal-data, _shared/portal-requests, _shared/portal-session, _shared/referrals, _shared/sm8-import, fn create-invoice, fn extract-email-job, fn suggest-quote-option, fn update-invoice-details, fn update-invoice-lines, inbox.html, js/assets.js, js/client-statement.js, js/global-search.js, js/invoice-actions.js, js/invoice-claim.js, js/job-address-email.js, js/job-quick-bar.js, js/lead-client.js, js/quote-options.js, js/referral-chip.js
- **clock_out_holds**: writes: js/supabase-client.js
- **clock_out_overrides**: reads: js/site-reports-list.js
- **company_credentials**: writes: team.html; reads: fn get-licence-share, fn sweep-licence-expiry, incident.html, js/home-attention.js
- **company_documents**: writes: documents.html; reads: project.html
- **company_settings**: writes: fn learn-writing-style, fn push-timesheets-to-xero, js/plan-panels.js, js/settings-bookings.js, js/settings-inbox.js, js/settings-photo-tags.js, js/settings-products.js, js/settings-proposal-pictures.js, js/settings-rate-cards.js, js/settings-rewards.js, settings.html, stcs.html; reads: _shared/agent-log, _shared/build-email-signature, _shared/chat-ai, _shared/compute-labour-cost, _shared/create-job-from-quote, _shared/email-agent, _shared/interest-invoice, _shared/job-actuals, _shared/job-plan, _shared/pdf-cover-page, _shared/portal-data, _shared/portal-mail, _shared/portal-requests, _shared/referrals, _shared/routing-replies, _shared/schedule-emails, _shared/service-jobs, _shared/site-report-combine, _shared/supplier-bill-intake, _shared/variation-lines, _shared/writing-style, _shared/xero-tracking, fn ai-chat-background, fn approval-actions, fn create-invoice, fn create-variation, fn get-licence-share, fn get-review-request, fn get-time-offer, fn ops-digest, fn portal-write, fn push-pay-rates-to-xero, fn refer, fn service-job, fn sweep-quote-expiry, fn tag-photos, fn tag-photos-background, inbox.html, js/chat.js, js/hr-shared.js, js/inbox-mine-list.js, js/invoice-actions.js, js/job-window.js, js/my-link.js, js/new-hire.js, js/notifications.js, js/plan-chart.js, js/po-lines.js, js/quote-autosave.js, js/quote-system-products.js, js/referral-chip.js, js/site-reports-list.js, js/supabase-client.js, js/variations-tab.js, letter.html, new-project.html, project.html
- **cost_centre_line_items**: writes: _shared/approve-variation, _shared/create-job-from-quote, fn bill-variations, fn delete-variation, fn sm8-import-jobs, js/quote-duplicate.js, js/supabase-client.js; reads: _shared/formbay-sync, project.html
- **cost_centre_photo_groups**: writes: _shared/create-job-from-quote, js/quote-duplicate.js, js/supabase-client.js
- **cost_centres**: writes: _shared/approve-variation, _shared/create-job-from-quote, _shared/portal-requests, _shared/service-jobs, fn bill-variations, fn create-variation, fn delete-variation, fn sm8-import-jobs, fn sync-sm8-deposits-to-xero, js/email-compose.js, js/invoice-actions.js, js/quote-duplicate.js, js/supabase-client.js, leads.html, project.html; reads: _shared/compute-labour-cost, _shared/credit-room, _shared/job-actuals, _shared/time-entry-moves, _shared/variation-lines, fn create-invoice, fn update-invoice-lines, js/job-time.js, js/job-type.js, js/job-window.js, js/my-week.js, js/plan-chart.js, js/po-send.js, js/site-swap.js, js/variations-tab.js, purchase-orders.html, timesheets.html
- **credit_note_claims**: writes: fn create-credit-note; reads: fn create-invoice, js/invoice-actions.js
- **credit_note_lines**: writes: fn create-credit-note; reads: js/invoice-actions.js
- **credit_notes**: writes: fn create-credit-note, fn push-credit-note-to-xero; reads: _shared/build-xero-credit-note-payload
- **customer_assets**: writes: _shared/formbay-sync, js/assets.js, js/formbay-card.js; reads: _shared/portal-data, assets.html, fn check-solar-compliance, js/global-search.js, js/home-attention.js, project.html
- **dnsp_records**: writes: dnsp.html
- **email_drafts**: writes: _shared/email-agent, _shared/mailboxes, fn email-actions, fn send-gmail; reads: inbox.html, js/inbox-reply-draft.js
- **email_job_links**: writes: _shared/email-agent, _shared/send-recorded-email, fn email-actions, inbox.html, js/email-compose.js, project.html; reads: _shared/email-matters, _shared/mailboxes, _shared/supplier-quote-intake, fn approval-actions, fn manually-approve-quote, fn save-email-attachment, fn send-gmail
- **email_label_rules**: writes: fn email-actions, js/settings-email-rules.js; reads: _shared/email-agent
- **email_labels**: writes: _shared/email-agent, _shared/gmail-sync, _shared/mailboxes, fn email-actions; reads: inbox.html, js/settings-email-rules.js
- **email_sender_rules**: writes: fn email-actions; reads: _shared/email-agent
- **email_thread_labels**: writes: _shared/email-agent, fn email-actions; reads: _shared/email-matters, _shared/gmail-sync, inbox.html
- **email_threads**: writes: _shared/email-agent, _shared/email-matters, _shared/gmail-sync, _shared/send-recorded-email, _shared/supplier-bill-intake, _shared/supplier-email, fn email-actions, inbox.html; reads: _shared/mailboxes, _shared/supplier-quote-intake, fn remind-leads, fn send-gmail, js/email-compose.js, js/inbox-mine.js, js/waiting-on-us.js
- **emails**: writes: _shared/email-attachment-files, _shared/gmail-sync, _shared/send-recorded-email; reads: _shared/email-agent, _shared/price-list-intake, _shared/statement-intake, _shared/supplier-bill-intake, _shared/supplier-quote-intake, _shared/writing-style, fn email-actions, fn extract-email-job, fn get-email-attachment, fn save-email-attachment, fn send-gmail, inbox.html, project.html
- **employee_allowances**: writes: js/staff-editor.js
- **employee_contracts**: writes: js/staff-editor.js; reads: js/home-attention.js, onboarding.html, staff.html
- **energy_plan_sync_runs**: writes: fn sync-energy-plans-background; reads: fn sync-energy-plans, project.html
- **energy_plans**: writes: fn sync-energy-plans-background; reads: project.html
- **feed_comment_likes**: reads: js/feed.js
- **feed_comments**: writes: js/feed.js, js/home-tags.js; reads: project.html
- **feed_likes**: reads: js/feed.js
- **feed_mentions**: writes: js/feed.js, js/home-tags.js
- **feed_post_photos**: reads: js/feed.js
- **feed_posts**: writes: js/feed.js; reads: fn generate-invoice-notes, js/home-feed.js, project.html
- **fleet_vehicles**: writes: fleet.html; reads: _shared/po-delivery, js/global-search.js, js/site-report.js, js/stock-picker.js, js/supabase-client.js, purchase-orders.html, stock.html, tools.html, vehicle-stock.html
- **formbay_forms**: writes: _shared/formbay-sync; reads: fn formbay-poll-background, fn formbay-sync, js/formbay-card.js
- **formbay_payment_advice_lines**: writes: stcs.html
- **formbay_payment_advices**: writes: stcs.html
- **formbay_webhook_events**: writes: _shared/formbay-sync, fn formbay-webhook
- **gmail_connect_notices**: writes: js/inbox-connect.js
- **incident_actions**: writes: incident.html
- **incident_files**: writes: incident.html
- **incident_people**: writes: incident.html, js/hr-shared.js; reads: incidents.html, staff.html
- **incident_reports**: writes: incident.html, js/hr-shared.js; reads: incidents.html
- **inspection_checklist_items**: writes: js/inspection-templates.js; reads: _shared/service-jobs, js/site-inspection.js, project.html
- **inspection_checklist_templates**: writes: js/inspection-templates.js; reads: _shared/service-jobs, js/site-inspection.js, js/supabase-client.js, project.html
- **invoice_claims**: writes: _shared/create-job-from-quote, fn create-invoice, fn update-invoice-lines, js/invoice-actions.js, js/supabase-client.js; reads: fn delete-variation
- **invoice_events**: writes: _shared/invoice-events, js/invoice-actions.js
- **invoice_line_items**: writes: fn create-invoice; reads: _shared/job-actuals, _shared/time-entry-moves, fn generate-invoice-notes, fn update-invoice-lines, js/invoice-actions.js, js/job-time.js
- **invoices**: writes: _shared/create-job-from-quote, _shared/interest-invoice, _shared/push-invoice-to-xero, _shared/update-invoice-in-xero, fn airwallex-webhook, fn create-invoice, fn generate-client-document-pdf, fn get-or-create-payment-link, fn update-invoice-details, fn update-invoice-lines, fn xero-webhook, js/invoice-actions.js, js/invoice-notes.js, js/supabase-client.js; reads: _shared/build-xero-invoice-payload, _shared/job-actuals, _shared/lead-rewards, _shared/portal-data, _shared/service-jobs, fn create-credit-note, fn generate-invoice-notes, fn push-invoice-to-xero, fn raise-interest-invoice, invoices.html, js/global-search.js, js/home-attention.js, js/jobs-columns.js, project.html
- **job_client_messages**: writes: _shared/portal-requests, fn job-client-message; reads: _shared/portal-data, js/feed-client.js
- **job_contacts**: writes: _shared/create-job-from-quote, _shared/schedule-emails, _shared/service-jobs, js/job-contacts.js, js/quote-duplicate.js; reads: _shared/portal-data, _shared/portal-requests, _shared/portal-session, fn portal-write, js/job-quick-bar.js
- **job_material_usage**: writes: fn bill-variations, fn create-invoice, fn delete-variation; reads: _shared/invoice-items, _shared/job-actuals, fn update-invoice-lines, project.html
- **job_pack_reads**: reads: _shared/job-pack-read, js/job-pack.js
- **job_service_lines**: writes: _shared/service-jobs
- **job_sheet_answers**: writes: _shared/service-jobs
- **job_stcs**: writes: _shared/formbay-sync, project.html, stcs.html
- **job_tasks**: writes: _shared/ai-actions, _shared/create-default-job-tasks, _shared/formbay-sync, _shared/job-plan, _shared/service-jobs, _shared/sm8-labour, fn send-notifications, js/job-wrapup.js, js/meeting-recorder.js, js/supabase-client.js, js/task-core.js, js/task-panel.js, meetings.html, my-day.html; reads: _shared/advance-job-stage, _shared/create-job-from-quote, _shared/job-pack-read, clients.html, fn analyze-meeting-background, fn generate-invoice-notes, js/home-attention.js, js/job-today.js, project.html, tasks.html
- **job_variation_entries**: writes: _shared/approve-variation, fn approval-actions, fn bill-variations, fn create-invoice, fn create-variation, fn decline-by-client, fn delete-variation, fn finalize-quote-documents-background, fn generate-client-document-pdf, fn sweep-quote-expiry, fn variation-sign, js/variations-tab.js, project.html; reads: _shared/portal-data, _shared/variation-lines, fn accept-variation, js/home-attention.js, js/supabase-client.js
- **job_variation_hours**: writes: fn create-variation, js/variations-worksheet.js; reads: _shared/variation-lines, js/variations-tab.js
- **job_variation_materials**: writes: js/variations-worksheet.js; reads: _shared/variation-lines, fn delete-variation, js/variations-tab.js
- **job_variation_pricing**: reads: _shared/variation-lines
- **job_window_moves**: reads: js/plan-panels.js
- **job_windows**: writes: _shared/job-plan, js/job-window.js, js/plan-chart.js; reads: _shared/portal-data
- **job_wrapup_asks**: reads: js/site-reports-list.js
- **job_wrapups**: reads: js/site-reports-list.js
- **knowledge_entries**: writes: fn extract-knowledge-content-background, js/knowledge-drafts.js, js/knowledge-note.js, knowledge.html; reads: _shared/knowledge-reader, _shared/sparky-tools, js/global-search.js, js/knowledge-list.js
- **knowledge_favourites**: writes: js/knowledge-list.js
- **knowledge_pages**: writes: _shared/knowledge-reader; reads: _shared/sparky-tools, js/knowledge-list.js
- **knowledge_photos**: writes: js/knowledge-note.js; reads: _shared/sparky-tools, js/knowledge-list.js
- **knowledge_read_jobs**: writes: _shared/knowledge-reader, js/knowledge-list.js; reads: fn read-knowledge-sweep
- **knowledge_versions**: reads: js/knowledge-list.js, js/knowledge-note.js
- **lead_rewards**: writes: _shared/lead-rewards; reads: _shared/portal-data, js/clients-portal.js
- **leads**: writes: _shared/referrals, js/job-type.js, leads.html, new-project.html; reads: fn remind-leads, js/global-search.js, js/referral-chip.js, quotes.html
- **leave_balances**: writes: fn sync-leave-balances; reads: js/my-details.js, staff.html, timesheets.html
- **leave_requests**: writes: fn push-timesheets-to-xero, timesheets.html; reads: fn remind-before-leaving, js/home-attention.js, js/leave-form.js, js/my-week.js, js/offer-check.js, js/schedule-find-job.js, js/schedule-menu.js, js/schedule-week.js, js/supabase-client.js, my-day.html, schedule.html
- **licence_shares**: writes: fn get-licence-share, team.html
- **mailbox_cleanup_senders**: writes: _shared/mailbox-cleanup, fn email-actions; reads: fn mailbox-work-background, js/inbox-cleanup.js
- **mailbox_tokens**: writes: fn email-actions, fn google-oauth-callback; reads: _shared/google-client
- **mailboxes**: writes: _shared/gmail-sync, _shared/mailbox-cleanup, _shared/writing-style, fn email-actions, fn google-oauth-callback, fn learn-writing-style, fn mailbox-work-background; reads: _shared/mailboxes, fn remind-leads, inbox.html, js/inbox-cleanup.js, js/settings-email-rules.js, js/waiting-on-us.js, settings.html
- **material_stock_by_location**: reads: js/stock-picker.js, js/supabase-client.js, project.html, stock.html, vehicle-stock.html
- **material_supplier_links**: writes: _shared/price-list-intake; reads: _shared/po-delivery, _shared/supplier-bill-intake, _shared/supplier-email, fn supplier-bill-inbox, fn supplier-checks, stock.html
- **material_units**: reads: js/stock-kinds.js
- **materials**: writes: _shared/price-list-intake, stock.html; reads: _shared/invoice-items, _shared/po-delivery, _shared/supplier-bill-intake, _shared/variation-lines, fn read-part-label, fn site-report-read, fn suggest-prebuild-components, fn supplier-bill-inbox, js/global-search.js, js/po-lines.js, js/site-report.js, js/stock-panels.js, js/stock-picker.js, js/stock-scan.js, js/supabase-client.js, js/supplier-quotes.js, js/variations-worksheet.js, price-lists.html, project.html, purchase-orders.html, supplier-detail.html, vehicle-stock.html
- **meetings**: writes: fn analyze-meeting-background, fn transcribe-meeting, js/meeting-recorder.js, js/meeting-today.js, meetings.html; reads: js/global-search.js, project.html
- **notifications**: writes: _shared/push, fn send-notifications, inbox.html, js/notifications.js, js/supabase-client.js, js/urgent.js; reads: fn chat-after-send, fn notify-test, fn remind-before-leaving
- **onboarding_document_signatures**: writes: fn generate-signed-document, js/document-signing.js; reads: _shared/policy-emails, js/staff-editor.js, onboarding.html, settings.html, staff.html
- **onboarding_documents**: writes: settings.html; reads: _shared/policy-emails, js/new-hire.js, js/staff-editor.js, onboarding.html, policy-update.html, staff.html
- **overhead_lines**: writes: _shared/overheads-xero, overheads.html
- **overhead_people**: writes: overheads.html
- **overhead_settings**: writes: _shared/overheads-xero, overheads.html; reads: fn get-overhead-xero-accounts, fn sync-overheads-nightly
- **overhead_xero_map**: writes: fn sync-overheads; reads: _shared/overheads-xero, fn get-overhead-xero-accounts, fn sync-overheads-nightly
- **payment_milestones**: writes: _shared/create-job-from-quote, js/quote-autosave.js, js/quote-duplicate.js, new-project.html
- **po_deliveries**: reads: _shared/supplier-bill-intake
- **policy_emails**: writes: _shared/policy-emails
- **portal_accounts**: writes: _shared/portal-invite, fn portal-login; reads: _shared/portal-session, fn ops-digest
- **portal_booking_requests**: writes: fn portal-write; reads: _shared/portal-data, fn remind-client-bookings, js/job-schedule.js, js/plan-chart.js
- **portal_events**: writes: _shared/portal-session, fn ops-digest; reads: fn portal-write, js/clients-portal.js
- **portal_logins**: writes: _shared/portal-tries, fn ops-digest, fn portal-login
- **portal_sessions**: writes: _shared/portal-session, fn ops-digest, fn portal-login
- **prebuild_components**: writes: js/prebuild-form.js
- **prebuilds**: writes: js/prebuild-form.js, prebuilds.html; reads: _shared/invoice-items, _shared/variation-lines, fn suggest-stage-prebuilds, js/service-prices.js, js/supabase-client.js
- **price_changes**: writes: _shared/price-list-intake, fn price-list-inbox; reads: fn ops-digest, ops.html, price-lists.html
- **price_list_imports**: writes: _shared/price-list-intake, fn price-list-inbox; reads: _shared/gmail-sync, price-lists.html
- **product_pictures**: writes: js/settings-product-pictures.js; reads: js/photo-compose.js
- **products**: writes: js/settings-products.js; reads: js/quote-system-products.js
- **profile_licences**: writes: js/my-details.js, js/supabase-client.js, team.html; reads: _shared/create-default-job-tasks, fn check-solar-compliance, fn get-licence-share, fn sweep-licence-expiry, js/home-attention.js, js/staff-editor.js, staff.html
- **profiles**: writes: fn link-employee-to-xero, fn push-pay-rates-to-xero, fn sm8-staff, fn toggle-user-active, js/gear-tiles.js, js/global-search.js, js/home-tiles.js, js/jobs-columns.js, js/my-details.js, js/notifications.js, js/staff-editor.js, js/supabase-client.js, js/theme.js, onboarding.html, settings.html, team.html, timesheets.html; reads: _shared/ai-actions, _shared/build-email-signature, _shared/chat-ai, _shared/check-caller, _shared/compute-labour-cost, _shared/email-agent, _shared/invoice-items, _shared/job-actuals, _shared/job-plan, _shared/policy-emails, _shared/portal-requests, _shared/price-list-intake, _shared/referrals, _shared/schedule-emails, _shared/send-recorded-email, _shared/sm8-labour, _shared/statement-intake, _shared/supplier-bill-intake, _shared/supplier-quote-intake, _shared/variation-lines, _shared/writing-style, bugs.html, fleet.html, fn ai-chat-background, fn analyze-meeting-background, fn approval-actions, fn client-cleanup, fn client-cleanup-background, fn create-variation, fn delete-variation, fn email-actions, fn job-client-message, fn list-users, fn pick-time, fn portal-write, fn push-timesheets-to-xero, fn record-login, fn remind-client-bookings, fn remind-leads, fn send-gmail, fn send-notifications, fn sm8-copy-attachments-background, fn sweep-licence-expiry, fn sync-bugs-to-repo, fn sync-leave-balances, home.html, inbox.html, js/app-tour.js, js/assigned-to.js, js/book-people.js, js/chat.js, js/feed.js, js/home-attention.js, js/hr-shared.js, js/job-ccew.js, js/job-contacts.js, js/job-pack.js, js/job-schedule.js, js/knowledge-list.js, js/leads-staff.js, js/plan-chart.js, js/referral-chip.js, js/settings-bookings.js, js/settings-email-rules.js, js/signoff-office.js, js/site-reports-list.js, js/task-core.js, js/task-panel.js, js/variations-tab.js, js/writing-help.js, letter.html, logs.html, meetings.html, policy-update.html, project.html, schedule.html, staff.html, tasks.html
- **profiles_pay_rates_secure**: reads: js/my-details.js, js/staff-editor.js, onboarding.html
- **profiles_sensitive_secure**: reads: js/hr-shared.js, js/incident-details.js, js/my-details.js, js/staff-editor.js, onboarding.html, staff.html
- **project_document_versions**: reads: js/pdf-versions.js
- **project_documents**: writes: _shared/create-job-from-quote, _shared/formbay-sync, _shared/portal-requests, _shared/supplier-quote-intake, fn finalize-quote-documents-background, fn generate-client-document-pdf, fn sm8-copy-attachments-background, js/pdf-versions.js, js/pdf-viewer.js, js/supplier-quotes.js, project.html; reads: _shared/portal-data, fn check-solar-compliance, fn read-electricity-bill, js/email-job-files.js
- **project_field_notes**: reads: fn generate-invoice-notes, project.html
- **project_merges**: reads: js/job-merge.js
- **project_note_copies**: reads: js/job-note.js
- **project_photos**: writes: _shared/formbay-sync, _shared/photo-tagger, _shared/service-jobs, fn sm8-copy-attachments-background, js/feed.js, js/photo-compose.js, js/photo-outbox.js, js/photo-tags.js, js/quote-pictures.js, js/settings-photo-tags.js, js/supabase-client.js, js/task-panel.js, project.html; reads: _shared/portal-data, fn check-solar-compliance, fn send-gmail, fn tag-photos, fn tag-photos-background, js/email-job-files.js, js/global-search.js, js/job-onsite.js, js/task-core.js
- **projects**: writes: _shared/advance-job-stage, _shared/create-job-from-quote, _shared/formbay-sync, _shared/portal-requests, _shared/service-jobs, dashboard.html, fn accept-quote, fn airwallex-webhook, fn approval-actions, fn archive-completed-jobs, fn create-invoice, fn decline-by-client, fn finalize-quote-documents-background, fn generate-client-document-pdf, fn generate-installer-summary, fn job-client-message, fn manually-approve-quote, fn pylon-sync, fn read-electricity-bill, fn site-sun, fn sm8-import-jobs, fn sweep-quote-expiry, fn sync-sm8-deposits-to-xero, fn update-invoice-details, fn xero-webhook, js/address-box.js, js/assets.js, js/email-compose.js, js/job-address-email.js, js/job-ccew.js, js/job-stage.js, js/job-type.js, js/job-wrapup.js, js/plan-panels.js, js/quote-autosave.js, js/quote-duplicate.js, js/quote-option-advice.js, js/quote-options.js, js/quote-pictures.js, js/quote-savings-assumptions.js, js/rate-cards.js, js/supabase-client.js, leads.html, new-project.html, project.html; reads: _shared/ai-actions, _shared/build-xero-credit-note-payload, _shared/build-xero-invoice-payload, _shared/chat-ai, _shared/client-abns, _shared/client-duplicates, _shared/email-agent, _shared/interest-invoice, _shared/job-plan, _shared/photo-tagger, _shared/po-delivery, _shared/portal-data, _shared/rate-cards, _shared/referrals, _shared/schedule-emails, _shared/site-report-combine, _shared/sm8-import, _shared/sm8-labour, _shared/supplier-quote-intake, _shared/time-entry-moves, dnsp.html, fn analyze-meeting-background, fn check-solar-compliance, fn create-variation, fn generate-invoice-notes, fn get-time-offer, fn jobs-left-to-invoice, fn pick-time, fn remind-leads, fn schedule-client, fn site-report-read, fn sm8-copy-attachments-background, fn suggest-quote-option, fn update-invoice-lines, incident.html, js/booking-check.js, js/chat.js, js/clients-jobs.js, js/email-job-files.js, js/global-search.js, js/invoice-actions.js, js/job-merge.js, js/job-note.js, js/job-tasks.js, js/job-time.js, js/leads-staff.js, js/my-link.js, js/plan-chart.js, js/quote-system-products.js, js/schedule-find-job.js, js/site-swap.js, js/task-panel.js, meetings.html, my-day.html, projects.html, quotes.html, sm8-import.html, tasks.html, timesheets.html
- **public_holiday_pay_pushes**: writes: fn push-timesheets-to-xero
- **public_holidays**: reads: _shared/compute-labour-cost, _shared/job-actuals, _shared/job-plan, fn push-timesheets-to-xero, fn remind-client-bookings, home.html, js/inbox-mine-list.js, js/job-window.js, js/leave-form.js, js/my-week.js, js/plan-chart.js, js/schedule-week.js, leave-guide.html, my-day.html, schedule.html, timesheets.html
- **purchase_order_line_items**: writes: _shared/supplier-bill-intake, js/po-lines.js, js/supabase-client.js, project.html, stock.html; reads: _shared/bill-check, js/job-pos.js
- **purchase_orders**: writes: fn generate-client-document-pdf, js/supabase-client.js, project.html, purchase-orders.html, stock.html, vehicle-stock.html; reads: _shared/bill-check, _shared/job-plan, _shared/ops-actions, _shared/po-delivery, _shared/portal-data, _shared/supplier-bill-intake, fn po-delivery, fn po-from-scan, fn supplier-bill-inbox, fn supplier-checks, js/global-search.js, js/job-pos.js, js/job-time.js, js/plan-chart.js, js/supplier-bill-actions.js, supplier-bills.html, supplier-detail.html
- **push_subscriptions**: writes: _shared/push, js/native.js, js/notifications.js; reads: fn notify-test
- **quote_compliance_answers**: writes: project.html
- **quote_save_points**: writes: js/quote-autosave.js
- **rate_cards**: writes: js/settings-rate-cards.js; reads: js/rate-cards.js
- **review_link_taps**: writes: fn get-review-request, fn submit-review; reads: reviews.html
- **review_requests**: writes: fn submit-review, js/email-compose.js, reviews.html; reads: fn get-review-request, project.html
- **routing_replies**: writes: _shared/routing-replies
- **schedule_assignments**: writes: _shared/ai-actions, fn pick-time, fn schedule-client, js/book-people.js, js/job-schedule.js, js/schedule-add.js, js/schedule-find-job.js, js/schedule-menu.js, js/supabase-client.js, js/task-panel.js, meetings.html, schedule.html; reads: _shared/job-plan, _shared/portal-data, _shared/schedule-emails, fn remind-before-leaving, fn remind-client-bookings, home.html, js/booking-check.js, js/booking-notes-banner.js, js/job-today.js, js/job-wrapup.js, js/meeting-today.js, js/my-day-clock.js, js/my-week.js, js/offer-check.js, js/plan-chart.js, js/schedule-meeting.js, js/schedule-week.js, my-day.html
- **schedule_emails**: writes: fn pick-time, fn schedule-client; reads: js/job-schedule.js
- **schedule_meetings**: reads: js/schedule-meeting.js
- **schedule_repeats**: reads: js/regular-hours.js
- **schedule_time_offers**: writes: fn get-time-offer, fn pick-time, fn schedule-client; reads: _shared/portal-data, js/job-schedule.js
- **service_price_items**: writes: js/service-prices.js; reads: _shared/portal-requests, _shared/service-jobs
- **site_inspection_answers**: writes: js/site-inspection.js
- **site_inspection_photos**: writes: js/site-inspection.js; reads: js/quote-pictures.js
- **site_inspections**: writes: js/site-inspection.js, js/supabase-client.js; reads: leads.html
- **site_report_days**: reads: _shared/site-report-combine, fn generate-invoice-notes, js/site-reports-list.js
- **site_report_doubles**: reads: _shared/site-report-combine, js/site-reports-list.js
- **site_reports**: reads: _shared/site-report-combine, fn generate-invoice-notes, js/site-report.js, js/site-reports-list.js
- **sm8_attachment_copies**: writes: fn sm8-copy-attachments-background; reads: sm8-import.html
- **sm8_copy_runs**: writes: fn sm8-copy-attachments-background; reads: sm8-import.html
- **sm8_deleted_activities**: reads: _shared/sm8-labour
- **staff_bonuses**: reads: js/leads-staff.js, js/my-link.js, reviews.html
- **staff_files**: writes: staff.html
- **staff_invites**: writes: fn create-staff-invite, fn join-claim; reads: _shared/staff-invites, js/new-hire.js
- **staff_kpis**: writes: staff.html
- **staff_logins**: writes: fn record-login
- **staff_referral_links**: reads: _shared/referrals, fn get-review-request, fn submit-review
- **staff_warnings**: writes: js/hr-shared.js; reads: incident.html, letter.html, settings.html, staff.html
- **staff_well_dones**: writes: js/signoff-record.js
- **stock_low_flags**: reads: fn ops-digest, ops.html, stock.html
- **sun_climate**: writes: _shared/sun-climate
- **supplier_bill_inbox**: writes: _shared/ops-actions, _shared/price-list-intake, _shared/statement-intake, _shared/supplier-bill-intake, fn supplier-bill-inbox; reads: _shared/bill-check, _shared/email-agent, _shared/gmail-sync, _shared/po-delivery, _shared/routing-replies, _shared/supplier-email, fn ops-digest, js/po-bills-match.js, js/supabase-client.js, ops.html, supplier-bills.html, supplier-detail.html
- **supplier_bill_line_items**: writes: _shared/supplier-bill-intake; reads: _shared/bill-check, _shared/supplier-email, supplier-detail.html
- **supplier_bills**: writes: _shared/bill-check, _shared/push-bill-to-xero, _shared/supplier-bill-intake, _shared/supplier-email, fn run-supplier-payments, fn supplier-bill-inbox, fn supplier-checks; reads: _shared/po-delivery, _shared/routing-replies, _shared/statement-intake, fn ops-digest, fn po-from-scan, fn supplier-bill-move, js/supabase-client.js, ops.html, supplier-checks.html, supplier-detail.html
- **supplier_payments**: writes: fn run-supplier-payments
- **supplier_price_items**: writes: _shared/price-list-intake; reads: price-lists.html
- **supplier_quote_lines**: writes: _shared/supplier-quote-intake
- **supplier_quote_requests**: writes: fn generate-client-document-pdf, js/supplier-quotes.js; reads: _shared/supplier-quote-intake, fn save-email-attachment, js/email-job-files.js
- **supplier_quotes**: writes: _shared/supplier-quote-intake, fn read-supplier-quote, fn save-email-attachment, js/supplier-quotes.js; reads: _shared/create-job-from-quote
- **supplier_statements**: writes: _shared/statement-intake, _shared/supplier-bill-intake, _shared/supplier-email, fn supplier-checks, supplier-detail.html; reads: _shared/routing-replies, fn ops-digest, ops.html, supplier-checks.html
- **suppliers**: writes: _shared/push-bill-to-xero, _shared/supplier-verify, fn price-list-inbox, js/supabase-client.js, supplier-detail.html, suppliers.html; reads: _shared/bill-check, _shared/ops-actions, _shared/po-delivery, _shared/price-list-intake, _shared/statement-intake, _shared/supplier-bill-intake, _shared/supplier-email, fn supplier-checks, js/global-search.js, js/po-delivery.js, js/po-lines.js, js/stock-picker.js, js/supplier-quotes.js, price-lists.html, project.html, stock.html, supplier-bills.html, supplier-checks.html, tools.html
- **tech_support_contacts**: writes: support.html
- **time_entries**: writes: _shared/ai-actions, _shared/create-job-from-quote, _shared/sm8-labour, _shared/time-entry-moves, fn admin-update-time-entry, fn push-timesheets-to-xero, js/my-day-clock.js, js/site-swap.js, js/supabase-client.js, js/tafe-day.js, projects.html, timesheets.html; reads: _shared/compute-labour-cost, _shared/job-actuals, _shared/job-plan, _shared/portal-data, _shared/variation-lines, fn create-invoice, fn delete-variation, fn get-itemised-labour-cost, fn get-review-request, fn remind-before-leaving, fn update-invoice-lines, home.html, js/clock-activity.js, js/job-quick-bar.js, js/job-time.js, js/job-today.js, js/long-day-check.js, js/my-week.js, js/switch-job.js, js/variations-tab.js, my-day.html, project.html, schedule.html, staff.html
- **tools**: writes: tools.html
- **variations**: writes: _shared/approve-variation, project.html
- **xero_account_mapping**: writes: settings.html; reads: _shared/build-xero-credit-note-payload, _shared/build-xero-invoice-payload, _shared/lead-rewards, _shared/push-bill-to-xero, fn sync-sm8-deposits-to-xero, js/clients-portal.js, js/invoice-actions.js, project.html

## RPCs (database functions called from code)

- **_bill_paid_from_po**: _shared/supplier-bill-intake
- **_credit_lines_priced**: fn create-credit-note
- **_material_by_code**: js/stock-scan.js, supplier-detail.html
- **_material_for_part**: _shared/supplier-bill-intake, js/po-scan.js
- **_po_delivery_seen**: _shared/po-delivery
- **_po_line_land**: _shared/supplier-bill-intake
- **_po_sync_received**: _shared/supplier-bill-intake
- **_stock_adjust**: _shared/invoice-items, fn delete-variation
- **add_invoiced_amount**: _shared/create-job-from-quote, fn create-credit-note, fn create-invoice
- **assign_project**: js/assigned-to.js
- **book_time_offer**: fn pick-time
- **bookings_owner**: js/home-attention.js
- **calculate_bill_due_date**: _shared/supplier-bill-intake
- **chat_answer_suggestion**: js/chat.js
- **chat_create_channel**: js/chat.js
- **chat_delete_message**: js/chat.js
- **chat_edit_message**: js/chat.js
- **chat_mark_read**: js/chat.js
- **chat_my_channels**: js/chat.js, js/supabase-client.js
- **chat_open_dm**: js/chat.js
- **chat_set_muted**: js/chat.js
- **chat_set_tag**: js/chat.js
- **chat_unread_total**: js/supabase-client.js
- **chat_update_channel**: js/chat.js
- **claim_quote_option**: _shared/create-job-from-quote
- **client_merge**: js/client-merge.js
- **client_merge_preview**: js/client-merge.js
- **client_now**: _shared/referrals, clients.html
- **client_withdraw_agreement**: js/clients-agreement.js
- **clock_out_override**: timesheets.html
- **clock_out_signoffs**: js/supabase-client.js, timesheets.html
- **compute_overhead_rates**: _shared/compute-labour-cost
- **create_feed_post**: js/feed.js
- **create_notification**: _shared/agent-log, _shared/approve-variation, _shared/email-agent, _shared/formbay-sync, _shared/job-plan, _shared/knowledge-reader, _shared/portal-requests, _shared/price-list-intake, _shared/referrals, _shared/schedule-emails, _shared/service-jobs, _shared/statement-intake, _shared/supplier-bill-intake, _shared/supplier-quote-intake, fn client-cleanup-background, fn decline-by-client, fn email-actions, fn notify-test, fn pick-time, fn portal-write, fn record-login, fn remind-before-leaving, fn remind-client-bookings, fn remind-leads, fn send-notifications, fn submit-review, fn sweep-licence-expiry, fn sweep-quote-expiry
- **edit_feed_comment**: js/feed.js, js/home-tags.js
- **edit_feed_post**: js/feed.js, js/signoff-office.js
- **edit_invoice_lines**: fn update-invoice-lines
- **email_label_sweep_candidates**: _shared/email-agent
- **fill_job_contacts**: _shared/create-job-from-quote, js/job-contacts.js
- **formbay_installers**: js/formbay-note.js
- **get_active_clock_ins**: js/supabase-client.js
- **get_client_statement_by_token**: js/client-statement.js, js/statement-page.js
- **get_commercial_agreement**: rates.html
- **get_consent_status**: js/staff-editor.js, settings.html
- **get_invoice_balance_due**: _shared/interest-invoice, fn get-or-create-payment-link
- **get_invoice_by_token_v3**: invoice.html
- **get_monthly_net_summary**: overheads.html
- **get_next_number**: js/quote-duplicate.js, js/supabase-client.js, new-project.html
- **get_next_number_serverside**: _shared/create-job-from-quote, _shared/interest-invoice, _shared/portal-requests, _shared/service-jobs, fn create-invoice, fn sm8-import-jobs
- **get_nonbillable_cost_by_category**: timesheets.html
- **get_overhead_people**: overheads.html
- **get_overhead_rates**: overheads.html
- **get_po_by_token**: po.html
- **get_project_overheads**: project.html
- **get_public_company_settings**: quote.html, rates.html
- **get_quote_by_token**: quote.html
- **get_quote_options**: fn accept-quote, quote.html
- **get_quote_wait**: quote.html
- **get_schedule_of_rates**: documents.html, rates.html
- **get_supplier_financial_summary**: supplier-detail.html, suppliers.html
- **get_supplier_quote_request_by_token**: po.html
- **get_variation_by_token**: quote.html
- **gmail_connect_allowed_from**: fn google-oauth-start
- **google_maps_browser_key**: js/address-box.js
- **invoice_bill_to_client**: _shared/lead-rewards
- **invoice_client_type**: fn create-credit-note
- **invoice_take_lines_off**: fn update-invoice-lines
- **is_pricing_role**: _shared/ops-actions
- **job_activity**: js/job-activity.js
- **job_ccew_done**: js/job-wrapup.js, js/signoff-gaps.js
- **job_ccew_reason**: js/job-wrapup.js
- **job_email_recipients**: _shared/schedule-emails, js/email-compose.js
- **job_material_costs**: project.html
- **job_note_save**: js/job-note.js
- **job_onsite_crew**: js/happy-client.js
- **job_pack_save**: _shared/job-pack-read
- **job_pack_tick**: js/job-pack.js
- **job_ready_state**: js/job-ready-pill.js
- **job_reasons_ok**: js/signoff-office.js, js/signoff-record.js
- **job_seen**: js/job-seen.js
- **job_signoff_record**: js/signoff-record.js
- **job_tasks_order**: js/task-core.js, js/task-panel.js
- **job_wrapup_ask**: js/signoff-office.js
- **job_wrapup_state**: js/job-wrapup.js
- **job_wrapups_missing**: js/signoff-office.js
- **job_wrapups_owing**: js/job-wrapup.js, js/supabase-client.js
- **job_wrapups_save**: js/job-wrapup.js
- **jobs_at_this_site**: js/site-swap.js
- **jobs_list_facts**: js/clients-jobs.js, projects.html
- **kb_add_line**: js/knowledge-drafts.js
- **kb_finish_read**: _shared/knowledge-reader
- **kb_remove_deleted**: js/knowledge-list.js
- **kb_restore_deleted**: js/knowledge-list.js
- **kb_restore_version**: js/knowledge-note.js
- **lead_clear_already_ours**: js/leads-staff.js
- **lead_reward_amount**: js/referral-chip.js
- **lead_reward_apply**: _shared/lead-rewards
- **lead_reward_candidates**: _shared/lead-rewards
- **lead_reward_earn**: _shared/create-job-from-quote
- **lead_reward_release**: _shared/lead-rewards
- **lead_reward_release_if_short**: _shared/lead-rewards
- **lead_reward_settle**: _shared/lead-rewards
- **material_add_from_scan**: js/stock-scan.js
- **material_set_buy_from**: stock.html
- **material_set_kind**: stock.html
- **material_supplier_price_set**: _shared/price-list-intake
- **material_unit_add**: js/stock-kinds.js
- **material_unit_set**: js/stock-kinds.js
- **my_next_steps**: js/home-attention.js
- **my_pending_documents**: js/supabase-client.js, policy-update.html
- **my_signoff_gaps**: js/supabase-client.js
- **my_staff_link**: js/my-link.js
- **overhead_people_calc**: _shared/compute-labour-cost
- **plan_capacity**: _shared/job-plan, js/job-window.js, js/plan-chart.js
- **po_create_stock_pull**: js/supabase-client.js, project.html
- **po_line_add_to_stock**: js/po-lines.js
- **po_line_delete**: js/po-bills.js
- **po_line_set_tool**: js/supabase-client.js
- **po_lines_ask_finance**: js/po-send.js
- **po_lines_billed**: js/po-send.js
- **po_lines_edit**: js/po-lines.js
- **po_lines_send**: js/po-send.js
- **po_receive_delivery**: fn po-delivery
- **po_receive_line**: js/supabase-client.js
- **po_set_closed**: js/supabase-client.js
- **po_set_paid**: js/po-scan.js, js/supabase-client.js
- **po_undo_receive**: js/supabase-client.js
- **project_merge**: js/job-merge.js
- **project_merge_preview**: js/job-merge.js
- **quote_client_total**: js/referral-chip.js
- **quote_option_on_proposal**: fn accept-quote
- **rate_card_set_default**: js/settings-rate-cards.js
- **register_ios_push_device**: js/native.js
- **regular_hours_day**: js/regular-hours.js
- **report_incident**: my-day.html
- **request_licence_update**: staff.html, team.html
- **save_quote_stages**: js/quote-autosave.js
- **schedule_offer_token**: js/job-schedule.js
- **schedule_repeat_add**: js/schedule-repeat.js
- **schedule_repeat_fill**: fn sweep-schedule-repeats
- **schedule_repeat_remove**: js/schedule-repeat.js
- **search_knowledge_pages**: _shared/sparky-tools
- **send_hr_letter**: js/hr-shared.js
- **share_shift_at_site**: js/site-swap.js
- **sign_hr_letter**: letter.html
- **signoff_record_on**: js/signoff-record.js
- **site_report_day_apply**: _shared/site-report-combine
- **site_report_double_settle**: js/site-reports-list.js
- **site_report_save**: js/site-report.js
- **site_reports_owing**: js/site-reports-list.js
- **sm8_invoiced_add**: js/sm8-invoiced.js
- **sm8_invoiced_remove**: js/sm8-invoiced.js
- **staff_bonus_cancel**: js/leads-staff.js
- **staff_bonus_earn**: _shared/create-job-from-quote
- **staff_groups**: _shared/ai-actions, js/time-kind.js
- **staff_invite_finish**: fn join-claim
- **staff_lead_check**: _shared/referrals
- **staff_lead_stats**: js/my-link.js
- **staff_regular_hours_save**: js/regular-hours.js
- **staff_review_bonus_pay**: reviews.html
- **stock_clear_low**: stock.html
- **stock_flag_low**: js/site-report.js, vehicle-stock.html
- **stock_item_from_line**: js/po-lines.js, js/stock-picker.js
- **stock_set_count**: js/supabase-client.js
- **stock_stocktake**: js/stock-panels.js
- **stock_supplier_prices**: js/stock-picker.js
- **stock_transfer**: js/stock-panels.js
- **stock_transfer_unit**: js/stock-panels.js
- **submit_site_inspection**: js/site-inspection.js
- **supplier_add_named**: js/supabase-client.js
- **supplier_bill_line_resolve**: js/po-bills.js
- **supplier_bill_price_lines**: _shared/supplier-bill-intake
- **supplier_bill_relocate**: fn po-delivery, fn supplier-bill-move
- **supplier_bill_remove**: fn supplier-bill-move
- **supplier_bill_save_review**: fn po-from-scan, supplier-detail.html
- **supplier_bill_settle_lines**: _shared/supplier-bill-intake
- **supplier_bills_approve_and_mark_paid**: fn run-supplier-payments, fn supplier-bill-inbox
- **supplier_bills_mark_paid**: fn run-supplier-payments
- **supplier_credit_note_save**: _shared/supplier-bill-intake, js/supplier-bill-actions.js
- **supplier_names**: js/supabase-client.js, project.html, purchase-orders.html, stock.html, vehicle-stock.html
- **supplier_quote_approve**: js/supplier-quotes.js
- **swap_open_shift**: js/site-swap.js
- **sweep_job_booked**: fn sweep-job-booked
- **switch_open_shift**: js/clock-activity.js
- **tafe_days_save**: js/tafe-days.js
- **tags_to_answer**: js/home-tags.js
- **tidy_notifications**: fn send-notifications
- **time_offer_option_status**: fn get-time-offer
- **tool_create**: tools.html
- **tool_update**: tools.html
- **tour_done**: js/app-tour.js
- **urgent_seen**: js/urgent.js
- **variation_material_add**: js/variations-worksheet.js
- **variation_material_delete**: js/variations-worksheet.js
- **variation_material_set_quantity**: js/variations-worksheet.js
- **variation_restage**: fn create-variation
- **variation_set_pricing**: js/variations-worksheet.js
- **withdraw_consent**: settings.html
