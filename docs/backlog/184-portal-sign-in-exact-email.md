# 184. Portal sign-in takes only an exact email

**Status:** Planned 23 Dec 2026, waiting on yes.

**Stage:** waiting on you

**The problem:** `portalScope()` in `_shared/portal-session.js` looks a client up by email in a way that reads `*` as "anything" (the same cause as item 183). On the test site the sign-in page treats `*@*.*` as a client's email. The code still goes to that made-up address, so nobody can simply read it, but a guessed code would open every client's portal instead of one, each spelling gets its own fresh limit of tries, and a different answer comes back when a pattern fits a real client. Checked on production 23 Dec 2026: no sign-in, session or account has ever used one.

**The fix:**
1. `portalScope()` keeps only the rows whose email is exactly the one typed (lower case, trimmed), for clients, client contacts and job contacts. This is the real lock: every portal read goes through it.
2. `portal-login.js` turns away an address with a `*` in it before anything is looked up or stored.
3. The answer is the same whether or not the email is known, also when the code could not be sent.

Later, once PR 1083 is live (it changes `email-actions.js`): the same exact check where an email's sender picks a client (`gmail-sync.js`) or a sender rule (`email-actions.js`), where `_`, common in real addresses, also reads as "any letter".

Done means:
- On the portal sign-in, `*@*.*` gets "Please type your email address." and leaves no row in `portal_logins`.
- A real client email still gets its code or its password sign-in, in capitals too, and sees only its own jobs.
- An unknown email and a known one get the same words back.

Touches: `netlify/functions/_shared/portal-session.js`, `netlify/functions/portal-login.js`.

Overlaps: none.

Kind: bug fix into `main`; no migration; no money, stock, RLS or payroll.

Size: small, about an hour, one PR.

Test on staging: the portal sign-in page with a made-up address and with a test client's email.

Simpler: nothing new to do or remember, and no switch.

Best model: Opus 5.5, effort high, because the cause is known and it is the sign-in for clients.
