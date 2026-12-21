# 172. Variation approver: the client signs once that a named person can approve

**Status:** Planned 22 Dec 2026 (Cooper). Waiting on Cooper's three answers and yes. Holds behind Jasper's item 157 (PR 935) on `quote.html`.

**Stage:** waiting on you

**The ask (Cooper, 22 Dec 2026):** at the start of big jobs (e.g. Red Shed), get the client to sign that a named person (e.g. Matt) can approve variations on their behalf, so we are not chasing the client for every change. Goes with the variation sign box (item 147, live since 17 Dec 2026).

**Today (checked 22 Dec 2026):** Red Shed is J7002 (client Zask Pty Ltd, 4 variations) and J7130 (Red shed cable fix). Matt Macfie is already on both as the client's Site manager (Contacts tab), Steve Gooding as Accounts. Item 147 lets anyone hand Matt the phone to sign ("Sign on this device"), but nothing on record says Matt may sign for Zask, and the variation email goes to the job's Quotes & invoices people, not to Matt.

**The plan (Part A, one PR):**
1. **Ask the client, from the person's row.** On the job's Contacts tab, a client or site person with an email gets **Approves variations...** (Admin, Sales, Finance). It opens the usual email composer to the client (To from the Quotes & invoices ticks) with a link to a one page **Variation authority**: "Zask Pty Ltd authorises Matt Macfie to approve variations on J7002 on its behalf." **Sign on this device** sits beside it for a start-up meeting where the client is standing there (same as item 147).
2. **The client signs it once.** New page `authority.html`, the proposal look: the job, the person (name, email, mobile), an optional "Limit per variation: up to $___ (blank for no limit)", typed name, drawn signature, Sign. The signed copy goes into the job's Documents as a PDF (Contracts), and the activity log says who signed and when.
3. **The person's row shows it.** "Approves variations, signed by Steve Gooding on 3 Jan 2027 (up to $5,000 each)". Cancel... (Admin, Sales, Finance) ends it, and removing the person from Contacts ends it by itself. Both logged.
4. **Variations go to Matt by themselves.** While an authority is live, Email to client and Email to sign on a variation open with To: Matt, Cc: the client's Quotes & invoices people (the client still sees every change). On site, the variation page's sign box says "Matt Macfie can sign this for Zask Pty Ltd" with his name already in the name box.
5. **The record says it was under the authority.** When a variation is signed while an authority covers it, the variation stores the authority; the card, the variation page, its PDF and the log say "Signed by Matt Macfie for Zask Pty Ltd, under the authority signed by Steve Gooding on 3 Jan 2027".
6. **The limit is checked on the server.** A quoted variation over the limit (inc GST), or a schedule of rates one whose estimate is over it (or has no estimate, when a limit is set), is not covered: its email goes To the client as today, and the page tells Matt "This one is over your $5,000 limit, so Zask Pty Ltd signs it." No limit means every variation on the job is covered.

**Part B (second PR, only if answer 2 is yes):** the quote's own sign box, on quotes at or over Settings > Company "Ask for a variation approver from" (default $20,000), adds an optional "Who can approve variations for you on site?" (name, email, mobile, limit). Signing the quote signs the authority too, so a new big job starts with it and nobody has to remember to ask. Part A's button stays for jobs already running (J7002 today) or where it was left blank.

