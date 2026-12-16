# 1. Payment reconciliation, receipts and tools register

**Status:** Partly built. Needs the Airwallex read-only key and accountant sign-off.

**Summary:** Payment reconciliation, receipts, tools register

**Status in full (as written 3 Dec 2026):** Partly built

**High lead time:** N · **Depends on:** Airwallex read-only key, accountant sign-off

**Goal:** TEops does the thinking on reconciliation so Jade's Xero work becomes a quick review; tools and equipment stop getting lost as material purchases.

**Decision: keep Xero.** Xero (LIVE for accounting and payroll) stays the compliance engine: ledger, payroll/STP, super, BAS, accountant access, bank feeds. TEops runs operations and pushes clean data into Xero.

**Built today:** Xero invoice, credit note, timesheet and pay rate pushes; Airwallex webhook (handles `payment_link.paid` only); supplier statement reconciliation; Formbay payment advice import; supplier invoice extraction.

### Payment reconciliation agent
- Reads incoming Airwallex deposits via API (daily or webhook). **Read-only key**, can never move money.
- Matches deposits to invoices: SI number in the reference first, then amount + client name.
- Confident match: marks invoice paid in TEops. Guess, part payment or odd amount: goes to the approval inbox (e.g. "$4,180 from J Smith, looks like SI3042, short $20. Match?").
- Matches outgoing Airwallex supplier payments to supplier bills in TEops.
- Pushes each matched payment to Xero against the invoice or bill, so the bank line shows a pre-suggested match.
- **Known limit:** Xero's API cannot press the final "OK" on bank reconcile. Jade taps OK down pre-matched lines and handles exceptions (fees, refunds, split payments, anything not in TEops).
- **Overdue notices only after reconciliation is checked:** re-pull deposits, check the unmatched queue for that client, hold and ask if doubtful. Reminders start as drafts for approval.
- **Before building:** run the plan past Jade and the accountant so it fits month-end close.

### Receipts page (non-job spending)
- Snap a photo; AI extracts supplier, date, amount, GST, category (mapped to real Xero account codes).
- Auto-matches the bank/card line, pushes to Xero coded so it is pre-matched.
- Image stored against the record (ATO: generally 5 years). Review before save, like all AI extraction.
- Image compressed via `compressImage()` on upload.

### Tools and equipment register
- **Built 20 Oct 2026** as `tools.html` (spec A12a): register with location (Warehouse or vehicle), status, serial / photo / receipt rule over $500, Tools POs and tool lines on any PO, By vehicle view for perishables. Still to come from the list below: AI flagging on bills, test and tag reminders, Xero fixed asset push.
- Fields: item, serial number, purchase date, cost, supplier, assigned to (person or vehicle), location, warranty expiry.
- **AI flagging on supplier bills:** tool-like lines (drill, test instrument) flagged "move to assets instead of materials?", accept or deny, never automatic. Extends supplier invoice extraction.
- **Compliance:** test and tag and calibration due dates, with reminders before they lapse.
- Push to Xero fixed asset register so the accountant handles depreciation / instant asset write-off.

### Owner answers, 16 Dec 2026
- All customer money (bank transfers and card payments) lands in the one Airwallex account, so reading Airwallex deposits covers every payment.
- Card payments settle net of the Airwallex fee (daily settlement batches): post the full payment against the invoice and the fee as its own line to a merchant fee account, so the settlement matches to the cent. Fee account code still to come from the owner.
- One transfer paying several invoices: split by the SI numbers in the reference; with no reference, a sure match only when the amount equals exactly one combination of that client's open invoices; anything else (short, over, part payment) goes to the approval inbox with a suggested split, oldest invoice first. Overpayment is held as credit on the client, never guessed. Check at build whether Xero takes these as one batch so the bank line matches in one tap.

- Owner, 16 Dec 2026 (later): his yes is enough, no accountant sign-off needed before the payment reconciliation build. Try the Airwallex key already in `api_keys` for reading deposits first; ask for a read-only key only if it is refused. Merchant fees go to an expense account in the chart of accounts (owner to confirm or create the code), never the Airwallex bank account.

**Open questions**
- [ ] Does our Xero plan include auto-reconcile features?
- [ ] Jade/accountant sign-off on the workflow and month-end process
- [ ] Asset capitalisation threshold (accountant)
- [ ] Should assets assigned to a vehicle link to `fleet.html` vehicle records? (probably yes)
