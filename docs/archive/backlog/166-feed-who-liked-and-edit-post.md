# 166. Feed: see who liked a post, and edit your own post or comment

**Status:** Built 21 Dec 2026, on `staging`, waiting for release. Migration 20270201000000 (RLS: back up feed_posts, feed_comments, feed_mentions first). Spec A19.

**Stage:** on staging

**By:** Cooper

**The problem (Cooper, 30 Nov to 10 Dec 2026; records 84b73783, df7f115b, b02c3e40):** "when you hit the like button it should show who has liked the post." "i need an edit button in the company feed for when a post has been made but has something wrong in it", and the same on a job's Feed tab.

**What exists:** one file, `js/feed.js` (`renderFeedList`), draws the Home feed and every job's Feed tab, so each change lands in both. Likes are rows in `feed_likes` (one per person per post); the post shows only a count and Like or Liked. Posts are made by `create_feed_post` (migration 20261119000000); tags are `feed_mentions` rows, and a new row notifies the person (trigger `notify_mention`). `feed_posts` has no edited time and no Edit button; its update policy (author or Admin, from the baseline) exists but nothing uses it. Delete asks with a browser popup. Team chat's edit (`chat_edit_message`, `chat_messages.edited_at`, "(edited)" by the time) is the pattern, but chat edits in a browser prompt; a post needs a proper box. Comments have no update policy and are left as they are.

**Plan:**
1. **Who liked it.** A liked post shows "Liked by You, Test Sales and 2 others" (you first). Tap the line and it opens in place to every name; on a laptop the names also show on hover. The names come with the likes the feed already reads (`feed_likes` with `profiles(full_name)`), no extra call, so people who have left still show by name.
2. **Edit, for the person who posted it.** An Edit button beside Delete on your own posts, on Home and on the job Feed tab. It turns the post into its text box in place, with the tag list (your current tags ticked), Save and Cancel. Save shows "Saving..." and cannot be tapped twice.
3. **One call, all or nothing:** new `edit_feed_post(post, message, tagged)`, security invoker like `create_feed_post`, only for the post's author. New text; people newly ticked get the normal "tagged you" notification; people unticked lose the tag quietly; people already tagged are not told again. The text can only be left empty if the post has photos (the same rule as posting).
4. **"(edited)"** beside the time once the text has changed, set by the database (a small trigger), so it is always right. It sets only `edited_at`: a job merge (`merge_jobs`) still moves posts.
5. Text and tags only: photos and the "also on Home" tick stay as posted (delete and post again to change photos). An edit is not new activity (no Pipeline dot, item 160), except the dot a newly tagged person gets. Notifications already sent keep the old words; tapping one opens the post with the new ones.
6. Delete, being touched anyway: hold to delete (`js/hold-confirm.js`, MOTION move 2) instead of the popup.
7. **Edit your own comment too (Cooper, 21 Dec 2026).** A small Edit beside your own comments, same in place box: text and tags, Save and Cancel. New `edit_feed_comment(comment, message, tagged)`, the same rules as a post (newly tagged told, unticked dropped quietly, already tagged not told again), and "(edited)" by the comment's time. Only the person who wrote it: Admin can still delete any comment, never edit it.

**Migration (next free number above 20270131000000, rule 7):** `edited_at timestamptz` on `feed_posts` and `feed_comments`; one before-update trigger function on both that sets it when `message` changes; `edit_feed_post` and `edit_feed_comment` with `set search_path = public`, `revoke execute ... from public, anon`, `grant ... to authenticated`. **RLS:** comments have no update policy today, so one new policy on `feed_comments`: `"Author can update comments"` for update, `to authenticated`, `using ((select auth.uid()) = author_id) with check ((select auth.uid()) = author_id)` (with its `drop policy if exists`; the "Active staff only" rule already covers the table). Posts keep their policy. Safe to run twice. Backup of the two tables before production (RLS).

**Done means:**
- As admin@staging.test, like a Home post. As sales@staging.test, Like it too: it reads "Liked by You and Test Admin"; tapping the line lists both.
- As sales@, post on a job's Feed tab, tap Edit, fix a word and tick Test Sparky, Save: the new text shows with "(edited)" and staff@staging.test gets one "tagged you" notification.
- Edit it again, changing only the text: Test Sparky gets no second notification.
- As admin@, that post has no Edit button (Delete is still there) and Delete needs a hold, no popup.
- As sales@, comment on that post tagging Test Sparky, tap Edit on the comment, fix a word, Save: it shows "(edited)" and Test Sparky is not told again. As admin@, the comment has no Edit.

**Answered (Cooper, 21 Dec 2026):**
1. Can Admin edit other people's posts? No: the words stay the author's, and Admin can still delete.
2. Edit comments too? Yes (step 7).

Touches: `public/project.html` (`feed.js` `?v=` only, line 52), `public/home.html` (`feed.js` `?v=` only, line 116), `public/js/feed.js`, one migration. Reuses `public/js/hold-confirm.js` unchanged.

Overlaps: Jasper's PR 935 (item 157) and PR 936 (item 116) both change `project.html`. This build changes one line there (line 52, `feed.js?v=11` to `v=12`); PR 935's nearest change is line 54 (`email-compose.js`), and `git merge-file` merges it with both PRs without a conflict (checked 21 Dec 2026). Item 162 (Cooper's, waiting on yes) puts an Urgent tick in the same composer and posts and adds `feed_posts` columns: same batch, build this first (smaller), then 162 in the same chat. Item 7 (SMS, waiting on yes) names `feed.js`. Items 161 and 162 add to the top of `home.html`; this changes only its `?v=` line. No open PR or unmerged branch touches `feed.js`.

Kind: feature into `staging`; migration yes (two columns, one trigger, two functions); RLS yes (one new update policy on `feed_comments`, author only), so a backup before the production migration; no money, stock or payroll.

Size: medium, about 2 hours of chat build time, one PR.

Test on staging: admin@staging.test and sales@staging.test in two windows (staff@staging.test for the notification); the Home feed and any job's Feed tab, the Done means clicks. No keys needed.

Simpler: no deleting a post and typing it again to fix a typo (with everyone tagged told twice); no asking around who saw a post, the likes say. Adds only an Edit button for the author, no setting.

Best model: Fable 5.2, effort xhigh, because it now adds an RLS policy and a migration together with the code (if the account cannot run Fable, Opus 5.5 at max).
