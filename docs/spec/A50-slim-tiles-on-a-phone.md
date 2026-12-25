# A50. Slim tiles on a phone: job card, quote, My Profile, Timesheets (backlog item 193, built 23 Dec 2026, no migration)

Cooper, 23 Dec 2026: use the Home page's small closed tiles on the job card, so it is not a really long scroll, and wherever else it helps. Phones only (up to 900 px); a laptop is as it was.

- **A tile closes only when it is tapped,** on all four pages: two can be read against each other (Cooper: most of all on a quote). Home stays one at a time (spec A45). An open tile's top line stays on the screen while it is read, so closing it never means scrolling back up. Back opens the same tiles at the same place; a fresh visit starts closed.
- **What a closed tile says** is read off what the page has already loaded. A read that failed says so, never "none" or 0. Half-typed text stays when a tile is closed.
- **The job, changed by item 197 (spec A53):** Tasks and The job are no longer tiles (the crew lists and Installer summary are open), the rest are slimmer lines in one card, and a laptop has them in its last column. As built by item 193, office order: Money (above the tabs, on every tab), Needs attention, The job, Tasks, Key people, Site reports, CCEW and equipment, Costs and labour, Other jobs, meetings, warranty, Job settings, Activity log. The crew get no Money, Needs attention or Job settings, and Labour is hours only. Booking notes never fold, and who is on site is one line, only when someone is.
- **Needs attention** shows only when something does (no CCEW, tasks overdue or required before scheduling, purchase orders to receive or with a bill to decide, a possible double up on the site reports, labour over budget). Each line opens the tile or tab that fixes it.
- **+ Add on Tasks and + Report on Site reports** work from the closed tile. The job search opens the right tile first. Go to quote is in the "..." menu.
- **Building a quote** (`js/quote-tiles.js`): the client card and the five steps are tiles with a green tick when done. It opens on the first step not finished. The row Client, Info, Visit, Price, Scope, Send stays at the top: one tap goes to that step at the place last looked at in it, a second tap goes to its start. A step that would not save, or that the ready to send check is waiting on, opens by itself. A missing licence is fixed in Settings, so it moves nowhere.
- **Settings > My Profile** (`js/profile-tiles.js`): a licence missing, expired or asked for again is a red count, named on the line; the red Add now bar opens it.
- **Timesheets** (`js/timesheet-tiles.js`): the person's own week stays open, the rest are tiles.

**How.** `js/tiles.js` and `css/tiles.css` are the shared tile (Home uses them too, with `oneAtATime`). The page's own cards are moved into the tiles, so every id and button is the same one; turning a tablet to the laptop layout puts them back. A card says which tile it belongs in with `data-in="<key>"` (and `data-at` for its place in it). On the job a new card with no `data-in` shows open under the tiles. The tile files are fetched on a phone only: by `js/job-quick-bar.js` on the job (it waits 3 seconds at most, then draws the plain cards and folds them when the files land), by `js/page-tiles.js` on Settings and Timesheets. Bump `?v=` for `tiles.js` and `tiles.css` in both of those and in `home.html`.

**Page heights** (staging, 390 by 844): J5007 for the office 5,086 to 1,336 px, J5002 for the crew 3,893 to 978, Settings as Admin 2,844 to 996, Timesheets as Admin 4,614 to 1,561.

**Lasting check:** `scripts/steps/keep/job-tiles-phone.js` (run it with `scripts/smoke.js --steps` as Admin whenever the job or the quote changes).

Decided against: a setting for which tiles start open, each person's own order on a job, tiles inside the other job tabs, and tiles on Overheads, Prebuilds, My Day or the lists (measured, see the item).
