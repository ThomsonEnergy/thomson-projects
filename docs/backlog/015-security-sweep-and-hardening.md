# 15. Security sweep and hardening

**Status:** Parts 1 and 2 live (PRs 922, 934). Part 3 built in draft PR 1158 (`claude/tender-shannon-v32azg`), waiting on the owner's yes to the SQL.

**Stage:** building

**By:** Jasper

**21 Dec 2026:** the 27 point check was run again. The findings and the fix detail are held out of the repo until it is private. The client portal sign-in was tightened on 23 Dec 2026 (items 184 and 185); Cooper has a short list of what is left.

**Part 1 (live 21 Dec 2026, PR 922):** security headers on every page (`public/_headers`), webhook secrets compared in constant time and stale Airwallex webhooks refused, escapes on the client pages, email attachments limited by role, sign-ups off in `supabase/config.toml`, `npm audit fix`.

**Part 2 (live 21 Dec 2026, PR 934, migration 20270131000000; backup in the `backups` schema as `r20261221_policies`, `_buckets`, `_portal_accounts`, `_settings`):** active staff only (`api_gate()` and the `"Active staff only"` policy on every table and on file storage), row security on the backup tables, signed HR documents private to the person, Admin and Finance, size and type limits on every bucket, `staff_logins` with new-device and repeated-wrong-password alerts (`record-login.js`, shown on Logs), 5 an hour per address and 60 an hour in all on the public lead and call-request forms (Admin is told when the overall limit trips), portal temporary passwords run out after 7 days, the internal function secret always checked, the spreadsheet reader moved to its maker's patched release (`vendor/xlsx-0.20.3.tgz`, npm only has the old one; same results on test price lists and TAFE timetables in both). Proved on a local copy only: 47 database checks, 41 API attempts and 143 functions tried as an outsider, all refused after the change; 4 roles x 30 pages still load. A second reviewer read the diff: no legitimate caller refused. **Applying it:** at a quiet time, migration before the deploy, the policy loop in small batches with a lock timeout, then check `select rolconfig from pg_roles where rolname = 'authenticator'` and one API call as a switched-off login (expect 403).

