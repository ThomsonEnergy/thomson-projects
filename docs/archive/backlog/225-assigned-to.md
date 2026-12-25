# 225. Assigned to and a calmer Home

**Status:** Built 25 Dec 2026, on `staging`. Goes live with or after items 206, 218 and 220. Spec A59.

**By:** Cooper

**Summary:** Every quote and job shows who has the next step, bookings land on Cooper by themselves, and Needs attention lists your own work first with one line per type for the rest

Cooper, 25 Dec 2026: "Is it user friendly or too data heavy?", then "I will convert a lot of enquiries to quotes and hand them over to Nathan. You will need to have an assigned to button", "I need to own all the bookings", "Nathan books some things", "No pattern to Nathan, Jasper will also book while I'm away".

**What is there now** (production, read only, 25 Dec 2026)
- Needs attention lists everything open in the business to everyone in the role. About 65 lines for Cooper, one of them his own; about 108 for Jasper, 43 of them tags (item 206 moves those). All 13 not complete jobs show to all 11 people.
- Own tasks are one line, "10 tasks assigned to you", with no word that 8 are overdue.
- 26 draft quotes: created by Cooper 11, Jasper 10, Nathan 5. Who created it is not who has to finish it, and nothing on a quote or job says who does. `projects.sales_contact_id` is the client's sales contact, not staff.
- 13 jobs are Ready to Book and do not show in Needs attention at all. 13 are Not Complete, one of them already booked again.
- On a laptop nothing is folded or red. Invoices, leave and contracts open a whole page, not the thing.

Mock-ups, on the real test site pages with made-up jobs: `docs/mockups/225/home-phone.webp`, `home-laptop.webp`, `home-laptop-dragged.webp`, `home-laptop-sizes.webp` and `home-monitor-sizes.webp` (the standard sizes, drawn before the two fixes in 18), `feed-phone.webp`, `assigned-to.webp`.

## Plan

