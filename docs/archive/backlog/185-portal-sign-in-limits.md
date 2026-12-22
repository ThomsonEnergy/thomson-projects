# 185. Portal sign-in: fairer, firmer limits

**Status:** Built 23 Dec 2026, straight to `main` (bug fix, no migration). Spec A35.

**By:** Cooper

How many passwords and codes a person may try is counted per person and place, before anything is checked (`_shared/portal-tries.js`). An emailed code works only on the device that asked for it. The temporary password in a welcome email is three words and four digits. Clients log in the way they did before.

Touches: `netlify/functions/portal-login.js`, `netlify/functions/_shared/portal-tries.js` (new), `netlify/functions/_shared/portal-session.js`, `netlify/functions/_shared/client-ip.js`, `netlify/functions/ops-digest.js`, `public/js/portal.js`.
