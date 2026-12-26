# A56. Swap between jobs at one site (backlog item 219, built 25 Dec 2026, migration 20270228000000)

For one client with several open jobs at one address: a crew member moves the clock between them with one hold, and a forgotten swap is put right at clock-out. **Live only together with item 220** (the break question counting the whole day, not one job).

**Same site** (`jobs_at_this_site`, worked out in the database): same client and same address, ignoring capitals, commas and spacing (`site_address_key`). Jobs only, never quotes: Ready to Book, Job Booked, Job Not Complete, Awaiting Action, Awaiting Client Action, and any job the person has time on today.

**Other jobs at this site** (`js/site-swap.js`, drawn under Packing, Travelling and On site by `js/clock-activity.js`): on the job page, Home and My Day. One row a job: the J number (a link), its name, who is on it now, the person's own time on it today. Not drawn when there are none; more than four scroll in the card. Not clocked in on that job: the job page shows the same list as links.

**Hold to swap.** One second, with a green fill. A tap or a short hold only says "Hold for one second". Looking at another job at the site while clocked in, that job's own Switch button is the same hold.
- `swap_open_shift` ends one shift and starts the other at the same quarter hour, both or neither, as On site. The page moves to the new job and says "Now on J7205 from 10:00 am. J7201 has 3h 0m."
- One stage picks itself, more than one is a list with one tap, Cancel leaves the clock alone. If the job being left has time with no stage on it, that is asked too, because clock-out will not.
- A shift tapped under 7 and a half minutes ago only changes job, and so does one swapped straight back in the same quarter hour, so a mistaken swap leaves no time behind. A job left with no time on it today goes back to Ready to Book; one with time stays Job Booked.
- No signal: it says so and nothing changes. An answer lost after it saved is asked for again, never swapped twice. Over 12 hours still asks first (A52).

**Clock-out** (`openClockOutModal`, `siteSwap.clockOut`).
- LAHA, How's the job?, photos and the Site report wait for the real clock-out, or a Switch job to another site, then come once for each job worked there. A job asked about already that day on that phone is not asked again unless there is new time on it.
- "Did you also work on these here today?" lists the site's jobs with none of the person's time today, none ticked. Ticking one shows the sliders. Only On site time is shared, the total never changes, and the last job listed takes the last of the time. A break stays in one piece.
- `share_shift_at_site` moves the time in one step after the clock-out has saved. If it does not save, the person tries again or leaves it all on the first job, and the total is right either way.

**Switch job** for any other job is as before; its search moved to `js/switch-job.js`, loaded on the first tap.
