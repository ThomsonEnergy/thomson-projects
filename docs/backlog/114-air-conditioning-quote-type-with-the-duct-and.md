# 114. Air Conditioning quote type with the duct and pipe plan

**Status:** Answers in.

**Stage:** waiting on you

Planned 24 Nov 2026, waiting on yes.

**Summary:** Air Conditioning quote type, split or ducted: upload the house plan, draw the duct plan and the pipe work plan with marks that stay movable, schedule to quote lines, plans in the proposal; then Sparky drafts it (item 89)

**Status in full (as written 3 Dec 2026):** Planned 24 Nov 2026, answers in 24 Nov 2026 (Sparky also drafts the quote: prebuilds, new prebuilds, draft supplier requests), waiting on yes

**17 Dec 2026 (owner asked):** item 152 builds the shared parts first (marks that stay movable, a plan on the quote, plan pages in the proposal) for site plans on any quote; this item then adds the aircon type on top. Also wanted here: a house plan found online or drawn from a blank sheet with a wall tool, wall units and cable runs marked. Whether stage 1 ships ahead of stages 2 and 3 is question 2 on item 152.

**17 Dec 2026, later (owner):** drawing moves to the Plan builder page (item 153); this item keeps the Air Conditioning quote type and its questions. The three stages are now separate plans, built as needed (the all-together rule is dropped).

**High lead time:** Y · **Depends on:** None

**Was headed:** Air Conditioning quote type with the duct and pipe plan (planned 24 Nov 2026, waiting on yes)

Owner, 24 Nov 2026: "The other template is for air conditioners and it should allow us to upload a plan of their house and draw up the duct plan and pipe work plan. For either splits or ducted aircons. Like the one you did for my house j7040."

**Today (from the code).** The plan markup editor (`openPdfViewer` in `supabase-client.js`, `public/js/electrical-symbols.js`) draws 23 electrical symbols and measured cable runs on a PDF and saves a new PDF, but the marks are flattened: a saved plan cannot be reopened and moved. There is one "Air conditioner" symbol and no duct or pipe. The J7040 duct plan (Daikin 14 kW ducted, hall return, outlets in every ceiling, outdoor unit under Bed 2) was drawn outside the app. Item 89 (Sparky draws on plans, waiting on yes) is the plan for marks as data and for Sparky drafting a layout.

**Plan, two stages**

Stage 1, the type and drawing by hand:

1. **New type "Air Conditioning"** on New quote, with a first question **Split or Ducted** (a quote can hold both).
2. **Questions:** rooms to be cooled or heated; storeys; ceiling type and roof space access (ducted); where the outdoor unit can go; single or three phase and room in the board; brand preferred; zones and controller (ducted); Wi-Fi control; an old system to remove; who does the refrigerant work.
3. **House plan on the quote.** A "House plan" box on step 1: upload the PDF or a photo of a sketch, one per floor. Draw on plan opens the editor on it.
4. **Aircon drawing set** in the editor (it shows first on this type): ducted indoor unit, ceiling outlet (round or linear, with its size), return air grille, zone damper, controller, outdoor unit, wall split head, cassette, isolator; and runs: flexible duct (drawn at width, with its diameter), refrigerant pipe, condensate drain, power feed. Runs are measured from the plan's scale as cable is today. Two layers, **Duct plan** and **Pipe work plan**, shown together or one at a time.
5. **Marks stay movable** (item 89 part 1 built here): the shapes are saved as data, so the plan reopens with everything movable and deletable; Save still makes the PDF.
6. **The schedule becomes the quote:** outlets, grilles, units, metres of each duct size, pipe and drain are offered as quote lines against prebuilds, one tap (item 89 part 5).
7. **In the proposal:** the duct plan and the pipe work plan print as their own pages, with the schedule beside them.
8. **Job tasks and inspection list (item 112):** photos of each room, the roof space and manhole, the outdoor unit spot, the switchboard, the pipe route, the drain point; questions on roof space height, truss or rafter roof, ceiling insulation, wall type at the pipe penetration, drain fall.

Stage 2, Sparky drafts it (item 89 parts 3 and 4, right after stage 1): a brief ("ducted upstairs, 14 kW") and Draft: Sparky reads the plan, puts an outlet in every room sized by area, the return in the hall, the outdoor unit where the brief says, the duct and pipe runs, then people move, delete and ask for changes. This is how J7040's was done, inside the app.

Stage 3, Sparky drafts the quote (owner, 24 Nov 2026: "Let sparky draft quotes put in what prebuilds it can (have it put prebuilds in and create prebuilds that don't exist) if it doesn't have the materials then draft rfqs for suppliers"):

