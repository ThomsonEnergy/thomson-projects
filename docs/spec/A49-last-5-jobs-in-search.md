# A49. Last 5 jobs in search (backlog item 189, built 23 Dec 2026, no migration)

Click the empty Search everything box (the magnifier on a phone) and the last 5 jobs opened from it are there under Recent, newest first, once each. `public/js/global-search.js`.

- Kept per login in `profiles.ui_prefs.recent_jobs`, so the laptop and the phone show the same five. Saving it leaves the other settings in `ui_prefs` (Jobs page columns) alone.
- Typing two letters replaces the list; clearing the box brings it back. Enter on the list with nothing picked does nothing. No signal: no list.
- A job merged since shows as the job it went into; a deleted one drops off.
- Only jobs opened from the search count, not ones opened from the Jobs page or a link.
