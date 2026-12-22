# 183. A website enquiry only ever matches the right client

**Status:** Built 23 Dec 2026, straight to `main` (bug fix, no migration). Spec A03.

**By:** Cooper

**The problem:** Create job and Start quote on a website enquiry look for a client with the same email or phone (item 170). The lookup reads a `*` as "anything", and anyone can type one on the website form, so an enquiry with `*` as its phone was linked to the oldest client on file, and a quote started from it could show that client's address. Checked on production 23 Dec 2026: none of the 15 enquiries has one, so it has never happened.

**The fix:** the client that comes back is used only when its email or phone really is the enquiry's.

Done means:
- An enquiry with `*` as the phone or in the email matches nobody, and Create job makes a new client.
- An enquiry with an existing client's email in capitals, or their phone, still finds that client.

Touches: `public/js/lead-client.js`, `public/leads.html` and `public/new-project.html` (version number only).

Overlaps: none.

Kind: bug fix into `main`; no migration; no money, stock, RLS or payroll.

Size: small, under an hour, one PR.

Best model: Opus 5.5, effort high, because the cause is known.
