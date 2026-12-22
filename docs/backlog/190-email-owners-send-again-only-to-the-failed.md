# 190. Email owners: Send again goes only to the ones that failed

**Status:** Idea from the item 178 build, 23 Dec 2026. Waiting on Cooper's yes. Best after PR 935 (Jasper), which changes how this screen sends.

**Stage:** waiting on you

**The problem:** Assets > Email owners sends one email per customer. When some fail it lists them, but its Send button still emails every customer again, so the ones who already have it get it twice.

**Plan:** after a run with failures the button reads "Send to the 2 that failed" and sends only to those. An answer that never came back ("may have gone") is listed on its own and is not sent again by that button. Changing the filter, subject or message starts a new run.

**Done means:**
- One send of three made to fail: the button offers just that one, and pressing it sends one email.
- All sent: the button is ready for a new email, as now.
- Changing the message after a failure: the button counts everyone again.

Touches: `public/assets.html`, `public/js/assets.js`.

Kind: bug fix, straight into `main`; no migration; no money, stock, RLS or payroll.

Size: small, under an hour, one PR.

Test on staging: admin@staging.test, Assets > Email owners, with the send answers faked by the build chat (staging has no Gmail).

Simpler: nobody has to work out who already got it.

Best model: Sonnet 5.5, effort medium, because it is one page with a known cause.
