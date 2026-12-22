# A45. Short Home page on a phone (backlog item 180, built 22 Dec 2026, no migration)

Cooper, 7 Dec 2026: on a phone Home stacked every section, so the company feed was 3.5 screens down. Phones only (up to 900 px): the laptop's three columns are as they were, apart from the tag ticks.

- **Slim tiles** (`js/home-tiles.js`): My schedule, Needs attention, Company feed and My link are two or three lines each, closed when Home opens, one open at a time. The open one's heading stays at the top of the screen, so closing it never means scrolling back up. The whole heading is the tap.
- **What a closed tile says.** Needs attention: the count, the split and the top line (a tag first, then an overdue follow-up, the person's own timesheet, the oldest overdue invoice, the rest). The count is red only when something is overdue or a timesheet needs fixing. Company feed: how many are new since this person last opened it on this phone, the latest post, and + Post. My schedule: the next booking, with a Map button for directions when the job has an address. My link: its numbers and Send.
- **Needs attention** (`js/home-attention.js`): one list for the tile and the laptop card. On a phone each group folds with its count (a group on its own opens itself) and the whole row opens the job. Tags are their own group with a tick each and Clear all, laptop too: it stamps `feed_mentions.seen_at` on the person's own tags only.
- **Order on the page:** greeting and clock, urgent strip, Gear arrived and the pencil, shortcuts (four across), Waiting on us (two rows, then "Show all 5"), the four tiles, the daily quote.
- **The pencil** (`js/home-edit.js`) opens Edit Home: drag the sections and the shortcuts into order, remove or add shortcuts. Each change saves by itself. The section order is `profiles.ui_prefs.home_tiles` (own row, the other keys kept), so every phone matches; "Back to standard" clears it. A section added to the app later shows in its standard place. Sections cannot be hidden. On a laptop the panel shows shortcuts only.
- **The clock.** Clocked in to a job: one card, its blue top has the J number, name, address and since when (from the start of the run on that job, not the last tap of Packing or Travelling) and opens the job; under it "What are you doing?", then Switch job and Clock out. Not a job: the same card with its name. Not clocked in: one full width Clock in button.
- **Back** from a job opens the same tile at the same place (measured from the post at the top of the screen, because photos load late); a fresh visit or a reload starts closed (kept in the visit's own history entry).
- **Refreshes by itself** when the person comes back to the app and what is on screen is over a minute old. The open tile, a half-written post and the scroll are left alone; closing the tile catches it up. With no signal nothing on screen changes, and it tries again when signal comes back.
- **Tags stay honest** (`js/home-feed.js`): a closed feed marks nothing as seen. `js/feed.js` and the posts load when the tile is opened; the tags on the posts it shows then leave Needs attention too. The urgent strip and any `#feed-list` link open the tile first.

On a laptop the overdue invoices in Needs attention now list oldest first (it is the same list).

Lasting check: `scripts/steps/keep/home-phone.js` (run it with `scripts/smoke.js --steps` as Admin whenever Home changes). Page styles are in `css/home.css` (`.home-phone` and `.home-laptop` show on one or the other).

Left for the next build that changes `js/supabase-client.js` (its version sits on every page): read `ui_prefs` with the profile, so Home saves one request; have `findTimesheetProblems` report a failed read (today a timesheet warning can drop off Needs attention until the next refresh when only that read fails); and let `js/urgent.js` open the feed tile itself.

Not built: a switch for which tiles start open, hiding sections, swipe actions, dragging on Home itself. Not answered: field staff seeing only their own "not complete" jobs (everyone sees all of them today).
