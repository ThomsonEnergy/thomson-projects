# PART M: Bugs & Updates board (open)

**How the board works (owner, 10 Dec 2026):** no approval step. Anyone submits a bug or idea on `bugs.html`; every report counts at once and is synced to `BUGS_AND_UPDATES.md` (`sync-bugs-to-repo.js`). A scheduled Claude task, **Daily bugs and updates plan** (about 5:45am Sydney, a fresh cloud session each day, Opus, effort high), reads the open reports from production (read only), ticks off any already built with a note, groups duplicates and writes one plan with the usual footer. It leaves a "Planned in the daily plan, <date>" comment on each report it planned, so the team sees it and it is not planned twice. The owner reads the plan in the Claude app and says yes or asks for changes in that session; nothing is built before that yes. The `approved_at` and `approved_by` columns on `bug_reports` are kept but no longer used. The planner writes its comments straight to `bug_report_comments`; the old `add-agent-comment.js` function and its `CLAUDE_AGENT_KEY` were removed.

1. **Timesheet approval** (Tier 2): each person's manager approves their timesheets and leave; Finance and above approve all.
2. **Archive or delete superseded documents** (Tier 2, bug): duplicate signed documents clutter an employee's file.
3. ~~**Gantt chart** (Tier 3)~~: built as A36 (item 92, 17 Nov 2026).

Done since last review: clock-out cost-centre slider (A1), overheads calculator (A24).
