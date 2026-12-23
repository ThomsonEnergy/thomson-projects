# 180. A short Home page on a phone: slim tiles that open

**Status:** Built 22 Dec 2026, on `staging` for release night. What was built: spec A45. No migration.

**Stage:** on staging
**By:** Cooper

**The problem (Cooper, 7 Dec 2026, record 9a702b7c):** on a phone Home stacks every section, so the company feed is a long scroll away; "Needs attention" is the main cause. He asked for: a small tile by default with the number and the top one or two, tap to open, tap again to close; the same for the company feed with the latest post or two; everything in reach with little or no scrolling.

**What exists (measured 22 Dec 2026, admin@staging.test, 390 by 844 phone):** the page is 3,754 px, 4.4 screens. Shortcuts 346 px (12, three across), My schedule 249, My link 272, Waiting on us 277, Needs attention 1,236 for 19 lines, and the feed starts at about 2,900, 3.5 screens down. On the live site it is longer: an Admin has at least 60 lines today (27 draft quotes, 16 overdue invoices, 14 jobs not complete, 3 with variations to bill) before tags. `home.html` draws the list inline; `js/feed.js` draws the feed; `renderFeedList` marks the person's tags on the posts it draws as seen. The page weighs 770 KB of its 775 KB budget.

**Plan (phones only, up to 900 px; the laptop's three columns stay as they are):**
1. **Each section is a slim tile**, about two lines, full width, all the same height, closed when Home opens. The app's fold (`details.po-fold` in `style.css`), the same tile as item 179 on the client card.
2. **What a closed tile says:**
   - Needs attention: the count, how it splits ("27 quotes, 16 invoices, 17 jobs") and the top line. Top line: what is aimed at this person first (a tag, an overdue follow-up, their own timesheet), then the oldest overdue invoice, then the rest.
   - Company feed: how many posts are new since this person last opened it on this phone, and the latest post (who, first line, when). A + Post button opens it with the box ready.
   - My schedule: the next thing ("Today 7:00, J7074"), or "Nothing booked in the next 7 days".
   - My link: one line with its Send button.
3. **Waiting on us does not hide:** customers waiting stay on screen, two rows with their buttons, then "Show all 5". Not there when nobody is waiting, as now. The red urgent strip stays on top as now.
4. **Standard order:** greeting and clock, urgent, Gear arrived, shortcuts, Waiting on us, My schedule, Needs attention, Company feed, My link, the daily quote last.
5. **Shortcuts four across** and a little shorter (still finger sized), so 12 take three rows; the "Your shortcuts" sentence goes on a phone and Edit becomes a small pencil beside them.
6. **Opening:** one tile open at a time, the others close. The open tile's top line sticks under the top bar, so closing it never means scrolling back up. Inside Needs attention each group is folded with its count (a group on its own opens by itself), and the whole row is the tap, not a small "View".
7. **Back brings you back:** open a job from a tile, press Back, and the same tile is open at the same place. A fresh visit starts closed. Nothing to set.
8. **Tags stay honest:** a closed feed marks nothing as seen; opening it does, as now. Links that point at the feed (`#feed-list`), and the red urgent strip, which jumps to its post (`js/urgent.js`), open the tile first.
9. **Lighter:** on a phone the full feed and `js/feed.js` load when the tile is opened; the closed tile reads the latest post and the count only. This also keeps the page inside its weight budget.
10. **Your own order (Cooper, 22 Dec 2026):** the pencil opens one "Edit Home" panel: Sections (My schedule, Needs attention, Company feed, My link) to drag into order, then Shortcuts as today (drag, Remove, Add). Dragging happens only in the panel, never on Home. Each drop saves by itself and Home follows; Done closes it. Saved on the person (`profiles.ui_prefs.home_tiles`, the way the Jobs columns are, keeping anything else in `ui_prefs`), so every phone matches. "Back to standard" puts the sections back. Sections move, they cannot be hidden. The urgent strip and Waiting on us stay on top for everyone. A section added to the app later shows in its standard place. Opened on a laptop the panel shows Shortcuts only.
11. **Refreshes by itself:** coming back to the app or the tab reloads the clock, schedule, counts and latest post when they are over a minute old. An open tile, a half-written post and the scroll position are left alone.
12. **Clear tags:** each tag line in Needs attention has a tick that marks it seen, and the tags sit in their own "Tags" group with "Clear all". Only the person's own tags (the existing rule on `feed_mentions`). On the laptop card too, since it is the same list.
13. **Red only when it matters:** the Needs attention count is red when something is overdue (an invoice, a follow-up, an expired licence) or a timesheet needs fixing, grey otherwise.
14. **Directions:** a small map button beside the next job on the closed schedule tile, when the job has an address.
15. **"You're on this job" (Cooper, 22 Dec 2026, mockups shown):** while clocked in to a job, one card under the greeting holds everything about that job, clearly grouped. Its top (solid blue, Cooper's pick) has the J number, name, address and since when, and that whole top part opens the job. Inside the same card, on the normal card colour: "What are you doing?" with Packing, Travelling, On site (and the stage picker when the job has more than one stage), then Switch job and Clock out as two equal buttons, text centred. It replaces the small "Clocked into" link. Clocked in to something that is not a job: the same card with its name, no arrow. Not clocked in: no card, one full width Clock in button. Item 181 puts the quick buttons on the job it opens.

How: new `js/home-tiles.js` owns the tiles; the Needs attention code moves out of `home.html` to `js/home-attention.js`, which gives back the lines so the tile and the laptop card share them.

Decided against: a switch to choose which tiles start open, hiding sections, swipe actions, dragging tiles on Home itself, half-width tiles (too narrow for a job name), any change to the laptop's columns.

Not in this item: field staff seeing only their own "not complete" jobs (everyone sees all 14 today). Offered to Cooper 22 Dec 2026, not answered.

**Done means (on a phone):**
- Open Home: greeting to Company feed in reach with little or no scrolling, every tile closed, a waiting customer showing without a tap.
- Needs attention shows the count, the split and the top line; tap through to a job, press Back: the same tile is open. Scrolled down an open tile, one tap closes it. Tick a tag: it goes and the count drops.
- Company feed shows the latest post and how many are new; + Post works; opening it clears the new count; a tag stays until then.
- Pencil, drag Company feed to the top, Done: it is first on Home, and still first after logging in on another phone. Back to standard puts it back. Waiting on us stays above it.
- Leave the app a few minutes while someone else posts, come back: the latest post and count are up to date with no reload.
- Clock in to a job: one card shows its J number with Packing, Travelling, On site, Switch job and Clock out inside it; one tap on its top opens the job. Clock out: the card goes.
- The map button on today's job opens directions. On a laptop Home looks as it does now, apart from the tag ticks.

Touches: `public/home.html`, `public/js/home-tiles.js` (new), `public/js/home-attention.js` (new), `public/js/feed.js`, `public/js/urgent.js`, `public/js/waiting-on-us.js`, `public/js/my-link.js`.

Overlaps: item 177 (waiting on Cooper's yes) and PRs 877 and 629 change only a `?v=` line in `home.html`. Item 179 uses the same fold on another page; no shared file.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll.

Size: large, about 4 hours of chat build time, one PR.

Test on staging: admin@staging.test on a phone, Home: open and close each tile, open a job from Needs attention and press Back, clear a tag, write a post, then the pencil and move Company feed to the top. Then staff@staging.test. No keys needed.

Simpler: no long scroll to the feed, no scrolling back up to close a list, and one look says what is waiting; no pulling to refresh, no opening each job to clear a tag, no copying an address into maps. The one choice added is the order of the sections: only the person knows what they want first, and nobody has to touch it.

Best model: Opus 5.5, effort high, because it is one page of known shape with no database change, but everyone opens it every day.
