# 196. Ease of use: login, policies, signatures and dates

**Status:** Approved 23 Dec 2026 (Cooper). Ready to build.

**Stage:** ready to build

**Note:** 10 fixes, one PR, after items 15, 157 and 17.

Split from item 17 on 23 Dec 2026. Numbers are from `docs/UX_REVIEW.md` (its line numbers are from October); each was checked against the code that day.

**Why it is on its own:** Jasper is building two-step login (item 15, PR 1158) and the privacy work (item 157, PR 935) on these same pages. PR 1158 rewrites most of `login.html`. This builds on top of his once both are on the test site; the Build board shows it on Hold until then.

## The plan

### Logging in
1. **The button answers (147).** Log in goes grey and says "Logging in..." until the next page opens, and comes back if it fails (MOTION, button to progress). The same on Set a new password.
2. **Plain words when it fails (151).** "Wrong email or password. Check both, or tap Forgot?", "No internet. Try again when you have a signal.", "Too many tries. Wait a few minutes.", and for anything else "Could not log in. Try again, or call the office." The raw text goes to the browser log only. The Forgot and Set a new password forms the same, except that a rule about the new password itself (too short) still says so.
3. **Back to where you were (152).** Someone sent to log in goes back to the page they were opening, not Home. Only a page on this site is accepted, with the check PR 1158 adds to `policy-update.html`, moved to one shared function. It carries through the two-step code and the set-up page. Tapping Log out still ends at a plain login.

### Policies and signing
4. **Read it once (150).** The page lists each document by title with one main button, Read & sign. The panel shows the whole text once, no box inside a box, and scrolls as one page.
5. **Remind me later goes under the list (154),** and the logo does the same thing, so nobody goes round in a circle. When a policy cannot be put off, neither shows (the rule itself is built, 26 Dec 2026, item 157 part F: a required policy hides the button; this point still moves it and fixes the logo).
6. **It says so (155).** "Signing..." on the button, then "Signed: <title>" on the list.
7. **Signatures are not stretched (162).** One signature pad for policies, onboarding, letters and incidents, as wide as the box it is in, that keeps drawing if the finger slides off the edge. Turning the phone keeps what was drawn. Signatures already saved are not touched.

### Office and dates
8. **Clients on a phone (132):** the buttons drop under the search box instead of off the edge.
9. **Equipment reminders (141):** Skip greys out, then the row reads "Skipped, Undo" until the page is left.
10. **New email, Cancel (148, second half):** with something typed, Cancel asks "Keep as a draft?" where drafts exist, otherwise "Throw this away?". With nothing typed it just closes.
11. **Dates read the same (165):** "19 Oct 2026" everywhere, in Sydney time, from two shared functions in `js/supabase-client.js` (a date, and a date with a time). Changed on the 25 or so places that print 19/10/2026 outside the money screens. The money screens (invoices, STCs, the invoice rows on a job) are left for Jasper to swap to the same functions with item 195, and the ServiceM8 import page is left alone. The two licence dates in Needs attention on Home go with item 225, which rewrites that list.

No migration.

**Done means**
1. Log out, open a link to a job, log in: the job opens, not Home, and the button said "Logging in...".
2. Type a wrong password: it says "Wrong email or password", not a computer message.
3. With a policy waiting: the page lists it by title, Read & sign opens it once in full, and after signing the list says "Signed" with its name.
4. On a phone, sign a policy: the signature on the saved copy looks like the one drawn.
5. On Equipment, Skip a reminder, then Undo: it is back in the list after a reload.
6. On a phone, Clients shows both buttons, and a site photo or document date reads like "19 Oct 2026".

Touches: `public/project.html`, `public/js/supabase-client.js`, `public/css/style.css`, `public/login.html`, `public/two-factor.html`, `public/policy-update.html`, `public/onboarding.html`, `public/clients.html`, `public/assets.html`, `public/js/assets.js`, `public/js/document-signing.js`, `public/js/hr-templates.js`, `public/js/email-compose.js`, `public/js/lead-client.js`, `public/js/inbox-connect.js`, `public/js/inbox-cleanup.js`, `public/team.html`, `public/fleet.html`, `public/documents.html`, `public/dashboard.html`, `public/supplier-detail.html`, `public/bugs.html`, new `public/js/signature-pad.js`

Overlaps: item 15 part 3 (Jasper, PR 1158: `login.html`, `policy-update.html`, new `two-factor.html`) and item 157 (Jasper, PR 935: `clients.html`, `assets.html`, `js/assets.js`, `js/email-compose.js`): both first. Item 17 changes `incident.html`, which draws the shared signature pad: build 17 first.

Kind: feature into `staging`; migration no; money, stock, RLS or payroll: no. Security: the "back to where you were" address only ever opens a page on this site.

Size: medium, 1.5 to 2 hours of chat build time, one PR.

Test on staging: the staff login, then the admin login (`docs/STAGING.md`), and the six checks above. No outside keys needed.

Simpler: nobody has to find the job again after logging in, guess what an error means, read a policy twice or work out which date format they are looking at. No new switch or manual step.

Best model: Opus 5.5, effort high, because every cause is known but it sits on the login page, on top of the new two-step code.
