# 158. Schedule page easier to read at a glance

**Status:** Planned 20 Dec 2026 from Cooper's Bugs & Updates idea "Schedule page improvements" (record dc60dbad). Waiting on the yes.

**Stage:** waiting on you

**By:** Cooper

**The problem (Cooper, 20 Dec 2026):** the Clocked in now panel takes a lot of room so the chart is smaller, and on the Week view every booking fills the whole day cell, so a 3 hour job and an 8 hour day look the same.

**Answers (Cooper, 20 Dec 2026):** a full day cell covers 6:00 to 4:00; each booking keeps its own line; Clocked in now becomes a one-line strip rather than a collapse button; also hours booked per cell, the same strip on the Team page, and a slimmer Day board.

**Plan:**
1. **Already started by item 123 B5 (PR 916, 20 Dec 2026):** Schedule has the one line ("N clocked in: first names", red count for earlier days) with the list dropping down on a click (`renderClockedInNowCard(el, { compact: true })`). Left for this part: job numbers in the line, "+1", tap outside to close, the menu move, and Team.
   **Clocked in now as a one-line strip** (`renderClockedInNowCard` in `supabase-client.js`, used by `schedule.html` and `team.html`): one line, "3 clocked in: Jasper J7086, Cooper J7102, +1", red if someone is still in from an earlier day. Tap it and the full list drops down (origin-aware menu move from `docs/MOTION.md`); tap outside to close. Nothing to remember: it is always small, so the chart always gets the room. "Nobody clocked in" is the same one line.
2. **Week view bars sized by hours** (`schedule-week.js`): each day cell is a 6:00 to 16:00 track. Each booking keeps its own line with its time and J number, but the bar starts at its start time and is as long as its hours (8 hours fills 80 percent of the cell, 3 hours 30 percent), in time order, so gaps show as empty space. A booking before 6:00 or after 16:00 widens that week's track so it still fits. Leave and grey Not available time are sized the same way (a full day of leave fills the cell). Too short for the text: the text runs past the bar's end in the muted colour, never hidden.
3. **Hours booked per cell**: a small total in the cell's corner ("5h", "8h" in green for a full day, red over 10h). Also on the phone list beside each person. Grey Not available and leave are not counted as booked.
4. **Slimmer Day board** (`schedule.html`): rows from 52 px to about 38 px and the name column tighter, so more people fit without scrolling; the hours run 6:00 to 16:00 by default and widen by themselves when a booking falls outside (today 5:00 to 20:00 always). Taps on a phone stay finger sized (the phone list is unchanged).

**Done means:**
- On Schedule, Week view, a 3 hour booking is visibly about a third as long as an 8 hour one, and a person with one short job shows an empty gap and "3h".
- The Clocked in now panel is one line above the chart; tapping it shows who and where, and the chart is taller than before.
- The Team page shows the same one-line strip.
- The Day board fits more rows on a laptop screen than before, and a 5:30 start still shows.
- Drag, right click menu and click to open still work on the Week view.

Touches: `supabase-client.js`, `style.css` (strip only, if shared), `schedule.html`, `schedule-week.js`, `team.html`.

Overlaps: none open (PR 877 shows schedule changes only because it is built on `staging`).

Kind: feature into `staging`, no migration, no money, stock, RLS or payroll.

Size: medium, 1 to 2 hours, one PR.
