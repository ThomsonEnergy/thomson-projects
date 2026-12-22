# 158. Schedule page easier to read at a glance

**Status:** Built 22 Dec 2026 (Cooper, record dc60dbad), live 22 Dec 2026 (release PR 1053). What was built: spec A37. Changed 23 Dec 2026: the Week track is fixed at 6:00 to 4:00 and no longer widens.

**Stage:** live

**By:** Cooper

**The problem (Cooper, 20 Dec 2026):** the Clocked in now panel takes a lot of room so the chart is smaller, and on the Week view every booking fills the whole day cell, so a 3 hour job and an 8 hour day look the same.

**Answers (Cooper, 20 Dec 2026):** a full day cell covers 6:00 to 4:00; each booking keeps its own line; hours booked per cell; a slimmer Day board. Clocked in now: already one line on Schedule (item 123 B5, PR 916, 20 Dec); the Team page keeps the full card (Cooper, 21 Dec).

**Plan:**
1. **Clocked in now: done by item 123 B5 (PR 916, 20 Dec 2026).** Schedule has the one line with the list dropping down on a click; the Team page keeps the full card (Cooper, 21 Dec). Nothing left here.
2. **Week view bars sized by hours** (`schedule-week.js`): each day cell is a 6:00 to 16:00 track. Each booking keeps its own line with its time and J number, but the bar starts at its start time and is as long as its hours (8 hours fills 80 percent of the cell, 3 hours 30 percent), in time order, so gaps show as empty space. A booking before 6:00 or after 16:00 widens that week's track so it still fits. Leave and grey Not available time are sized the same way (a full day of leave fills the cell). Too short for the text: the text runs past the bar's end in the muted colour, never hidden.
3. **Hours booked per cell**: a small total in the cell's corner ("5h", "8h" in green for a full day, red over 10h). Also on the phone list beside each person. Grey Not available and leave are not counted as booked.
4. **Slimmer Day board** (`schedule.html`): rows from 52 px to about 38 px and the name column tighter, so more people fit without scrolling; the hours run 6:00 to 16:00 by default and widen by themselves when a booking falls outside (today 5:00 to 20:00 always). Taps on a phone stay finger sized (the phone list is unchanged).

**Done means:**
- On Schedule, Week view, a 3 hour booking is visibly about a third as long as an 8 hour one, and a person with one short job shows an empty gap and "3h".
- The Day board fits more rows on a laptop screen than before, and a 5:30 start still shows.
- Drag, right click menu and click to open still work on the Week view.

Touches: `schedule.html`, `schedule-week.js`, `motion.js` (velocity tilt), `build-board.html` (version number only).

Overlaps: none open (checked 22 Dec 2026: no branch or PR changes `schedule.html` or `schedule-week.js`; items 4, 101, 116 and 122 name `schedule.html` but none is building).

Kind: feature into `staging`, no migration, no money, stock, RLS or payroll.

Size: small to medium, about 1 hour, one PR.

Test on staging: sales@staging.test. Schedule > Week: book one person 3 hours and another 8 hours on the same day, see the bars and the "3h" and "8h" totals; drag one booking to another day; Schedule > Day: count the rows on screen, add a 5:30 start and see the hours widen. No keys needed.

Simpler: nobody has to open a booking to see how long it is or add up a person's hours in their head. No new setting or step.

Best model: Opus 5.5, effort high, because it is page code on two files with no migration, money or stock.
