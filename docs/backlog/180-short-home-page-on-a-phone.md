# 180. A short Home page on a phone: slim tiles that open

**Status:** Planned 22 Dec 2026 (Cooper asked). Waiting on Cooper's yes. No migration.

**Stage:** waiting on you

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
4. **Order:** greeting and clock, urgent, Gear arrived, shortcuts, Waiting on us, My schedule, Needs attention, Company feed, My link, the daily quote last.
5. **Shortcuts four across** and a little shorter (still finger sized), so 12 take three rows; the "Your shortcuts" sentence goes on a phone and Edit becomes a small pencil beside them.
6. **Opening:** one tile open at a time, the others close. The open tile's top line sticks under the top bar, so closing it never means scrolling back up. Inside Needs attention each group is folded with its count (a group on its own opens by itself), and the whole row is the tap, not a small "View".
7. **Back brings you back:** open a job from a tile, press Back, and the same tile is open at the same place. A fresh visit starts closed. Nothing to set.
8. **Tags stay honest:** a closed feed marks nothing as seen; opening it does, as now. Links that point at the feed (`#feed-list`), and the red urgent strip, which jumps to its post (`js/urgent.js`), open the tile first.
9. **Lighter:** on a phone the full feed and `js/feed.js` load when the tile is opened; the closed tile reads the latest post and the count only. This also keeps the page inside its weight budget.

How: new `js/home-tiles.js` owns the tiles; the Needs attention code moves out of `home.html` to `js/home-attention.js`, which gives back the lines so the tile and the laptop card share them.

Decided against: a switch to choose which tiles start open, hiding sections, half-width tiles (too narrow for a job name), any change on the laptop.

**Done means (on a phone):**
- Open Home: greeting to Company feed is in reach with little or no scrolling, every tile closed.
- Needs attention shows the count, the split and the top line; tap it, tap a group, tap a line: it opens the right page. Back: the same tile is open.
- Scroll down inside an open tile: its top line stays under the top bar and one tap closes it.
- Company feed shows the latest post and how many are new; tap + Post, write one: it shows. Open it: the new count clears.
- A person tagged in a post still sees that tag until they open the feed.
- A customer waiting shows without a tap. On a laptop Home looks as it does now.

Touches: `public/home.html`, `public/js/home-tiles.js` (new), `public/js/home-attention.js` (new), `public/js/feed.js`, `public/js/urgent.js`, `public/js/waiting-on-us.js`, `public/js/my-link.js`.

Overlaps: item 177 (waiting on Cooper's yes) and PRs 877 and 629 change only a `?v=` line in `home.html`. Item 179 uses the same fold on another page; no shared file.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll.

Size: medium, 2 to 2.5 hours of chat build time, one PR.

Test on staging: admin@staging.test on a phone, Home: open and close each tile, open a job from Needs attention and press Back, write a post. Then staff@staging.test. No keys needed.

Simpler: no long scroll to the feed, no scrolling back up to close a list, and one look says what is waiting. No setting added.

Best model: Opus 5.5, effort high, because it is one page of known shape with no database change, but everyone opens it every day.
