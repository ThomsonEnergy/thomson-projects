# 157. Privacy law: policy, notices, unsubscribe, private photos

**Status:** Building: PR 935, draft, waits on the yes to the SQL.

**Stage:** building

**By:** Jasper

**What the law asks (read 20 Dec 2026).**
- Privacy Act 1988 and its 13 Australian Privacy Principles (APPs) bind a business turning over more than $3 million a year. Under that, a business is exempt unless it trades in personal information, holds health records as a health service, or opts in. The exemption is still there: the second round of reform (exposure draft, 31 Aug 2026) does not remove it, though the government has agreed in principle to. From 10 Dec 2026 a covered business's privacy policy must also say where a computer program makes or helps make decisions about people (APP 1.7).
- Apply whatever the turnover: the Spam Act 2003 (consent, who it is from, a working unsubscribe on every marketing email or text), the NSW Workplace Surveillance Act 2005 (written notice 14 days before computer or tracking surveillance of staff, and a computer use policy), the tax file number rule, the new right to sue for a serious invasion of privacy (from 10 June 2025), and the New Energy Tech Consumer Code (approved sellers follow privacy rules).
- Decision proposed: act as if the Privacy Act covers us. Commercial and mining clients ask for it, the code expects it, and the exemption is the part of the law most likely to go.

