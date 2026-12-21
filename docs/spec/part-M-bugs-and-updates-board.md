# PART M: Bugs & Updates board (open)

**How the board works (owner, 10 Dec 2026):** no approval step. Anyone submits a bug or idea on `bugs.html`; every report counts at once and the page rewrites `BUGS_AND_UPDATES.md` on `main` on every submission, edit, status change and comment (`sync-bugs-to-repo.js`). A Claude scheduled task, **Daily bugs and updates plan** (5:46am Sydney every day, a fresh cloud session, phone notification), reads that file, takes the reports new or commented in the last 24 hours, checks each against the code, groups duplicates and writes one plan with the usual footer, with an "Already built, tick these off" list first. The owner reads it in the Claude app and says yes or asks for changes in that session; nothing is built or changed before that yes. Scheduled tasks cannot carry the Supabase connector in this organisation, so the planner does not write to the database: ticking reports off stays a click on the page (or a chat that has the connector). The `approved_at` and `approved_by` columns on `bug_reports` are kept but no longer used; the old `add-agent-comment.js` function and its `CLAUDE_AGENT_KEY` were removed.

**Reports named and planned by page (21 Dec 2026, item 164):** a plan written from a report names it in the item file as `record 1a2b3c4d` (the first 8 characters of its record id), so the Build board (spec A42) knows it has a plan and stops listing it under Reported. The board groups the reports with no plan by the page their words name (`docs/PAGE_WORDS.json`), and the planner plans a whole group in one plan when it plans one of its reports (the board's Copy gives the line with the titles and record ids). Both rules are in the scheduled task's prompt.

**Plans in progress come first (owner, 15 Dec 2026):** before planning a report, the daily planner checks open backlog items (waiting on yes, planned, Building in), unmerged branches, open PRs and the owner's chats from the last week. A report that overlaps one of them is listed under "Adds to a plan in progress" with the backlog item, branch or PR, never planned again on its own; the owner builds it in that chat. The rule is in the scheduled task's prompt.

1. **Timesheet approval** (Tier 2): each person's manager approves their timesheets and leave; Finance and above approve all.
2. **Archive or delete superseded documents** (Tier 2, bug): duplicate signed documents clutter an employee's file.
3. ~~**Gantt chart** (Tier 3)~~: built as A36 (item 92, 17 Nov 2026).

Done since last review: clock-out cost-centre slider (A1), overheads calculator (A24).
