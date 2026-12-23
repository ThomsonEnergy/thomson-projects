# 152. Site plan on any proposal: aerial picture to scale, trenches and garden lights

**Status:** Not built: replaced 17 Dec 2026 by item 153 (Plan builder).

**Stage:** live

Item 153 replaces this one: the site plan box on the quote is not built. Kept for the drawing set and the owner's first ask.

**Summary:** Any quote can carry a Site plan: a drone shot or Google Earth picture set to scale, trenches, pits, conduit and garden lights drawn on it with marks that stay movable, metres and counts offered as quote lines, the plan as its own page in the proposal. No new proposal type. Item 114 (Air Conditioning type) builds on it.

**Owner's ask (17 Dec 2026):** "I'd like to be able to put in drone shots or Google Earth images, mark them to size, and then overlay them like we do with the plans. Put annotations in like trench is gonna go here, garden lights are gonna go here ... I don't think it needs its whole new proposal, but the air cons need their own proposal." The first real one is a farm client's quote: three small splits, 8 to 10 garden lights, gate lights on the lane, 10 uplights behind the blue shed.

**Today (from the code).** The markup editor (`openPdfViewer` and `openPhotoMarkup` in `supabase-client.js`, `public/js/electrical-symbols.js`) already opens a PDF or a photo, has Set scale (draw a line over a known length), Measure, measured cable paths, 23 electrical symbols and a schedule. Missing: Save flattens the marks, so a saved plan cannot be reopened and moved; there is no trench, pit, conduit or garden light; a quote has no place for a plan and the client's proposal (`quote.html`) shows none; nothing fetches an aerial picture. The quote types are Solar, Battery, New Build, Renovation, Electrical work, Quick Estimate (no "general works" type by that name). Item 114 (planned 24 Nov 2026, not built, no branch) holds the aircon type and the same missing parts.

**Plan, one branch, built in order**

1. **Marks stay movable** (item 89 part 1, was item 114 step 5): new `plan_markups` table (document, page, shapes as JSON, scale); a plan reopens with every mark movable; Save still writes the PDF.
2. **Site plan box on step 1 of every quote type.** Add a drone shot, a Google Earth screenshot, a PDF, or press "Aerial picture of this address": the picture comes in by itself with the scale already set (question 1). An uploaded picture asks for Set scale once, as plans do now.
3. **Outdoor drawing set** (shows first on a site plan): trench (dashed, measured, depth and what is in it), conduit run, cable run, pit, garden light, uplight, bollard, flood light, gate or post light, PE cell or timer, driver or transformer, board, existing power. Labels and arrows as now.
4. **Lines from the plan** (item 89 part 5): metres of trench and cable and the count of each light are offered as quote lines against prebuilds, one tap.
5. **In the proposal:** the site plan prints as its own page with its legend and schedule (`get_quote_by_token` returns the plan pages).
6. **Then item 114 stage 1 on the same parts** (its own PR): the Air Conditioning type, a House plan box that takes a plan found online, a PDF, a photo of a sketch, or a blank sheet with a wall tool to draw the rooms; wall split heads, outdoor units, pipe, drain and power runs.

**Questions for the owner**

1. Aerial picture by itself from the job's address (needs a Google Maps or Nearmap key and their licence to print it in a proposal; about a cent a picture), or upload only? Suggested: both, upload works from day one.
2. Item 114's rule was all three stages land together. Split it, so drawing by hand ships first for this client's January quote and Sparky's drafting follows? Suggested: yes.
3. Which prebuilds exist for trenching per metre and garden lights? Missing ones are made in the build as drafts for a pricing role to price.

**Done means**

- Any quote > step 1 > Site plan: add a drone picture, Set scale on a known length, draw a trench: its metres show.
- Place 10 garden lights and a pit, Save, open again: every mark still moves.
- Add lines from the plan: trench metres and the light count land as quote lines.
- The client's proposal shows the site plan page with the legend.
- (If question 1 is yes) "Aerial picture of this address" brings the picture in with the scale already set.

Touches: `public/js/supabase-client.js` (the editor: shapes saved and loaded), `public/project.html` (the Site plan box loads from its own file, no inline code), `public/js/electrical-symbols.js`, new `public/js/site-plan.js`, `public/quote.html`, `public/new-project.html`, `public/settings.html` (prebuild mapping column), new `netlify/functions/aerial-picture.js` (question 1), one migration (`plan_markups` with RLS, a prebuild mapping column, the quote's plan documents, `get_quote_by_token`).
Overlaps: item 114 (same editor and the same `plan_markups` table: this item builds them, 114 then adds the aircon type), items 89 and 115 (same editor, both waiting behind 114), PR 629 item 113 (`project.html`, `template-questions.js`, quote steps; draft, waiting on SQL). No open branch touches the editor.
Kind: feature into `staging`; migration yes; RLS yes (one new table); money, stock, payroll no.
Size: large, 4 to 6 hours over 2 to 3 PRs; item 114 stage 1 another 3 to 5 hours, 2 PRs.
Test on staging: Admin test login; the Done means clicks; the aerial button needs its key on the staging site.
Simpler: the trench and light plan is drawn on the quote, measured and counted by itself and printed in the proposal, instead of drawn in another program, measured by hand and typed across. The aerial button removes the screenshot and the Set scale step.
Best model: Fable 5.1, effort xhigh, because it is a migration with RLS plus a rebuild of the shared plan editor.
