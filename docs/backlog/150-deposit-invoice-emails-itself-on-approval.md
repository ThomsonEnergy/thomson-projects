# 150. The deposit invoice emails itself when a quote is approved

**Status:** Planned 16 Dec 2026, waiting on the owner's yes to the plan and one question.

**Stage:** waiting on you

**Summary:** The moment a deposit invoice is made (client accepts online, or staff mark the quote approved), it is emailed to the client with the PDF and the pay button, instead of relying on them reading the page they land on.

Owner, 16 Dec 2026: "When a client accepts a job or we mark it approved, send the deposit invoice to their email when ever one is created rather than banking on them looking at the link after approving".

**What is there today (read from the code, 16 Dec 2026):**
- A deposit invoice is only ever made in one place: `_shared/create-job-from-quote.js` (`raiseDepositInvoice`), used by `accept-quote.js` (client accepts online) and `manually-approve-quote.js` (staff record an email, phone or in person approval).
- Online: the client is sent to `invoice.html` straight after signing and the invoice history says "Shown to the client on the quote approval page". No email goes.
- Marked approved by staff: nothing goes to the client at all until someone opens the invoice and presses Email to client.
- An invoice emailed from TEops goes to Xero by itself (`send-gmail.js`, `startPushWhenEmailed`).

**Plan:**
- **One background step, started by both paths** as soon as the deposit invoice exists: make the invoice PDF, then email it from sales@ through the one send-and-record path (`_shared/send-recorded-email.js`), so it shows in the Inbox and on the job's Emails tab.
- **The same email a person would send** from Email to client: subject "Invoice SI... - J...", the PDF attached, the "View and pay your invoice" button. Words: "Thanks for going ahead with <job name>. Your deposit invoice SI... is attached ...". The wording lives in one shared place so the button and the automatic email cannot drift.
- **To:** the same people the Email invoice window fills in (the job's Contacts ticked Quotes & invoices, `job_email_recipients`), else the client's email on the job.
- **From:** sales@, signed by the person who marked it approved; for an online acceptance, the quote's owner, else the company signature.
- **Recorded like any emailed invoice:** "Emailed" in the invoice history with who it went to, and the invoice goes to Xero by itself (the existing rule for an emailed invoice).
- **Once only:** a retry of a half-finished approval never sends a second email (it checks the invoice history first).
- **Never stops the approval:** if the email cannot go (no email address on the job, sales@ not connected), the job is still made, the invoice history says why, and the quote's owner gets a notification "Deposit invoice SI... was not emailed: no email address on J...".
- Online, the client still lands on the invoice page as now.

**Done means:**
1. Accept a quote with a deposit on the client page: within a minute the client's inbox has the deposit invoice with the PDF and the pay button.
2. Mark a quote approved (phone call) on the job page: the same email goes, signed by the person who approved it.
3. The job's Emails tab shows the email; the invoice history shows "Emailed" with the address.
4. A quote with no deposit: no email.
5. A job with no client email: the job is made, no email, the invoice history says why and the quote's owner is notified.
6. Approve the same quote twice (a retry): one email only.

**Question for the owner:** an emailed invoice goes to Xero by itself. With this, every deposit invoice lands in Xero the moment the quote is approved. Yes (recommended, it is the rule already), or email it and leave Xero to a person?

Touches: `_shared/create-job-from-quote.js`, `accept-quote.js`, `manually-approve-quote.js`, new `_shared/deposit-invoice-email.js`, new `send-deposit-invoice-background.js`, `public/js/invoice-actions.js` (shared wording only), `netlify.toml` if the background function needs listing. No migration.
