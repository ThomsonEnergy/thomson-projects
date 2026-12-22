# 184. Portal sign-in: exact email only

**Status:** Built 23 Dec 2026, straight to `main` (bug fix, no migration). Spec A35.

**By:** Cooper

The client portal sign-in, and every read behind it, uses only the records whose email is exactly the one typed. Nothing changes for a client logging in. Checked on production before and after: no sign-in was ever affected.

Touches: `netlify/functions/_shared/portal-session.js`, `netlify/functions/portal-login.js`.