**What the check found (worst first).**
1. No privacy policy anywhere, and no "what we do with your details" line where details are collected: the website enquiry form and call booker (name, address, power bills, photos of the house), and the client pages in TEops (quote, invoice, statement, portal, refer, review, pick a time, booking questions). APP 1 and APP 5.
2. Marketing email with no unsubscribe: Assets > Email owners (`assets.html`), the referral link and reward earned emails (`portal-mail.js`), and the review request. No do not contact mark on a client. Spam Act.
3. Staff: the Workplace Surveillance Notice, AI Features Consent and Location Tracking Consent in `policies/` are still "DRAFT v1" with no start date, while the AI on chat, email and voice is live. The notice and the code comment in `chat-ai.js` disagree about whether chat needs consent, and no function checks `ai_consent_at` (item 6).
4. The TEops repo is public and holds staff names (bug reports), a client address and the owner's home address in docs. Already in `docs/OWNER_TODOS.md`: make it private.
5. Two photo buckets are public (`site-photos`: photos of clients' homes; `proposal-photos`: also staff photos). Anyone with a link can open a picture with no login.
6. Nothing tells clients their details go overseas (Anthropic and AssemblyAI in the US; the database is in Sydney, `ap-southeast-2`). APP 8.
7. No data breach plan, no rule for how long things are kept, no way to pull or remove one person's details on request. Old copies of production tables sit in the `backups` schema. APP 11, 12, 13 and the breach scheme.
8. Client links (quote, invoice, statement) never expire, and the quote link shows the client's signature. No login needs a second step.
9. The referral page takes a friend's details; the policy promises to tell them where we got them on first contact, but no code does it.
10. Website: `.claude/` is served to the public, no security headers, the Supabase script is loaded from a CDN with no pin, three named Google reviews are republished.

Fine as they are: no card data kept, no call recording, no location tracking, TFN and bank details no longer collected (old values cleared), staff files, bills, licences, chat and meeting audio are in private buckets, Gmail connect shows a notice first.

**Plan (five parts, each its own PR).**
- **A. Website (website repo).** A Privacy page at `/privacy/` (`src/pages/privacy.html`), linked in the footer; one line under the enquiry form and the call booker ("We use your details to answer your enquiry. Privacy policy"); `.claude/` no longer served; security headers; the Supabase script pinned. No toggle, nothing to tick.
- **B. Client pages in TEops.** The same Privacy link in the footer of every client page and every client email, written once in the shared footer. The first email to a referred friend says who gave us their details, by itself.
- **C. Unsubscribe.** Every marketing email (Email owners, referral, reward, review request) carries an unsubscribe link. One tap marks the client "no marketing"; every send skips marked clients on the server. Job emails (quotes, invoices, bookings) are not marketing and still go. Migration: a column on `clients`, a token function.
- **D. Private photos.** `site-photos` and `proposal-photos` become private; pages and client links load pictures through signed links. Largest part: every place that shows a photo. Storage rules change (RLS), backup first.
- **E. Paper and housekeeping.** `docs/PRIVACY.md`: the data breach plan (who does what in the first 72 hours), what is kept for how long, how to answer "what do you hold on me" and "delete me". The three staff drafts made consistent and ready for the adviser. Old `backups` tables dropped after the owner's yes. Second-step login for Admin and Office as its own item later.

**Owner's answers (20 Dec 2026) and what production shows.**
1. Turnover is about $2.8 million, under the $3 million line: the Privacy Act does not bind us today, we follow it by choice (it will bind us the year turnover passes $3 million, or when the exemption goes). The Spam Act, the NSW Workplace Surveillance Act and the consumer code still apply now.
2. Checked on production, 20 Dec 2026: the Workplace Surveillance Notice, the AI Features Consent and the Location Tracking Consent are not loaded in TEops (only the contract, Code of Conduct, Company Property, Lead Bonus Scheme and Training policy are, signed by 10 to 13 people). Of 11 active staff, none has given AI consent or location consent. Three people connected Gmail and agreed to its notice, all three waiving the 14 days. So staff have not had the surveillance notice: this is the most urgent step (part E, then the owner loads it and 14 days run).
3. Email owners (Sales > Customer equipment > Email owners tab) has never been used: `asset_reminder_log` is empty on production. No marketing email has gone without an unsubscribe; part C lands before the first one does.
4. Privacy contact: Jasper, sales@thomsonenergy.com.au.

**Part E, done 21 Dec 2026.** `docs/PRIVACY.md` (where we stand, what we hold, keep-for table, how to answer a request, breach plan). The three staff drafts are v2: the notice now says plainly that AI reads the shared work systems (chat, job feeds, sales@, meetings, site reports, uploads) for everyone on notice alone, as the lawyer advised for chat on 18 Oct 2026, and the AI consent covers only a person's own Gmail and future texts and calls. That matches what the code does (no function checks `ai_consent_at`). The adviser should confirm that split. The keep-for times are proposed, waiting on the owner's yes.

**Done means.**
- The website footer has Privacy; the page opens; the enquiry form shows the one line with the link.
- A quote link, an invoice link and the portal each show Privacy in the footer.
- An Email owners send has Unsubscribe at the foot; tapping it shows "You will not get offers from us"; the next send skips that client and says so.
- A photo address copied from a job and opened in a private window does not load; the job page and the client's quote still show it.
- `docs/PRIVACY.md` has the breach plan and the keep-for table.

Touches: `style.css`, `supabase-client.js`, `assets.html`, `quote.html`, `invoice.html`, `statement.html`, `portal.html`, `refer.html`, `review.html`, `pick-time.html`, `booking-questions.html`, `netlify/functions/_shared/portal-mail.js`, `netlify/functions/_shared/referrals.js`, `public/js/email-compose.js`, `public/js/project-photos.js` and every page that shows a job photo, `public/_headers`, two new migrations (no marketing mark, private buckets), `policies/*.txt`, `docs/PRIVACY.md`, part F: `public/policy-update.html`, `public/onboarding.html`, `netlify/functions/generate-signed-document.js`, `scripts/smoke.js`; website repo: `src/pages/privacy.html`, `src/partials/footer.html`, `index.html`, `netlify.toml`, `_redirects`.

Overlaps: item 74 (client portal, `portal-mail.js`, live), items 113, 114, 152, 153 (`quote.html`, drafts not building), item 6 (staff AI consent). No open PR is on these files today.

Kind: feature (into `staging`); website part straight to its `main`. Migration yes (two). RLS yes (storage): backup before production.

Size: large, about 6 hours of chat build over 5 PRs. Owner's time: the four answers, the adviser, a staging test of each part.

Simpler: nobody has to remember who asked not to be emailed (the send skips them); nobody writes a privacy line into an email (the footer carries it); a privacy request has one written answer to follow.

**One notice for everything (Cooper, 26 Dec 2026):** the general surveillance notice (draft v3) also covers the job sign-off record (item 182, section 4) and future updates to TEops (section 10). No separate email.

**The notice as a sign-off in TEops (Jasper, 26 Dec 2026):** the emails (item 182, PR 1434) start the 14 days for today's staff; the same notice is also loaded in TEops as a required policy, so there is a signed copy on each card and a new starter signs it in onboarding before day one (the Act asks for notice before a new person starts work, not 14 days, when the recording is already running). No waiver of the 14 days: Jasper asked, dropped because a must-sign screen is not real agreement and the emails reach 11 January anyway.
- The text is `policies/Thomson Energy Workplace Surveillance Notice (TEops sign-off copy).txt`: draft v4 without the email top and tail, three wording swaps (signing in place of replying, section 8 says today's staff were also emailed and new staff get it before they start, section 13 drops "reply to this email"). Change v4 and this copy together.
- On `staging` 26 Dec 2026 (row `bb94a26c`, required, version 1, sort 6): sales@staging.test was sent to the sign screen at login, signed, the app opened and did not ask again; the saved copy matches the text. staff@staging.test is left unsigned for Jasper to try. Not on production: waits on his check, his yes, and the emails going out (section 8 says they did).
- Found while testing, fixed as part F below: (1) "Remind me later" on `policy-update.html` (and "Finish later" on `onboarding.html`) lets a person into the app without signing, every login, so it is not sign or no app today; (2) `generate-signed-document.js` dates the signed PDF and its file name in UTC, so a notice signed before 11 am Sydney shows the day before (`signed_at` in the database is right).

**Part F, a required policy cannot be put off (bug fix, Jasper's yes 26 Dec 2026, straight to live on the weekend). Built and live 26 Dec 2026, spec A26.** Jasper: "it's either they sign and use our app or they don't sign and can't use it".
- While a required policy is unsigned (required, not the contract, not a consent form), "Remind me later" and "Finish later" do not show. Once only consent forms are left (I agree or I don't agree, either is an answer) the button is back. The contract keeps its own rule: it does not hold anyone up while the office is still preparing it.
- The signed PDF's date and file name are worked out in Sydney time.
- The test run (`scripts/smoke.js`) signs a required policy for a test login by itself, where it used to press "Remind me later".
- Known limit: this is the screen, not the database. Someone who knows their way round a browser could still get past it. Blocking unsigned logins in the database is a bigger change and not part of this.
- Done means: (1) staff@staging.test with the notice unsigned lands on the policy screen with no "Remind me later", and typing another page's address comes straight back; (2) sign it, the app opens and does not ask again; (3) a login with only a consent form to answer still has "Remind me later"; (4) a new starter with a required policy unsigned has no "Finish later", and has it back once they are signed; (5) a policy signed before 11 am Sydney has today's date on the PDF and in its file name.
- Proved 26 Dec 2026 on the staging site with this branch's pages: all five checks passed (finance@ and admin@ test logins signed through the smoke run, once each; the date lines checked in UTC). On the live site that day: 11 active staff, none with a required policy unsigned, one who has not finished onboarding (that person now has no "Finish later" until the policies are signed).
- Touches: `public/policy-update.html`, `public/onboarding.html`, `netlify/functions/generate-signed-document.js`, `scripts/smoke.js`. Item 196 (ready to build, on Hold) moves "Remind me later" under the list on the same page and builds on this. No migration; no money, stock, RLS or payroll.

**Part G, a policy to sign emails itself to staff (Jasper's yes to the plan and the SQL 26 Dec 2026, straight to live on the weekend). Built and live 26 Dec 2026, migration 20270223300000, spec A26.** Jasper: "can we do it from the app? Using sales email and whatever email we have on file for the employee". Why: the 14 days run for each person from when they get the notice, and on the live site nobody had opened TEops in the three days to 26 Dec, so a sign-off screen alone reaches nobody until they are back. All 11 active staff have a login email (5 company, 6 other).
- Plan: a scheduled function finds every active staff member with a required policy unsigned in its current version and not yet emailed for that version, and sends one email from sales@ ("Thomson Energy") to their login email: the full text of each waiting policy and a button to TEops to sign. A new table keeps who was sent which version and when (the proof of the date the notice was given). No button to press: loading or publishing a required policy is what sends it, and a new starter gets theirs when their login is made.
- Loading the notice on the live site is then what sends the 11 emails. Cooper's 11 Gmail drafts (PR 1434) are the fallback if this is not live by midday 27 Dec, and must not also be sent.
- Built as planned, with one thing added to the SQL Jasper saw: when the table is first made, every required policy already waiting on someone is marked "not emailed: was already waiting", so switching it on sends nothing (one live login had four old policies waiting and would have been emailed them out of the blue). Runs every 5 minutes, about five people a run, so 11 take up to 15 minutes.
- Proved 26 Dec 2026: the logic against a stand-in database with a pretend send (who is emailed, once a version, a refused email tried again, out of time left for the next run); the SQL and its rules on the staging database (Admin reads all, a person their own, nobody writes); the email drawn as a picture. Not proved before live: a real send, because Netlify runs scheduled functions on the live site only. So the first real send is the notice to Jasper alone, then the other ten once he has seen it (the other ten are held with a marker row each, then released).
- **Notice loaded on the live site 26 Dec 2026, 5:27 pm (Jasper's yes):** `onboarding_documents` id `a7988ebb-4006-4320-acb4-bb00b51ddf9f`, version 1, required, the same text as the staging copy. Emailed to Jasper alone at 5:30 pm and it reached his inbox with the full text and the link. The other 10 active staff each have a `policy_emails` row with `sent_to` starting `held:`. To send the rest, on Jasper's word only: `delete from policy_emails where document_id = 'a7988ebb-4006-4320-acb4-bb00b51ddf9f' and sent_to like 'held:%'`; the next runs send them within 15 minutes. Then check there are 11 rows, none held, and no bounce in sales@.
- The migration went live as 20270307000000 and was renumbered 20270223300000 the same hour (the history row changed by hand on both databases), so it sits before the migrations still waiting on `staging` and release night's push runs in order. A straight to live migration takes a number just after the live site's last one, never after `staging`'s.
- Touches: new `netlify/functions/sweep-policy-emails.js`, new `netlify/functions/_shared/policy-emails.js`, `netlify/functions/_shared/build-email-signature.js`, `netlify/functions/_shared/agent-log.js`, `netlify.toml` (its schedule), migration 20270223300000 (table `policy_emails`).
