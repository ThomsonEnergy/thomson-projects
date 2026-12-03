# 76. Inbox on the whole screen: Gmail's layout, Outlook's reading pane (built and LIVE 12 Nov 2026, release PR 401, spec A18)

**Summary:** Inbox on the whole screen: Gmail's layout (left column with Compose and the folders, one-line rows, search, hover Done) with Outlook's reading pane (newest email open at the top, reply box above it, older emails folded below)

**Status when moved to the archive:** LIVE 12 Nov 2026 (release PR 401, spec A18)

**High lead time:** N · **Depends on:** None

**Owner, 12 Nov 2026:** make the inbox more user friendly, copy Gmail's layout and use the whole screen. A long chain means scrolling a long way to reply: show the newest email first and the reply at the top, like Outlook (the new Outlook's reading pane is newest on top by default, older messages folded to one line).

**What is wrong today:** the inbox sits in a card on a page with a title, subtitle and side margins (a third of a laptop screen is frame); rows are 4 to 6 lines tall (about 8 on screen); the reading pane scrolls with the page so the reply box is far down; Drafts is a button and a slide-over panel.

**Plan (no database change, every feature kept):**
1. Whole screen: no title, subtitle, card or margins; the inbox fills the window below the top bar like Team chat, each column scrolling on its own.
2. Left column (Gmail): big Compose button, the Sales inbox / My inbox switch, then Priority, Other, Subscriptions and updates, Drafts, Sent, Done, All with counts, then Labels, Tagged to jobs, Clean up, Sync now as a small link. Drafts becomes a folder in the list; the Drafts button and panel go.
3. Middle column (the list): a search box (subject, sender, client name, words in the email, the whole inbox), Unread only and Mine as chips, two short lines per row (bold when unread: name and time, then subject, label chips and the status in colour; 10:42 am today, else 11 Nov; built as one line first, but beside a reading pane the subject and status fought for space), hover shows Done and Read or Unread. About twice as many rows on screen.
4. Right column (Outlook): subject and the action bar (Reply, I've got this, Assign, Move to, Done, Open in Gmail) stuck at the top; the reply box under it, one line until clicked, an AI draft sitting there ready; the newest email open in full under that with From, To and date; older emails below, newest to oldest, folded to one line each, click to open in place. Threading is untouched: the server answers the newest message by date whatever the screen order (`send-gmail.js`).
5. Phone: list then conversation with the back swipe as today, edge to edge, two-line rows.

**Done means:** (1) Inbox on a laptop fills the window edge to edge, three columns, no card. (2) Priority shows about 18 two-line rows without scrolling. (3) Typing a client's name in search narrows the list. (4) A long conversation shows the reply box and the newest email without scrolling, older emails folded below, a click opens one in place (drawn then; the thread's emails load in one query). (5) Drafts in the left column shows the drafts in the list and a draft opens its conversation. (6) Phone: full-width two-line rows, a conversation on its own screen, back swipe returns.

Touches (as built): `public/inbox.html`, `public/js/inbox-cleanup.js` (new, Clean up loaded on demand), `netlify/functions/email-actions.js` and `_shared/mailboxes.js` (`mark_unread`, Gmail mirrored), `docs/PROJECT_SPEC.md` A18, `docs/IDEAS_BACKLOG.md`, `docs/DECISIONS.md`; `style.css` untouched. Overlaps: none (PR 377 touches `list-staff-emails.js` only). Built in `feat/inbox-whole-screen`, PR 399, 12 Nov 2026. Kind: feature into `staging`, no migration, no money, stock, RLS or payroll. Size: medium. Test on staging: sales@staging.test, Inbox, the six Done means on a laptop and once on a phone, no key needed. Simpler: nobody scrolls the page to reach the reply box, opens a panel to find drafts, or scrolls tall rows to find a conversation. Best model: Opus 5.5, effort high.
