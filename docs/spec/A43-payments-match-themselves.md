# A43. Payments match themselves (backlog item 1, built 16 Dec 2026)

Every deposit that lands in the Airwallex account is read, matched to the invoices it pays, recorded as a payment and posted to Xero so the bank line is one tap. All customer money (bank transfers and card payments) lands in the one Airwallex account (owner, 16 Dec 2026).

## What a person sees

- **Invoices page, Admin and Finance: the Payments to check column** (left of the list, `js/payments-to-check.js`). One box per deposit waiting: amount, who paid, the reference, what TEops thinks it pays and why, with the split ready. Press **OK**, or change an amount, take an invoice off, add one from the list first. **Leave to Xero** is for money that is not a customer payment (Formbay, a supplier refund, the ATO) or was already reconciled by hand. **Check now** reads Airwallex straight away.
- **Short or over.** A split that leaves money owing shows "leaves $20.00 owing"; the invoice becomes **Part paid, $20.00 owing** everywhere (the list, the panel, the client's invoice page with "Paid so far" and "Still to pay", their statement and portal), Pay online asks for the $20.00 and a reminder chases the $20.00. Money over is kept as **Credit held** for that client (it asks first) and is used on a later invoice from the same column.
- **Xero did not take these**: Xero's own words, with **Post again** and **Already in Xero**.
- **Done in the last 14 days** (folded): each match with **Undo** (the payments come off the invoices and out of Xero; Xero refuses once the bank line is reconciled, and says so), each left one with **Bring back**.
- A top up from our own bank account (a direct debit deposit) is left alone by itself.

## How a deposit is matched (`_shared/match-deposit.js`, `suggestMatch`)

Sure, in this order: the reference names invoice numbers (SI3042, "si 3042", "INV-3042") and the amount is exactly what they owe; or the payer's name is one client (every word of the shorter name in the longer, two words or one long one) and exactly one set of their unpaid invoices adds up to the amount. Everything else is a suggestion for a person: named but short or over, a client whose invoices do not add up (oldest first), or one invoice anywhere for exactly the amount.

A card payment is recorded when the customer pays (`airwallex-webhook.js`, with the pay online link as its `card_ref`; the interest invoice of item 68 shares it). A day's card settlement (the batch Airwallex pays out after its fee) is tied to the card payments whose totals equal the payments in it (`_shared/read-deposits.js`, `deposit_link_card`). A settlement holding a refund or a dispute waits for a person.

**Suggests only until `api_keys` `airwallex_deposits` = `on`.** Until then every deposit waits in Payments to check with its match worked out and a person presses OK (a new integration proves itself on production first). Once on, sure matches apply themselves and only the unsure ones wait.

## The money (migration 20270120000000)

- `bank_deposits` (one row per deposit, unique on the Airwallex id so nothing is counted twice; `raw` keeps what Airwallex sent) and `invoice_payments` (one row per amount paid onto an invoice). Read only from the browser: deposits Admin and Finance, payments pricing roles.
- `invoice_payment_record` is the one place a payment is written: it locks the invoice, refuses more than the invoice has left and sets `paid_at` when nothing is left. `deposit_allocate` (a deposit pays several invoices, all or nothing, a leftover only with a client named for the credit), `deposit_link_card`, `deposit_set_not_customer`, `deposit_undo`. All server only.
- `get_invoice_balance_due` is unchanged (what the invoice comes to). What is still owed is `invoice_amount_owing` (nothing once paid), also the columns `amount_paid` and `amount_owing` on invoices. Late interest accrues on what is still owed.
- `_shared/invoice-paid.js` is what follows a payment for every way money arrives (the history line, the PDF, the job moving on): both webhooks and the matcher use it. An invoice marked paid in Xero by hand records its payment as already in Xero (`xero-webhook.js`).

## Xero (`_shared/push-payment-to-xero.js`)

1. Each invoice payment is a Xero Payment into the account **Airwallex Clearing** (found by name or added by TEops the first time, code `AWXCLEAR`, kept in Settings > Xero Mapping).
2. One Receive money entry on the bank account named Airwallex for exactly what landed: the customers' money from Airwallex Clearing, less the fee to **404 Merchant Fees** (Settings > Xero Mapping, "Payments: merchant fees"; tax type GST Free until the owner changes it from Airwallex's fee invoice).

So the bank feed line matches one entry and Airwallex Clearing sits at zero unless a client has paid over. If Xero will not take the fee as a minus line, the entry is posted for the net amount and the fee goes by manual journal (404 from Airwallex Clearing): still one tap. An invoice not yet in Xero is pushed first. Every Xero write carries an idempotency key, so a retry cannot post twice. Xero's API cannot press the final OK on the bank line: a person does.

## The worker

`read-deposits-background.js`, every 15 minutes, worker `read-deposits` (ops manager). Reads `GET /api/v1/deposits` and `GET /api/v1/financial_transactions` with the key already in `api_keys` (read only, nothing can move money), stores new deposits, works out each waiting deposit's match again (the invoice may have been raised since), applies sure ones when on, then posts anything not yet in Xero.

## Not proven until it is live

The staging site has no Airwallex or Xero key, and this build was tested against a scratch database with pretend Airwallex and Xero (37 checks). Two things can only be seen on production: the exact field names Airwallex sends (`bank_deposits.raw` keeps them; the reader is `_shared/airwallex-deposits.js`), and that Xero takes the entries as written. That is why it starts in suggest-only.

## Left for later

Formbay deposits (item 107) are left to Xero. Supplier payments going out are not matched. No badge in the top bar for deposits waiting.
