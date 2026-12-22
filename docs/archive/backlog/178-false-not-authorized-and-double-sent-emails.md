# 178. Emails: no false "Not authorized", and no double sends

**Status:** Built, straight to `main`: part A 22 Dec 2026, part B 23 Dec 2026 (ahead of PR 935 on Cooper's yes). Spec A18.

**By:** Cooper

**The problem (Nathan, 16 Dec 2026, record b7bb1aee):** "Try to email ocean blue and says I'm not authorized". Nathan is an active Admin.

**Cause (from the production logs):** from about 12:43 to 1:00 pm on 16 Dec about 100 server calls to the database timed out (status 522). Nathan opened the email window at 12:48:44 pm; the login check passed, then the read of `profiles` (role, active) timed out. `requireActiveUser` returns `null` for "could not check" and for "not allowed" alike, so `send-gmail.js` answered "Not authorized". It happened again at 12:50:51 pm. Each timeout took up to 20 seconds. Other calls in the same minutes worked, so a second try had a good chance. An email with subject J7074 left sales@ at 12:54 pm but was not sent through TEops (probably sent from Gmail).

**Plan:**
Part A, the staff check (built 22 Dec 2026):
1. One new shared file, `_shared/check-caller.js`, does the token, login and profile check for `require-active-user.js`, `require-admin.js`, `require-pricing-role.js` and `require-finance-role.js` (four copies today). Each keeps its name, its role rule and what it returns, so no function that calls them changes.
2. Each of the two reads gets 3 seconds, up to 3 tries, retrying only on no answer or a 5xx. A real no (bad token, no profile, inactive, wrong role) is final at once. Fails closed: no answer after 3 tries is still `null`.
3. The reason (`offline`, `signed_out`, `inactive`, `role`) can be read by the function. `send-gmail.js`, `job-client-message.js` and `email-actions.js` use it for their words: "TEops lost its connection for a moment. Nothing was sent. Press Send again." (503; `email-actions.js` says "Nothing was changed. Try again."), "You've been signed out. Log in again." (403), "Your login is not active. Ask Admin." (403). Other functions keep their words until touched. The email window already shows the server's words and keeps what was typed. As built: a try that is quiet for 3 seconds is left running while the next one starts, and the first answer wins (a hard 3 second cut would refuse everyone on a slow database that still answers); `send-gmail.js` says "This email was not sent." without "Press Send again", because the Email owners tab on `assets.html` shows the same words and its Send emails every customer again; `job-client-message.js` says "Nothing was sent. Try again." because its two buttons are not called Send.

Part B, no double sends (own PR, after PR 935, which changes `send-recorded-email.js` and `email-compose.js`):
4. Today, if the database drops after Gmail has sent, `sendRecordedEmail` throws and the person sees an error, so they send it twice. After Gmail says sent, saving is tried 3 times (safe to repeat: an existing row for that Gmail id is reused). The Gmail send itself is never repeated by the app.
5. Still not saved: the answer is a success with `saving: true`, the window closes and a message says "Sent. Still saving it to the job." No thread id yet, so every `onSent` and every caller of `sendRecordedEmail` / `sendAsUser` must cope with none.
6. It finishes by itself: the 5 minute Gmail sync already brings in mail sent from sales@, but without the job or the sender. The email carries a header with the job, kind and sender ids; the sync reads it only on mail our own mailbox sent, and then links the job and the sender. To settle in the build: the ids go out to the client in that header (random ids, no names); sign them or use one random reference if a review prefers.

As built (part B): the job link is saved before the email's own row, because the sync leaves an email alone once it has a row; each step gets 5 seconds, and the third failure or 11 seconds in all stops it. The header is not signed: the sync believes it only on mail Gmail marks as sent from our mailbox. Every step after a send (invoice history, draft, plan told, price sent, portal message) can fail without showing an error. Added in the build: when no answer comes back at all, the window says the email may have gone, and to check before sending again. Not finished by the sync: an invoice's or quote's own "sent" mark, if the database was down for that too. The Email owners button is item 190.

Decided against: sending the email again by itself (the client could get it twice), and an Admin alert for each blip (noise).

**Done means:**
- (A) One profile read made to fail: the email still sends, once.
- (A) Every read made to fail: the connection message shows, nothing is sent, the typed message is still there.
- (A) Signed out, inactive, and wrong role are all still refused.
- (A) A normal email from a job sends and shows on its Emails tab.
- (B) Saving made to fail after Gmail sends: "Sent. Still saving it to the job.", the client has one email, and within about 5 minutes it is on the job's Emails tab under the sender's name.

Touches: `netlify/functions/_shared/check-caller.js` (new), `netlify/functions/_shared/require-active-user.js`, `netlify/functions/_shared/require-admin.js`, `netlify/functions/_shared/require-pricing-role.js`, `netlify/functions/_shared/require-finance-role.js`, `netlify/functions/send-gmail.js`, `netlify/functions/job-client-message.js`, `netlify/functions/email-actions.js`; part B `netlify/functions/_shared/send-recorded-email.js`, `netlify/functions/_shared/build-mime-message.js`, `netlify/functions/_shared/gmail-sync.js`, `public/js/email-compose.js` and its `?v=` on the pages that load it.

Overlaps: part A none in the open PRs on 22 Dec 2026. Part B: PR 935 (item 157, Jasper) and PR 629 (item 113) change `email-compose.js`; PR 935 also changes `send-recorded-email.js`. Item 150 (waiting on a yes) names `send-gmail.js` and `send-recorded-email.js`.

Kind: bug fix, straight into `main`; no migration; no money, stock, RLS or payroll. Every staff check runs through part A.

Size: small, 1.5 to 2 hours of chat build time, two PRs: part A under 1 hour, part B about 1 hour.

Test on staging: the failures are simulated by the build chat. Then admin@staging.test, open a job, Emails tab, email yourself. Needs Gmail connected on the staging site.

Simpler: nobody has to work out a false "Not authorized", go to Gmail instead, or check whether an email went. No new button or setting.

Best model: Opus 5.5, effort high, because the cause is known but every staff check runs through this code.
