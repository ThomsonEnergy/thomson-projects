# PART C: Payments

- **C1. Bank transfer:** bank details on invoices, reference = invoice number.
- **C2. Airwallex payment links (built):** made on demand from "Pay online" (`get-or-create-payment-link.js`); the webhook checks the HMAC, marks the invoice paid and advances the job (A6). One balance function (`get_invoice_balance_due()`). Cost ~1.65% + $0.30 per domestic payment.
- **Money in (spec A43, built 16 Dec 2026):** every Airwallex deposit is read, matched to its invoices, recorded (`invoice_payments`, part payments included) and posted to Xero through Airwallex Clearing with the card fee to 404. A card payment is recorded by the webhook when the customer pays.
- **Supplier payments (record only, migration 20261108000000):** `run-supplier-payments.js` lists approved, unpaid bills whose pay-on date is today (Sydney) or earlier, grouped by supplier, and records them paid with a date and reference (`supplier_payments` batch rows, Admin/Finance). **No Airwallex payout is built**: pay in Airwallex or by bank transfer, then Record as paid. See A11c.
- **C4. Account coding:** `xero_account_mapping` (Labour / Materials / STC, by company or individual client) gives account code and tax type per line, applied by `build-xero-invoice-payload.js`.
