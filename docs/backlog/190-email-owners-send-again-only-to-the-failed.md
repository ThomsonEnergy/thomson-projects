# 190. Email owners: Send again goes only to the ones that failed

**Status:** Approved 23 Dec 2026 (Cooper). Ready to build. Build after PR 935 (item 157, Jasper) is on `staging`: it changes how this screen sends.

**Stage:** ready to build

**The problem:** Assets > Email owners sends one email per customer. When some fail it lists them, but its Send button still emails every customer again, so the ones who already have it get it twice.

**Plan:** after a run with failures the button reads "Send to the 2 that failed" and sends only to those. An answer that never came back ("may have gone") is listed on its own and is not sent again by that button. Changing the filter, subject or message starts a new run.

**For the build chat:**
- The send loop is `camp-send-btn` in `public/assets.html`. After PR 935 it calls `sendMarketingEmail` (`public/js/assets.js`), which posts to `send-marketing-email.js`. Today `failed` holds only text: keep the customers.
- A send counts as gone once the server says so. `logAssetEmail` runs in the same `try`, so today a failed history line lists a sent email as failed: give it its own catch.
- No answer, or one that is not JSON, means "may have gone": the same rule and words as `emailSendNow` in `public/js/email-compose.js` (item 178).
- `send-marketing-email.js` in PR 935 returns `sent.thread.id`. The thread can be null since item 178, so it must be `sent.threadId`, or a sent email shows as failed. Check it was fixed.
- `loadAll()` redraws the button after a run, so the failed list must outlive it.

**Done means:**
- One send of three made to fail: the button offers just that one, and pressing it sends one email.
- All sent: the button is ready for a new email, as now.
- Changing the message after a failure: the button counts everyone again.
- One answer that never comes back: that customer is listed as "may have gone" and the button does not count them.

Touches: `public/assets.html`, `public/js/assets.js`, `netlify/functions/send-marketing-email.js` (new in PR 935).

Overlaps: PR 935 (item 157, Jasper) changes all three files: build after it is on `staging`.

Kind: update into `staging` (it builds on PR 935, which goes there first); no migration; no money, stock, RLS or payroll.

Size: small, under an hour, one PR.

Test on staging: admin@staging.test, Assets > Email owners, with the send answers faked by the build chat (staging has no Gmail).

Simpler: nobody has to work out who already got it.

Best model: Sonnet 5.5, effort medium, because it is one page with a known cause.
