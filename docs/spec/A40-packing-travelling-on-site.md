# A40. Packing, travelling or on site

Built 15 Dec 2026 (item 141, migration 20270115000000), live 16 Dec 2026. Every shift on a job says what it was spent on, so loading the ute, the drive and the work on site no longer read the same, and a person changes that, or the stage they are on, without clocking out.

**The field.** `time_entries.activity`: `packing`, `travel` or `onsite`, default `onsite`. Every older shift, every ServiceM8 shift and every clock-in nobody tags is On site. Only time on a job carries one; office, TAFE and training time shows no buttons and is saved as `onsite`.

**Home and My Day (`js/clock-activity.js`).** While clocked into a job, Home's top line "Clocked into J7102 ..." is a link to the job, with three buttons under it: Packing, Travelling, On site, the current one lit. My Day's Clock card shows the same row and reads "Travelling to J7102 ... since 6:40am". Clocking in is unchanged and starts as On site.

**Stage on the fly (owner, 15 Dec 2026: "add a change cost centre one too so they can do it on the fly").** Under the three buttons, a Stage list with the job's stages (the same ones as the clock-in screen), the one the shift is on showing. Picking another moves the person onto it from that moment. Only drawn when the job has more than one stage. A shift on several stages at once shows them all until one is picked.

**A tap or a pick (`switch_open_shift(p_activity, p_stage_id)`, one database function, all or nothing, runs as the caller).** Ends the open shift and starts the next on the same job at the same moment, with the new activity or the new stage (the piece that ended keeps what it had). The moment is rounded to the quarter hour like every punch; a change inside the quarter hour the shift started in only changes the open shift, so a mis-tap leaves no zero length shift. A shift with no stage yet (clocked in by Switch job) takes the stage as it is, nothing is cut. A shift that began on an earlier Sydney day is cut at each midnight, as clock-out does. The stage must be one of the job's own.

**Several jobs at one site:** the list under these buttons and Hold to swap are A56.

**Clock-out treats the pieces as one run (`shiftRunRows`, `beforeClockOutSave`, used by `openClockOutModal`).**
- The unpaid break is asked at clock-out once a shift passes 6 hours and sits on one row, coming off that row's paid hours. The 6 hours now count from the first piece of the run (over midnight too), and the break is saved on the piece it started in when that piece can hold it, else the longest piece. An answer changed after a failed save in the same window takes the first one back off.
- Earlier pieces with no stage (clocked in by Switch job, which asks for the stage at clock-out) take the stage picked at clock-out.
- A page left open from before a change still holds the piece that change ended. Clocking out from it now stops with "This shift was already ended from another page" instead of writing over the closed piece and leaving the real shift running. Checked on the window's first save only, so tapping Save again after a save that dropped part way still writes the rest.
- The Timesheets day editor keeps the break on one row the same way (where it already is while that block can hold it, else the block it started in, else the longest; on the longest slice when a block is split across stages) and clears it from any other row, except a row already sent to Xero.

**Where it shows.**
- Job page, Time tab (`js/job-time.js`): a Packing or Travelling tag on a shift that was not on site, and one line of totals (hours, and cost for Admin and Finance) under the people once any shift is tagged. Admin's Edit on a shift has "Spent on" (`admin-update-time-entry.js` takes `activity`).
- Timesheets: the tag on the day's row; the day editor has "Spent on" on every job block.
- Invoice actual costs (`_shared/job-actuals.js`, `js/project-invoice-actuals.js`): a travel or packing shift is its own row, named Travel or Packing on screen and on the invoice line, in both rate modes, charged at the job's normal rate. The Bill tick leaves it off the invoice (owner, 15 Dec 2026: "charge it normally but allow the invoicer to delete that time if needed").

**Unchanged.** Pay rates, Xero timesheets, LAHA nights, the stage split at clock-out (it applies to the piece being closed; earlier pieces keep the stages they had). Clocking out in the same quarter hour as the last change still says "Clock-out must be after your clock-in time", as it does straight after clocking in: move the time on.

**Not built.** The phone working it out from where it is (dropped for the owner's three buttons; possible once the app is wrapped with Capacitor). The "Clocked in now" card does not show the activity. My Day's "since" is the start of the current piece, not of the day.

Done means and the click-through are in `scripts/steps/shift-activity.js`.
