# 200. Check with the person when a day goes over 12 hours

**Status:** On `staging` 24 Dec 2026, waiting on Cooper's test. What was built: spec A52. No migration.

**Stage:** on staging

**By:** Cooper

**Check this plan before building (Cooper, 23 Dec 2026).** It was planned on Opus 5.6 at medium effort and is to be built at high or above, so read it as a careful draft, not as settled fact. Before writing any code: read the pages, functions and tables it names on `staging`, and check that the files are right, nothing on the live page is missing, the figures and sums still hold, and the Done means can really be clicked. Look hardest at: every place hours are saved (the pop-up must be on each), days cut into pieces, and shifts over midnight. Fix small slips in this file and carry on. If something changes what people see, a price, stock or hours, tell Cooper in plain words and wait for his answer. What he decided stands.

**Found when the plan was checked against the code (24 Dec 2026):** three things the plan missed or had wrong. (1) The Packing, Travelling, On site and Stage buttons also end a shift (`switch_open_shift`), and so does a TAFE day added beside other time: both ask now. (2) Edit on the job's Time tab only changes the times of ServiceM8 shifts; our own are changed in the Timesheets day editor, which is where a manager sees the person's name. (3) A shift from an earlier day cannot be finished on that day in the clock-out window, so Change the times gives a link to that day on Timesheets.

**Summary:** Saving more than 12 hours for a day asks "Is that right?" first, so a forgotten clock-out or a wrong time is caught by the person who knows

Cooper, 23 Dec 2026: "if someone is booking a time that is over 12 hours then send a little pop to confirm their hours are correct".

**What is there now:** nobody is asked. The job's Time tab puts a "Long shift" badge on a shift over 12 hours after it is saved (`js/job-time.js`). Sparky refuses over 16 hours, a manager's edit refuses over 24. Read-only count from production, last 90 days, 353 person-days with time: 10 single shifts over 12 hours (longest 15.8), 25 days whose shifts add up to more than 12.

**The plan**

1. One pop-up, one shared function, one number (12, the same one the Time tab badge uses). It says the hours, the day and the times: "12 h 45 min on Wed 23 Dec, 6:00 am to 6:45 pm. Is that right?" Two buttons: **Yes, that's right** saves exactly what was entered; **Change the times** goes back with everything still filled in and nothing saved.
2. It adds up the whole day, start to finish of every shift before the break comes off, so a long day split over two jobs, or by Switch job, is caught too. Exactly 12 hours does not ask.
3. It asks at the moment of saving, wherever a finish time is saved: Clock out (Home, My Day, the job page), Switch job when the shift being closed is already over 12 hours, the day editor on Timesheets (Add missed entry and the Fix button open it too), and Edit on the job's Time tab. An office person changing someone else's day sees that person's name in it.
4. Sparky: its confirm card says the same line before the time is added. Its 16 hour limit stays.
5. One ask per save. It never blocks: a real long day is one extra tap. It is not asked again when a day already confirmed is saved with the same hours or fewer.
6. Nothing else changes: hours, breaks, stage splits, overnight answers, rates and the Xero push work and save as now. No answer is stored, so no migration.

**Done means**

- Clock out of a shift started 13 hours ago: the pop-up shows the right hours. Change the times goes back to the clock-out with the break and stages still picked, and the shift is still running.
- Yes, that's right saves it once, with the same times and break as entered.
- On Timesheets, two shifts of 7 hours on one day ask; one of 12 hours exactly does not.
- An 8 hour day never sees it, on any of the places above.
- A manager editing someone else's 13 hour shift on the job's Time tab sees that person's name in the question.

Touches: `public/js/supabase-client.js` (clock-out, switch job), `public/timesheets.html`, `public/js/job-time.js`, `netlify/functions/_shared/ai-actions.js`, a new small `public/js/long-day-check.js`

Overlaps: item 169 (`supabase-client.js`, on `staging`), item 197 (the clock buttons on the job page call the same clock-out, so they get it by themselves), item 199 (`timesheets.html`, one batch once it has its yes). Can be built before any of them.

Kind: feature into `staging`; migration no; money, stock, RLS and payroll no (it only asks before the same save as today; if the build finds it has to change how hours are saved, that part goes to Jasper).

Size: small, under an hour of chat build time, one PR.

Test on staging: log in as staff@staging.test, Timesheets, tap a day, put 5:00 am to 6:00 pm, Save: the pop-up asks. Tap Change the times, make it 3:00 pm, Save: it does not ask.

Simpler: nobody has to spot a wrong long day at payroll. It adds one tap on a real long day; it cannot be automatic because only the person knows if the hours are true.

Best model: Opus 5.6, effort high, because it sits in front of every place hours are saved.
