# 131. New hire join link

**Status:** Built 8 Dec 2026, live on `main` 8 Dec 2026 at the owner's say so, without a staging test first (spec A38).

**Summary:** Staff page, New hire: type name, mobile or email, start date, type (casual default) and hourly rate, get one private link to text them. The link makes them set a password, then (logged in, so the icon saves the app and not the link) shows how to save the app, then runs the existing onboarding (details, contract and policies to sign). When they finish, finance is notified: this employee needs onboarding in Xero and linking in TEops.

Touches: `public/join.html` (new), `public/js/new-hire.js` (new), `public/staff.html` (one button, no new inline code), `public/js/staff-editor.js` (Ready for Xero filter), `public/onboarding.html` (reached from the link, small), `netlify/functions/join-lookup.js` (new), `netlify/functions/join-claim.js` (new), `netlify/functions/create-staff-invite.js` (new), `public/img/` (the 4 save-the-app screenshots), a migration (`staff_invites`).
Overlaps: none open. Old branches `claude/onboarding-finish-later` and `claude/staff-policies-plan` are 7 weeks old and already in the code or docs. Backlog 9 (policy set) feeds the documents the link signs.
Kind: feature (into `staging`), migration yes, money/payroll yes (it sets pay rates).

**Done means:** (1) Staff > New hire, fill 4 fields, copy a link. (2) Open it logged out on a phone: first name, start date, set a password. (3) After the password they are logged in, see the 4 save-the-app screenshots, then the existing onboarding. (4) Sign the contract (casual clauses) and policies, finish. (5) Staff shows "Ready for Xero" and finance gets the notification. The new hire's finish screen says "accounts", never a name. (6) A used or expired link says so and creates nothing.

**Plan:** a `staff_invites` table (random token, name, phone, email, start date, employment type, rates, expiry 24 hours, dead the moment the password is set, used_at, profile_id); RLS admin only. `join-lookup` and `join-claim` are public by design, the token is the check: lookup returns first name and start date only; claim takes email and password, creates the login and profile (role staff, start date, type, rates set from the invite), burns the token, signs them in. Rates: ordinary typed, 1.5x/2x/2.5x prefilled from it and editable. Existing `employee_contracts` generation picks the casual clauses from employment type.

**Owner's changes, 8 Dec 2026:** link lives 24 hours and dies when used (New link on the staff row makes a fresh one); save-the-app step comes after the password; wording says "accounts"; notify the finance role. Same build: review the add user and edit user forms on phone and laptop (before and after screenshots, whole-screen rule) and fix what is below standard.
