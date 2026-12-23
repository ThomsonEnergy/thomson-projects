# 208. Like a comment

**Status:** Planned 24 Dec 2026 (Cooper). Waiting on his yes.

**Stage:** waiting on you

**By:** Cooper

**Summary:** Every comment on the company feed and a job's Feed tab gets the same Like button as a post

Cooper, 24 Dec 2026: "could we get like buttons on comments?" and "this like button would have all the same features as other like buttons already existing".

**What is there now:** the only Like button in the app is on feed posts (`js/feed.js`, which draws both the Home feed and every job's Feed tab): the thumb, Like or Liked, the count, tap again to take it back, and "Liked by You, Test Sales and 2 others" that opens to every name (item 166). Comments have none. A like sends no notification.

**The plan**

1. **The same Like on every comment,** on Home and on a job's Feed tab: thumb, Like or Liked, count, tap again to take it back. It sits small under the words so a comment stays short, but is still easy to tap on a phone.
2. **The same "Liked by" line,** you first, names on hover on a laptop, tap to open every name. It shares the line with the Like button and is there only when someone has liked it.
3. **One piece of code for both,** so posts and comments always act the same.
4. **A like no longer redraws the whole feed.** Today liking a post rebuilds the list, which wipes a comment someone is half way through typing. Only that button and its names change. If the like does not save, it goes back and says so (today it fails without a word).

**Not changed:** a like tells nobody, the same as on a post. A like does not answer a tag: item 206 still wants a reply or No reply needed. Team chat and Updates and ideas have no likes today and get none here.

**Done means**

1. As admin@staging.test, comment on a Home post. As sales@staging.test, tap Like under that comment: it reads Liked with 1, and "Liked by You".
2. As admin@, Like it too: "Liked by You and Test Sales", and tapping the line lists both.
3. Tap Liked: your like goes and the count drops. The post's own likes have not moved.
4. The same clicks work on a comment on a job's Feed tab.
5. Type half a comment, then like the post and another comment: the half typed words are still there.
6. Delete a post that has a liked comment: it goes with no error.

**For the build chat:** new table `feed_comment_likes` (`comment_id` to `feed_comments` on delete cascade, `author_id` to `profiles`, `created_at`, primary key on the two ids, index on `author_id`). Its own table, not a `comment_id` on `feed_likes`: the live page reads `feed_likes` by post and would count comment likes as post likes until every browser has the new script. Policies `to authenticated`, one per action, each with its drop first: read `true`, insert and delete only your own (`(select auth.uid()) = author_id`), no update, plus the restrictive "Active staff only". Grants: select, insert, delete to `authenticated`, nothing to `anon`. In `feed.js` one function draws the button and `feedLikersLine`, and one handler serves both. Read the comment likes with their names in the same load. If the read fails, the feed still shows. Bump `feed.js?v=` in `supabase-client.js` (`loadFeed`). Migration number: the next one free on the day (item 206 takes one too).

Touches: `public/js/feed.js`, `public/js/supabase-client.js` (the `feed.js` version only), one migration (`feed_comment_likes`), `docs/spec/A19-feeds-meetings-job-extras.md`

Overlaps: items 17 and 206 (both Cooper's, ready to build) change other parts of `js/feed.js`, so this joins their batch (batch 17) and is built in that chat, after 206. No open PR touches `feed.js`.

Kind: feature into `staging`; migration yes (one new table with its own RLS policies, no existing data changed); money, stock and payroll no. RLS yes, on the new table only.

Size: small, under an hour of chat build time, in the batch's PR.

Test on staging: admin@staging.test and sales@staging.test in two windows, the Done means clicks on the Home feed and on any job's Feed tab. No keys needed.

Simpler: a thumb instead of typing "ok" or "thanks", and a like no longer wipes a half typed comment. No switch and no setting added.

Best model: Opus 5.6, effort high, because it is a small feature copying a pattern that is already there; the migration at xhigh.
