# A14. Roles, permissions and sessions

| Role | Access |
|---|---|
| Admin | Everything |
| Finance | Invoices, payments, POs, timesheet dashboard, Overheads, Incidents, HR |
| Sales | Pricing and quoting, Schedule editing, no Xero/payroll |
| Staff | Jobs, notes, photos, checklists, own timesheets, read-only Schedule, no pricing |
- Enforced with RLS; a BEFORE UPDATE trigger stops users changing their own role or admin fields.
- **Dev Mode:** admin enters a password (checked server-side against `DEV_MODE_PASSWORD`, `verify-dev-mode.js`) to unlock Company Details, Xero Mapping, API Keys and bulk delete for 20 minutes.
- **Log out everywhere:** sign-out ends every session; other tabs and devices check with Supabase on load, on focus, every 5 minutes and on any refused call, then go to login.
- Password reset with branded email and scanner-proof links; admin can also set an existing user's password (Settings > Users & Roles). New people are added by the join link (spec A38).
