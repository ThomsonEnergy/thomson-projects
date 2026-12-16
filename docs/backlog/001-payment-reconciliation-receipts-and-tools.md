# 1. Payment reconciliation, receipts and tools register

**Status:** Payments built 16 Dec 2026 (spec A43), waiting on yes to the SQL (20270120000000). Receipts and tools list not planned.

**Stage:** waiting on you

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

### Plan: payments match themselves (16 Dec 2026, built: see spec A43 for what it does now)

Changed while building: `get_invoice_balance_due` stays as it is and what is still owed is its own function (`invoice_amount_owing`), because a dozen places read the balance as what the invoice comes to. TEops finds the Airwallex bank account in Xero and adds the clearing account itself, so the owner has no Xero step. It suggests only until `api_keys` `airwallex_deposits` = `on`. No top bar badge.

How it is today: a card payment marks the invoice paid in TEops (`airwallex-webhook.js`) but posts nothing to Xero. A bank transfer is only marked paid in TEops after the owner reconciles it in Xero (`xero-webhook.js`). An invoice is paid or not paid: TEops keeps no record of a part payment.

1. **Read every deposit.** A worker every 15 minutes (and the Airwallex webhook where one exists) reads new money in from Airwallex with the key already in `api_keys`: amount, payer name, reference, fee and settlement batch. Each deposit is stored once (`bank_deposits`, unique on the Airwallex id) so nothing is ever counted twice. Read only: no call that can move money.
2. **Match it** in one database function, all or nothing: SI numbers in the reference; else an exact fit to one combination of that client's open invoices; card payments are already tied to their invoice by the payment link. A sure match writes `invoice_payments` rows, marks the invoice paid when its balance reaches zero, advances the job and remakes the PDF, as the webhooks do now.
3. **Not sure: Payments to check**, a strip at the top of `invoices.html` (finance roles), one line per deposit with the suggested split, oldest invoice first: OK, change the split, or Not a customer payment (left alone for Xero). Overpayment is held as client credit. Formbay deposits are left for item 107.
4. **Part payments become real.** `get_invoice_balance_due()` takes off what has been paid, so the invoice, the Pay online button and interest all work from what is still owed.
5. **Post to Xero** so the bank line is one tap. Each invoice gets its payment into a new "Airwallex Clearing" account, and one Receive money entry lands on the Airwallex bank account for exactly the deposit amount: the clearing total, less the fee to 404 Merchant Fees. An invoice not yet in Xero is pushed first. A failed post shows on the line with Post again. The clearing account should always sit at zero, which is the daily self-check. To prove first on the Xero demo company: that Xero takes a negative fee line on a Receive money entry (if not: the fee posts as its own Spend money and the owner ticks two items).
6. **`xero-webhook.js` stays** as the back stop for anything reconciled by hand in Xero; it records the payment instead of only the paid date.

**Done means**
- A test transfer with "SI1234" in the reference marks SI1234 paid within 15 minutes with no one touching it, and Xero shows the bank line with a green match.
- One transfer for the exact total of two open invoices marks both paid and shows as one green match.
- A transfer $20 short lands in Payments to check with the split suggested; OK leaves $20 owing on the invoice and Pay online asks for $20.
- A card payment's settlement matches in Xero to the cent, the fee sitting in 404.
- The same deposit read twice makes one payment, not two.
- Airwallex Clearing reads $0.00 after each of the above.

Touches: `supabase-client.js` (nav badge), `style.css`, `invoices.html`, new `js/payments-to-check.js`, `invoice.html`, `airwallex-webhook.js`, `xero-webhook.js`, `_shared/airwallex-client.js`, new `read-deposits-background.js`, new `payments-to-check.js` (function), new `_shared/match-deposit.js`, new `_shared/push-payment-to-xero.js`, `netlify.toml`, one migration (`bank_deposits`, `invoice_payments`, `match_deposit()`, `get_invoice_balance_due()`, mapping rows for 404 and the clearing account).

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
