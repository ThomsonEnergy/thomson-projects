# 228. Simpler Mark up and PDF controls

**Status:** Built 26 Dec 2026, on `staging`, goes live at the next release. What it does now is in spec A17.

**Stage:** on staging

**By:** Cooper

**Where it came from:** Cooper, 26 Dec 2026, on the PDF viewer and Mark up on a phone: fewer controls, easier to use, a lot of zooming on site. Mock-up shown in the chat and approved, with five more suggestions.

**Summary:** Mark up goes from 23 buttons to 9 with the page filling the screen, and a drawing can no longer be lost

**What changes:**

1. The page fills the screen. Bar at the top: cross, page, Undo, Done. Row at the bottom: Pen, Arrow, Box, Text, Colour, Plan. A phone on its side has the row down the right.
2. Colour, thickness and fill open from one button and close on a pick. The last choice is remembered.
3. No Move or Delete tool: tap a mark to move, resize, recolour or bin it; drag anywhere else to draw.
4. Zoom buttons on a computer only. The bars fade while a line is drawn.
5. Plan opens symbols, label, cable path, scale, measure, grid, allowance and the schedule.
6. The PDF view: cross, name and page, three dots (name this page, copy into plan pages, download), and Mark up. A swipe changes page at fit.
7. Never lose a markup: drawings are kept on the phone as they are made and come back after a call, a closed app or a wrong tap. The cross asks first.
8. One save: Done saves. The clean original is always kept.
9. Text is typed on the page, with one-tap words (Move here, Not in scope, Confirm with client).
10. A magnifier above the finger for an arrow, a box corner, a cable point or the scale.
11. Double tap zooms in on a PDF, and out again.

Touches: `public/js/supabase-client.js` (`openPdfViewer` moves out to `public/js/pdf-viewer.js`), `public/js/photo-markup.js`, `public/js/pdf-sharp.js`, every page's `?v=` of `supabase-client.js`. Specs A17 and A04.

**Overlaps:** none on these functions.

**Kind:** feature, into `staging`. Migration no. Money, stock, RLS or payroll no.

**Size:** 4 to 5 hours, one PR.

**Done means:**

- On a phone, open a plan and tap Mark up: the page fills the screen, with one row at the bottom and one bar at the top.
- Draw a box, tap it, drag it, then bin it, without picking another tool.
- Draw, close the app without Done, open the same plan: the drawing is offered back.
- Done saves in one step, and the original plan is still there unmarked.
- Turn the phone sideways while zoomed in: same place, tools down the side.
- On a computer the same tools work with a mouse, and the zoom buttons are there.

**Test on staging:** Test Admin on a phone, any job, Documents, open a PDF, Mark up. No keys needed.

**Simpler:** no choice of replace or new, no Move or Delete tool, no Hide tools. No toggle added.

**Best model:** Opus 5.5, effort high, because it is a rebuild of one screen with no database in it.
