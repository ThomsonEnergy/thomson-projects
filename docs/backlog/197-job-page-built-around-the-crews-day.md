# 197. Job page built around the crew's day: checklist, scope, photos, gear, times

**Status:** Planned 23 Dec 2026 (Cooper), mock-ups sent, waiting on yes, with the Before leaving rule below.

**Stage:** waiting on you

**By:** Cooper

**The problem (Cooper, 23 Dec 2026):** the job page is busy. On site what matters is photos logged, gear used logged and times right. The scope (installer summary) and the checklists must be easy to see: "you don't want them to be hidden and missed in the morning when they are leaving because they didn't notice it".

**What the app shows today (production, read only, 23 Dec 2026):**
- Last 30 days: 98 days worked on a job (a job on a day), 49 of them with no photo added that day.
- Since the site report went live (17 Dec): 20 of those, 12 with a report, 5 with any gear on it.
- 49 of the 98 had a Prejob task still open that was made before that day (some are office tasks, the app cannot tell them apart).
- On site tasks made in 60 days: 91, 17 ticked. 79 are given to nobody, so they never show under "Your scheduled tasks" on My Day.
- 43 of 230 shifts on jobs were put in more than an hour after they started.
- On a phone the job is 9 (crew) or 11 (office) closed tiles that all look the same. Tasks is one of them, closed. Gear used has no button of its own. Home does not show a job's checklist at all.

**Plan:**

Part A, the job page on a phone:
1. **Header in three lines:** J number and name, client and address, then Directions and Call. The stage is a small chip for the office. Email, search and the rest go in "...".
2. **Checklists are never folded while something is open.** "Before you leave" is first, amber with its count, until every box is ticked. Then it is one green line and "On site checklist" takes the top. Ticks right there.
3. **What we are doing** (installer summary, included and not included) is open under the checklist, "Read it all" for the rest.
4. **A bar at the bottom under the thumb on every tab:** Photo, Gear used, Clock in or out, with today's counts, and Sparky in its own place so it covers nothing. It replaces the six button row. Post moves to Feed.
5. **Clocked in:** a card with the time so far and Packing, Travelling, On site (today only on Home and My Day).
6. **Photos today and Gear used today** show on the page. All the rest is one short list, not tiles. The office gets the same page, with what needs attention at the top and its own lines in the list.
7. **Tabs:** Job, Photos, Documents, Feed, More.

Part B, the morning:
8. **Home and My Day** open with today's booked job, its "Before you leave" list to tick there, Directions, and Clock in to that job. From the afternoon, tomorrow's job shows with how many are left.
9. **One phone notification** half an hour before the booked start, only when something on the list is not ticked.

Part C, gear and clock-out:
10. **Gear used is a second door to Jasper's Site report, nothing more** (Cooper, 23 Dec 2026: "I don't want to change the work flow Jasper has implemented"). The button opens the same Site report screen (built 151, spec A43) at part 2, What did you use. Add the part, tap Later. The report already keeps itself on that phone for the day, so at clock-out it opens as it does now with those parts in it. Same screen, same questions, same Save, same stock and costing.
    **Quick tiles in part 2 (Cooper, 23 Dec 2026, mock-ups 8 to 11):** the one addition to Jasper's screen, above his search box, so it is there from Gear used and at clock-out. His search, Say it, label photo, places, drum question and Save stay.
    - Tiles to start with: Conduit, Saddles, Cable, RCBO, Breaker, Isolator, GPO, Switch, Light, Junction box.
    - Tap one, then pick what it is: common sizes (Conduit 20, 25, 32, 40, 50) or Custom, then only the choices that matter for that part (kind, curve, poles, gangs, colour), how many, and from where. The size is never picked for them, so a wrong one is not added by habit.
    - The picks find the real Stock item: one match is used, several are listed to choose from, none goes in as a typed part, the way the report does it now (New, office will price it). It is always named the same way ("25 mm solar conduit"), so the same part is not made twice. Stock today (322 items) has 8 conduit, 7 RCBO, 13 breaker and 27 GPO or socket items but only 25 and 40 mm conduit and one saddle, so some picks start as New.
    - **Cable asks for the kind first, then what fits it (Cooper, 23 Dec 2026, "it can be 3 phase / 4C+E", mock-ups 12 and 13):** Flat TPS: 2C+E or 3C+E. Orange circular: 2C+E, 3C+E or 4C+E (marked "3 phase"). Building wire: colour, no cores. Solar DC: single or twin. Data: Cat 6 or Cat 6A. Then size (1.5 to 35 or Custom) and how much. Custom on cores too. The Stock match must agree on cores as well as size: 6 mm 2C+E and 6 mm 4C+E are never swapped, and Stock's own spellings all count as the same ("4 Core & Earth", "4C&E", "4C+E").
    - Breaker and Isolator ask 1, 2, 3 or 4 pole the same way (3 pole marked "3 phase").
    - **Lengths or metres (Cooper, 23 Dec 2026, mock-ups 9, 12 and 13):** How much has a switch with the units that fit the part: conduit and duct lengths or metres, cable metres or whole roll, saddles and fixings each or box, everything else just a number. It opens on the unit that person last used for that tile, and the other shows underneath ("6 m, same as 1.5 lengths of 4 m"). The report shows what they typed.
    - **The app turns it into the unit Stock counts in, before the save.** Stock is mixed today: 25 mm conduit is counted by the 4 m length, "2.5mm2 flat 100M" by the roll (8), "50mm Aluminium XLPE Per Metre" by the metre (600), and no cable is set to the Cable (by the drum) kind. Typing 18 against a roll item takes 18 rolls and costs the job 18 rolls, which the report allows now. The length is read from the item's name (4 Metre, L4M, 100M, Per Metre); where the name does not say, the line is flagged for the office, never guessed. The part lengths of the matched items are listed for Jasper to check once before it goes live, because they set job costs.
    - Edit tiles: each person drags, removes and adds their own, and changes a tile's sizes. Saved on their login (`profiles.ui_prefs.gear_tiles`, no migration), Back to standard restores the starting set.
