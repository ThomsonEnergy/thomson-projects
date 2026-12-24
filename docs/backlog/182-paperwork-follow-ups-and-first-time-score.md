# 182. Job paperwork: ask for what is missing, and a "first time" score

**Status:** Saved for later 22 Dec 2026 (Cooper).

**Stage:** idea

**Item 218 comes first (Cooper, 24 Dec 2026):** it stops a job being marked complete with paperwork missing and keeps who marked it in `job_wrapups`. Check this plan against it before building: part A's line on the invoice panels is now item 218's ready to invoice pill beside the job number, and Ask is there too.

**The problem (Cooper, 21 Dec 2026, record d6bc4c34):** at invoicing Cooper often chases the crew for photos, the description of works or the materials, which slows the invoice, and nothing records how often or who. He asked for tick boxes at the invoicing step (photos, description, materials, other), a "complete first time" percentage per person by date and job type, as a KPI and for a team bonus.

**Saved for later (Cooper, 22 Dec 2026):** this may be used for a bonus scheme where things are tracked and a counter goes up and down with performance. When bonuses, KPIs, scores or crew performance come up, whoever is planning, offer this item as part of that plan. Still to decide then: what moves the counter up and down and by how much, per person or per team, when it resets, what it pays, and who sees it. The plan below is whole and can be the first thing the counter counts (a job done first time up, a follow-up down); check it against the code again before building. Item 154 has the bonus rules agreed so far (quarterly, team, through payroll).

**What exists:**
- The site report (item 151, spec A43, live 17 Dec 2026) asks what was done and used at clock-out, and is required on do and charge jobs. It is the main cure; this item catches what still slips through and measures it.
- Item 154 (crew scorecard) is where scores, targets and the bonus live. This item is its first number, built on its own. Its rules apply here: each person sees their own numbers, four weeks of measuring before any target, a bad number is first a question about the system.
- Invoices are made in two panels: `js/invoice-claim.js` (quoted) and `js/project-invoice-actuals.js` (do and charge).
- Production, 22 Dec 2026: 51 jobs had a work invoice made in 60 days: 19 have no photo in TEops and 23 no materials recorded (some are ServiceM8 jobs whose photos are over there). 17 had three or more people on them, so "everyone on the job" would blame the wrong person often. 20 jobs are at Ready to Invoice: 4 with no photos, 13 with no materials.

**Plan:**
Part A, ask and answer:
1. **A line at the top of both invoice panels**, and on the job at Client Handover and Ready to Invoice: "Photos 12, Site report yes, Materials none recorded", with one button, **Ask the crew**. New file `js/job-followup.js`.
2. **Asking is the record.** Ask the crew: tick Photos, Description of works, Materials, Other (a short note), tap who, Send. They get a phone notification and it is logged. No separate box to remember to tick. "Who" lists everyone who clocked on to the job; one person on it: already picked. Several: nobody is picked, so the choice is deliberate.
3. **"I already asked them"** on the same panel records it without a notification, for a call or a chat on site. (The one manual step: the app cannot hear a phone call.)
4. **What the person sees:** the notification and a red bar on My Day, "Cooper needs photos for J7074", with the button that does it (camera, or the site report). It stays until done.
5. **It closes itself:** a photo added to the job closes Photos; a site report saved or changed closes Description and Materials; Other has a Done button. The asker is told "Guy added photos to J7074" with a link back to the invoice. "It's already there" sends it back to the asker with a note, and the asker can take the ask back, which removes it from the score.
6. **A nudge first, not counted:** when a job reaches Client Handover or Ready to Invoice with no photos, or a do and charge job with no site report, the last person who clocked on gets one automatic reminder. Only an ask from a person counts. Only jobs with time on them since this went live.
7. Nothing stops an invoice being made.

Part B, the score:
8. **First time:** a job counts once, when its first invoice that is not a deposit is made. For each person who clocked on to it: first time unless they were asked for something. Being on the job when someone else was asked does not count against them.
9. **Each person** sees one line on My Day: "This month: 9 of 10 jobs first time". Under 5 jobs it is only ever "3 of 4", never a percentage.
10. **Admin** gets a Paperwork section on the Team page: each person's jobs, first time percentage and what was missing most, by month, quarter or dates and by job type; tap a person for the jobs. No other role sees anyone else's score.
11. Starts from the day it goes live. No old jobs are scored. No targets for four weeks. The bonus itself stays in item 154 (quarterly, Jasper's yes of 21 Dec 2026); this gives it a figure.

Decided against: ticking boxes after the fact (a second step that gets forgotten on busy days), counting the whole crew or only the job lead, blocking the invoice, a league table the crew can see, a photo checklist per job type (later, once the numbers show what is missed).

**Migration (SQL shown to Cooper before it runs anywhere but the preview):** new table `job_followups` (job, person, items, note, asked by, asked at, in person, done at, taken back at), with an index on every foreign key. RLS: a person reads their own rows, pricing roles read all, "Active staff only", no direct writes. Functions: `ask_job_followup` and `take_back_followup` (pricing roles), `answer_job_followup` (the person asked), `job_first_time` (own row, or everyone for Admin). Triggers: close on a new photo or site report; the nudge on the stage change. No money or stock.

**Done means:**
- (A) Open Invoice on a job with no photos: the line says so. Ask the crew, Photos, pick a person, Send: they get the notification and a red bar on My Day.
- (A) They add a photo: the bar goes, and the asker is told with a link to the job.
- (A) Move a job with no photos to Ready to Invoice: the last person on it gets one reminder, and it does not count in the score.
- (B) Two people on a job, one asked: the one asked is not first time, the other is. Take the ask back: both are.
- (B) Admin sees everyone on the Team page and can pick dates and a job type; a staff login sees only its own line and is refused the rest by the server.
- An invoice can still be made with things missing.

Touches: `public/project.html` (one mount), `public/js/invoice-claim.js`, `public/js/project-invoice-actuals.js`, `public/my-day.html`, `public/team.html`, `public/js/job-followup.js` (new), `public/js/first-time-report.js` (new), `public/js/site-report.js`, one migration.

Overlaps: item 181 (quick buttons on a job, waiting on Cooper) also changes `project.html`, a different part. `project.html`: draft PRs 935, 936, 877, 629 and 607; this adds one line there and the page has 3 KB of budget left, so everything is in the new files. `my-day.html`: PRs 877 and 629. Item 154 (Jasper's, not planned yet) will reuse the table and the score; build this first.

Kind: feature into `staging`; migration yes; a new table with RLS yes; no money, stock or payroll.

Size: large, 4 to 5 hours of chat build time, two PRs: part A about 3 hours, part B 1.5 to 2 hours.

Test on staging: sales@staging.test opens Invoice on a job and asks staff@staging.test for photos; staff@staging.test on a phone sees the bar on My Day and adds one; admin@staging.test opens Team, Paperwork. No keys needed.

Simpler: no phone calls to chase and no list of who was chased; the crew get one button that does the job, often before anyone has to ask. Keeps one manual tick, "I already asked them", because the app cannot know about a call.

Best model: Fable 5.2, effort xhigh, because it is a new table with RLS, triggers and a person's score in one build (Opus at max where the account has no Fable).
