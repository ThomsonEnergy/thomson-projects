# 77. Whole screen on every page

**Status:** On `staging` 13 Nov 2026 (PR 431), waiting for release.

**Stage:** on staging

**By:** Jasper

**Summary:** Whole screen on every page (owner's rule 12 Nov 2026): existing pages move to edge-to-edge columns as they are touched, the job Summary tab first (Tasks far left, summary in the middle)

**Status in full (as written 3 Dec 2026):** On `staging` 13 Nov 2026 (PR 431, every staff page), waiting for release

**High lead time:** N · **Depends on:** Item 76 is the first page

**Was headed:** Whole screen on every page (owner's rule 12 Nov 2026; built 13 Nov 2026, PR 431, on `staging`)

**Owner, 12 Nov 2026:** make it a rule that we always use the whole screen, so there is no wasted page. Rather than scrolling through so much, put things next to each other: the job Summary tab could have the tasks far left and the summary in the middle. **Later the same day:** fix all the pages at once: fit the whole screen, minimise scrolling, size everything only as big as it needs to be, and columns left to right rather than one thing stretched across the whole screen.

The rule is in `CLAUDE.md` (How the owner works, "Use the whole screen") and the `/code-structure` skill. Inbox (item 76) was the first page, live 12 Nov 2026.

**Found (survey of all 60 pages, 12 Nov 2026):** 55 pages sit in `.wrap` (1100px wide, or 1400px with `wide`) centred with 32px padding, so a laptop shows a strip down the middle with empty sides. No page except Chat and Inbox splits into columns that scroll on their own: every page stacks full-width cards and the whole window scrolls. Worst for scrolling: Timesheets (nine cards stacked), Overheads, STCs, Leads, Stock, Bugs, Ops, Tasks, Knowledge, Logs, My Day, Prebuilds, the job page. Sizes are oversized for a laptop: topbar 76px, card padding 22px with 20px between cards, buttons 10px by 18px, table cells 10px tall padding, stat tiles 24px numbers.

**Building in: `claude/bold-albattani-b268hw` (owner's "Yes build", 13 Nov 2026), one PR into `staging` with the four parts as four commits (a cloud session pushes one branch, and the owner checks the preview once).** PR 431, waiting for the owner's clicks on its Deploy Preview before it merges into `staging`. As built: see `docs/PROJECT_SPEC.md` A5 and A17.

**Plan: four PRs in one chat, in order, each into `staging`, no migration.**

**PR 1, the frame and the sizes (every page at once, `style.css` only plus the `?v=` bump).**
- `.wrap` and `.wrap.wide` lose their width cap and centring: 16px by 20px padding, edge to edge. `.wrap.narrow` (720px) for the pages that are reading or signing: Onboarding, Policy update, Site inspection. Pages with their own inline width keep it (login 420, portal 720, pick-time 640, rates and the client documents 860).
- Practical sizes on a laptop: topbar 60px (logo 40px), card padding 14px and 12px between cards, h1 20px and h2 15px, subtitle gap 12px, tables 13px with 6px cell padding, stat tiles 10px padding with 20px numbers, inputs 7px by 10px, buttons 7px by 14px, labels 10px above, grid gap 12px. Phones keep what they have: the touch rules (44px buttons, 16px inputs) stay as they are.
- One shared column frame, used by every page from PR 2 on: `.page-cols` is a grid under the topbar as tall as the window (`100dvh` minus the topbar, like `.inbox-app`), each `.page-col` scrolls on its own, a `.page-head` strip above it holds the title and the buttons on one line. On a phone the frame stacks to one column and the page scrolls as now. Column widths are set per page with a class (`cols-3-1`, `cols-1-1`, `cols-side` for a 300px rail and so on), nothing new per page in CSS.
- Done means: (1) Jobs on a laptop runs edge to edge with no empty sides. (2) Every page's topbar is shorter and the first row of a table is on screen without scrolling. (3) On a phone, buttons are still finger sized and nothing has moved. (4) Login, the portal, a proposal link and an invoice link look exactly as before.

**PR 2, the job page (`project.html`, class changes only, no new inline code; its budget goes down).**
- The job header (name, client, status) and the tab bar stay put at the top; the search box moves onto the header line.
- Summary tab: Tasks far left (300px), the summary cards in the middle in two columns, the Activity log on the right (320px); each column scrolls on its own.
- Every other tab: the tab's content in the middle, the Activity log on the right, so the log is always in reach.
- Quote tab: the steps bar becomes a left rail (the five steps with their ticks), the step's cards in the middle, and the Quote and client card plus Send and the ready-to-send check on the right; the tall text boxes (scope, terms) sit side by side in step 4; the STC and BSTC credits and the payment schedule sit beside the stages in step 3.
- Done means: (1) J7002 Summary: Tasks, summary and Activity log side by side, the Tasks list scrolls without the header moving. (2) Switch tab: the Activity log stays on the right. (3) A quote: the five steps on the left, click 3 Pricing and the stages are there with the credits beside them. (4) On a phone: tabs and cards stacked as now, Tasks first.

**PR 3, the pages people sit on longest, each on the frame.**
- Tasks: three columns, Assigned to you, Your role, Up for grabs.
- Leads: Call requests, Enquiries, Site interest (folded by default); the lead opens in the third column instead of a popup.
- Timesheets: My week, Team week (with lunch breaks under it), then Leave and approvals and Push to Xero in the third.
- Stock: Materials (the big table) on the left, Stock checks and Stock purchase orders on the right.
- My Day: Clock and Your schedule on the left, Your scheduled tasks in the middle, Free tasks on the right.
- Home: the shortcuts at the practical size on one line, My schedule and Needs attention on the left, the Company feed on the right scrolling on its own.
- Clients: the list on the left, the client's details and sites on the right, no tab switch.
- Settings: the tab rail stays on the left, the panel scrolls on its own, and the long panels (My Profile, Company Details, API Keys, Xero Mapping, Users and Roles) lay their cards two across.
- Schedule: the calendar fills the window height (month cells grow to fit six weeks), the day board's job search stays on the right.
- Pipeline: the board runs edge to edge so more stages fit before sideways scrolling, columns as tall as the window.
- Done means: (1) Tasks: three lists side by side, no page scroll. (2) Leads: click an enquiry and it opens on the right. (3) Timesheets: this week's hours, the team's week and the leave approvals all on screen at once. (4) Settings > My Profile: cards two across, the rail stays while the panel scrolls. (5) Schedule month view: six weeks fit without scrolling the page.

**PR 4, the rest, each on the frame.**
- Two columns: Logs (logins, activity), STCs (jobs, Formbay payments, the stats on one line above), Prebuilds (library, editor), Knowledge (library, add and edit), Documents (library, add), Vehicle stock (stock, purchase orders), Team (people, insurance and licences), Letter (the letter, the sign card), Purchase order (head and lines, then notes, bills and log), Supplier detail (bills, then purchase orders and activity), Meetings (list, the open meeting), Supplier bills and Price lists (the list, the open item), New job (the three cards across).
- Three columns: Bugs (new report and Open, In progress, Resolved), Ops (ask and Needs me, digest, workers and what they did).
- List pages with one table (Jobs, Quotes, Suppliers, Purchase orders, Invoices, Assets, Tools, Fleet, Incidents, DNSP, Reviews, Bill checks, Support): the stats, search and filters on one line in the head strip, the table in one column that scrolls on its own, so the filters never scroll away. Staff and Incident keep their tabs, cards two across.
- Overheads: edge to edge (the people table no longer needs its sideways scroll on most laptops), the sections stay in order because they are a form filled top to bottom.
- Done means: (1) Bugs: three lists side by side. (2) Jobs: scroll the list and the search box stays. (3) Purchase order PO2000: lines on the left, log on the right. (4) Letter: the letter and the sign box side by side.

**Left alone (clients, the public, print):** login, index, portal, pick-time, share-licences, review, rates, quote (the proposal), invoice, po (the supplier's copy), and Chat and Inbox (already on the whole screen).

**Lesson from item 76 kept:** nothing merges until someone has loaded the page with real data on the preview or staging (the owner, or a laptop chat); the cloud session cannot reach staging, so each PR's Done means is the owner's clicks on the preview link.

Touches: `public/css/style.css` (the frame, the sizes, `?v=25` on all 59 pages), `public/project.html` (classes only), then the pages named above in PRs 3 and 4 (markup and their page-top CSS, no logic), `scripts/page-budgets.json` only downwards, `docs/PROJECT_SPEC.md`, `docs/DECISIONS.md`. Overlaps: item 62 (pipeline, waiting on yes) and item 47 touch `project.html` and `dashboard.html` logic, not layout; item 74 PR 2 (client portal, to come) adds to the job Feed tab and People card; no unmerged branch or open PR touches `style.css` (checked 12 Nov 2026, only PR 34 open). Kind: feature into `staging`, four PRs; no migration; no money, stock, RLS or payroll. Size: large (two to three days; PR 1 a morning, PR 2 a day, PR 3 a day, PR 4 a morning). Test on staging: admin@staging.test, the Done means above on a laptop and once on a phone, no key needed. Simpler: nobody scrolls past tasks to read a summary, past a form to reach a list, or past a call request to reach an enquiry; what matters most on every page is on screen when it opens; no toggle or manual step added. Best model: Opus 5.5, effort high, because it is markup and CSS across many pages with no logic, money or migration.
