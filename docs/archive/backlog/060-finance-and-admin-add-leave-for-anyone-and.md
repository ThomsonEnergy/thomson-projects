# 60. Finance and Admin add leave for anyone and delete any leave (owner's yes 8 Nov 2026, LIVE the same day straight to `main` under the weekend rule, migration 20261130020000; spec A1 Leave card)

Timesheets > Leave card: "Add leave for someone" (person, dates, kind, notes, "Mark approved now" on by default) and a Delete button on every row with a confirm; leave already sent to Xero warns to delete it in Xero Payroll too (the app does not delete in Xero). Two RLS policies on `leave_requests`: insert for Admin and Finance (pending, or approved by themselves; Xero columns empty) and delete for Admin and Finance.

Touches: `timesheets.html`, migration 20261130020000.
