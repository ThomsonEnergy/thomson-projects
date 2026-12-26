# Motion: how TEops moves

Owner's rule from 16 Dec 2026: use these nine moves when building, so the app feels alive. `CLAUDE.md` ("How the owner works") and `/code-structure` point here. Each one goes in as the page it belongs to is touched, written once in `style.css`, `public/css/motion.css` or `public/js/` and reused, never copied per page. Built so far (21 Dec 2026, item 164, Build board): tab pill glide, skeleton handoff, search expand and origin-aware grow, in `public/css/motion.css` and `public/js/motion.js`; velocity tilt (22 Dec 2026, item 158, Schedule), `dragTilt` in `motion.js` on its own; the next page loads those two files rather than writing its own. Magnetic button (23 Dec 2026, item 191, Create purchase order on a job) is `magnet` in `motion.js`. Hold to confirm is built too, in `public/js/hold-confirm.js` (`holdToConfirm(button, onConfirm, ms)`): booked people, feed posts, job contacts and Change to quote use it. Outside the nine: the spark that runs around a comment a notification opened (24 Dec 2026, item 210) is `landOn` in `public/js/land-on.js`; anything a link should lead the eye to uses that one.

## The nine moves (owner's words)

1. **Toggle squash.** The knob stretches as it slides, then lands round.
2. **Hold to confirm.** Let go early and it drains back. Safer deletes.
3. **Magnetic button.** It leans toward your cursor, the label leans further.
4. **Tab pill glide.** The front edge moves first, the back catches up.
5. **Skeleton handoff.** The shimmer itself reveals the content. No hard swap.
6. **Button to progress.** The button becomes the bar, then turns back.
7. **Origin-aware menu.** It grows from the button you clicked, not nowhere.
8. **Search expand.** The icon unrolls into the field and slides aside.
9. **Velocity tilt.** The bubble swings with how fast you drag.

## Where each one fits (Claude's reading, not the owner's words)

- Toggle squash: every on/off switch.
- Hold to confirm: deletes and anything that cannot be undone, in place of an "Are you sure?" popup (one step fewer, and no accidental tap).
- Magnetic button: the main button on a page, laptop only (a phone has no cursor).
- Tab pill glide: tab bars (the job tabs, Settings tabs). A small choice bar inside a panel uses `.te-tabs` (`motion.css`) with the same pill, as on the credit note form (`invoice-actions.js`).
- Skeleton handoff: any list or card that loads from the database.
- Button to progress: saves, sends and uploads that take more than a moment (also stops a double tap). Built 25 Dec 2026 (item 174): `btnProgress(btn)` in `motion.js` gives `step(text, fraction)`, `done(text)` and `fail()`; the bar is `.te-progress` in `motion.css`. First used on the PO Move panel (`po-send.js`) and the Assigned to sheet (`assigned-to.js`).
- Origin-aware menu: dropdowns, the three-dot menus, popovers.
- Search expand: search boxes that sit in a top bar.
- Velocity tilt: anything dragged (board cards, chat bubbles, reordering rows).
- **Anything dragged also scrolls by itself (Cooper, 24 Dec 2026):** held near an edge, even with the finger still, the box scrolls until the end can be reached, then the page does. Use the one helper, `edgeScroller` (`motion.js`), never a new one. A list whose order a person sets uses `dragRows` and `dragGrip` (`task-drag.js`), which has it built in, with arrow keys.

## Guard rails (Claude's reading, from the existing rules)

- Motion never slows a person down: short (about 150 to 300 ms), and the tap works the instant it lands.
- Animate `transform` and `opacity` only, so it stays smooth on a phone and inside the Capacitor WebView.
- Honour `prefers-reduced-motion`: the move is skipped, the result is the same.
- Cursor moves (magnetic button) are laptop only; a phone gets the plain button.
- Pages still fit their weight budget (`scripts/page-budgets.json`).
