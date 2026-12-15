# A40. Packing, travelling or on site

Built 15 Dec 2026 (item 141, migration 20270115000000), on `staging`. Every shift on a job says what it was spent on, so loading the ute, the drive and the work on site no longer read the same.

**The field.** `time_entries.activity`: `packing`, `travel` or `onsite`, default `onsite`. Every older shift, every ServiceM8 shift and every clock-in nobody tags is On site. Only time on a job carries one; office, TAFE and training time shows no buttons and is saved as `onsite`.

**Home and My Day (`js/clock-activity.js`).** While clocked into a job, Home's top line "Clocked into J7102 ..." is a link to the job, with three buttons under it: Packing, Travelling, On site, the current one lit. My Day's Clock card shows the same row and reads "Travelling to J7102 ... since 6:40am". Clocking in is unchanged and starts as On site.

**A tap (`set_shift_activity(p_activity)`, one database function, all or nothing, runs as the caller).** Ends the open shift and starts the next on the same job and stages at the same moment, tagged with the new activity. The moment is rounded to the quarter hour like every punch; a tap inside the quarter hour the shift started in only changes the tag, so a mis-tap leaves no zero length shift. A shift that began on an earlier Sydney day is cut at each midnight, as clock-out does.

**The break question counts the whole run (`shiftRunRows`, `saveBreakOnEarlierPiece`, used by `openClockOutModal`).** The unpaid break is asked at clock-out once a shift passes 6 hours and sits on one row, coming off that row's paid hours. A day cut into pieces is now one run: the 6 hours count from the first piece, and the break is saved on the piece it started in when that piece can hold it, else the longest piece. The Timesheets day editor keeps the break on one row the same way (where it already is while that block can hold it, else the block it started in, else the longest) and clears it from any other row.

**Where it shows.**
- Job page, Time tab (`js/job-time.js`): a Packing or Travelling tag on a shift that was not on site, and one line of totals (hours, and cost for Admin and Finance) under the people once any shift is tagged. Admin's Edit on a shift has "Spent on" (`admin-update-time-entry.js` takes `activity`).
- Timesheets: the tag on the day's row; the day editor has "Spent on" on every job block.
- Invoice actual costs (`_shared/job-actuals.js`, `js/project-invoice-actuals.js`): a travel or packing shift is its own row, named Travel or Packing on screen and on the invoice line, in both rate modes, charged at the job's normal rate. The Bill tick leaves it off the invoice (owner, 15 Dec 2026: "charge it normally but allow the invoicer to delete that time if needed").

**Unchanged.** Pay rates, Xero timesheets, LAHA nights, the stage split at clock-out (it applies to the piece being closed; earlier pieces keep the stages picked at clock-in).

**Not built.** The phone working it out from where it is (dropped for the owner's three buttons; possible once the app is wrapped with Capacitor). The "Clocked in now" card does not show the activity.

Done means and the click-through are in `scripts/steps/shift-activity.js`.
