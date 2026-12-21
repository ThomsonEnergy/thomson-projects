# 15. Security sweep and hardening

**Status:** Building in `claude/tender-shannon-v32azg` (owner's yes 21 Dec 2026): sweep run again, fixes in three PRs.

**Stage:** building

**By:** Jasper

**21 Dec 2026:** the 27 point check was run again. The findings and the fix detail are held out of the repo until it is private.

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
