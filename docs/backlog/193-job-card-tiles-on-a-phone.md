# 193. Slim tiles on the job card (and the quote) on a phone

**Status:** Planned 23 Dec 2026, waiting on yes (which parts: A only, or A, B and C).

**Stage:** waiting on you
**By:** Cooper

**The ask (Cooper, 23 Dec 2026):** use the Home page's small closed tiles on the job card on a phone, so it is not a really long scroll. Phone only, the laptop has the space. Say where else it should go. Mockups: https://claude.ai/artifact/Y7nfBTkEW3R8rWJR6r56V2 (private to the `sales@` Claude account).

**Measured 23 Dec 2026 (staging, 390 by 844 phone, whole page height):**

| Page | Height | Screens | Verdict |
|---|---|---|---|
| Quote being built (one test quote) | 10,771 px | 12.8 | Yes, part B |
| Job Summary, office (J5007) | 5,086 px | 6.0 | Yes, part A |
| Job Summary, crew (J5002) | 3,893 px | 4.6 | Yes, part A |
| Overheads | 3,107 px | 3.7 | No: laptop work, filled in top to bottom |
| Settings, My Profile | 2,844 px | 3.4 | Yes, part C |
| Timesheets, office | 2,811 px | 3.3 | Yes, part C (crew 1.6) |
| Prebuilds | 1,670 px | 2.0 | No: laptop work |
| My Day | 1,449 px | 1.7 | No: all of it is what the crew are there for |
| Lists (Jobs, Invoices, Clients and so on) | about 844 px empty | 1 | No: a list is meant to scroll |

The client card already has its tile (spec A47). On the job, about 215 px of money boxes and a loose Go to quote button push the tabs to 680 px down for the office, and the Activity log sits under every tab. Live jobs run longer than the test ones: 100 open jobs, all with an installer summary, 48 with notes, up to 50 open tasks.

**Plan (phones only, up to 900 px; the laptop stays as it is):**

**Part A, the job card**
1. **The same tile as Home:** title, count, one line that says what is inside, all closed when the job opens, one open at a time. The open tile's top line sticks under the quick buttons, so closing it never means scrolling back up. Back from another page returns to the same tile.
2. **What never folds:** the quick buttons, the amber booking notes, and who is on site now (one line, only when someone is).
3. **Money:** the seven boxes become one tile above the tabs, "$15,120 left to invoice of $16,800". Pricing roles only, on every tab, as now. Go to quote moves into the "..." menu.
4. **Office order:** Needs attention (red count), The job (notes, installer summary, pre-quote answers), Tasks, Key people, Site reports, CCEW and equipment (with the handover details), Costs and labour (progress, estimate against actual, the two splits, labour budget), Other jobs, meetings and warranty, Job settings (commercial agreement, merge, job type), Activity log.
5. **Crew order:** The job, Tasks, Key people, Site reports, CCEW and equipment, Labour (hours only, no dollars), Other jobs and meetings, Activity log.
6. **Needs attention only shows when something does,** and each line opens the tile or tab that fixes it. The merge button and the agreement picker leave that card on a phone, because they are settings, not problems.
7. **+ Add on Tasks and + Report on Site reports work from the closed tile.** On a phone a task group with nothing in it is not drawn.
8. **Activity log** is one closed tile at the foot of every tab.
9. **Links still land:** the job search, a task notification or a jump to equipment opens the right tile first, then goes to the line.
10. A half-typed task, serial number or reason stays when its tile is closed. A tile whose read failed says so on its closed line, never "none".

Expected: office about 1.4 screens, crew about 1.1 (from the mockups, to be measured in the build).

**Part B, building a quote:** the client card and the five steps become tiles with a green tick when done and one line each ("2 stages, $8,450.00"). It opens on the first step not finished. The step buttons at the top go on a phone, the tiles do that job. A field that stops a save or a send opens its step and goes to it. Autosave is not touched.

**Part C, two small pages:** Settings, My Profile (six tiles, a missing licence shows red) and Timesheets (your own week stays open, the rest are tiles).

How: the open, close, one at a time, sticky and Back code moves out of `js/home-tiles.js` into a shared `js/tiles.js` with `css/tiles.css`; Home keeps only its order, feed and refresh, and looks the same. `js/job-tiles.js` groups the cards and writes the closed lines from what the page has already read. `project.html` takes wrappers only, no new inline code (page budget).

Decided against: a setting for which tiles start open, or each person's own order on a job (one obvious layout, nothing to set up); tiles inside the other job tabs (Details, Cost Centres: live jobs average 1.2 stages, and they are about 2 screens before the Money and Activity tiles shorten them).

**Done means (on a phone):**
- Admin opens a job: every tile closed, the tabs on the first screen, the page under 1.5 screens. Money opens to the same seven figures as the laptop.
- Staff open the same job: booking notes showing without a tap, no dollars anywhere, about one screen.
- Open CCEW and equipment, then Tasks: the first closes. Scroll down in an open tile: its top line stays under the quick buttons and one tap closes it.
- Needs attention, tap No CCEW uploaded: the CCEW tile opens at the upload button. Upload it: the count drops.
- + Add on the closed Tasks tile adds a task and the count goes up. Search this job for a task: its tile opens at that task.
- Quote: opens at the first unfinished step; fill it and its tick turns green; Send with something missing opens the step that needs it. On a laptop the job, quote, Settings, Timesheets and Home look as they do now.

Touches: `public/project.html`, `public/settings.html`, `public/css/job.css`, `public/css/tiles.css` (new), `public/css/home.css`, `public/js/tiles.js` (new), `public/js/job-tiles.js` (new), `public/js/home-tiles.js`, `public/js/job-quick-bar.js`, `public/home.html`, `public/timesheets.html`.

Overlaps: item 192 (Jasper, waiting on yes) changes the Variations tab in `project.html` and `css/job.css`, a different part. Part B: item 99 (planned) and draft PR 629 (item 113, Hot Water) change the quote steps, so whichever is second re-checks them. Draft PRs 935 and 936 touch `project.html`. None is building on the job Summary.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll (figures and the Xero push are shown and folded, not changed).

Size: Large, 6 to 8 hours over 2 PRs. Part A 3 to 4 hours (PR 1), parts B and C 3 to 4 hours (PR 2).

Test on staging: admin@staging.test on a phone, open J5007, tap each tile, use the job search, press Back; staff@staging.test, the same job; sales@staging.test, open a draft quote. No keys needed.

Simpler: no long scroll to find one card, no scrolling back up to close it, one look says what the job is waiting on, and a quote says which step is next. No toggle and nothing to set up.

Best model: Opus 5.5, effort high, because it is known tiles on pages of known shape with no database change, but everyone opens a job every day.
