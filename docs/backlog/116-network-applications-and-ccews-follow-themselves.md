# 116. Network applications and CCEWs follow themselves

**Status:** Replanned 21 Dec 2026 as one build in 3 PRs; four answers given 21 Dec 2026; waiting on yes to build.

**Stage:** waiting on you

**By:** Jasper

**Summary:** Network applications and CCEWs follow themselves: TEops reads the Essential Connections and BCNSW eCert emails it already holds, so the job's network application (reference, status, approval PDF) and its CCEW file themselves; then a ready to lodge sheet for the Essential Connections form

**High lead time:** Y · **Depends on:** None for part A

**Was headed:** Network applications and CCEWs follow themselves from the portal emails (planned 24 Nov 2026, part A waiting on yes)

Owner, 24 Nov 2026: "Let's plan connecting the ecert and essential energy portal for solar applications what info do you need and from where? Should I get cowork to search for it instead of code and report back to code?"

Found 24 Nov 2026:

- **No way in from outside.** Web search found no public API for Essential Energy's Essential Connections portal (it runs on Salesforce) or for the NSW CER Installer Portal (its FAQ, as quoted in search results, says it integrates with network systems only). The only API is BCNSW eCert's (item 102, by application). Not yet read first hand: cloud sessions cannot open `www.nsw.gov.au`, `www.energy.nsw.gov.au` or `www.essentialenergy.com.au` (all three refused, 24 Nov 2026).
- **Both portals already email everything, and TEops already has those emails.** Production `emails` (mailboxes connected: sales@, jasper@, nathan@, guy@) holds, from `sf.donotreply@essentialenergy.com.au`: "Essential Energy Connection Application Approved" (5, each with the approval PDF; the body has the ECN project reference, the case number, the customer name and the site address), "Case Submitted, Ready for Payment" (5, with a PDF), "ITC, Pending Installation" (4), "Declined" (4), "Connection Application, Requires Updates" (2), "CCEW Follow-Up" (1). From `donotreply_bcnsw@customerservice.nsw.gov.au`: "BCNSW, CCEW submitted, <address>, NMI <number>" (16, each with the certificate attached as "COC - ElectricalWork.pdf"). Approvals go to whoever lodged (Nathan), update requests to the owner.
- **The DNSP page is unused:** `dnsp_records` has 0 rows on production. Nobody types the applications in.
- Energex's portal sends the same kind of email for Gold Coast jobs (submitted, offer made, offer accepted, more information needed, each with the NMI), seen in the owner's Gmail from January to June 2026.
- The solar chain on Essential Energy's network from 23 Nov 2026 (from search results, to be confirmed first hand): application in Essential Connections before the install, an approved application creates the job in the NSW CER Installer Portal, the installer registers, tests and commissions there, and that portal handles the CCEW.

Plan:

**Part A (needs nothing from outside, can be built now): TEops reads the portal emails.**

1. An Essential Connections email is matched to its job by site address, then customer name. The job gets its network application by itself: network, ECN and case number, the status in the portal's own words (submitted, ready for payment, needs updates, approved, declined, pending installation), the date, and the approval PDF in the job's Documents. The DNSP page becomes the list of them, nothing typed.
2. "Needs updates" and "Declined" raise a task on the job for whoever lodged it, with the email one tap away.
3. A BCNSW "CCEW submitted" email is matched by the NMI in its subject, then the address. The certificate is filed on the job's Compliance (CCEW) card (`projects.ccew_file_path`), so "No CCEW uploaded yet" clears and the handover check passes with nobody downloading or uploading. Any job, solar or not, however the certificate was made (eCert by hand, Formbay, the CER Installer Portal, the API later). A certificate already on the job is kept.
4. An email that matches no job, or more than one, is never guessed: it waits in a short "Pick the job" list on the DNSP page.
5. The first run reads the emails already held, so past applications and certificates land on their jobs.
6. The "Lodge the DNSP connection application" job task ticks itself when the submitted email arrives.

