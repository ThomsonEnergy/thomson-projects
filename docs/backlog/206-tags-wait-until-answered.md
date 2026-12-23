# 206. Tags in comments wait until they are answered

**Status:** Planned 24 Dec 2026, waiting on Cooper's yes.

**Stage:** waiting on you

**By:** Cooper

**Summary:** Being tagged in a post or comment stays on your list until you reply or tick it, and apprentices see theirs beside their Wednesday Maintenance time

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

**The plan**

1. **A tag stays until it is answered.** It goes by itself when the person comments on that post, or when they tick it (nothing to say, or done in person). Opening it only marks it: the line goes from bold to plain and reads "Seen, not answered" (Cooper, 24 Dec 2026: marked seen, not gone). The bell and the phone notification are as now. Clear all goes, or one tap would wipe unanswered questions.
2. **Questions first.** Tags with a question in them sit at the top of the Tags group, oldest first, then the rest. No AI: a question mark is enough.
3. **Reply from the list.** Tapping a tag opens that post with the comment box ready, not just the job's feed.
4. **On My Day,** "4 tags to answer" sits beside the clock on a day the person has Maintenance or Admin booked (item 205), and opens the list. No line when there are none.
5. **The person who asked can see it.** On the post, a tagged name shows a tick once they have replied or ticked it, so nobody chases someone who has answered.
6. **The first time,** questions from the last 60 days with no reply come back onto the lists once, so the first Wednesday has something to catch up on. Everything older or without a question stays cleared.

**Not changed:** who can tag whom, Urgent and its "Seen by", chat mentions, comments on Updates and ideas.

**Done means**

1. As admin, tag a crew member in a job comment: "@Test Staff did you label the board?" On their Home it is at the top of Tags.
2. As them, open the job's Feed and leave without replying: it is still on their list, marked "Seen, not answered". Opening it from the bell does the same.
3. Tap it: the post opens with the comment box ready. Reply: it goes from the list by itself, and the admin sees a tick beside the name.
4. Tag them without a question, tick it on Home: it goes and stays gone.
5. With Maintenance booked today, My Day shows "1 tag to answer"; with none waiting the line is not there.

**For the build chat:** `feed_mentions` gets `answered_at` (`seen_at` keeps its meaning). A trigger on `feed_comments` stamps the writer's own open tags on that post; the tick stamps it under the policy already there (a person's own rows only). The one-off is one update in the same migration: `answered_at = created_at` on everything except the last 60 days' unanswered questions. Check on `staging` first that nothing else reads `seen_at` as "done".

Touches: `public/js/feed.js`, `public/js/home-attention.js`, `public/js/home-feed.js`, `public/my-day.html`, one migration (`feed_mentions.answered_at`, one trigger, the one-off), `docs/spec/A45-short-home-page-on-a-phone.md`, `docs/spec/A19-feeds-meetings-job-extras.md`

Overlaps: items 204 and 205 (Cooper, same chat, before this one: `my-day.html`). Item 17 (ready, Cooper) changes another part of `js/feed.js`. Item 197 (Cooper, not started) and item 165 (Jasper) change other parts of `my-day.html`.

Kind: feature into `staging`; migration yes (one column, one trigger, old tags marked answered); money, stock, RLS and payroll no.

Size: medium, 1.5 to 2.5 hours of chat build time, one PR.

Test on staging: admin@staging.test tags Test Staff in a job comment with a question, then staff@staging.test on a phone: Home, Tags, tap, reply. No outside keys needed.

Simpler: nobody has to remember a question they read on the way past, and nobody has to chase to find out if it was answered. No switch added; the tick is there today.

Best model: Opus 5.6, effort high, because it changes what an existing list means; the migration at xhigh.
