# 172. Variation approver: the client signs once that a named person can approve

**Status:** Planned 22 Dec 2026 (Cooper). Answers 1 and 3 in. Waiting on Cooper's yes to the suggested changes. Holds behind Jasper's 157 (PR 935) on `quote.html`.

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

**Part B dropped for the offer on the first variation (suggested 22 Dec 2026, waiting on Cooper's yes).** Part B was: quotes of $20,000 and over ask "Who can approve variations for you?" in their own online sign box. Only 3 of the 18 quotes approved in the last 90 days were signed online (the rest by email, phone, in person or not recorded), so it would rarely fire. In its place (PR 2):
7. **The offer on the first variation.** When a job has a client side Site manager or Project manager with an email (the sign of a bigger job: house jobs have none) and no authority yet, the variation page the client opens to sign shows one more box under the sign box: "Let Matt Macfie (your site manager) approve future variations on this job for you? Limit per variation: up to $___ (optional)". Ticked, the same signature signs the authority too. Nobody in the office has to remember to ask, it is asked the first time the chasing would start, and it works however the quote was approved.
8. **Matt is told.** Once the client signs, Matt gets an email from sales@: "Zask Pty Ltd has authorised you to approve variations on J7002 (site address), up to $5,000 each. We will send them to you from now on."
9. **The client gets a copy of every variation signed under the authority.** Straight after Matt signs (on site or from the email), the client's Quotes & invoices people get the signed PDF: "Matt Macfie approved Variation 3 ($1,200 inc GST) for you under your authority of 3 Jan 2027." Nobody sends it by hand, and the client can never say they did not know.

**The authority wording (suggested, waiting on Cooper's yes):** "<Client> authorises <name> to approve variations to the work on <J number> (<site address>) on its behalf[, up to $<limit> (inc GST) each]. A variation <name> signs binds <client> as if <client> had signed it. This stays in place until <client> or Thomson Energy Australia cancels it in writing." Kept in Settings > Company as text with these blanks, so it can change without a build.

**Database (one migration):** new table `variation_authorities` (job, job contact, the person's name, email and mobile, limit, a random token, status sent / signed / cancelled, signed name, signature, signed on, on site by, cancelled on and by, created by); index on every FK; RLS: staff read what they can read on the job, no table writes from the browser (server functions only), "Active staff only" policy. Token function `get_variation_authority_by_token` for the public page. `job_variation_entries.authority_id` (FK, index), covered by `guard_variation_entry_writes` so a field role cannot set it. `get_variation_by_token` returns the authority line. Safe to run twice; number taken at build time (`CLAUDE.md` Migrations, step 7; 20270203000000 was free on 22 Dec 2026).

**Server:** new `variation-authority.js` (staff: ask, on site, cancel; checks the role and the job), new public `accept-variation-authority.js` (token only, rate limited like the other public forms, PNG signature checks copied from `accept-variation.js`). `accept-variation.js` and `_shared/approve-variation.js` attach the authority and check the limit in the same step that approves. `generate-client-document-pdf.js` makes the authority PDF.

**Done means:**
1. Sales login, a job with a client contact who has an email, Contacts tab, Approves variations... on that person: the composer opens to the client with the authority link.
2. Open the link (no login), type a name, a $5,000 limit, sign: the person's row shows "Approves variations, signed by ... (up to $5,000 each)" and the signed PDF is in Documents.
3. A $1,200 quoted variation on that job, Email to client: To is the approver, Cc the client. Sign it from the link: the card and the variation page say "Signed by <approver> for <client>, under the authority signed by ...".
4. A $6,000 variation on the same job: the email goes To the client, and the page tells the approver it is over their limit.
5. Cancel the authority: the next variation email goes To the client again; the earlier signed variation still says it was signed under the authority.
7. A job with a client Site manager and no authority, a new variation emailed to the client: the variation page offers the authority box; tick it, set $5,000, sign: the variation is signed, the approver's row shows the authority, the approver has the email, and the next variation signed by the approver sends the client a copy with the PDF.
6. Staff login: the Contacts tab shows the authority line but no Approves variations... or Cancel button.

Touches: `project.html` (only `sendFixedVariationEmail` picking To and Cc from `variation-sign.js`, and `?v=` lines), `quote.html` (the variation sign box line and the approved line; Part B the quote sign box), `supabase-client.js` (only if a `?v=` moves), new `authority.html`, new `public/js/authority-page.js`, `public/js/job-contacts.js` (the button, the row line, Cancel), `public/js/variation-sign.js` (the card line, the email To and Cc), new `netlify/functions/variation-authority.js`, new `netlify/functions/accept-variation-authority.js`, `netlify/functions/accept-variation.js`, `netlify/functions/_shared/approve-variation.js`, `netlify/functions/generate-client-document-pdf.js`, `settings.html` (only the `?v=` of the Company settings script) and its Company settings script (the authority wording), the variation emails from sales@ (`_shared/send-recorded-email.js` as it is, no change expected), one new migration, spec A03.

Overlaps: Jasper's item 157 (building, PR 935, draft) changes `quote.html`, `project.html` and `email-compose.js`: this waits until 157 is on staging (this plan leaves `email-compose.js` alone by passing To and Cc in). Jasper's item 171 (ready to build, Fable, also behind 157) changes `quote.html`, so `npm run docs` may put both in one batch: if so, build them one after the other in one chat, or Cooper and Jasper agree who goes first. Item 074 (client portal, Jasper, on staging) lists variations to sign under Needs you: no clash, the portal keeps showing them to the client.

Kind: feature into `staging`; migration yes; RLS yes (one new table); money yes (who can approve a priced variation, checked on the server), so a backup of `job_variation_entries` before the production migration.

Size: large, about 4 to 4.5 hours of chat build time over 2 PRs (Part A about 3 hours; the first variation offer and the two copies about 1 to 1.5 hours). Owner time: three answers, the staging test about 15 minutes.

Test on staging: sales@staging.test for steps 1 and 3 to 5, a private window (no login) for the client's links, staff@staging.test for step 6.

Simpler: nobody chases the client for each variation, works out who should get the email, or remembers to ask for the authority or to send the client a copy; the first variation asks for it by itself, the limit is checked by the server, and the paperwork that Matt can sign is on the job for good. Keeps one button per person (Approves variations...) for a job already running, because the client has to sign it.

**Answers (Cooper, 22 Dec 2026):**
1. One job. Red Shed's J7002 and J7130 each get their own authority.
2. Asked what Part B means; Claude suggested swapping it for the offer on the first variation (above). Waiting on yes.
3. Yes, the client may set a limit per variation when signing (optional, blank for no limit).

Best model: Fable 5.2, effort xhigh, because it is a migration with a new RLS table, a public token endpoint and a change to the variation approval path in one build (3 parts: hand the migration to `supabase-builder` and the pages to `ui-builder`, `docs/BUILD_ORCHESTRATION.md`).
