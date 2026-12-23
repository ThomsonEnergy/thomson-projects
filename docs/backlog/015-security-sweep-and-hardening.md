# 15. Security sweep and hardening

**Status:** Parts 1 and 2 live (PRs 922, 934). Part 3 approved 21 Dec 2026 (Jasper). Building in `claude/tender-shannon-v32azg`.

**Stage:** building

**By:** Jasper

**21 Dec 2026:** the 27 point check was run again. The findings and the fix detail are held out of the repo until it is private. The client portal sign-in was tightened on 23 Dec 2026 (items 184 and 185); Cooper has a short list of what is left.

**Part 1 (live 21 Dec 2026, PR 922):** security headers on every page (`public/_headers`), webhook secrets compared in constant time and stale Airwallex webhooks refused, escapes on the client pages, email attachments limited by role, sign-ups off in `supabase/config.toml`, `npm audit fix`.

**Part 2 (live 21 Dec 2026, PR 934, migration 20270131000000; backup in the `backups` schema as `r20261221_policies`, `_buckets`, `_portal_accounts`, `_settings`):** active staff only (`api_gate()` and the `"Active staff only"` policy on every table and on file storage), row security on the backup tables, signed HR documents private to the person, Admin and Finance, size and type limits on every bucket, `staff_logins` with new-device and repeated-wrong-password alerts (`record-login.js`, shown on Logs), 5 an hour per address and 60 an hour in all on the public lead and call-request forms (Admin is told when the overall limit trips), portal temporary passwords run out after 7 days, the internal function secret always checked, the spreadsheet reader moved to its maker's patched release (`vendor/xlsx-0.20.3.tgz`, npm only has the old one; same results on test price lists and TAFE timetables in both). Proved on a local copy only: 47 database checks, 41 API attempts and 143 functions tried as an outsider, all refused after the change; 4 roles x 30 pages still load. A second reviewer read the diff: no legitimate caller refused. **Applying it:** at a quiet time, migration before the deploy, the policy loop in small batches with a lock timeout, then check `select rolconfig from pg_roles where rolname = 'authenticator'` and one API call as a switched-off login (expect 403).

**Part 3 (next, own PR, owner's yes 21 Dec 2026):** two-step login for Admin and Finance with an authenticator app (Supabase TOTP). Field staff and Sales keep the simple login. Built after part 2 is live, because it extends part 2's gate.
- **Set up:** the first sign-in after the release sends an Admin or Finance login to `two-factor.html` (its own page): scan the QR code, type the 6 digit code, done. Nothing to remember to switch on.
- **Sign in:** password, then the code (a step on `login.html`). A device is not remembered: the code is asked at each sign-in (sessions already last until Log out everywhere).
- **Enforced on the server, not only the page:** once a person has a code set up, a session without the code step is refused by the database (`is_active_staff()` reads the session's level, so tables, files and live updates all follow) and by the functions (`_shared/require-*.js` read the same level). A stolen password alone gets nothing.
- **Lost phone:** Settings > Users & Roles > the person > **Reset two-step login** (Admin only, `reset-two-factor.js`); they set up again at the next sign-in. The person and every admin get a notification when a code is set up or reset. If the only admin loses their phone: Supabase > Authentication > Users > the user > remove the factor (written into `docs/OWNER_TODOS.md` at release).
- **Sign-ins the page did not report:** the sign-in record in part 2 is sent by the login page, so a sign-in made straight against Supabase is not on Logs. Part 3 adds a 10 minute sweep of Supabase's own session records: any session with no matching record is logged and the person and Admin are told.
- **Done means:** (1) admin@ signs in, is sent to set up, scans, lands on Home; (2) signs out and in: asked for the code, a wrong code is refused; (3) staff@ signs in with no code step; (4) an admin session with the password only cannot read a job through the API; (5) Reset two-step login on finance@ sends them to set up again and notifies the admins.
- **Kind:** feature, into `staging`; one migration (RLS: yes, backup first); the owner tests on staging with admin@ and finance@ before release, since a mistake here locks out the two roles that run the business.

**Touches:** `supabase/migrations/20270131000000_security_sweep.sql`, `public/login.html`, `public/logs.html`, `netlify/functions/record-login.js`, `netlify/functions/portal-login.js`, `netlify/functions/_shared/require-internal.js`, `_shared/client-ip.js`, `_shared/portal-session.js`, `_shared/portal-invite.js`, `public/_headers`; part 3: `public/login.html`, a new two-factor page, `_shared/require-*.js`, one migration.

**Done means (part 2):** (1) a person switched off in Settings > Users & Roles gets "not an active staff account" on their next click, on any page; (2) sign in on a new browser: you and every admin get "Signed in on a new device", and Logs shows it; (3) five wrong passwords for one staff email: admins get a notification and Logs shows a red line; (4) the sixth enquiry in an hour from one address on the website form is told to call instead; (5) a portal temporary password older than 7 days is refused with the code login offered.

**Summary:** Security sweep and hardening

**High lead time:** N · **Depends on:** Build sequence finished

**Was headed:** Security sweep and hardening (planned 19 Oct 2026, last step)

**23 Oct 2026:** the sweep of the app itself was run (read only) after the week of updates: `docs/BUG_REVIEW_2026-10-23.md`, 195 confirmed findings. Fixed in three consolidated deliveries (owner's yes 24 Oct, straight to `main`): delivery 1 (database lockdown, migration 20261124131544, PR 213, live 24 Oct), deliveries 2 and 3 (functions, money, payroll, leave balances, pages, migration 20261124150000, PR 214). Status per row in `docs/DECISIONS.md`. The account-side items below (2FA, idle lock, re-enter password, leaked password protection, backup restore test) are still to do.

**Small leftovers from the sweep (not built, owner's yes needed):** `chat_messages.ai_attempts` so a chat message the AI failed on twice is not retried forever (F35); a partial unique index on `knowledge_read_jobs` so one entry cannot get two running reads (M21); `get_invoice_balances(uuid[])` so the Invoices page fetches every balance in one call instead of one per invoice; the Timesheets day editor still builds its day window from the device time zone (F51, wrong only on a phone set outside Sydney). When someone says yes to them they need one migration each, and changes to the Invoices page and the Timesheets page.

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