**Database (one migration):** new table `variation_authorities` (job, job contact, the person's name, email and mobile, limit, a random token, status sent / signed / cancelled, signed name, signature, signed on, on site by, cancelled on and by, created by); index on every FK; RLS: staff read what they can read on the job, no table writes from the browser (server functions only), "Active staff only" policy. Token function `get_variation_authority_by_token` for the public page. `job_variation_entries.authority_id` (FK, index), covered by `guard_variation_entry_writes` so a field role cannot set it. `get_variation_by_token` returns the authority line. Safe to run twice; number taken at build time (`CLAUDE.md` Migrations, step 7; 20270203000000 was free on 22 Dec 2026).

**Server:** new `variation-authority.js` (staff: ask, on site, cancel; checks the role and the job), new public `accept-variation-authority.js` (token only, rate limited like the other public forms, PNG signature checks copied from `accept-variation.js`). `accept-variation.js` and `_shared/approve-variation.js` attach the authority and check the limit in the same step that approves. `generate-client-document-pdf.js` makes the authority PDF.

**Done means:**
1. Sales login, a job with a client contact who has an email, Contacts tab, Approves variations... on that person: the composer opens to the client with the authority link.
2. Open the link (no login), type a name, a $5,000 limit, sign: the person's row shows "Approves variations, signed by ... (up to $5,000 each)" and the signed PDF is in Documents.
3. A $1,200 quoted variation on that job, Email to client: To is the approver, Cc the client. Sign it from the link: the card and the variation page say "Signed by <approver> for <client>, under the authority signed by ...".
4. A $6,000 variation on the same job: the email goes To the client, and the page tells the approver it is over their limit.
5. Cancel the authority: the next variation email goes To the client again; the earlier signed variation still says it was signed under the authority.
6. Staff login: the Contacts tab shows the authority line but no Approves variations... or Cancel button.

Touches: `project.html` (only `sendFixedVariationEmail` picking To and Cc from `variation-sign.js`, and `?v=` lines), `quote.html` (the variation sign box line and the approved line; Part B the quote sign box), `supabase-client.js` (only if a `?v=` moves), new `authority.html`, new `public/js/authority-page.js`, `public/js/job-contacts.js` (the button, the row line, Cancel), `public/js/variation-sign.js` (the card line, the email To and Cc), new `netlify/functions/variation-authority.js`, new `netlify/functions/accept-variation-authority.js`, `netlify/functions/accept-variation.js`, `netlify/functions/_shared/approve-variation.js`, `netlify/functions/generate-client-document-pdf.js`, Part B `netlify/functions/accept-quote.js` and `settings.html` (one Company setting), one new migration, spec A03.

Overlaps: Jasper's item 157 (building, PR 935, draft) changes `quote.html`, `project.html` and `email-compose.js`: this waits until 157 is on staging (this plan leaves `email-compose.js` alone by passing To and Cc in). Jasper's item 171 (ready to build, Fable, also behind 157) changes `quote.html`, so `npm run docs` may put both in one batch: if so, build them one after the other in one chat, or Cooper and Jasper agree who goes first. Item 074 (client portal, Jasper, on staging) lists variations to sign under Needs you: no clash, the portal keeps showing them to the client.

Kind: feature into `staging`; migration yes; RLS yes (one new table); money yes (who can approve a priced variation, checked on the server), so a backup of `job_variation_entries` before the production migration.

Size: large, about 3 to 4 hours of chat build time over 2 PRs (Part A about 3 hours, Part B about 1 hour). Owner time: three answers, the staging test about 15 minutes.

Test on staging: sales@staging.test for steps 1 and 3 to 5, a private window (no login) for the client's links, staff@staging.test for step 6.

Simpler: nobody chases the client for each variation or works out who should get the email; the variation goes to the approver by itself, the limit is checked by the server, and the paperwork that Matt can sign is on the job for good. Adds one button per person (Approves variations...): it cannot be automatic in Part A because the client has to sign it; Part B makes it automatic for new big jobs.

**Questions for Cooper:**
1. One job or all of the client's jobs? Recommended: one job (Red Shed has two, J7002 and J7130: the client signs once per job, which reads clearly in a dispute).
2. Part B, ask in the quote's sign box on big quotes so new jobs start with it? Recommended: yes, as PR 2, at $20,000 and over.
3. Limit per variation, filled in by the client when signing? Recommended: yes, optional (blank for no limit).

Best model: Fable 5.2, effort xhigh, because it is a migration with a new RLS table, a public token endpoint and a change to the variation approval path in one build (3 parts: hand the migration to `supabase-builder` and the pages to `ui-builder`, `docs/BUILD_ORCHESTRATION.md`).
