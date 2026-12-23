# A53. Job page around the crew's day, Before you leave on Home, My Day and Stock on a phone (backlog item 197, built 24 Dec 2026, migration 20270221000000)

Cooper, 23 Dec 2026: on site what matters is photos, gear and times; the scope and the checklists must not be hidden and missed in the morning. Hours, pay, prices, stock counts and how a Site report saves are as they were.

## The job on a phone (up to 900 px)
- **Header:** J number and name, client and address, then Directions, Call and Email. The office keeps the stage box. "..." has Search, Go to quote, Edit stages, Schedule staff, Change address, and the status, stage, Q and ServiceM8 numbers.
- **The bar at the bottom,** on every tab: Photo, Gear used, Post, Clock in (blue), Clock out (red) or Switch, with Sparky at the end. Green counts: photos added today, and gear used today (saved, plus what waits on this phone). Photos still sending show on a line above it. A quote has Photo and Post, and Clock out for someone clocked in there. It goes away while a note is typed.
- **Open:** booking notes, the clocked in card (time so far, Packing, Travelling, On site, Stage, who else is here), the two crew lists, Installer summary. **Everything else is one closed line** in one card with what is in it: Disconnect and reconnect (a price list job's sheets and booking answers, crew too, from this build), Job notes, Photos today, Key people, Site reports, CCEW and equipment, Labour (office: Costs and labour), Other jobs and meetings, Job settings (office), Activity log. The office also gets Money above the tabs and Needs attention. The tabs did not change.
- **The two lists:** Before you leave is open and amber until every box is ticked; until then On site checklist is one line with its count. That opens by itself once the leaving list is done or empty, or the person is clocked in as On site. A finished leaving list is one green line.

## The job on a laptop
Four columns, each scrolling on its own: all the tasks; Installer summary, a price list job's sheets, Job notes, Key people; On site now, Photos today, Gear used today, Site reports; Needs attention, then one line each for costs, CCEW, other jobs and settings, then Latest activity (See it all puts the whole log in that column). Two by two under 1180 px. Everything above the tabs is as it was, "J5001 was merged into this job" sits across the top of the columns, and other tabs keep the Activity log at the side.

## The cards
- **Installer summary** (`js/job-summary.js`): Included (green heading), Not included (red), Watch for (amber), plain dots, so a green tick only means done on a checklist. A long one shortens Included and keeps the other two whole. One without those headings shows as plain text.
- **Job notes** (`js/job-note.js`): `projects.notes`, one note per job anyone on staff can change, moved here from Details. Saves a second after the last key; kept on the phone until it has. Two people at once: the second save writes nothing and shows both (`job_note_save`). Old copies (`project_note_copies`, newest 20 a job, one per person per 10 minutes, always one when most of it is wiped) can be put back. Never shown to a client. Every staff login can read it: no bank or email passwords.
- **Photos today and Gear used today** (`js/job-onsite.js`). Gear fills in when a report is saved; until then it is only on that person's phone, and the laptop's box says so.

## Gear used and clock-out
The button opens the same Site report (A43) at part 2, with parts 1 and 3 folded. **Save and keep adding** keeps it on the phone for clock-out. **Hold to save and complete report** takes a one second hold; a quick tap only says so. At clock-out the report also opens when gear is waiting unsaved on that phone, even if it was asked today already, and for the day it was added when the shift ends on a later one. Every other clock-out is the same.

## Home and My Day (`js/job-today.js`)
- **One card, only for someone booked on a job today with gear on its list;** otherwise Home is as it was. It has the J number and time (opens the job), the booking note, and the list to tick. A tick there is a tick on the job. The first job with something left is open, others are one line under it. All packed: one green line. From noon, once today is packed, tomorrow is one closed line. On a laptop it starts as one closed line. No signal: it tries again and never says packed.
- **My Day's clock-in box** (`js/my-day-clock.js`): booked today, today's bookings are a list with the first one with no time on it already picked, its stages under it, and the button says "Clock in to J5014". Something else, or nothing booked: search, recent jobs, + New job, and Quoting, Admin, Maintenance, TAFE and Training, with nothing picked for anyone and the button grey until something is. A booking with no job picks its own kind. Picking never clocks in by itself. Job briefs and Report an incident sit under the clock.
- My Day's task lists have a Before leaving group.

## Stock on a phone (`js/stock-phone.js`, `css/stock-phone.css`)
Search, then Scan a part, then Create PO, Stocktake and + Add material (office only). Suggest restock PO and Upload pricelist are one tap away. Stock checks and Stock purchase orders are one closed line each above the parts. Each part is one line; a tap opens the same Edit panel. The laptop is as it was.

## Sparky and the reminder
- Sparky knows Before you leave, and can add a task with steps and gear (`_shared/ai-actions.js`).
- `remind-before-leaving.js` sends one notification half an hour before a booked start when something is not ticked: per person, per job, per day. Not for a quote, someone clocked in there already, or on leave all day. It goes with Task reminders in Settings. Netlify runs it on the live site only, so the test site never sends it.

**How.** `project.html` has the mounts; `js/job-quick-bar.js` fetches the files above and draws the bar and the clock card; `js/job-tiles.js` makes the closed lines on a phone and a laptop (`data-in="<key>"` on a card says which line; a new card with none shows open in its column). **Lasting check:** `scripts/steps/keep/job-tiles-phone.js` as Admin and `scripts/steps/keep/home-phone.js`.

Decided against: fewer tabs or a "More" tab, a second gear screen or one-screen clock-out, a Gear used box on the phone, picking a job for someone with nothing booked.
