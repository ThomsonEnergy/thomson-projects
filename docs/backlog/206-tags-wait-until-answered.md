# 206. Tags wait until answered

**Status:** Building in `claude/amazing-bell-713nkd`, ahead of item 165 (Cooper's call, 24 Dec 2026).

**Stage:** building

**By:** Cooper

**Summary:** A small yellow tile on Home shows the tags waiting for your answer, with traffic lights by day and a reply box, until you answer

Cooper, 23 and 24 Dec 2026: on Wednesdays "the apprentices will be expected to catch up on cleaning vehicles and their tags on TEops", meaning "comments where they have been tagged in things that require a follow-up or questions answered".

**What is there now: two lists, and they act differently.**
- **The bell** (notifications) is fine: open a tag from it, go back, and it is still there, marked read. Tags stay about 60 days after they are read (`send-notifications.js`), though the panel shows only the newest 40 notifications of every kind.
- **Home > Needs attention > Tags** is the to-do list, and there the tag goes. Opening the feed with that post takes it off by itself (`js/feed.js` stamps `feed_mentions.seen_at`), answered or not. It also has a tick each and Clear all.

So a tag opened from the bell is only marked read in the bell, but it is gone from Home, and nothing says it still needs an answer. Read-only count from production, last 60 days, "?" in the words and no comment by that person on the post afterwards:

| | Tagged | With a question | No reply | Of those, already gone from their list |
|---|---|---|---|---|
| Apprentices and trade assistant | 69 | 29 | 25 | 19 |
| Tradesmen | 218 | 85 | 66 | 29 |

Some were answered in person or on the phone: the app cannot tell.

**The plan** (redrawn 24 Dec 2026 on Cooper's ask: a yellow tile, traffic lights, reply in place)

Mock-ups, drawn on the real test site page with made-up tags: `docs/mockups/206/home-phone.webp`, `home-laptop.webp`, `job-feed.webp`.

1. **A yellow "Tags to answer" tile on Home,** under Clock in (and under the red Urgent strip when there is one), above everything else. It is there only while something is waiting. It replaces the Tags group in Needs attention, so there is one list, not two.
2. **Small by default** (Cooper: "more compact"). One slim yellow heading with the total and how many are red, yellow and green, then the oldest three, two short lines each: about 165 px high on a phone. On a laptop the three sit side by side in one row.
3. **More** opens it to about five and the rest scroll inside the box, so the page never grows past that (Cooper: "just let it scroll within the box"). Less closes it. No More button with three or fewer.
4. **Traffic light with the days:** Today is green, 1 day is yellow, 2 days or more is red. Weekends and public holidays are not counted, so a Friday tag is yellow on Monday, not red. Oldest first, so red is always on top.
5. **Reply in place.** Reply opens a box under that tag showing the whole question, with Send. It goes on the post as a normal comment. If it does not send (no signal), the words stay in the box. "No reply needed" sits under the box for a tag with nothing to say or already answered in person.
6. **Tap the words** to go to where you were tagged: that post, scrolled to, the comment outlined in yellow, the reply box ready.
7. **A tag stays until it is answered.** It goes when the person comments on that post (from the tile, the job or the feed), likes the words that tagged them (Cooper, 24 Dec 2026, built with item 208) or taps No reply needed. Opening it only marks it read in the bell. Clear all goes, or one tap would wipe unanswered questions. Every tag counts, with or without a question mark, because a follow-up often has none.
8. **The person who asked hears back.** On the post each tagged name shows its own light, "4 days", then a green tick once answered. Today only the owner of the post is told about a comment (`trg_notify_comment`): the person who tagged you in a comment on someone else's post is not. They now get the same notification. It is not a tag, so answering never puts something on their tile.
9. **On My Day,** "4 tags to answer" sits beside the clock on a day the person has Maintenance or Admin booked (item 205), and opens the tile. No line when there are none.
10. **The first time,** questions from the last 60 days with no reply come back once, so the first Wednesday has something to catch up on (they will be red). Everything older or without a question stays cleared.

An Urgent tag stays on the red strip until it is Seen, then joins this tile, so it never shows twice.

**Not changed:** the bell, who can tag whom, Urgent and its "Seen by", chat mentions, comments on Updates and ideas.

**Done means**

1. As admin, tag a crew member in a job comment: "@Test Staff did you label the board?" On their Home the yellow tile shows it with a green Today.
2. With five or more waiting: three show, More opens about five and the rest scroll inside the box, Less closes it. The rest of the page does not move out of reach.
3. A tag from one working day ago is yellow "1 day", two or more is red. One from Friday is yellow on Monday.
4. Tap Reply, type, Send: it goes from the tile, the comment is on the job, and the admin gets a notification and sees a green tick by the name, also when the post was somebody else's.
5. Tap the words instead: the job opens at that comment, outlined. Leave without replying: it is still on the tile.
6. Tap No reply needed on another: it goes and stays gone. With none left the tile is gone.
7. With Maintenance booked today, My Day shows "1 tag to answer"; with none waiting the line is not there.

**For the build chat:** the tile is its own file, `js/home-tags.js`, with its card in `home.html` and its look in `css/home.css`; the Tags group comes out of `js/home-attention.js`. `feed_mentions` gets `answered_at` (`seen_at` keeps its meaning). A trigger on `feed_comments` stamps the writer's own open tags on that post; No reply needed stamps it under the policy already there (a person's own rows only). `trg_notify_comment` also tells whoever tagged the writer on that post, once each, never the writer, and not twice when they own the post. Keep the key `comment:<comment id>` on it: item 209 takes that one away when the same comment also tags the person, so they are told once. Working days are counted once in one shared function on the Sydney date, with the public holidays the Schedule already uses. The link to a post carries the post and comment id, and `js/feed.js` scrolls to it and outlines it. A tag on a post whose words are only photos still needs a line ("tagged you in photos"). The one-off is one update in the same migration: `answered_at = created_at` on everything except the last 60 days' unanswered questions (a post the tagged person has already liked counts as answered). Check on `staging` first that nothing else reads `seen_at` as "done".

Touches: `public/home.html`, new `public/js/home-tags.js`, `public/js/home-attention.js`, `public/js/home-feed.js`, `public/js/feed.js`, `public/css/home.css`, `public/my-day.html`, one migration (`feed_mentions.answered_at`, one new trigger, `trg_notify_comment` changed, the one-off), `docs/spec/A45-short-home-page-on-a-phone.md`, `docs/spec/A19-feeds-meetings-job-extras.md`

Overlaps: items 204 and 205 (Cooper, same chat, before this one: `my-day.html`). Item 17 (ready, Cooper) changes another part of `js/feed.js`. Item 197 (Cooper, not started) and item 165 (Jasper) change other parts of `my-day.html`.

Kind: feature into `staging`; migration yes (one column, one new trigger, one changed, old tags marked answered); money, stock, RLS and payroll no.

Size: medium, 2 to 3 hours of chat build time, one PR.

Test on staging: admin@staging.test tags Test Staff in a job comment with a question, then staff@staging.test on a phone: Home, the yellow tile, Reply, Send; then tap the words of another one. No outside keys needed.

Simpler: nobody has to remember a question they read on the way past, open a job to give a one-word answer, or chase to find out if it was answered. No switch added. The one manual tap is No reply needed, because the app cannot tell when something was answered in person.

Best model: Opus 5.6, effort high, because it changes what an existing list means; the migration at xhigh.
