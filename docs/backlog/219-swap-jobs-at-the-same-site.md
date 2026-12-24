# 219. Swap between jobs at the same site

**Status:** Approved 24 Dec 2026 (Cooper). Ready to build. Goes live only with 220.

**Stage:** ready to build

**By:** Cooper

**Summary:** The clocked in card lists the other open jobs at this site, a one second hold swaps the clock, and clock-out asks about them so a forgotten swap is fixed on the spot

**Build it now, ahead of the Hold (Cooper, 24 Dec 2026):** items 165 and 217 are still being built, but this only changes version numbers in `my-day.html` and `home.html`. Build 219 alone, leave their lines as they are, and take in the latest `staging` before merging. If a real clash turns up in the clock-out steps, stop and ask.

**The problem (Cooper, 24 Dec 2026):** several jobs for one client on one site. The crew are meant to swap as they go, forget, clock everything onto one and have to fix it later. "I don't want them to accidentally bump it and swap jobs."

**How swapping works today (checked in the code on `main` and `staging`, 24 Dec 2026)**
- Two ways in: **Switch job** on Home and My Day (recent jobs or a search, `openJobSwitchModal`), or open the other job and tap **Switch** (`js/job-quick-bar.js`). Nothing anywhere says another job is at the same address.
- Both run the whole clock-out first (`openClockOutModal` with `switchTo`): stage and time, the break (over 6 hours on that job), LAHA where approved, "How's the job?" (one person), the photo box, then "Clock into J7205", then the Site report. Up to seven screens.
- The new job only starts at the "Clock into" button near the end. Close the app before that and the person is clocked out of the first job and on nothing.
- The new job starts with no stage; it is asked at clock-out.

**How often (production, last 60 days):** 279 person days at a client's site; 8 had time on two jobs there; 46 had one job only while another job there is open (going by today's stages, so a guide: some were truly one job). Seven sites have two or more jobs on the go now, the biggest has six.

**Mock-up:** `docs/mockups/219/swap-phone.webp`. Names and jobs are made up.

## Plan

**1. Other jobs at this site**
- In the clocked in card on the job page, Home and My Day, under Packing, Travelling, On site: one row a job with its J number (a tap opens it), its name, who is on it now, and your time on it today. Not drawn when there are none. More than four scroll inside the card.
- Clocked in on one of them and looking at another: the job's own Switch button is the same hold.
- Not clocked in: the job page lists them as plain links, so the right one is picked at the start.
- **Same site** means the same client and the same address, ignoring capitals, commas and spacing (the biggest site is typed two ways today). Jobs only, never quotes, in Ready to Book, Job Booked, Job Not Complete, Awaiting Action or Awaiting Client Action, plus any you have time on today.

**2. Hold to swap**
- One second hold (`holdToConfirm(btn, fn, 1000)`), green fill. Let go early and nothing happens; a tap says "Hold for one second".
- Ends this job and starts the other at the same quarter hour, in one database step: both or neither. No gap, and nobody is left clocked out.
- One stage on the new job: picked by itself. More than one: "Which stage?", one tap, then it swaps. Cancel leaves the clock alone.
- Starts as On site. The card then says "Now on J7205 from 10:00 am. J7201 has 3h 0m."
- Swapped by mistake: hold the first job to go back. Inside the same quarter hour no time lands on the wrong job.
- Over 12 hours for the day still asks first (item 200). No signal: it says so and nothing changes.

**3. The questions wait for the real clock-out**
- A swap asks nothing about the job being left. At the last clock-out (or a switch to another site) "How's the job?", LAHA, photos and the Site report are asked once for each job worked there that day.
- **Item 218 follows this (Cooper, 24 Dec 2026):** its lock on Switch job does not apply to a same-site swap; its checkpoint covers every job worked there at the last clock-out. If 218 is not built yet, ask today's questions once a job instead.

**4. A forgotten swap is caught at clock-out**
- The Confirm clock-out screen asks "Did you also work on these here today?" with the other jobs as chips, none ticked. Tick one and the sliders used for stages today split the shift between the jobs. One job only: go straight past, no extra tap.
- Only shown when there is another open job at the site with none of your time on it today. Total hours never change, only which job they sit on.

**Switch job** for any other job stays as it is.

**For the builder**
- Migration (number picked at build, SQL shown to Cooper before production): `jobs_at_this_site(p_project_id)` and `swap_open_shift(p_project_id, p_stage_id)`, both security invoker, `search_path = public`, granted to `authenticated` only. The swap follows `switch_open_shift` (20270115000000): locks the open shift, rounds to the quarter hour, cuts at Sydney midnight, and only changes the row when it began in this quarter hour. It checks on the server that the job is at the same site and the stage is on that job.
- The shift being left must have a stage: filled in when the job has one, else asked with the same one tap list.
- New `public/js/site-swap.js`, mounted from `renderClockActivityButtons` so Home, My Day and the job page all get it with no page code. `hold-confirm.js` needs a colour and a title option (it is red and says "Hold to remove").
- `shiftRunRows` and `saveClockOutRunFixes` are per job today. Do not let a stage picked for one job land on another job's pieces.
- Any clock-in moves a Ready to Book job to Job Booked, as now.

**Done means**
- Clocked in on a job with two others at the site: all three show on the job page, Home and My Day. A job with none shows no list.
- Tap Hold to swap: nothing moves. Hold it one second: the card shows the new job, and Timesheets shows the first ending the minute the second starts.
- Swap to a job with three stages: one list, one tap, swapped. Cancel: still on the first job.
- Swap and swap back within the same quarter hour: Timesheets has no time on the second job.
- Turn signal off and hold: a plain message, still clocked in on the first job.
- Clock out after a swap: each job worked asks its questions once.
- Clock out without swapping, tick the second job, slide to 2 hours: Timesheets shows both jobs and the same total.

Touches: `public/js/site-swap.js` (new), `public/js/clock-activity.js`, `public/js/job-quick-bar.js`, `public/js/hold-confirm.js`, `public/js/supabase-client.js` (the clock-out steps), `public/css/job-tiles.css`, `public/home.html`, `public/my-day.html`, `public/project.html` (the three pages: version numbers only), one migration.

Overlaps: item 218 (Cooper, waiting on yes) changes the same clock-out steps: this goes first, in the same chat if 218 has its yes by then. Item 220 (Jasper, not planned in full) must go live with this or before it: this can be built and tested on `staging`, but the release chat holds it back until 220 is there. Item 217 (Cooper, building in `claude/funny-pascal-6xxy74`) and item 165 (Jasper, building in `claude/vigilant-cannon-x955i5`) touch `my-day.html`, which this only changes version numbers in. Built on item 197's clock card, on `staging`.

Kind: feature into `staging`; migration yes (two functions, no table); no money, stock or RLS. Pay rules do not change here: the break part is item 220.

Size: medium, 2 to 3 hours of chat build time, one PR.

Test on staging: staff@staging.test on a phone, with three jobs for one client at one address: clock in, tap then hold Hold to swap, clock out, look at Timesheets. No keys needed.

Simpler: nobody searches for the other job or goes through clock-out to swap, and hours are put right at clock-out instead of days later. Adds one manual step, the hold, because the app cannot know which job someone is working on.

Best model: Opus 5.5, effort xhigh, because it writes shifts in the database and changes the clock-out everyone uses.
