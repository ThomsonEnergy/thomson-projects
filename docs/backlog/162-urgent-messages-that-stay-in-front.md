# 162. Urgent: messages that stay in front until seen

**Status:** Planned 21 Dec 2026 from Nathan's Bugs & Updates idea "Urgent attention feed" (record 7b1d988a). Waiting on the yes.

**Stage:** ready to build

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

Overlaps: item 159 (same task panel in `project.html` and `tasks.html`: build 159 first). Item 123 PR 2 and item 161 also add to the top of `home.html`: build in that chat, after them, as one "Needs you now" area.

Kind: feature into `staging`; migration yes (columns and triggers, no new table or RLS); no money, stock or payroll.

Size: large, 3 to 4 hours, two PRs (feed, tasks and Home first; chat second).

Best model: Opus 5.5, effort high, because it is a page build with a known shape.
