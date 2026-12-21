# A14. Roles, permissions and sessions

| Role | Access |
|---|---|
| Admin | Everything |
| Finance | Invoices, payments, POs, timesheet dashboard, Overheads, Incidents, HR |
| Sales | Pricing and quoting, Schedule editing, no Xero/payroll |
| Staff | Jobs, notes, photos, checklists, own timesheets, read-only Schedule, no pricing |
- Enforced with RLS; a BEFORE UPDATE trigger stops users changing their own role or admin fields.
- **Active staff only (21 Dec 2026, migration 20270122000000):** a login reaches the database only while its profile is active. `api_gate()` runs before every API request and every table carries the `"Active staff only"` rule (covers live updates and files too). Switching a person off in Settings > Users & Roles ends their access at once.
- **Sign-in record (21 Dec 2026):** every staff sign-in and wrong password is written by the server (`record-login.js`, table `staff_logins`, kept 12 months). A sign-in on a device the person has not used before sends a notification to them and to every admin; five wrong passwords in 15 minutes for one staff email tells the admins. Both show on the Logs page.
- Calls between the site's own functions carry a secret (`_shared/require-internal.js`) that is always checked: `INTERNAL_FUNCTION_SECRET` when set, otherwise worked out from the server key.
- **Dev Mode:** admin enters a password (checked server-side against `DEV_MODE_PASSWORD`, `verify-dev-mode.js`) to unlock Company Details, Xero Mapping, API Keys and bulk delete for 20 minutes.
- **Log out everywhere:** sign-out ends every session; other tabs and devices check with Supabase on load, on focus, every 5 minutes and on any refused call, then go to login.
- Password reset with branded email and scanner-proof links; admin can also set an existing user's password (Settings > Users & Roles). New people are added by the join link (spec A38).
