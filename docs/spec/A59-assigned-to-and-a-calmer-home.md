# A59. Assigned to, and a calmer Home (backlog item 225, migration 20270305000000)

Cooper, 25 Dec 2026: Needs attention listed everything open in the business to everyone (65 lines, one of them his). Now each quote and job has one person with the next step, and Home shows each person their own work first.

## Assigned to

- **The button** (`js/assigned-to.js`) is under the name on every quote and job: "Assigned to: You". Pick an active Admin, Finance or Sales person, add a note if wanted, "Hand to Nathan". They get a notification that opens it, and the note is an ordinary post in its feed. Crew see the name only. An option on another quote goes with that quote.
- **New quote** has the same pick, so an enquiry is made into a quote and handed over in one go. If the hand over fails the quote is still made and says so.
- **Quotes** shows the name on each row and filters by person (`/quotes.html?person=<id>` or `others`).
- **Never blank.** A new quote or job starts on whoever made it, a job from a quote on the quote's person. Empty `projects.assigned_to` means "whoever owns bookings", so the owner can change in Settings and every job follows. Someone who leaves: theirs count as the bookings owner's. Pages read the column `next_step_person`, never `assigned_to`.

## To book

- A job that moves into Ready to Book or Not Complete goes to the bookings owner by itself, from any screen (trigger `projects_zz_next_step`). A hand over made after that stays until the next such move, and through a booking that is undone. A second failed visit brings it back to the bookings owner.
- **Settings > Quoting Defaults > Bookings:** who books jobs, and who covers when they are on leave. While the first is on approved full-day leave the jobs show on the cover's list. Nothing is moved, so nothing has to be put back.
- **Book** opens the Schedule with that job picked (`/schedule.html?book=<job id>`). Late in the week the tap sheet offers next week's days too.
- A not complete job that is booked again is left out, later the same day too.

## Needs attention (`js/home-attention.js` reads, `js/home-steps.js` draws)

- **Yours first:** To book, Quotes to finish, your tasks (late first, ticked off on the line, Undo for a moment), your timesheet, a contract ready to sign. Longest waiting on top; each group scrolls inside itself. The count is your own lines only, "All done" at zero, and never "All done" when a check could not be read.
- **Red** is past the days quiet limit in Settings, or past a date.
- **"Nathan has 3 to book, oldest 2 days"** shows for the bookings owner. Not done as expected (spec A57) is as it was.
- **Office:** one line for each type of everyone's work, with how many, the oldest and how many are late. Admin sees every type; Finance and Sales the ones they had. A tap opens the list, the one thing when there is only one, or unfolds when no page lists them. A leave line opens at that request.
- **Crew** see only the not complete jobs they clocked time on, and no office lines.
- Which invoices count as overdue is unchanged (14 days after sending): that is item 195.

## Every tile scrolls inside itself

- **Company feed** too: about 60% of the screen on a phone, with My link under it. Back, a comment notification and + Post all move the box.
- **On a computer the page never scrolls.** Columns are 30, 34 and 36%. Waiting on us fits what is in it up to a third of the column; To book always shows at least four jobs and takes any extra height first; My link shows in full where there is room and My schedule takes the rest, 14 days ahead (7 on a phone).
- **Grips** (`js/home-size.js`) between two tiles in a column make one taller, height only. Double click is back to standard. Kept for the person as a share of the height in `profiles.ui_prefs.home_sizes`, so it fits any screen. No grips on a phone.

Database: `assign_project()` hands over, `my_next_steps()` is the list, `bookings_owner()` works out who books today.

Not built (Cooper, 25 Dec 2026): a "Gone quiet" group on Home for quotes and jobs at the other stages. The Pipeline's activity dots and days quiet (spec A44) already show that.
