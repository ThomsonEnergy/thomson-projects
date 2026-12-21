# 172. Variation approver: the client signs once that a named person can approve

**Status:** Approved 22 Dec 2026 (Cooper). Ready to build. Holds behind Jasper's 157 (PR 935) on `quote.html`; may join batch 171.

**Stage:** ready to build

**Who builds:** batched with Jasper's item 171 on `quote.html` (`docs/BATCHES.md`, batch 171, about 8 to 9.5 hours). Built in that chat on Fable after 171, unless Cooper and Jasper agree otherwise (22 Dec 2026).

**The ask (Cooper, 22 Dec 2026):** at the start of big jobs (e.g. Red Shed), get the client to sign that a named person (e.g. Matt) can approve variations on their behalf, so we are not chasing the client for every change. Goes with the variation sign box (item 147, live since 17 Dec 2026).

**Today (checked 22 Dec 2026):** Red Shed is J7002 (client Zask Pty Ltd, 4 variations) and J7130 (Red shed cable fix). Matt Macfie is already on both as the client's Site manager (Contacts tab), Steve Gooding as Accounts. Item 147 lets anyone hand Matt the phone to sign ("Sign on this device"), but nothing on record says Matt may sign for Zask, and the variation email goes to the job's Quotes & invoices people, not to Matt.

**The plan:**

*PR 1, the authority and variations going to the approver (about 3 hours):*
1. **Ask the client, from the person's row.** On the job's Contacts tab, a client or site person with an email gets **Approves variations...** (Admin, Sales, Finance). It opens the usual email composer to the client (To from the Quotes & invoices ticks) with a link to a one page **Variation authority**. **Sign on this device** sits beside it for a start-up meeting where the client is standing there (same as item 147). This is the way in for a job already running (J7002 today).
2. **The client signs it once, for this job only.** New page `authority.html`, the proposal look: the job and site, the person (name, email, mobile), the wording (below), an optional "Limit per variation: up to $___ (blank for no limit)", typed name, drawn signature, Sign. The signed copy goes into the job's Documents as a PDF (Contracts), and the activity log says who signed and when. A second job for the same client (J7130) gets its own.
3. **The person's row shows it.** "Approves variations, signed by Steve Gooding on 3 Jan 2027 (up to $5,000 each)". Cancel... (Admin, Sales, Finance) ends it, and removing the person from Contacts ends it by itself. Both logged.
4. **The approver is told.** Once the client signs, Matt gets an email from sales@: "Zask Pty Ltd has authorised you to approve variations on J7002 (site address), up to $5,000 each. We will send them to you from now on."
5. **Variations go to the approver by themselves.** While an authority is live, Email to client and Email to sign on a variation open with To: Matt, Cc: the client's Quotes & invoices people. On site, the variation page's sign box says "Matt Macfie can sign this for Zask Pty Ltd" with his name already in the name box.
6. **The record says it was under the authority.** When a variation is signed while an authority covers it, the variation stores the authority; the card, the variation page, its PDF and the log say "Signed by Matt Macfie for Zask Pty Ltd, under the authority signed by Steve Gooding on 3 Jan 2027".
7. **The client gets a copy of every variation signed under the authority.** Straight after Matt signs (on site or from the email), the client's Quotes & invoices people get the signed PDF from sales@: "Matt Macfie approved Variation 3 ($1,200 inc GST) for you under your authority of 3 Jan 2027." Nobody sends it by hand, and the client can never say they did not know.
8. **The limit is checked on the server.** A quoted variation over the limit (inc GST), or a schedule of rates one whose estimate is over it (or has no estimate, when a limit is set), is not covered: its email goes To the client as today, and the page tells Matt "This one is over your $5,000 limit, so Zask Pty Ltd signs it." No limit means every variation on the job is covered.

*PR 2, the offer on the first variation (about 1 to 1.5 hours):*

