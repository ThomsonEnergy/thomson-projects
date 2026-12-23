# 194. Show password eye in every password box

**Status:** Planned 23 Dec 2026, waiting on yes.

**Stage:** waiting on you
**By:** Cooper

**The ask (Cooper, 23 Dec 2026):** a show password button on the right of the password box on the client portal, and the same everywhere in TEops and the client portal.

**Today (checked 23 Dec 2026 in the code, every `type="password"` box):**

| Where | Boxes | Today |
|---|---|---|
| Client portal log in (`portal.js`) | 1 | No way to see it |
| Client portal choose a password (`portal.js`) | 2 (typed twice) | No way to see it |
| Staff log in and set a new password (`login.html`) | 2 | No way to see it |
| New hire join link (`join.html`) | 1 | A "Show password" tick box under it |
| Settings: Dev Mode password and the integration keys (`settings.html`) | 1 and 19 | No way to see it |

No other page has one. Set password on Settings > Users & Roles already shows the password in its popup.

**The plan:**

1. **One small shared script, `public/js/show-password.js`.** It puts an eye on the right, inside every password box on the page, including boxes the page draws later (the portal and the join link draw theirs). Nothing to wire per box, so a box added later on these pages gets it by itself. Styles sit in the script (as `hold-confirm.js` does), so `style.css` is not touched.
2. **How it works:** tap the eye to see the password, tap again to hide it. The whole right end of the box is the tap area (44 px wide). It always starts hidden, and goes back to dots when the form is sent, so a password is never left on show. The typing place and the phone keyboard stay put. Screen readers hear "Show password" or "Hide password". Typed text never runs under the eye, and Edge's own eye is turned off so there are never two.
3. **The join link** loses its "Show password" tick box: the eye replaces it.
4. **The portal's "Type it again" box goes.** It is there to catch a typing slip nobody can see; with the eye one box is enough, the same as the staff and new hire pages. Minimum 8 characters stays, checked on the server.
5. **"Log in" sits in the middle of its button** on the portal and the staff login (it hugs the left edge today), and the same on the other full width buttons on those forms and the join link.

In Settings the eye shows only what was just typed or pasted: saved keys are never sent back to the page, as now.

**Mockup:** sent in Cooper's chat of 23 Dec 2026 (portal and staff login: today, hidden, shown).

**Done means:**
1. Client portal on a phone: type a password, tap the eye, the password shows; tap again, dots. Tapping the eye does not send the form.
2. Show the password, tap Log in with a wrong one: the message shows and the box is back to dots.
3. Email me a code, then choose a password: one box with an eye, saves, and the new password logs in.
4. Staff login and the Forgot link's new password page: the eye works on both, on a phone and a laptop.
5. A join link: the eye is there and the tick box is gone.
6. Settings > Dev Mode and API Keys: every box has the eye, the fields line up as before.

Touches: new `public/js/show-password.js`, `public/js/portal.js` (choose a password), `public/portal.html`, `public/login.html`, `public/join.html`, `public/settings.html` (one script line)

Overlaps: Jasper's item 15 part 3 (PR 1158, `claude/tender-shannon-v32azg`) changes the sign-in code in `login.html`, `join.html` and `settings.html`, and Jasper's item 165 (`claude/vigilant-cannon-x955i5`) changes the request form in `portal.js` and styles in `portal.html`. Different lines from this plan. The new script line goes in the page head, away from the `?v=` lines they change, so what is left to settle is a version number. PRs 607, 629, 877 and 935 only touch other parts of these pages.

Kind: feature (into `staging`). No migration. No money, stock, RLS or payroll.

Size: small, under 1 hour, one PR.

Test on staging: log out, then on the login page tap the eye before logging in as admin@staging.test; open /portal.html and tap the eye there; Settings > Dev Mode for the last one. No keys needed.

Simpler: nobody retypes a long password blind or guesses which letter was wrong, clients choose a password once instead of twice, and the join link loses a tick box. The eye is a manual tap on purpose: a password on show by default could be read over a shoulder.

Best model: Sonnet 5.5, effort medium, because it is one small well-specified script and a line on four pages.
