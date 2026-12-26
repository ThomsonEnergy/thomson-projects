# 227. Job rows as boxes

**Status:** Built 26 Dec 2026, on `staging`, with the job notes, hold to share and zoom work Cooper asked for in the same chat. Specs A50, A53, A04, A17, A35.

**By:** Cooper

**Where it came from:** Cooper, 26 Dec 2026, looking at the job page on a phone on the test site: the closed rows (Photos today, Key people, Site reports and so on) run together. Mock-up with three options, B picked: https://claude.ai/artifact/Dd5sYUgLzp4NBF4izY8aYs

**Summary:** Each closed row on the job Summary is its own box with a small gap, the open one outlined in blue, like the tiles on Home

**What changes (looks only, nothing moves and nothing is renamed):**

1. The one card round all the rows goes. Each row is its own box: the card colour, a border a touch brighter than now, 10 px corners, a 6 px gap to the next.
2. Row titles go semi-bold. The grey words on the right stay as they are.
3. The open row gets the blue outline Home's open tiles have, with a line under its title.
4. Closed rows are 44 px tall instead of 48, which pays for most of the gaps: the page is about 20 px longer with Job notes open.
5. On a phone the Activity log is a box like the rest, with the same gap, not joined to the card above.
6. The laptop's last column gets the same boxes, and both themes (dark and Navy Pro) use the theme's own colours, no fixed ones.

**Watch for:** an open row's title still sticks to the top while it is read, under the red Add now bar, and nothing shows through behind its rounded corners. A hidden row leaves no double gap.

Touches: `public/css/job-tiles.css` (the rows), `public/js/job-quick-bar.js` (the `?v=` of that file), `public/project.html` (the `?v=` of the quick bar script only). Specs A50 and A53 say the new look.

**Overlaps:** none building on the row styles. Items 201, 218 and 219 name the same files and are already on `staging`. Item 192 (Jasper, PR 1420) also changes `project.html`, but only the Variations panel. Build off `staging`: the rows are not on `main` yet.

**Kind:** feature, into `staging`. Migration no. Money, stock, RLS or payroll no.

**Size:** 0.5 to 1 hour, one PR.

**Done means:**

- On a phone, a job's Summary shows each closed row as its own box with a gap between, Activity log included.
- Tap Key people: its box gets a blue outline and opens. Tap it again: it closes and the outline goes.
- Open Job notes with a long note and scroll: the title stays at the top, clear of the red bar, with nothing showing behind it.
- As crew, the rows they do not get (Job settings) leave no empty box or double gap.
- On a laptop the last column shows the same boxes, and the page reads properly in Navy Pro too.
- `scripts/steps/keep/job-tiles-phone.js` still passes.

**Test on staging:** Test Admin on a phone, open any job, Summary, scroll to the rows, tap two open. Then the same job as a crew login. No keys needed.

**Simpler:** a person can see at a glance where one row ends and the next starts, so there is less chance of tapping the wrong one. No toggle and no manual step.

**Best model:** Sonnet 5.5, effort medium, because it is a small, well-specified change to one stylesheet.
