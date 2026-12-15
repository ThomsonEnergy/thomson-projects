# 116. Network applications and CCEWs follow themselves

**Status:** Part A planned 24 Nov 2026, waiting on yes; part B waiting on the portal's form questions.

**Stage:** waiting on you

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