**Assigned to: who has the next step**
1. **A button at the top of every quote and job,** "Assigned to: You". Tap, pick an active Admin, Finance or Sales person, add a note if wanted, "Hand to Nathan". They get a notification that opens the quote, with the note in it, and it moves from one list to the other. The note is kept as a normal line in the quote's feed (not a tag, so nothing lands on the yellow tile). Crew see the name, not the button.
2. **Also on New quote,** so an enquiry is turned into a quote and handed over in one go.
3. **Never blank.** It starts on whoever makes the quote or job. One the app makes itself (a portal request, a crew member's own new job) starts on whoever owns bookings. Someone who leaves: theirs count as the bookings owner's.
4. **The Quotes list** shows the name and has a filter by person.

**To book**
5. **Every job that reaches Ready to Book or Not Complete goes to Cooper by itself,** from any screen. The quote keeps its own person, so the line says "Quoted by Nathan".
6. **Book** opens the Schedule with that job already picked in the Find a job box (item 207). Once it is booked, by anyone, the line goes.
7. **Hand one to Nathan** with the Assign button on the line (the word is on it on the phone too: Cooper could not tell what a head on its own was). Cooper keeps one line: "Nathan has 3 to book, oldest 2 days". There is no pattern to what Nathan books, so nothing goes there by itself.
8. **While Cooper is on approved full-day leave, they show on Jasper's list,** and go back when it ends. Nothing is moved, it is only who sees them, so there is nothing to switch back. Who owns bookings and who covers are two names in Settings.
9. A Not Complete job that already has a later booking is not listed. The crew's reason shows where there is one.

**Needs attention**
10. **Yours first:** To book, Quotes to finish, your tasks (each on its own line, late ones first), your timesheet. Longest waiting on top. Each group shows about three and a half lines and the rest scroll inside the tile (Cooper: "scroll to see more"), so there is no Show all button and the page never grows. The half line shows there is more; at the end of the list the page scrolls on as normal.
11. **Red means late, by the limits already in Settings** for days quiet (`company_settings.pipeline_quiet_days`): over 3 business days for a draft quote or Ready to Book, over 7 for Not Complete. A task is red once its date has passed.
12. **Office, one line per type** (Admin; Finance and Sales see the types they see today): "8 quotes with others, oldest 6 days, 2 late", invoices, variations to bill, leave, contracts, licences, other people's timesheets. A tap opens that list, already filtered, or the one thing when there is only one. This is how Cooper and Jasper see something stuck with someone else.
13. **The number on the tile counts your own lines only.** At zero it says "All done".
14. **Only what the person can act on.** Crew see a not complete job only if they clocked time on it. "Your contract is still being prepared" goes; "ready for you to sign" stays.
15. **Tick off a task on the line.** Leave opens at that request: approving stays on Timesheets, where the payroll side is.

16. **The Company feed scrolls inside its own tile too** (Cooper, 25 Dec 2026), so a long feed never pushes the page down. On a phone the open tile is about 60% of the screen high, the heading stays on top and My link stays in reach below; writing a post is at the top of the box. On a laptop the heading and the post box stay put and only the posts scroll. At the end of the box the page scrolls on as normal.

**Home on a computer: every tile scrolls inside itself, and can be dragged taller** (Cooper, 25 Dec 2026)
17. **The page itself never scrolls.** Each column fills the window and its tiles share the height: My schedule and My link on the left under the shortcuts, Waiting on us and Needs attention in the middle, the feed on the right. Headings and the post box stay put; the lists under them scroll.
18. **Standard sizes** (Cooper's yes, 25 Dec 2026). Columns 30%, 34% and 36% wide (today about 30, 30 and 40), so job names fit beside Assign and Book. Heights set themselves:
    - Waiting on us fits what is in it, up to a third of the column, then scrolls. Empty, it hides as now. Needs attention takes the rest.
    - To book always shows at least four jobs, and gets any spare height in Needs attention. On a small laptop the tile then scrolls to reach the Office lines, which matter least.
    - My link shows in full first; My schedule takes the rest and reads 14 days ahead in place of 7, so the space is used. A phone stays at 7 days.
    - The feed is the full height.
19. **Drag to make a tile taller.** A small grip sits in the gap between two tiles in a column. Drag it up or down; the tile on the other side gives up the room. Height only: the column widths are fixed (Cooper: "Don't make it drag wider just taller"), and the feed has its column to itself, so it is already full height. It lights up under the mouse. No tile goes smaller than its heading and about two lines, so none can be lost.
20. **It is remembered for that person** on every computer, as a share of the height, not a size, so it fits a laptop and a big monitor. Double click a grip and that gap goes back to standard.
21. **The help sentences come off** (under Waiting on us, the feed and the shortcuts): they take the room of a line of work. They stay as the tip on the heading.
22. A window too short to give every tile its smallest size scrolls the column, as today. Phones have no grips.

**The first day:** open quotes start on whoever created them and the jobs to book on Cooper. Cooper goes through his 11 quotes once and hands over Nathan's.

**Left out on purpose:** snooze or dismiss (that is how things get lost), settings for what shows, AI ranking. "Waiting on us" stays its own card above, because those are customers.

**For Jasper, not in this build:** the invoice line only folds into one here. Which invoices count as overdue is wrong (item 195).

## Done means

1. As admin, turn a lead into a quote and pick Test Sales as Assigned to. Test Sales gets a notification, opens the quote from it, and it is in their Needs attention, not the admin's.
2. On an existing quote tap Assigned to, pick another person with a note, Hand to. The name changes, the note is in the feed, the Quotes list shows the name and filters by it.
3. Move a job to Ready to Book as a field login (finish its last required task). It is on the bookings owner's list, with "Quoted by" the right person.
4. Tap Book: the Schedule opens with that job picked. Book it, go Home: the line is gone.
5. Hand a job to another person: it leaves the list and the "has 1 to book" line shows. That person books it and the line goes.
6. Give the bookings owner approved leave for today: the cover sees the list. Take the leave off: it goes back.
7. On a phone open Company feed and scroll: the posts move inside the tile and My link stays below it. Open a job from a post and go Back: same post. Tap a comment notification: it lands on that comment. On a laptop the post box stays put while the posts scroll.
8. On a computer the Home page itself does not scroll and every tile does. At 1440 x 900 To book shows four jobs and My link shows in full; with seven waiting, Waiting on us stops at a third of the column and scrolls. Drag the grip under Waiting on us up: Needs attention grows and more jobs show. Nothing drags sideways. Reload, and log in on another computer: same sizes. Double click a grip: back to standard. Drag a grip as far as it goes: the tile keeps its heading and two lines.
9. As staff: only not complete jobs they worked on, and no office lines. With five or more to book, the list scrolls inside the tile and the tile stays the same height. On a phone every row is one tap wide enough for a finger and the names can be read.

## For the build chat

- **Database:** `projects.assigned_to` (to `profiles`, on delete set null, indexed), `assigned_by`, `assigned_at`; `company_settings.bookings_owner_id` and `bookings_cover_id` (indexed). Names go in as data on production and staging, not in the code.
- **One before insert or update trigger on `projects` sets the default and the hand to bookings.** Triggers run by name: it must come after `aaa_guard_projects_writes` (or a field login finishing a job is refused for changing the column), `projects_job_booked_gate` and `projects_stage_rules` (they change the stage), so name it `projects_zz_next_step`. It acts only when the stage changes into `ready_to_book` or `job_not_complete`, so a hand over to Nathan stays.
- The job is its own row (`source_quote_id`), so "Quoted by" is the quote's `assigned_to`. A job starts on the quote's person until it is ready to book: do it in the trigger, then `create-job-from-quote.js` (money) is not touched.
- **Handing over is one function,** `assign_project(project, person, note)`: checks `is_pricing_role()` and that the person is active Admin, Finance or Sales, saves, posts the note, calls `create_notification` (a new kind, on by default, in `notification_channel`). The trigger's own moves send nothing.
- **The list is one read,** `my_next_steps()`, for the caller only: their open quotes and jobs to book (cover worked out there on the Sydney date from `leave_requests`), days waiting in business days, and what others have. Leave out `alternative_of` and merged rows. `pipeline_stage_changed_at` is empty on jobs that last moved before 21 Dec: use the last `activity_log` stage move, else `created_at`. `job_activity` (item 160) already counts business days: reuse it.
- `home-attention.js` keeps the reads and the order; the button is its own file, `js/assigned-to.js`, used by the job page, Home and New quote. The rows match the tag tile's (`js/tag-light.js`). On a phone Assign is a 48 px button, the person icon with the word under it, so the name has room (see the mock-up).
- `schedule.html?book=<job id>` is new (today `?job=` only works on the plan view): it opens the Week view with the job picked in `schedule-find-job.js`.
- The feed in its own box: everything that moves the page to a post now has to move the box as well. That is Back to the same post (`js/tiles.js` scrolls the window), landing on a comment from a notification (`js/land-on.js`, already `scrollIntoView`), + Post, and a refresh while someone is part way down. The box shrinks when the phone keyboard is up, so the reply box stays in sight.
- Computer tiles: a new `js/home-size.js` (grips, shares, save) with its look in `css/home.css`, only from 901 px. It saves to `profiles.ui_prefs.home_sizes` (own row, other keys kept, the way `home-tiles.js` saves `home_tiles`), so no new column. Keep it to Home: `.page-cols` in `style.css` is used by other pages. Pointer events, not HTML drag; the grip takes the arrow keys too. A tile that hides (Waiting on us, My link) takes its grip with it. Never a scroll box inside a scroll box: in Needs attention the groups scroll and the tile does not, except on a window too short for four jobs and the rest, where the tile scrolls too.
- Dates in the list read "19 Oct 2026" (moved here from item 196, fix 11, so the two do not wait on each other).
- 10 open jobs and quotes have nobody as creator: they start on the bookings owner.
- Branch off `staging`, which has 206, 208, 209, 218, 221, 222 and 223 (Home changed in most of them), and keep all of it: they all changed `home-attention.js`, and the "Not done as expected" group stays as built.

Touches: `public/project.html`, `public/settings.html`, `public/css/home.css`, `public/home.html`, `public/js/home-attention.js`, `public/js/home-feed.js`, `public/js/tiles.js`, new `public/js/home-size.js`, new `public/js/assigned-to.js`, new `public/js/settings-bookings.js`, `public/new-project.html`, `public/quotes.html`, `public/schedule.html`, `public/js/schedule-find-job.js`, `scripts/steps/keep/home-phone.js`, one migration (three columns on `projects`, two on `company_settings`, one trigger, two functions, `notification_channel`), `docs/spec/A45-short-home-page-on-a-phone.md`

Overlaps: items 206, 218, 221, 222 and 223 (Cooper, on `staging`: Home; this builds on top of them, so it goes live after them), item 182 (Cooper, draft PR 1389). Item 197 (building, `project.html`), items 113 and 114 (`new-project.html`, not started), PRs 935 and 1158 (Jasper: `new-project.html`, `settings.html`).

Kind: feature into `staging`; migration yes; money, stock and payroll no; RLS no new table, but one new function that writes to `projects`.

Size: large, 4.5 to 6 hours of chat build time, 3 PRs (Assigned to and To book first, then Needs attention and the feed, then the computer tiles).

Test on staging: admin@staging.test as the bookings owner and sales@staging.test as the other person: hand a quote over, book a job from the line, then staff@staging.test for the crew's view. No outside keys needed.

Simpler: nobody has to work out whose a quote or a booking is, remember which jobs still need booking, or read past 60 lines that are somebody else's. One manual tap is added, Assigned to, because the app cannot know who a quote is meant for; forgotten, it stays with whoever made it. Two names in Settings, set once. The grips are a choice, not a step: the standard sizes work without touching them.

Best model: Opus 5.6, effort xhigh, because a trigger on every quote and job decides whose work it is.
