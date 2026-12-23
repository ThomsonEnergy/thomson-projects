# 189. Last 5 jobs in search

**Status:** Built 23 Dec 2026, on `staging` for release night. What was built: spec A49. No migration.

**Stage:** on staging
**By:** Cooper

**Build with:** items 181 and 187 in one chat (batch 181, Cooper, 23 Dec 2026), all from `staging`. Order: 187, 189, then 181. All three move the `supabase-client.js` version number, so change it once.

**The problem (Cooper, 23 Dec 2026):** Search everything in the top bar starts empty every time, so going back to a job means typing it again. "Having a history in the search bar on the top right for the last 5 jobs searched could be convenient."

**What exists (read from the code 23 Dec 2026):** `js/global-search.js` shows nothing until 2 letters are typed and remembers nothing. `profiles.ui_prefs` already holds each person's Jobs page columns, so the list has a home and needs no migration.

**Plan:**
1. Click the empty search box (or the search icon on a phone, or Ctrl+K): a "Recent" list drops down with the last 5 jobs or quotes that person opened from the search, newest first, in the same rows as the results. Typing swaps it for results; clearing the box brings it back.
2. A job goes on the list when it is opened from a "Jobs & quotes" result. Opening it again moves it to the top, never twice. A merged job is kept as the job it was merged into.
3. Only the job ids are saved, in `profiles.ui_prefs.recent_jobs`, so the list is the person's own and follows them from laptop to phone. Names and numbers are read fresh each time under their own login, so a quote that became a job shows its J number, and a job that was deleted or they can no longer see drops off.
4. The save reads `ui_prefs` again first and changes only its own key. `js/jobs-columns.js` already saves that way, so neither wipes the other's. A click leaves the page straight away, so the pick is held on the device and saved when the next page loads.
5. Arrow keys work on the list as they do on results. Enter with nothing typed and nothing highlighted does nothing, so nobody lands on a job by accident. With no history yet, no list shows.

**Done means:**
- Search a job, open it, click the empty search box: that job is at the top under Recent.
- Open six different jobs from the search: the latest five show, newest first. Open the third one again: it moves to the top and shows once.
- Log in as the same person on a phone, tap the search icon: the same five are there. A different login sees its own list.
- Change the columns on the Jobs page, then open a job from the search: both are still there after a refresh.
- Type two letters: results replace the list. Clear the box: the list is back.

Touches: `supabase-client.js` (one version number), `js/global-search.js`, `home.html` (version number) and the same version number on every other page that loads `supabase-client.js`.

Overlaps: none on `js/global-search.js`. `supabase-client.js` is also changed in `claude/vigilant-cannon-x955i5` (165, Jasper) and `claude/sharp-sagan-z0ozfc`; here it is only a version number.

Kind: feature. Migration no. Money, stock, RLS or payroll no.

Size: Small, under 1 hour, 1 PR.

Test on staging: the admin login, search and open two jobs, then click the empty search box. No keys needed.

Simpler: nobody retypes a job they were just in. No toggle and no manual step.

Best model: Sonnet 5.5, effort medium, because it is a small, fully specified change in one script.
