# 106. Greentech STC catch-up for Xero

**Status:** Planned 21 Nov 2026, waiting on yes.

**Stage:** waiting on you

**Summary:** Greentech STC catch-up for Xero: read every MMEM statement and tax invoice for account 248045 from March 2026, work out the bills, the STC payments and the GST credits by BAS quarter, give the accountant a report and Xero a bills file

**High lead time:** N · **Depends on:** Accountant (Adrian) confirms the GST treatment; owner says how the old customer invoices show the STC

**Was headed:** Greentech STC catch-up for Xero (planned 21 Nov 2026, waiting on yes)

Why: from March 2026 customers assigned their STCs to Greentech, and Greentech took the STC value off our materials account 248045 instead of paying cash. No cash moved, so those bills and STC payments never reached Xero: the GST credits on the materials were never claimed. STCs are now paid direct by Formbay (item 107), so this is a catch-up, run once for the backlog and monthly until 248045 is at nil.

Found 21 Nov 2026 (read only): the monthly "MMEM Statement" emails from May to November 2026 are in invoice@ (Greentech) and accounts@ (Haymans, left out). TEops holds only 3 Greentech bills ($28,736.07, 27 Jul to 12 Nov 2026), none in Xero, none paid. Xero has no file import for payments on bills, only for the bills themselves.

Plan:
1. A script in `scripts/greentech-recon/` (Node, whole cents, one `config.json`: account numbers, the left-out list, GST rules, cash or accrual, quarter dates). A chat pulls the statements and tax invoices from Gmail read only and runs it; nobody installs anything.
2. Reading rules as the owner's brief: account 248045 only, one row per transaction number, payments only from each PDF's "payments received" list, allocations and reversal pairs not counted, credit notes come off the bill, 051905-002 left out, 197006 flagged.
3. GST from each tax invoice PDF where we hold it, 1/11 only as a flagged fallback (a claim needs the tax invoice anyway).
4. Checked against the owner's figures before anything is used: STC payments $9,612.78, $188,340.19, $101,393.90, $6,413.55 (total $305,760.42 to 31 Oct 2026), 55 invoices $375,360.57, balance $67,931.98.
5. Out: the report for Adrian by quarter, the Xero bills file (drafts), a payments list (each STC payment against its bills), and the exceptions list. The figures stay out of git.
6. Cut-over: the catch-up owns every 248045 bill dated up to the cut-over date; TEops sends the later ones, so nothing is in Xero twice. The 3 bills TEops holds are matched by bill number.

Scope and sources, owner 21 and 22 Nov 2026:
- Thomson Energy Australia only. Anything addressed to Thomson Energy Solutions (statements, bills, Formbay Payment Advices) is left out and listed as left out, never counted.
- The owner expected about $500k of STC payments against the $305,760.42 on the statements, so the statements are a floor. Order of trust: a full payment history from Greentech if the owner can get one, then Greentech's remittance emails, then the statements as the cross check.
- Formbay's job list (the login TEops already has) gives each form's STC count: count times $38 (to about May 2026) or $37.95 is what Greentech should have applied, which finds missing payments and ties each one to a customer job.
- Old account 197006 was in use in late 2025 and closed in September 2026: checked for STC payments before it is left out.
- No GST on an STC payment (the customer assigns to Greentech, never to us), fixed in config. The tool flags any Formbay form whose assignee is Thomson Energy.
- The report for the accountant comes first (meeting Monday 23 Nov 2026); the Xero files follow his answers.

Open questions: see `docs/DECISIONS.md` 21 Nov 2026.

Touches: `scripts/greentech-recon/` (new), `package.json` (one script line), `docs/`. No page, function or migration.
