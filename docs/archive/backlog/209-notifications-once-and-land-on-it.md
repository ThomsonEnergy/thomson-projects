# 209. One notification per comment, opening at the comment

**Status:** Built 24 Dec 2026, live on `main` (PR 1282). Spec A19.

**Stage:** building

**By:** Cooper

**Summary:** A comment on your post that also tags you tells you once, and tapping it lands on the comment, flashing

Cooper, 24 Dec 2026: "im getting double ups on notifications", then "when i am clicking into a notification or tag it actually takes me to that comment or tag, maybe make it flash for a few second to make sure i see it".

**What was wrong**
- A comment on your own post that also tags you made two notifications: "tagged you in a comment" (`trg_notify_mention`) and "commented on your post" (`trg_notify_comment`). 18 pairs on production so far, both sent to the phone.
- "Commented on your post" only linked to the job's Feed tab, not the comment. So did tags from before migration 20270214000000, and View in Home > Needs attention > Tags.
- Where the link did carry the comment, the page scrolled once, before photos and cards above it had loaded, so it could end up off screen. The outline was one 2.5 second fade.
- With Notifications open, the Messages and Mail icons opened their window behind it: each icon stopped its click from reaching the other window, so that one never closed.

**The fix**
1. When the tag notification is made, the same person's "commented on your post" for that comment goes. Not when they have tags turned off. The old pairs are cleared once.
2. "Commented on your post" links to the comment. Old tag and comment notifications get the full link once. View on Home does the same.
3. The feed scrolls to the comment and holds it in the middle while the page finishes loading, until the person scrolls or taps. A thick amber ring flashes around the comment for 2 seconds (a steady ring for people who have motion turned off).
4. Opening Notifications, Messages or Mail closes whichever of the others is open.

**Done means**
1. Comment on someone's post and tag them: they get one notification, "tagged you in a comment".
2. Comment without tagging them: they get one, "commented on your post".
3. Tick Urgent and tag them: they get one, the urgent one.
4. Tap any of them: the job opens on Feed with that comment in the middle of the screen, flashing, also when it is far down a long feed.
5. Home > Needs attention > Tags > View does the same, on a laptop and a phone.
6. With Notifications open, click Mail: it swaps to Mail. Same for Messages, and back again.

Touches: `public/js/feed.js`, `public/js/home-attention.js`, `public/home.html`, `public/js/supabase-client.js` (the top bar icons, `feed.js` version), `public/js/notifications.js`, one migration (`trg_notify_mention`, `trg_notify_comment`, old links and pairs tidied), `docs/spec/A19-feeds-meetings-job-extras.md`

Overlaps: items 206 and 208 (Cooper, ready to build) change `feed.js` and `trg_notify_comment` after this one and start from it.

Kind: bug fix, straight into `main`; migration yes; money, stock, RLS and payroll no.

Size: small, about an hour, one PR.

Best model: Opus 5.6, effort high, because the cause is known.