9. **The client is asked by itself the first time a variation needs signing.** When a job has a client side Site manager or Project manager with an email (the sign of a bigger job: house jobs have none) and no authority yet, the variation page the client opens to sign shows one more box under the sign box: "Let Matt Macfie (your site manager) approve future variations on this job for you? Limit per variation: up to $___ (optional)". Ticked, the same signature signs the variation and the authority in one step (`accept-variation.js`), and points 2 to 4 follow (PDF, the row, Matt's email). With more than one such person, the box lists them to pick one. Nobody in the office has to remember to ask, and it works however the quote was approved.

This replaces the earlier Part B (quotes of $20,000 and over asking in their own online sign box): only 3 of the 18 quotes approved in the 90 days to 22 Dec 2026 were signed online (the rest by email, phone, in person or not recorded), so it would rarely have fired. `accept-quote.js` is not touched.

**The authority wording (agreed 22 Dec 2026):** "<Client> authorises <name> to approve variations to the work on <J number> (<site address>) on its behalf[, up to $<limit> (inc GST) each]. A variation <name> signs binds <client> as if <client> had signed it. This stays in place until <client> or Thomson Energy Australia cancels it in writing." Stored as `company_settings.variation_authority_text` with these blanks and edited in Settings > Company (new `js/settings-variation-authority.js`, since `settings.html` takes no new inline code), so it can change without a build. The server fills the blanks; the page and PDF show the filled text, and the signed authority keeps the text as it was signed.

**Database (one migration):** new table `variation_authorities` (job, job contact, the person's name, email and mobile, limit, the filled wording as signed, a random token, status sent / signed / cancelled, signed name, signature, signed on, on site by, from variation (PR 2), cancelled on and by, created by); index on every FK; RLS: staff read what they can read on the job, no table writes from the browser (server functions only), "Active staff only" policy. Token function `get_variation_authority_by_token` for the public page. `job_variation_entries.authority_id` (FK, index), covered by `guard_variation_entry_writes` so a field role cannot set it. `get_variation_by_token` returns the authority line, the limit check and, for PR 2, who can be offered. `company_settings.variation_authority_text` with the wording above as its default. Safe to run twice; number taken at build time (`CLAUDE.md` Migrations, step 7; 20270203000000 was free on 22 Dec 2026).

**Server:** new `variation-authority.js` (staff: ask, on site, cancel; checks the role and the job), new public `accept-variation-authority.js` (token only, rate limited like the other public forms, PNG signature checks copied from `accept-variation.js`). `accept-variation.js` and `_shared/approve-variation.js` attach the authority, check the limit in the same step that approves, send the client's copy, and (PR 2) sign a ticked authority in the same step. The approver's email and the client's copy go from sales@ through the app's own sending, recorded on the job's Emails tab. `generate-client-document-pdf.js` makes the authority PDF.

**Done means:**
1. Sales login, a job with a client contact who has an email, Contacts tab, Approves variations... on that person: the composer opens to the client with the authority link.
2. Open the link (no login), type a name, a $5,000 limit, sign: the person's row shows "Approves variations, signed by ... (up to $5,000 each)", the signed PDF is in Documents, and the approver's email is on the job's Emails tab.
3. A $1,200 quoted variation on that job, Email to client: To is the approver, Cc the client. Sign it from the link: the card and the variation page say "Signed by <approver> for <client>, under the authority signed by ...", and the client's copy with the PDF is on the Emails tab.
4. A $6,000 variation on the same job: the email goes To the client, and the page tells the approver it is over their limit.
5. Cancel the authority: the next variation email goes To the client again; the earlier signed variation still says it was signed under the authority.
6. A job with a client Site manager and no authority, a new variation emailed to the client: the variation page offers the authority box; tick it, set $5,000, sign: the variation is signed and the approver's row shows the authority.
7. Staff login: the Contacts tab shows the authority line but no Approves variations... or Cancel button.

Touches: `project.html` (only `sendFixedVariationEmail` picking To and Cc from `variation-sign.js`, and `?v=` lines), `settings.html` (one script tag for `settings-variation-authority.js`), `supabase-client.js` (only if a `?v=` moves), `quote.html` (the variation sign box: the approver line, the over the limit line, the approved line, PR 2 the offer box), new `authority.html`, new `public/js/authority-page.js`, new `public/js/settings-variation-authority.js`, `public/js/job-contacts.js` (the button, the row line, Cancel), `public/js/variation-sign.js` (the card line, the email To and Cc), new `netlify/functions/variation-authority.js`, new `netlify/functions/accept-variation-authority.js`, `netlify/functions/accept-variation.js`, `netlify/functions/_shared/approve-variation.js`, `netlify/functions/generate-client-document-pdf.js`, one new migration, spec A03.

Overlaps: Jasper's item 157 (building, PR 935, draft) changes `quote.html`, `project.html` and `email-compose.js`: this waits until 157 is on staging (this plan leaves `email-compose.js` alone by passing To and Cc in). Jasper's item 171 (ready to build, Fable, also behind 157) changes `quote.html`, and `npm run docs` lists 172 as could join batch 171: build them one after the other in one chat, or Cooper and Jasper agree who goes first. Item 074 (client portal, Jasper, on staging) lists variations to sign under Needs you: no clash, the portal keeps showing them to the client.

Kind: feature into `staging`; migration yes; RLS yes (one new table); money yes (who can approve a priced variation, checked on the server), so a backup of `job_variation_entries` before the production migration.

Size: large, about 4 to 4.5 hours of chat build time over 2 PRs (PR 1 about 3 hours, PR 2 about 1 to 1.5 hours). Owner time: the staging test, about 20 minutes.

Test on staging: sales@staging.test for steps 1 and 3 to 6, a private window (no login) for the client's links, staff@staging.test for step 7. No keys needed beyond what staging already sends email with.

Simpler: nobody chases the client for each variation, works out who should get the email, remembers to ask for the authority, or sends the client a copy; the first variation asks for it by itself, the limit is checked by the server, and the paperwork that Matt can sign is on the job for good. Keeps one button per person (Approves variations...) for a job already running, because the client has to sign it.

**Answers (Cooper, 22 Dec 2026):**
1. One job. Red Shed's J7002 and J7130 each get their own authority.
2. Part B swapped for the offer on the first variation, plus the approver's email, the client's copy and the wording: "i like your updates, incorporate them into the plan".
3. Yes, the client may set a limit per variation when signing (optional, blank for no limit).

Best model: Fable 5.2, effort xhigh, because it is a migration with a new RLS table, a public token endpoint and a change to the variation approval path in one build (3 parts: hand the migration to `supabase-builder` and the pages to `ui-builder`, `docs/BUILD_ORCHESTRATION.md`).
