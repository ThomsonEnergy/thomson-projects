# 162. Urgent: messages that stay in front until seen

**Status:** Built 22 Dec 2026, PR 1042 (batch 161), live 22 Dec 2026 (release PR 1053, migration 20270207000000). Spec A20. Approved 22 Dec 2026 (Cooper), record 7b1d988a.

**Stage:** live

**By:** Cooper

**The problem (Nathan, 11 Dec 2026):** important messages get lost among hundreds of ordinary tagged ones in the Feed, tasks and chats.

**What exists:** feed `@` tags (`feed_mentions`), chat mentions (`chat_messages.mention_ids`), task assignees, the `notifications` table (bell and phone push), and Home's Needs attention card. Nothing is marked urgent anywhere.

**Plan (Cooper, 21 Dec: feed posts, team chat and tasks):**
1. **An Urgent tick** next to Post on feed posts, on a chat message, and on a task. It only means something for the people it is aimed at: those tagged in the post or message (in a one-to-one chat, the other person), or the task's assignee. The tick shows once someone is tagged, so there is one path and no "urgent to everyone".
2. **It stays in front:** a red Urgent strip at the top of Home for each person it is aimed at, with who sent it and a tap to open it, until they tap **Seen** (or reply in that chat, or tick the task done). The bell keeps it until then too (`tidy_notifications` leaves urgent ones alone).
3. **Phone alert even if the chat is muted,** and one reminder after an hour if not seen.
4. **The sender sees who has seen it** (a small "Seen by Nathan, Sam" line).
5. Built on the `notifications` table (a new kind `urgent`, Seen sets `read_at`), so no new table: three `urgent` columns and the triggers that write the notification.

**Done means:**
- Nathan posts on the feed tagging Cooper with Urgent ticked: Cooper's Home shows the red strip and his phone buzzes even with chat muted.
- Cooper taps Seen: the strip goes, Nathan's post says "Seen by Cooper".
- An urgent chat message and an urgent task do the same.
- An untagged post has no Urgent tick.

Touches: `project.html` (task panel urgent tick), `tasks.html`, `home.html` (the strip), `chat.html`, `js/feed.js`, `js/chat.js`, `js/notifications.js`, `netlify/functions/send-notifications.js`, `_shared/push.js`, one migration (urgent columns on `feed_posts`, `chat_messages`, `job_tasks`; notification triggers; `tidy_notifications`).

Overlaps (checked 22 Dec 2026): items 159 and 123 PR 2 are live. Item 161 also adds to the top of `home.html`: same batch, build 162 after it, as one "Needs you now" area with the Waiting on us card. Items 3 and 7 (waiting on yes) name `notifications.js` and `push.js`; none is building.

Kind: feature into `staging`; migration yes (columns and triggers, no new table or RLS); no money, stock or payroll.

Size: large, 3 to 4 hours, two PRs (feed, tasks and Home first; chat second).

Test on staging: admin@staging.test and sales@staging.test in two windows. As admin, post on the feed tagging the sales login with Urgent ticked; as sales, see the red strip on Home and tap Seen; as admin, see "Seen by". Repeat with a chat message and a task. The phone buzz needs a phone signed in to the staging site with notifications allowed.

Simpler: nobody has to chase someone to check they saw something important, and the strip cannot be missed. The Urgent tick is a step the sender takes because only they know what is urgent; it only shows once someone is tagged, so there is no wrong way to use it.

Best model: Opus 5.5, effort xhigh, because the migration adds notification triggers on three busy tables.