**Part B (needs the portal's form questions): a ready to lodge sheet.** On a solar or battery job, one panel with every answer the Essential Connections form asks, in the form's order, filled from the job (customer, site, NMI, phases, export limit, inverter and battery make, model and size), each with a copy button, and anything missing in red with a link to where it is typed. The person still lodges in the portal, because there is no API.

**Part C (only if they say yes): lodging from TEops.** Ask Essential Energy and the CER Installer Portal's support whether an API or a bulk upload exists for an installer's own software. Emails to be drafted for the owner.

Info still needed, and from where:

- The questions on the Essential Connections form "Modify an existing or add a new embedded generation system", in order, with the choices: the public Essential Connections Portal Guide PDF, plus screenshots of one real application the next time one is lodged (taken by hand, never by a bot in the portal).
- What the CER Installer Portal asks at register, test and commission, how it sends the CCEW, what it emails: the public pages, FAQ and user guide at `energy.nsw.gov.au/installer-portal`.
- The eCert API technical pack and how to apply today (item 102): the nsw.gov.au page "Software providers and developers: API documentation and support".
- How to get it: Cowork on the laptop reads the public pages and saves the files and a summary into one Google Drive folder ("TEops portals"), which a cloud chat can read; or the three sites are added to the cloud environment's allowed domains and a chat reads them itself. Cowork does not log in to or click through any portal (eCert's terms ban driving the portal with a bot; treat the others the same).
- From the owner: who lodges applications besides Nathan (Cooper's mailbox is not connected in TEops, so his portal emails would be missed).

Done means (part A): (1) open a job with an approved Essential application: its Summary shows the network application as Approved with the ECN, and the approval PDF is in Documents, nothing typed; (2) open the DNSP page: every application is listed with its status, and anything unmatched sits under "Pick the job"; (3) open a job whose CCEW was submitted in eCert: the Compliance (CCEW) card shows the certificate and Needs attention no longer says "No CCEW uploaded yet"; (4) submit a new CCEW in eCert for a test job: within 15 minutes it is on the job; (5) a "Requires Updates" email shows as a task on its job.

Touches: `public/js/supabase-client.js` (the DNSP helpers, `?v=` bump), `public/dnsp.html` (rebuilt as the list plus "Pick the job"), `public/project.html` (mounts one new card file, no new inline code), `public/js/network-application-card.js` (new), `netlify/functions/_shared/gmail-sync.js` (hands a portal email to the reader), `netlify/functions/_shared/portal-email-intake.js` (new: read, match, file), `netlify/functions/_shared/email-attachment-files.js` (reused), one migration (new columns on `dnsp_records`: case number, ECN, portal status, source email, approval file; one function for the catch-up run).
Overlaps: item 102 (eCert API, not started, same CCEW card and column: build 102 after this); item 101 (Formbay also files a CCEW on the same column; the rule "a certificate already on the job is kept" covers both); PR 624 (`claude/sleepy-carson-kpbe9s`, item 112) changes one line of `public/dnsp.html` (a `?v=` bump). No other open PR or unmerged branch touches these files (checked 24 Nov 2026).
Kind: feature into `staging`; migration yes; money, stock, RLS or payroll no.
Size: medium (a morning to a day).
Test on staging: Admin test login; the Done means clicks on jobs seeded with copies of the real emails (staging has no Gmail key, so the emails are loaded as rows).
Simpler: nobody types an application into the DNSP page, checks the portal for a status, or downloads a CCEW and uploads it to the job. No toggle and no manual step added; "Pick the job" exists only for an email that fits no job or two.
Best model: Opus 5.5, effort high, because it is a feature build with a known shape and one small migration (no money or stock).

## Replanned 21 Dec 2026 (Jasper): everything sorted before the install, pushed as far as each portal allows

Owner, 21 Dec 2026: "the grid application, formbay and cer portal stuff needs to be sorted before we can install. and the ecert can be done once installed, teops needs to gather the appropriate info then ideally push it automatically into the dnsp and cer so its ready." Cooper's Updates page item of 20 Dec 2026, "Fill application via Claude button for CER Installer Portal applications", is folded in here (same sheet, same button).

How far each one can go by itself:

- **Formbay:** already automatic (item 101, spec A25): the form is made from the job through Formbay's API and its stage, serials, photos and CCEW come back by themselves.
- **Essential Energy (Essential Connections):** no API (Salesforce portal). In: none. Out: every status email is already in TEops and can be read by itself (part A). Lodging: the lodge sheet, filled from the job, and "Fill with Claude" (Claude in Chrome types it in from the sheet and stops before Submit; the person checks and submits). Only if the portal's terms allow a helper typing for a logged in person: read the terms first, eCert's ban a bot outright.
- **Endeavour and Energex:** same kind of emails ("FNCN, Thank you for your Application Submission", 3 since 26 Nov 2026), read the same way.
- **NSW CER Installer Portal:** no public API found. Its emails come from `cer-installer-portal-no-reply@dcceew.nsw.gov.au` (only account emails held so far, no job emails yet). An approved network application is said to create the job in the portal by itself (to confirm first hand), so the portal work is on site: register, test, commission. TEops gives a commissioning sheet from the job and the Formbay form (serials, models, NMI, application reference), same "Fill with Claude" button.
- **eCert CCEW:** solar and battery CCEWs come from the CER portal or Formbay and their "CCEW submitted" email files itself on the job (part A step 3). Non solar stays item 102 (BCNSW API, waiting on access).
- Seen in the emails since 24 Nov 2026 that part A would have caught: "Connection Application, Requires Updates" and "Further information required" on 17 Dec 2026, "CCEW Follow-Up" twice, "Declined" twice.

The build, 3 PRs into `staging`:

1. **PR 1, the emails read themselves** (part A above, unchanged, plus Endeavour, Energex and the CER portal's senders).
2. **PR 2, Ready to install.** One line on the job Summary and on the booking panel: Grid application (approved, with the reference), Formbay form (made), CER portal (job there), each green or amber, set by the emails and the Formbay sync, nothing ticked by hand. Booking an install on a job that is not ready shows the amber line and asks for a reason (the owner picks warn or stop, question 1). The lodge sheet: every answer the network form asks, in the form's order, from the job and the quote, missing ones red with a link to where they are typed; Copy all and Fill with Claude. The job tasks "Lodge the DNSP connection application" and "Create the Formbay form" tick themselves.
3. **PR 3, after the install.** The commissioning sheet for the CER portal from the Formbay form's serials; the CCEW email files itself; handover check passes with nothing uploaded. Draft emails to Essential Energy and the CER portal support asking for an API or bulk upload for an installer's own software (part C).

Needs from the owner: (1) warn or stop a booking when the job is not ready; (2) who lodges besides Nathan, and connect Cooper's mailbox in TEops if he does; (3) the form questions: screenshots of one real Essential application and one CER portal job, or add `www.essentialenergy.com.au`, `www.energy.nsw.gov.au` and `www.nsw.gov.au` to the cloud environment's allowed hosts; (4) yes to sending the two API ask emails.

Done means: (1) open a solar job with an approved Essential application: Summary shows Grid application Approved with its reference, nothing typed; (2) book its install before approval: the amber line shows and asks for a reason; (3) open the lodge sheet on a new solar job: every answer filled, a missing NMI is red and links to the box; (4) a "Requires Updates" email lands: a task is on the job within 15 minutes; (5) submit the CCEW in the CER portal: it is on the job's Compliance card within 15 minutes.

Touches: `public/project.html` (mounts new card files only), `public/js/supabase-client.js`, `public/dnsp.html`, `public/schedule.html` (the amber line, through `job-schedule.js`), `public/js/network-application-card.js` (new), `public/js/install-ready.js` (new), `public/js/lodge-sheet.js` (new), `netlify/functions/_shared/gmail-sync.js`, `netlify/functions/_shared/portal-email-intake.js` (new), `netlify/functions/_shared/email-attachment-files.js`, one migration per PR 1 and PR 2.
Overlaps: PR 877 (item 1, draft) and PR 629 (item 113, draft) touch `project.html`, `supabase-client.js` and `dnsp.html` lightly; item 123 PRs 2 and 3 and item 158 (Cooper, Schedule page) share `schedule.html`: build PR 2's booking line after 158 or tell Cooper. Item 102 after this.
Kind: feature into `staging`; migration yes; money, stock, RLS or payroll no (RLS only on new columns' table, already there).
Size: large, 4 to 6 hours over 3 PRs.
Test on staging: Admin test login; jobs seeded with copies of the real portal emails (staging has no Gmail key); the five Done means clicks. Fill with Claude is tested on the laptop in Chrome against a real draft application, never submitted.
Simpler: nobody types an application into TEops, checks three portals for a status, retypes the job into a portal, or downloads and uploads a CCEW; nobody can book an install without seeing it is not approved. Still by hand: pressing Submit in each portal, because neither has an API and the installer is the one declaring.
Best model: Opus 5.5, effort high, because it is a feature build with a known shape and small migrations (no money or stock).

## Owner's answers and first hand reading, 21 Dec 2026

- **Answers:** (1) a booking on a job that is not ready warns, never stops; (2) Nathan lodges now, Cooper can too, and neither can see the other's applications in the portals; (3) the three sites are now allowed on the cloud environment "Jaspers iPhone"; (4) yes to the API ask emails.
- **Seeing each other's applications:** PR 1 fixes this inside TEops (every lodger's portal emails land in one list on the DNSP page), as long as each lodger's mailbox is connected (sales@, jasper@, nathan@, guy@ are; cooper@ is not). Whether either portal has a company login is asked in the two emails.
- **Emails drafted in Jasper's Gmail (not sent):** to Essential Energy (`techconnect@essentialenergy.com.au`, the address on their past emails to us; check it is the right desk) and to the CER portal's support (no address: Service NSW runs support by phone, 13 77 88, Monday to Friday 8am to 4pm; Essential Energy's desk for testing and connection problems is 13 23 91). Each asks for company access, an API or bulk lodgement, and whether a browser assistant typing for a logged in person is allowed.
- **Read first hand on `www.energy.nsw.gov.au` (page "The NSW Consumer Energy Resources Installer Portal"):** confirmed, an installer can only register, view or claim an installation once the DNSP application is approved in the DNSP's own portal (Essential Energy from 23 Nov 2026), so the grid application is the real gate before an install. Commissioning in the portal covers the CCEW and AEMO's register. The portal has two roles, Applicant and Installer. No API is mentioned. Portal: `installerportal.energy.nsw.gov.au/cer`.
- **The CER portal's questions are in public guides** (support page `.../installer-portal/cer-installer-portal-support`, folder `/sites/default/files/2026-09/`): "QRG How to perform Installation Notification.pdf", "QRG How to Perform Registration Verification Testing.pdf", "QRG How to Perform Capability Testing.pdf", "CER-QRG-Available-Support-Channels-and-Common-Error-Codes.pdf". The build chat reads these for the commissioning sheet (PR 3), no screenshots needed.
- **Still needed:** `www.essentialenergy.com.au` refuses automated readers (a "Just a moment" check page), so the Essential application's questions still need screenshots of one real application, taken by whoever lodges the next one. Only PR 2's lodge sheet waits on them; PR 1 does not.
- **Also asked (Cooper, 20 Dec 2026, record 12393183):** a "Fill application via Claude" button on each solar or battery job: gathers the CER Installer Portal application into one summary (missing fields in red), copies it, opens the portal, and Claude in Chrome fills it and stops before Submit. This is part B's ready to lodge sheet plus the Fill with Claude step already in this plan.
