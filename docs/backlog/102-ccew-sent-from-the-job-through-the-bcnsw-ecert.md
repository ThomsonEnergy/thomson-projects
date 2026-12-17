# 102. CCEW sent from the job through the BCNSW eCert API

**Status:** Planned 20 Nov 2026; cannot start until BCNSW gives API access.

**Stage:** waiting on others

**Was headed:** CCEW sent from the job through the BCNSW eCert API (planned 20 Nov 2026, owner said "let's build it"; cannot start until BCNSW gives API access and the technical pack)

Owner, 20 Nov 2026: "is it possible to use Formbay or ecert.buildingcommission.nsw.gov.au to fill out ccew for electrical jobs not solar ones. Save us logging into their portal and manually filling it in."

Found (NSW pages, 20 Nov 2026): Building Commission NSW runs an official eCert API that lets business software submit CCEW data; the portal checks it and creates the certificate. Access is for eligible electrical businesses and software providers once BCNSW has onboarded them, under the API terms and conditions; the technical pack (endpoints, fields, login, test environment) is a ZIP on the NSW site. The electrician stays responsible for each certificate and the portal stays the record. Scraping or driving the portal with a bot is banned by the terms, so the API is the only way. Formbay's app also does NSW CCEWs (its BCNSW page), but that means typing the job into Formbay, so it saves nothing for a non solar job. **Owner, 20 Nov 2026: this item is for non solar jobs only; solar and battery jobs get their CCEW from Formbay (item 101, step 4).** Solar and batteries: from November 2026 new and upgraded systems are commissioned in the NSW CER Installer Portal, which sends the CCEW to BCNSW by itself (Ausgrid and Essential Energy from Monday 23 Nov 2026, Endeavour from 2 Nov 2026). No public API for the CER Installer Portal was found (20 Nov 2026), so solar and battery commissioning stays a login to that portal for now; ask the portal's support whether one is coming once registered. A job with solar plus other electrical work still needs its own eCert CCEW for the other work.

**Owner, 20 Nov 2026: "Read the plan for ecert and let me know what I need to do let's build it".** Nothing can be built yet: the fields, the login and the test site are only in BCNSW's technical pack, and this cloud session could not open `www.nsw.gov.au` (not in the environment's allowed domains). Guessing the fields would mean building it twice.

Owner steps, in order (also in "High lead time, start now" at the top):

1. Ask BCNSW for API access from the page "BCNSW eCert API for the electrical industry" (nsw.gov.au > Housing and construction > Compliance and regulation > eCert portal). Say: Thomson Energy Australia, ABN, the electrical contractor licence number, a contact, that it is our own in-house job software (TEops) sending only our own CCEWs, and about how many a month. Ask for: the technical documentation, test site credentials, and whether they need a fixed IP address from us (a web search on 20 Nov 2026 said access is by client ID, client secret and IP address controls; our server functions on Netlify have no fixed address, so a yes adds a small fixed-address relay to the build).
   **Update 20 Nov 2026:** the ask is an email to electricalcompliance@customerservice.nsw.gov.au with 8 answers. BCNSW does ask for IP addresses to whitelist, so the relay is in the build: the owner signs up for a fixed-address service (QuotaGuard Static, two addresses) and puts the addresses in the email (Netlify Private Connectivity is out: the team is on Pro and it looks to be an Enterprise add-on, checked 20 Nov 2026). Endpoint chosen: synchronous. Purpose: Testing.
2. Get the technical pack to a chat: upload the ZIP or PDFs into a Claude Code chat, or save them in the repo's `docs/ecert/` folder. Or add `www.nsw.gov.au` to the cloud environment's allowed domains so a chat can read the pages itself.
3. When the test credentials arrive: say so in a chat (never paste them); they go in Settings > API keys on the staging site first.
4. Check each electrician who signs CCEWs has their licence number on their Team profile (Licences), and ask BCNSW whether each needs their own eCert login linked or the business one covers them.

Plan once the pack is read (one branch, into `staging`; the fields below are firmed up from the pack and the SQL shown for a yes before any build):

1. **The CCEW card becomes a short form, already filled.** On a job that is not a Solar or Battery template job: client, site address, NMI, the electrician and licence, and the work done (from the quote lines) are filled from the job. The electrician ticks the tests and taps Submit. Anything BCNSW needs that the job lacks shows red with a link to where it is typed.
2. **Submit runs on the server.** New function `ecert-submit.js` (any active staff member holding a licence on their profile): sends the CCEW, saves BCNSW's certificate number and the PDF on the job (`projects.ccew_file_path`), so "No CCEW uploaded yet" clears and the handover check passes with nobody uploading. One new table `ccew_submissions` (job, who, what was sent, BCNSW's number, status, error), migration 20261217000000. A refusal from BCNSW shows its reason on the card in plain words with the box to fix.
3. **Test site first.** Staging talks to BCNSW's test site only; production gets the live credentials after three real jobs have been checked against the portal by the owner.
4. Kept as now: Upload the CCEW (photo or PDF) and the not required reason stay as the fallback (API down, a certificate done in the portal). Solar and battery jobs keep getting theirs from Formbay (item 101).

Done means: (1) open a non solar job at Complete: the CCEW card shows the form filled in, nothing typed; (2) tick the tests, Submit: the card says Submitted with BCNSW's certificate number and View certificate opens the PDF; (3) the same certificate shows in the eCert portal under our account; (4) the job passes the handover check with no upload; (5) leave the NMI off a job and Submit: the card says what is missing and nothing is sent.

Touches: `public/project.html` (CCEW card mounts the new file, loses its inline upload code; no new inline code), `public/js/supabase-client.js` (clock out CCEW ask points at the form), `public/js/ccew-form.js` (new), `netlify/functions/ecert-submit.js` (new), `netlify/functions/_shared/ecert-client.js` (new), `public/settings.html` (API keys rows only, data not code), migration 20261217000000 (`ccew_submissions`).
Overlaps: item 101 (Formbay, waiting on yes) files its CCEW on the same card and column, and both touch `project.html`; build 102 after 101 or in the same chat. No open PR or unmerged branch touches these files (checked 20 Nov 2026: PRs 475 and 34 are bills and email).
Kind: feature (into `staging`); migration yes; money, stock, RLS or payroll: no money or stock, RLS on one new table.
Size: medium to large (a day), plus the relay if BCNSW needs a fixed address.
Test on staging: admin login, a non solar test job at Complete, the four Done means clicks; needs the BCNSW test credentials saved on the staging site.
Simpler: no login to the eCert portal, no retyping the job, no downloading and uploading the certificate; the handover check clears by itself. Still a manual step: ticking the tests and tapping Submit, because the electrician is legally the one certifying the work.
Best model: Opus 5.5, effort high, because it is a feature build with a known shape and one small migration (no money or stock).
