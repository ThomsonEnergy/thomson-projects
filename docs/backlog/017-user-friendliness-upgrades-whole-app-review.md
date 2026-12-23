# 17. Ease of use: last two rounds (login, chat, crew details, office pages)

**Status:** 28 small fixes left, rechecked 23 Dec 2026. Waiting on yes. The money ones are item 195.

**Stage:** waiting on you

**Title until 23 Dec 2026:** User-friendliness upgrades (whole-app review) (the title now names only what is left; the live parts are below and in `docs/spec/`)

**Summary:** User-friendliness upgrades (whole-app review)

## What is left (checked against the code 23 Dec 2026, for Cooper)

Of the 47 still to build from deliveries 5 and 6 (numbers from `docs/UX_REVIEW.md`):

- **Fixed since by other work, 10:** 110, 111, 112, 113, 120, 124, 133, 144, 153, 168.
- **Money, moved to item 195 for Jasper, 9:** 114, 115, 116, 117, 118, 119, 127, 138, 145.
- **Left here, 28:**
  - Everyone: 147, 151, 152 (login), 150, 154, 155 (policies), 157, 166, 167 (chat), 158 (notifications), 165 (dates).
  - The crew: 160, 161, 162, and the incident form half of 122 (the quote half is done, item 99).
  - Office: 129, 130, 131, 132, 141, 142, 143, 148, 149, 156, 159, 163, 164.
- Part done already: 161 (phone field type), 164 (the Photo Categories tab has gone, Job Defaults has not), 129 (no search box, and "0% invoiced" still shows).
- 130 and 131 change `leads.html`, the page of item 168: suggested to build with it.

Touches: `public/login.html`, `public/policy-update.html`, `public/incident.html`, `public/quotes.html`, `public/leads.html`, `public/clients.html`, `public/assets.html`, `public/share-licences.html`, `public/meetings.html`, `public/inbox.html`, `public/settings.html`, `public/js/document-signing.js`, `public/js/chat.js`, `public/js/feed.js`, `public/js/notifications.js`, `public/js/email-compose.js`, `public/js/hr-templates.js`, `public/js/supabase-client.js`, `public/css/style.css`

Size: large, 3 to 4 hours of chat build time over 2 PRs (a guess until it is planned).

**Status in full (as written 3 Dec 2026):** Owner said build all 168 in six deliveries; deliveries 1 to 4 (items 1 to 109) LIVE 19 to 20 Oct 2026, next delivery 5 (`docs/UX_REVIEW.md`)

**High lead time:** N · **Depends on:** None

**Was headed:** User-friendliness upgrades (whole-app review, 19 Oct 2026)

**Status:** owner said yes to building all 168 (19 Oct 2026). Deliveries 1 to 4 (items 1 to 109) LIVE 19 to 20 Oct 2026; next is delivery 5 (items 110 to 146 less the PO items moved to `docs/PO_REVIEW.md`). Waiting with the next migration: `email_label_counts(p_mailbox)` grouped label counts for the Inbox (UX 107, SQL in the delivery 4 PR). Full list with file and line references in `docs/UX_REVIEW.md` (168 items in 10 themes, 125 of them small effort, re-checked after main's 19 Oct fixes). Quote item numbers to pick, for example "UX 1, 2 and 6".

**Do first (top ten, best first):**
62. Inputs are 14px so iPhones zoom on every tap
93. Every page blocks on an unpinned CDN copy of supabase-js
2. My Day shows Clock in before it knows you are clocked in
31. Site address and client phone never shown on the job page
33. Word, Excel and knowledge files do not open on iPhone (window.open after await)
19. CCEW and Installed equipment cards are hidden on the day the job is finished
49. Save buttons stay live while saving, double taps make duplicates
35. Site photo upload: no count, a failure loses the batch
123. Invoices list has no unpaid filter or search
5. Field staff cannot report an incident from site

**Delivery plan (agreed 19 Oct 2026):** build all 168, in about six deliveries by theme so each lands and gets tested on its own: (1) the top ten plus the shared pieces later items reuse; (2) items 1 to 30 (clock in, My Day, schedule, tasks, finishing a job); (3) 31 to 82 (job page, feedback and saving, phone layout); (4) 83 to 109 (navigation, speed); (5) 110 to 146 (invoicing and Xero, office and public pages); (6) 147 to 168 (login, chat, inbox, settings, HR). Delivery 1 LIVE 19 Oct 2026 (migration 20261104000000_report_incident.sql for item 5). Next: delivery 2, plan then owner's yes.

**Follow-up from delivery 2 (LIVE 20 Oct 2026, migration 20261106000000):** `book_back_after_clockout(p_project_id, p_date)` security definer function so Staff-role tradies can be booked back on a job they clocked out of today; checks the caller clocked out of that job today (Sydney), skips if already booked that day, inserts 07:00 to 15:00. Client calls it instead of the direct insert.

**PO items handed over (20 Oct 2026):** UX items 101, 121, 125, 126, 128, 134, 135, 136, 137, 139, 140, 146 (POs, supplier bills, stock, price lists) are built with the PO fix plan in `docs/PO_REVIEW.md` by the laptop chat, not in UX deliveries 4 to 6.

**Menu layout (agreed with the owner 20 Oct 2026, first part of delivery 4, UX 83, 84, 87, 91):** Pipeline becomes a top bar icon like Schedule, Settings, Chat and the bell. The menu has four groups, each opening its pages; every page shows its icon. **Sales:** Leads, Quotes, Jobs (renamed from Projects), Invoices, Clients, Reviews, Inbox, STCs, Customer equipment (renamed from Assets). **Purchases:** Purchase Orders, Stock, Vehicles (renamed from Fleet), Suppliers, Tech Support (name unchanged: suppliers' and manufacturers' tech support numbers), Emailed bills, Bill checks, Price lists, Prebuilds, Tools (when built). **Team:** My Day, Schedule, Tasks, Timesheets, Chat, Meetings, Knowledge, Documents, Incidents, Team. **Office:** Overheads, Ops manager, Updates and ideas (renamed from Bugs & Updates), DNSP, Logs, Settings. Roles still hide what they cannot use; stars and Home tiles stay. LIVE 20 Oct 2026 (delivery 4).

**Themes (item numbers in docs/UX_REVIEW.md):**
- Clock in, My Day, schedule, timesheets and tasks: items 1 to 18
- Finishing a job on site: CCEW and installed equipment: items 19 to 30
- Job page: items 31 to 48
- Feedback and saving: items 49 to 61
- Phone layout, tap targets, forms and keyboards: items 62 to 82
- Navigation and findability: items 83 to 92
- Speed: items 93 to 109
- Invoicing, Xero and payroll: items 110 to 119
- Office and public pages: quotes, leads, clients, POs, stock, price lists, STCs, assets and licences: items 120 to 146
- Login, policy update, Chat, Inbox, Settings and HR: items 147 to 168
