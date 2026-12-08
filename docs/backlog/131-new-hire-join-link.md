# 131. New hire join link

**Status:** Planned, waiting on the owner's yes (8 Dec 2026).

**Summary:** Staff page, New hire: type name, mobile or email, start date, type (casual default) and hourly rate, get one private link to text them. The link shows how to save the app, makes them set a password, then runs the existing onboarding (details, contract and policies to sign). When they finish, Jade is told and sends the Xero link.

Touches: `public/join.html` (new), `public/js/new-hire.js` (new), `public/staff.html` (one button, no new inline code), `public/js/staff-editor.js` (Ready for Xero filter), `public/onboarding.html` (reached from the link, small), `netlify/functions/join-lookup.js` (new), `netlify/functions/join-claim.js` (new), `netlify/functions/create-staff-invite.js` (new), `public/img/` (the 4 save-the-app screenshots), a migration (`staff_invites`).
Overlaps: none open. Old branches `claude/onboarding-finish-later` and `claude/staff-policies-plan` are 7 weeks old and already in the code or docs. Backlog 9 (policy set) feeds the documents the link signs.
Kind: feature (into `staging`), migration yes, money/payroll yes (it sets pay rates).

**Done means:** (1) Staff > New hire, fill 4 fields, copy a link. (2) Open it logged out on a phone: first name, start date, 4 save-the-app screenshots, set a password. (3) After the password they are logged in and land in the existing onboarding. (4) Sign the contract (casual clauses) and policies, finish. (5) Staff shows "Ready for Xero" and Jade gets a notification. (6) A used or expired link says so and creates nothing.

**Plan:** a `staff_invites` table (random token, name, phone, email, start date, employment type, rates, expiry 14 days, used_at, profile_id); RLS admin only. `join-lookup` and `join-claim` are public by design, the token is the check: lookup returns first name and start date only; claim takes email and password, creates the login and profile (role staff, start date, type, rates set from the invite), burns the token, signs them in. Rates: ordinary typed, 1.5x/2x/2.5x prefilled from it and editable. Existing `employee_contracts` generation picks the casual clauses from employment type.
