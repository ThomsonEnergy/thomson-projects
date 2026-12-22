# A14. Roles, permissions and sessions

| Role | Access |
|---|---|
| Admin | Everything |
| Finance | Invoices, payments, POs, timesheet dashboard, Overheads, Incidents, HR |
| Sales | Pricing and quoting, Schedule editing, no Xero/payroll |
| Staff | Jobs, notes, photos, checklists, own timesheets, read-only Schedule, no pricing |
- Enforced with RLS; a BEFORE UPDATE trigger stops users changing their own role or admin fields.
- **Active staff only (21 Dec 2026, migration 20270131000000):** a login reaches the database only while its profile is active. `api_gate()` runs before every API request and every table carries the `"Active staff only"` rule (covers live updates and files too). Switching a person off in Settings > Users & Roles ends their access at once.
- **Sign-in record (21 Dec 2026):** every staff sign-in and wrong password is written by the server (`record-login.js`, table `staff_logins`, kept 12 months). A sign-in on a device the person has not used before sends a notification to them and to every admin; five wrong passwords in 15 minutes for one staff email tells the admins. Both show on the Logs page.
- **Two-step login for Admin and Finance (built 23 Dec 2026, PR 1158, migration 20270215000000; live after the release):** after the password, a 6 digit code from an authenticator app. First log in sends them to `two-factor.html` to set it up. The database (`login_state()`) and every function refuse a session with a code set up that has not typed it, an Admin or Finance login with no code once anyone has one (it switches itself on with the first set up), and any token whose session has ended. Lost phone: Settings > Users & Roles > Reset two-step login (another admin; signs them out everywhere). A 10 minute sweep (`sweep-sign-ins.js`) reports sign-ins that did not come through the log in page, a password used without the code, and every code set up. Detail: backlog 15, part 3.
- Calls between the site's own functions carry a secret (`_shared/require-internal.js`) that is always checked: `INTERNAL_FUNCTION_SECRET` when set, otherwise worked out from the server key.
- **Dev Mode:** admin enters a password (checked server-side against `DEV_MODE_PASSWORD`, `verify-dev-mode.js`) to unlock Company Details, Xero Mapping, API Keys and bulk delete for 20 minutes.
- **Log out everywhere:** sign-out ends every session; other tabs and devices check with Supabase on load, on focus, every 5 minutes and on any refused call, then go to login.
- Password reset with branded email and scanner-proof links; admin can also set an existing user's password (Settings > Users & Roles). New people are added by the join link (spec A38).
