# 232. A required policy cannot be put off

**Status:** Building in `claude/nice-rubin-6tuis2`

**Stage:** building

**By:** Jasper

**Summary:** A required policy is sign or no app: "Remind me later" and "Finish later" go while one is unsigned, and the signed PDF carries the Sydney date

**Where it came from:** Jasper, 26 Dec 2026, loading the staff surveillance notice as a sign-off (item 157): "it's either they sign and use our app or they don't sign and can't use it". Yes to both fixes the same day, straight to live (weekend).

**What happens now.**
- The policy screen at login (`policy-update.html`) always shows "Remind me later". It lets the person into the app with a banner, and it can be pressed again at every login, so a required policy never has to be signed.
- A new starter has the same way out in onboarding ("Finish later"), so they can start work before signing the policies.
- The signed PDF and its file name take their date in UTC (`generate-signed-document.js`): anything signed before 11 am Sydney shows the day before. The time in the database is right.

**The fix.**
- While a required policy is unsigned (required, not the contract, not a consent form), neither button shows. Once only consent forms are left (I agree or I don't agree, either is an answer) the button is back. The contract keeps its own rule: it does not hold anyone up while the office is still preparing it.
- The PDF date and file name are worked out in Sydney time.
- The test run (`scripts/smoke.js`) signs a required policy for a test login by itself, where it used to press "Remind me later".

**Known limit:** this is the screen, not the database. Someone who knows their way round a browser could still get past it. Blocking unsigned logins in the database is a bigger change and is not part of this.

## Done means

1. staff@staging.test with the notice unsigned: login lands on the policy screen and there is no "Remind me later". Typing another page's address comes straight back to it.
2. Sign it: the app opens and does not ask again.
3. A login with only a consent form to answer still has "Remind me later".
4. A new starter who has not signed the required policies has no "Finish later" in onboarding; after signing them it is there for anything left.
5. A policy signed before 11 am Sydney has today's date on the PDF and in its file name.

Touches: `public/policy-update.html`, `public/onboarding.html`, `netlify/functions/generate-signed-document.js`, `scripts/smoke.js`.

Overlaps: item 196 (ready to build, on Hold) moves "Remind me later" under the list on `policy-update.html`: it builds on this. PR 1158 (Jasper, draft) changes `scripts/smoke.js` for two-step login, a different part of the file.

Kind: bug fix into `main`; migration no; money, stock, RLS and payroll no.

Size: small, under an hour, 1 PR.

Test on staging: staff@staging.test, the clicks in Done means 1 and 2. No outside keys needed.

Simpler: nobody has to chase a person to sign a policy, and nobody checks who has pressed "later". No new switch or step.

Best model: Sonnet 5.5, effort medium, because it is two small page changes and one date line.
