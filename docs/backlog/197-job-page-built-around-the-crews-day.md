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
10. **Gear used** opens the site report's "What did you use" part at any time of day: say it, photo of the label, search, or tap a usual item. It is the same half-written report kept on the phone, so clock-out already has it.
11. **Clock-out is one screen, not up to four:** start, finish and break; then Photos, Gear used and Checklist, each green when done and amber with the button that fixes it; then What did you do. The overnight question only on a LAHA job, as now. Break, rounding, LAHA and stage split rules do not change. No photos, or no gear, takes one tap ("None today") so a blank is a choice and never a miss.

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
- Type "3 pole busbar", "label all switchboards" and "order the inverter" in the one box: they land in Before leaving, On site and Prejob / office.
- As staff on a phone at a job with "Before leaving" tasks: the list is open and amber at the top; tick them all and it is one green line with On site checklist on top.
- As staff with a booking today: Home shows that job and its list first, and ticking there ticks it on the job.
- Tap Gear used at 10 am, add a part, close the app, clock out later: the part is already on the clock-out screen, and is costed to the job once.
- Clock out with no photos: the line is amber with Take photo and None today; the shift cannot be saved without one or the other.
- A shift over 6 hours saves the same hours and break as it does today.
- On a laptop at 1440 wide the checklist, scope, photos, gear and needs attention are all on screen without scrolling.

Touches: `public/project.html` (mounts only), `public/js/supabase-client.js` (clock-out), `public/css/job.css`, `public/css/job-tiles.css`, `public/js/job-quick-bar.js`, `public/js/job-tiles.js`, `public/js/site-report.js`, `public/home.html`, `public/js/home-tiles.js`, `public/css/home.css`, `public/my-day.html`, `public/js/job-today.js` (new), `public/js/clock-out.js` (new), `netlify/functions/sort-job-task.js` (new), `agents/prompts/sort-job-task.js` (new), one scheduled function for the notification, one migration

Overlaps: item 169 (Jasper, on `staging`) changes `site-report.js`: part C waits for it or is built on top of it. Draft PRs 1158, 877 and 629 also change `home.html`, `my-day.html` and `supabase-client.js`; 936, 935 and 607 change `project.html`. Item 182 (paperwork follow-ups) is the office side of the same problem and is best built after this one.

Kind: feature into `staging`; migration yes (one check constraint). Part C touches clock-out, which feeds payroll, and stock through the site report: no rule changes, checked against today's hours.

Size: very large for one day, 6 to 7 hours of chat build time over 3 PRs (A with B, C, D).

Test on staging: staff@staging.test on a phone: Home, tick the list, open the job, Gear used, clock out. Then sales@staging.test on a laptop: the same job. Say it needs an AI key on the staging site; typing works without.

Simpler: nobody has to remember to look for the checklist, scroll for the scope, or type at the end of the day what they used in the morning. Adds one tap, "None today", because the app cannot know whether no photos was meant.

Best model: Opus 5.5, effort high, because it is mostly moving what exists; use xhigh for part C, it touches hours and stock.
