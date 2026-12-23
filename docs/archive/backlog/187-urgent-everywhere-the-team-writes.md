# 187. Urgent everywhere the team writes to each other

**Status:** Built 23 Dec 2026, on `staging` for release night. What was built: spec A20. Migration 20270214000000.

**Stage:** on staging
**By:** Cooper

**Build with:** item 189 as well (last 5 jobs in the search box), one chat, order 187, 189, 181 (Cooper, 23 Dec 2026). All three move the `supabase-client.js` version number: change it once.

**The problem (Cooper, 23 Dec 2026):** a comment on a feed post has no Urgent tick. "Anywhere we make comments or chat to the team I'd like to be able to have the urgent tag."

**What exists (read from the code 23 Dec 2026):** item 162 (spec A20, `js/urgent.js`, migration 20270207000000) put the tick on feed posts and job notes, team chat (threads too) and the two Add task panels. Three places are without it:
- **Feed comments** (Home and a job's Feed): the @ button tags people through `feed_mentions.comment_id`, and `trg_notify_mention` always sends the ordinary `tag` kind for a comment.
- **Meeting actions** (`meetings.html`): they are `job_tasks` rows, so `trg_notify_task` already handles `urgent`; the add and edit form has no tick.
- **Replies on Updates and ideas** (`bugs.html`, `bug_report_comments`): no tagging, and a reply notifies nobody.

**Plan:**
1. **Feed comments:** `feed_comments.urgent`. The tick shows beside Send once someone is tagged, and goes when nobody is. The insert sends `urgent` with the comment, before its tags go in, so the trigger can read it. `trg_notify_mention` sends kind `urgent` with key `urgent-comment:<comment>`. Someone tagged later by editing an urgent comment gets the urgent one too.
2. **Meeting actions:** the tick in the add and edit form once the action is for one person who is not you; the pill and "Seen by" line on the action. No database change. Actions made in bulk (from the notes or a recording) stay ordinary: open one to make it urgent.
3. **Replies on Updates and ideas:** `bug_report_comments.urgent` and `mention_ids uuid[]` (as `chat_messages` has). The person who made the report is ticked by itself (unless it is you replying), and @ adds others with the same grid as feed comments (`feedTagGrid`). A new trigger sends each of them an ordinary `tag` bell row, or kind `urgent` with key `urgent-report:<comment>`. The link opens the page at that report.
4. **The same as the others:** phone alert, one reminder after an hour, the red strip on Home until Seen, the red pill, "Seen by ..." for the sender. A tap on the strip opens the post with its comments showing (the strip matches posts by `urgent-post:` today, so it needs the comment's post), the meeting, or the report.
5. `tidy_notifications()` clears an urgent comment or reply only when it is deleted or the person is untagged. It deletes by key prefix, so the new prefixes need their own lines.

No tick with nobody picked: nobody can buzz the whole team by accident (as item 162).

**Done means:**
- As admin, comment on a feed post tagging the sales login with Urgent ticked: sales sees the red strip on Home, and a tap opens the post with that comment showing.
- A meeting action given to sales with Urgent ticked, and an urgent reply on a report sales made, each do the same and open the right place.
- Sales taps Seen on each: the strip goes, and admin sees "Seen by ..." on all three.
- With nobody picked there is no tick; picked without the tick, it is an ordinary notification.
- A reply on someone's report, with nothing else touched, reaches the person who made it.

Touches: `project.html`, `supabase-client.js` (version numbers), `home.html`, `chat.html`, `tasks.html` (version numbers), `meetings.html`, `bugs.html`, `js/feed.js`, `js/urgent.js`, `js/home-feed.js`, `js/notifications.js`, one migration (`urgent` on `feed_comments` and `bug_report_comments`, `mention_ids` on `bug_report_comments`, `trg_notify_mention`, a new reply trigger, `tidy_notifications`).

Overlaps (checked 23 Dec 2026): item 180 (on `staging`) changes `home.html` and `js/feed.js` and adds `js/home-feed.js`: build from `staging`, which has it. Item 177 (PR 1102, Cooper, building) changes only two version numbers in `home.html`. Draft PRs 629 and 877 touch several of these pages and are waiting on a yes.

Kind: feature into `staging`; migration yes (columns and triggers, no new table or policy); no money, stock, RLS or payroll.

Size: medium, 1 to 2 hours, one PR.

Test on staging: admin@staging.test and sales@staging.test in two windows. As admin send sales an urgent feed comment, meeting action and reply on Updates and ideas; as sales open each from the red strip and tap Seen; as admin see "Seen by". The phone buzz needs a phone signed in to the staging site with notifications allowed.

Simpler: one rule everywhere (pick a person, tick Urgent), and people who send in ideas hear back without checking the page. The tick stays manual because only the sender knows what is urgent.

Best model: Opus 5.5, effort xhigh, because the migration changes notification triggers everyone relies on.