**Part 3 (built 23 Dec 2026, draft PR 1158, migration 20270215000000; owner's yes 21 Dec 2026):** two-step login for Admin and Finance with an authenticator app (Supabase TOTP). Field staff and Sales keep the simple login.
- **Set up:** the shared session check (`twoStepPage()` in `supabase-client.js`) sends an Admin or Finance login with no code to `two-factor.html`: scan the QR (or tap "Open it in the authenticator app" on the phone, or type the key), type the 6 digit code, back to the page they wanted. If TOTP is switched off at Supabase the page says so and lets them carry on for that session, so a missed setting never locks anyone out.
- **Sign in:** password, then the code on `login.html` (also after a password reset link, before the new password is saved, and when a sign-in stopped at the password). No remembered device. Shared steps in `js/sign-in.js` (also used by `join.html`).
- **Enforced on the server:** `login_state()` behind `is_active_staff()` and `api_gate()` refuses a session that has a code set up but has not typed it, an Admin or Finance login with no code yet once anyone on the project has one (`two_step_in_use()`, so it switches itself on with the first set up and a missed dashboard switch never locks anyone out), and a token whose session has ended (Log out, Log out everywhere, Reset). Plain words, reason in the hint. `checkCaller` applies the same rules to every function helper; only `record-login` takes a not-yet-set-up sign-in, so it is on record.
- **Lost phone:** Settings > Users & Roles > **Reset two-step login** (shown for people with a code, Admin only, not on your own login: `reset-two-factor.js`, `reset_two_step()`): removes the code and signs them out everywhere in one go; they set up again at the next log in. The person and every admin are told; Logs gets a red line.
- **Sign-ins the page did not report:** `staff_logins.session_id` ties each record to its Supabase session. `sweep-sign-ins.js` (every 10 minutes) reports any staff session with no record (signed in straight against Supabase) and any session stuck at the password for 15 minutes for someone with a code (the password is known), and tells the person and every admin once when a code is set up.
- **Proved locally** (nothing sent to staging or live): 35 database checks, 34 function checks, 46 browser checks of the pages against a stand-in for Supabase sign-in. A fresh reviewer's findings were fixed: the set-up page's return address can no longer point off the site (also on the policy update page), a reload at the code step is recorded (no false alarm), two codes set up in two tabs both work and a young unfinished set up is left alone, an ended sign-in at the code step goes back to the password, and set up is held by the server, not only the page.
- **Known, small:** someone who already has the password of an Admin or Finance login that has not set up yet could set up their own code first; the person and every admin are told within 10 minutes ("Two-step login set up") and Reset two-step login undoes it. A scripted sign-in with the password of someone who never needs a code, which also calls the sign-in record, shows as a new device rather than "outside TEops".
- **Done means:** (1) admin@ signs in, is sent to set up, scans, lands on Home; (2) signs out and in: asked for the code, a wrong code is refused; (3) staff@ signs in with no code step; (4) an admin session with the password only cannot read a job through the API; (5) Reset two-step login on finance@ sends them to set up again and notifies the admins.
- **Kind:** feature, into `staging`; one migration (RLS: yes, backup of policies before production); the owner tests on staging with admin@ and finance@ before release.
- **Before release:** TOTP switched on in the production dashboard first (`docs/OWNER_TODOS.md`); 4 admins and 1 finance login set up a code at their next log in.

**Touches:** `supabase/migrations/20270131000000_security_sweep.sql`, `public/login.html`, `public/logs.html`, `netlify/functions/record-login.js`, `netlify/functions/portal-login.js`, `netlify/functions/_shared/require-internal.js`, `_shared/client-ip.js`, `_shared/portal-session.js`, `_shared/portal-invite.js`, `public/_headers`; part 3: `public/js/supabase-client.js`, `public/settings.html`, `public/login.html`, `public/two-factor.html`, `public/join.html`, `public/policy-update.html`, `public/logs.html`, `public/js/sign-in.js`, `public/js/two-step-reset.js`, `netlify/functions/_shared/check-caller.js`, `_shared/sign-ins.js`, `record-login.js`, `reset-two-factor.js`, `sweep-sign-ins.js`, `list-users.js`, `netlify.toml`, `supabase/config.toml`, `scripts/smoke.js`, `supabase/migrations/20270215000000_two_step_login.sql`.

**Done means (part 2):** (1) a person switched off in Settings > Users & Roles gets "not an active staff account" on their next click, on any page; (2) sign in on a new browser: you and every admin get "Signed in on a new device", and Logs shows it; (3) five wrong passwords for one staff email: admins get a notification and Logs shows a red line; (4) the sixth enquiry in an hour from one address on the website form is told to call instead; (5) a portal temporary password older than 7 days is refused with the code login offered.

**Summary:** Security sweep and hardening

**High lead time:** N · **Depends on:** Build sequence finished

**Was headed:** Security sweep and hardening (planned 19 Oct 2026, last step)

**23 Oct 2026:** the sweep of the app itself was run (read only) after the week of updates: `docs/BUG_REVIEW_2026-10-23.md`, 195 confirmed findings. Fixed in three consolidated deliveries (owner's yes 24 Oct, straight to `main`): delivery 1 (database lockdown, migration 20261124131544, PR 213, live 24 Oct), deliveries 2 and 3 (functions, money, payroll, leave balances, pages, migration 20261124150000, PR 214). Status per row in `docs/DECISIONS.md`. The account-side items below (2FA, idle lock, re-enter password, leaked password protection, backup restore test) are still to do.

**Small leftovers from the sweep (not built, owner's yes needed):** `chat_messages.ai_attempts` so a chat message the AI failed on twice is not retried forever (F35); a partial unique index on `knowledge_read_jobs` so one entry cannot get two running reads (M21); `get_invoice_balances(uuid[])` so the Invoices page fetches every balance in one call instead of one per invoice; the Timesheets day editor still builds its day window from the device time zone (F51, wrong only on a phone set outside Sydney). Touches: one migration each, `public/invoices.html`, `public/timesheets.html`.

**When:** at the end of the build sequence, once major additions stop (after Tier 4 in PROJECT_SPEC Part 0). One consolidated sweep, then fixes, so nothing new lands half-reviewed. Plan first, owner's yes, as usual.

**Goal:** make sure TEops cannot be broken into, and limit the damage if an admin leaves a computer logged in or a password leaks.

### Protect against a logged-in computer left open
- **Re-enter password on admin-only pages** (Settings admin tabs, API Keys, Users and Roles, pay rates, Xero, HR letters, delete actions): asks for the password again before showing them, valid for about 15 minutes, then asks again.
- **Idle lock:** after a set time with no activity (setting, e.g. 30 minutes on a laptop), the app locks and needs the password (or Face ID, see B4).
- Sensitive actions (pushing pay rates, changing roles, deleting records, changing bank details, moving money) always ask again.

### Protect against a leaked password
- **Two-factor login for Admin and Finance** (authenticator app). This reverses the earlier "2FA deliberately left out" decision for those roles only; field staff keep simple logins plus Face ID.
- Supabase **leaked password protection** on (blocks passwords known from breaches) and a minimum password strength.
- Email alert to the person on a login from a new device; "Log out everywhere" (built) linked from that email.
- Lock an account after repeated wrong passwords.

### Sweep of the app itself
- Every table: RLS on, policies checked role by role, nothing readable by `anon` that should not be. Supabase security and performance advisors run and cleared.
- Every Netlify function: checks who is calling (logged in, right role) before doing anything; public ones (quote accept, webhooks) verify signatures or tokens and are rate limited.
- Storage buckets: private where they should be, signed links expire.
- Secrets: nothing in the repo or browser code; rotate keys in `api_keys` (Xero, Google, Airwallex, Anthropic, AssemblyAI, Formbay, Twilio) and Netlify env vars.
- Security headers (Content-Security-Policy, frame blocking), dependency audit (`npm audit`), remove unused functions and pages (the ServiceM8 deletion candidates, `sales.html`).
- AI agents: confirm least privilege and that none can move money, change permissions or deploy.
- Admin action audit log reviewed (who changed roles, rates, keys).

### Accounts around the app
- 2FA on every outside account: GitHub, Netlify, Supabase, Google Workspace admin, Xero, Airwallex, Twilio, Apple, Formbay.
- GitHub: protect `main`, review who has access. Supabase and Netlify: review team members.
- Backup restore test (`docs/STAGING.md`, never run yet).

**Open questions**
- [ ] Re-enter password timeout: 15 minutes?
- [ ] Idle lock time on laptops vs phones
- [ ] Which roles need two-factor (Admin and Finance proposed)
- [ ] Outside penetration test after the sweep, or not