11. **Clock-out and the rest of the Site report stay exactly as they are.** The one-screen clock-out (mock-up 5) and the new gear screen (mock-up 4) are dropped.

Part D, the laptop:
12. Four columns: checklist, the job (summary, notes, key people), today on site (clock, photos, gear, site reports), the office (needs attention, then one line each for the rest, latest activity). Empty groups and explanations go. 15 tabs become 8 and More. The money strip is not touched.

**What goes in "Before you leave" (Cooper asked, 23 Dec 2026):** not the whole Prejob / office group. About 170 of those were made in 60 days: a big share are "Follow up PO ..." lines, plus ordering, paying and booking. The crew's own ones sit among them, mostly given to nobody ("Bring SMA crimper", "Grab gear on job shelf", "Bring multimeter and IR tester", "contact Tom when going to the job"). Suggested, waiting on Cooper's yes:
- On site hides gear too (Cooper, 23 Dec 2026): "3 pole busbar", "2 x 50A 3 pole cb", "4 gang black", "F connectors and tool" sit beside work like "Label all switchboards". Most have no word like "bring", so a word rule alone would miss them.
- A group of its own, **Before leaving**: gear to bring and things to do before driving off. It is the amber list. Prejob / office stays for the office, On site is only work done there.
- **One box to type in, sorted by itself.** The AI reads each new line (and each line of a pasted list) as gear or leaving, on-site work, or office, and puts it in that group, with one tap to move it. The app's own tasks and PO follow-ups are never sorted: they stay where they are.
- **Not sure, or no signal or key: a line typed for the crew goes in Before leaving.** An extra line in the morning costs a glance, a missed one costs a drive back.
- Open tasks in Prejob and On site are sorted once the same way. Cooper sees that list before it runs.
- Needs one small migration (`job_tasks_task_type_check` takes a new `leaving` value), a small function and prompt, and an eval set made from real lines.

**Done means:**
- Cable, Orange circular, 4C+E, 6: only 4 core items are offered from Stock, never the 2 core one.
- Conduit 25 solar, Metres, 6: the report says 6 m and 1.5 comes off a 4 m item in Stock. Cable 2.5 flat, Metres, 18: 0.18 of a 100 m roll is taken and costed, not 18 rolls.
- Gear used, Conduit, 25, Solar, 2, Add: the Stock item is on the report. Conduit, Custom, 63: "63 mm conduit" is on it as New. Remove a tile on the phone: it is gone on the laptop too, and only for that person.
- Type "3 pole busbar", "label all switchboards" and "order the inverter" in the one box: they land in Before leaving, On site and Prejob / office.
- As staff on a phone at a job with "Before leaving" tasks: the list is open and amber at the top; tick them all and it is one green line with On site checklist on top.
- As staff with a booking today: Home shows that job and its list first, and ticking there ticks it on the job.
- Tap Gear used at 10 am, add a part, tap Later, close the app, clock out on the same phone: the Site report opens as today with the part in it, and it is costed to the job once.
- Clock out without touching Gear used: every screen is the same as before this build, apart from the tiles in part 2.
- A shift over 6 hours saves the same hours and break as it does today.
- On a laptop at 1440 wide the checklist, scope, photos, gear and needs attention are all on screen without scrolling.

Touches: `public/project.html` (mounts only), `public/js/supabase-client.js` (`?v=` of `site-report.js`), `public/css/job.css`, `public/css/job-tiles.css`, `public/js/job-quick-bar.js`, `public/js/job-tiles.js`, `public/js/site-report.js`, `public/home.html`, `public/js/home-tiles.js`, `public/css/home.css`, `public/my-day.html`, `public/js/gear-tiles.js` (new), `public/js/job-today.js` (new), `netlify/functions/sort-job-task.js` (new), `agents/prompts/sort-job-task.js` (new), one scheduled function for the notification, one migration

Overlaps: item 169 (Jasper, on `staging`) changes `site-report.js`: this only adds the tiles and an option to open it at part 2, so build on top of 169's copy. Draft PRs 1158, 877 and 629 also change `home.html`, `my-day.html` and `supabase-client.js`; 936, 935 and 607 change `project.html`. Item 182 (paperwork follow-ups) is the office side of the same problem and is best built after this one.

Kind: feature into `staging`; migration yes (one check constraint). Stock and job costs yes, through the lengths and metres sum (the Site report's own save is untouched): backup before release. No RLS or payroll, clock-out is untouched.

Size: large, about 7 hours of chat build time over 2 PRs (A, B and C, then D).

Test on staging: staff@staging.test on a phone: Home, tick the list, open the job, Gear used, clock out. Then sales@staging.test on a laptop: the same job. Say it needs an AI key on the staging site; typing works without.

Simpler: nobody has to remember to look for the checklist, scroll for the scope, or remember at the end of the day what they used in the morning. Adds no switch.

Best model: Opus 5.5, effort high, because it is mostly moving what exists; xhigh for the lengths and metres sum, it sets stock and job costs.