1. **Draft the quote** on step 3, from the plan's schedule and the step 1 answers. Sparky adds the prebuilds that already exist, with the counts and metres from the plan.
2. **Missing prebuilds are made.** Where no prebuild fits (a 14 kW ducted unit, a 200 mm outlet), Sparky creates it in the library with its parts and labour (the existing parts guesser, `suggest-prebuild-components.js`), marked "Drafted by Sparky" until a pricing role opens and saves it. A drafted prebuild shows on the quote with a flag, and the ready-to-send check will not pass while one is unchecked or has a part with no price.
3. **No material, no price: a request to suppliers is drafted.** Parts that are not in Stock or have no current price go onto a draft request on the quote's Supplier quotes tab (the existing RFQ, numbered RFQ plus the Q number), with the suppliers who sell that brand already picked and the plan attached. Nothing is emailed: a person opens it and presses Send. When the supplier's prices come back (read by the existing supplier quote reader), the drafted prebuilds take them.
4. **What Sparky did is listed** at the top of step 3: added 9 prebuilds, made 3 new ones to check, asked 2 suppliers for 5 items, with Undo for the whole draft.
5. The same Draft the quote works from an electrical plan on a New Build (item 115).

**Owner's answers (24 Nov 2026)**

1. The three stages land **all together** (owner, 24 Nov 2026): nothing goes to `staging` until hand drawing, Sparky's layout and Sparky's quote draft are all finished. They are still built in that order on the one branch.
2. Yes: the app suggests the size from each room's area, by a rule of thumb kept in Settings.
3. Brands: Mitsubishi Heavy Industries (MHIA), Mitsubishi Electric (ME), TCL and Daikin. The refrigerant work is done in-house, so the job tasks are ours (pressure test, vacuum, commission) and no subcontractor is booked.

**Done means**

- New quote > Air Conditioning > Ducted: the questions and the House plan box show.
- Upload a floor plan, Draw on plan: place the indoor unit, six outlets, the return and the outdoor unit, draw duct and pipe runs: lengths show.
- Save, open again: every mark still moves; switch between Duct plan and Pipe work plan.
- Add lines from the plan: one line per item with counts and metres.
- The client's proposal shows both plan pages and the schedule.
- Stage 3: Draft the quote on that plan: existing prebuilds are added with the plan's counts, missing ones appear flagged "Drafted by Sparky", and a draft request sits on the Supplier quotes tab for the parts with no price, not sent.
- Stage 2: on J7040's first floor plan, "ducted aircon upstairs, 14 kW" > Draft gives a layout close to the one drawn by hand.

Touches: `public/js/supabase-client.js` (the editor: shapes saved and loaded, layers), `public/project.html` (the House plan box and Add lines from the plan in their own file, no inline code), `public/js/electrical-symbols.js`, `public/js/template-questions.js`, new `public/js/aircon-plan.js`, `public/new-project.html`, `public/quote.html`, `public/settings.html` (prebuild mapping column), `netlify/functions/_shared/template-job-tasks.js`, `netlify/functions/generate-sow.js`, `netlify/functions/generate-scope.js`, `netlify/functions/extract-email-job.js`, stage 2: new `netlify/functions/plan-markup-background.js`, new `agents/prompts/plan-markup.js`; stage 3: new `netlify/functions/draft-quote-background.js`, new `agents/prompts/draft-quote.js`, `netlify/functions/suggest-prebuild-components.js`, `public/js/supplier-quotes.js`, `public/js/prebuild-form.js`, `netlify/functions/check-solar-compliance.js`, an eval set in `agents/evals/`; one migration (the type added to the check, `plan_markups`, a prebuild column, the quote's plan documents, `get_quote_by_token` returns the plan pages).
Overlaps: item 89 (this builds its parts 1 and 5, then 3 and 4 for aircon; item 89 keeps Sparky reading plans in chat and the battery and rough-in layouts), item 90 (same Sparky files, stage 2 only), item 99 and items 112 and 113 (quote steps). Build in this chat, after 113.
Kind: feature into `staging`; migration yes (stage 3 adds a drafted mark on prebuilds); money yes for stage 3 (it writes quote lines and prebuild prices, all as drafts a person checks; nothing is sent or invoiced by it), stock or payroll no; RLS yes (one new table).
Size: large (stage 1 two days or more, stages 2 and 3 the same again each).
Test on staging: Admin test login; the Done means clicks; stage 2 needs the AI key on staging.
Simpler: the duct and pipe plan is drawn where the quote is, counted by itself and printed in the proposal, instead of drawn in another program and typed across.
Best model: Fable 5.1, effort xhigh, because it is a migration with RLS plus a rebuild of the shared plan editor.
