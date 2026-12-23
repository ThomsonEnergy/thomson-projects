# A52. Timesheets: your own week made plain, and a check on days over 12 hours (backlog items 199 and 200, built 24 Dec 2026, no migration)

Cooper, 23 Dec 2026: make Timesheets easier for the crew, and "if someone is booking a time that is over 12 hours then send a little pop to confirm their hours are correct". How hours, breaks, stages, leave and pay are worked out is not touched.

**Your timesheet this week (`js/my-week.js`).** One block a day, the week's hours at the top (start to finish of every closed shift, unpaid breaks off, the same sum as Team timesheets). Days with nothing in are one quiet line; today and days to come show their booking. Every day still opens the day editor with a tap. On a phone the week arrows and This week sit on one line.

- **A missed day is amber with + Add,** and "1 day to fix" shows at the top. A day is missed only when all of these are true: it is over (Sydney date), it had a job booking on the Schedule, and it has no time (a ServiceM8 shift counts as time), no approved whole day leave and no public holiday, and the booking was not inside "Not available" time ("Not in till 9am" before a 9 am start hides nothing). If the leave, bookings or holidays could not be read, nothing is called missed.
- **+ Add** opens the day editor with a block per job booked (two when another job sits in between), the job and its first booked start filled in and the finish blank with an amber box, so booked hours never become paid hours by a tap. The line at the top says what time it was booked until. Nothing is saved until Save. It uses the same filling in as Sparky's timesheet link.
- **A day that is over needs a finish time to save,** for everyone, whoever's day it is ("Put in when you finished"). It used to save as still clocked in. Today still saves without one, and so does a night shift that is still running after midnight (left as it was, under 16 hours old), so the rest of that day can be corrected without ending it.

**Over 12 hours asks "Is that right?" (`js/long-day-check.js`, one rule and one pop-up).** It says the hours, the day and the times. **Yes, that's right** saves exactly what was entered; **Change the times** saves nothing and goes back with everything still filled in.

- It adds up every shift that Sydney day, start to finish before the break comes off, so two jobs or a day cut into pieces count together. A shift over midnight is also counted in one go ("13 hours in one go, Tue 22 Dec, 9:00 pm to Wed 23 Dec, 10:00 am"). Exactly 12 hours does not ask.
- It asks once per save, and not again when a day already that long is saved with the same hours or fewer. The answer is not kept.
- **Where:** Clock out and Switch job (Home, My Day, the job page); the Packing, Travelling, On site and Stage buttons, which also end a shift; the Timesheets day editor (also from Fix, Answer, Team timesheets and Sparky's link); + TAFE day and TAFE on My Day, when the day already has other time; Edit on a ServiceM8 shift on the job's Time tab (the only shifts whose times change there). An office person sees the name of whose day it is. Sparky's own confirm card says the same line, and its 16 hour limit stays.
- **A shift that began on an earlier day** cannot be finished on that day from the clock-out window, which only takes a time today. After Change the times it gives a link that opens that day on Timesheets.
- It never blocks: if the check cannot load or read the other shifts within 5 seconds, the save carries on.
- The "Long shift" badge on the Time tab uses the same 12.

The TAFE day moved out of `js/supabase-client.js` into `js/tafe-day.js` (Timesheets and My Day only), so no other page got heavier. Not built, for Jasper: a booked day with no time under "Timesheets need fixing" (items 108 and 195).

**Past bookings stay on the Schedule (Cooper, 24 Dec 2026).** Opening a past day in the Day view used to delete every booking nobody had clocked on to, which also took the amber off that person's Timesheets. Now nothing is deleted:

- **"(no time yet)", amber:** the person has no time in at all that day. **"(no time on this)", quiet grey:** their time that day is on something else. Neither is said on whole day leave, a public holiday, inside "Not available" time, or when the time could not be read. Admin, Finance and Sales see it for everyone, others only on their own bookings. Time put in later turns it green with its real times by itself.
- These bookings cannot be dragged or stretched (Timesheets reads them). Right click, Delete still takes off one that was never going to happen.
- **Client portal, "Earlier visits" and the plan's booked days:** a past job booking counts only for people with time on that job that day, so a client never sees a visit nobody made.
- **"Did not start" reminder (7am run):** a past booking with no time on the job does not count as a start; one from today on does, wherever it falls.
- **Also follows from keeping them:** a job with such a booking cannot be deleted or changed to a quote until the booking is taken off, and the automatic site manager (`_fill_job_site_manager`) still counts it, as it always did until the office opened that day.
