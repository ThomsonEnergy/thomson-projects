# 108. One Push for payroll: timesheets, pay run, LAHA

**Status:** Re-planned 23 Nov 2026, waiting on yes.

**Stage:** waiting on you

**Was headed:** One Push for payroll: timesheets approved, the pay run opened, LAHA on the payslips (re-planned 23 Nov 2026, waiting on the owner's yes)

Xero refuses an allowance on a timesheet, so since 23 Nov 2026 the timesheet push lists each person's LAHA nights and the owner adds them to the payslip by hand. **Check first (24 Nov 2026 research, item 74b point 7a):** the refusal was most likely the LAHA item's units, not that it is an allowance. An Allowance item set to Rate per unit with Type of units exactly Hours should go on the timesheet (1 unit per night), which would make the payslip step below unnecessary for LAHA. Test it in the Xero Demo Company before building this item. Owner, 23 Nov 2026: "Timesheets only need to be approved in teops they can go to xero approved and open a payrun."

The plan: Push timesheets sends them to Xero as APPROVED, creates the draft pay run for the period on the payroll calendar (`POST PayRuns`), then sets the LAHA line (the pay item in Settings > Xero Mapping, nights as units) on each person's draft payslip (`POST Payslip/{id}`, `EarningsLines`, which is a separate list from the timesheet hours). Set, never added to: a small table records which nights went on which payslip so a second push changes nothing. A draft pay run already there is used, not made twice; a posted one is left alone and the nights are listed for the next pay run. The owner checks and posts the pay run in Xero.

To prove first on the Xero Demo Company: that writing a payslip's earnings lines keeps the lines already on it (salary lines from the pay template, and the timesheet hours) and that a second write does not double; that a pay run created after the approved timesheets pulls them in.

Touches: `netlify/functions/push-timesheets-to-xero.js`, one migration (a table of LAHA nights sent, by person, night and payslip), `public/timesheets.html` (the card's wording and result), `public/settings.html` (wording under the LAHA box), `docs/PROJECT_SPEC.md`, `docs/DECISIONS.md`. Overlaps: none on 23 Nov 2026. Kind: feature into `staging`; migration yes; payroll yes (approved timesheets, a pay run and payslip lines written to Xero). Size: medium to large. Test on staging: needs the Xero Demo Company connected to the staging site (Settings > API Keys there, the owner's step). Simpler: nobody approves timesheets in Xero, opens the pay run or adds LAHA by hand; the one step left is checking and posting the pay run.
