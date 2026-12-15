# 89. Sparky draws on plans

**Status:** Planned 14 Nov 2026, waiting on yes; parts moved to items 114 and 115. Item 90 first.

**Stage:** waiting on you

**Summary:** Sparky draws on plans: markup saved as objects that reopen and move, Sparky reads the plan and drafts an aircon, battery or rough-in layout from a one-line brief, people move, delete and add, ask Sparky to add more or clean up, the symbol schedule becomes quote lines

**Status in full (as written 3 Dec 2026):** Planned 14 Nov 2026, waiting on yes; from 24 Nov 2026 its parts 1 and 5 are in item 114, its aircon layout in 114 stage 2 and its rough-in layout in item 115, leaving Sparky reading a plan in chat and the battery layout

**High lead time:** N · **Depends on:** Item 90 first (same files)

**Was headed:** Sparky draws on plans (planned 14 Nov 2026, waiting on yes; was an idea the same morning)

**Owner's ask (14 Nov 2026):** "create plans and proposals: if we need to quote for an aircon system or battery system he can edit the floor plan to add it all in. Same as a house rough in: he can put power points on the walls and do cable routes. We can then move where he's put stuff and delete it, or ask him to add stuff or clean up what we put in."

**Today (from the code).** The plan markup editor (`openPdfViewer` and `openPhotoMarkup` in `supabase-client.js`, symbols in `public/js/electrical-symbols.js`) already has 23 electrical symbols (power points, lights, switches, fans, smoke alarm, data, switchboard, EV charger, inverter, battery, isolator, air conditioner, oven, hot water), cable paths with a scale and measured lengths, and a symbol schedule. But Save draws the marks into a new PDF and keeps only the counts (`project_documents.plan_summary`): the objects themselves are not stored, so a saved plan cannot be reopened with its marks movable. Sparky cannot read a document in a job or write a mark.

**Plan, five parts, one branch, built in order.**

1. **Marks become data.** New `plan_markups` table (document, page, the shapes as JSON, scale, who and when; RLS the same as `project_documents`). Mark up opens with the stored marks, every object movable and deletable; Save still writes the PDF for sending, from the stored shapes. Plans marked up before this stay as they are (flattened, nothing to recover).
2. **Sparky reads the plan.** `read_job_document` in `_shared/sparky-tools.js`: a document's pages as text or as pictures, under the asker's own access, so "what is on the first floor plan" and "how many GPOs on the ground floor" work in Ask Sparky and team chat.
3. **Sparky drafts a layout.** A Sparky bar in the editor: a brief ("ducted aircon upstairs, 14 kW", "battery, 25 kWh, in the garage", "rough in, 3 bed house") and Draft. A background function (`plan-markup-background.js`, Opus 5.5, one call per page) reads the page picture, finds the rooms, and returns shapes in the editor's own format: symbols by id, cable, duct or pipe runs, labels and a schedule. The placement rules live in `agents/prompts/plan-markup.js` as data: aircon (an outlet per room sized by floor area, the return in the hall, the outdoor unit on the wall the brief or the plan allows, duct and condensate runs), battery and solar (battery, inverter, switchboard, DC and AC isolators, the meter, cable routes), rough in (double GPOs per wall by room type, lights and switches by the doors, data, smoke alarms to AS 3786, oven and hot water, cables back to the switchboard). New symbols for it in `electrical-symbols.js`: ducted outlet, return air grille, indoor unit, outdoor unit, duct run, refrigerant pipe run, meter.
4. **The loop.** Sparky's marks land as ordinary objects: drag, delete, add by hand as today. Then type to Sparky in the same bar: "add a double GPO each side of the bed", "move the outdoor unit to the south wall", "clean up" (symbols pulled onto walls, even spacing, straight runs, labels tidied, the schedule rebuilt). Sparky gets the page picture and the current shapes and returns the full list; the editor shows "added 2, moved 5, removed 1" with Undo. Nothing is saved until Save, as today, so nothing AI-drawn lands on a job unseen.
5. **Schedule to quote.** On a quote, the plan's schedule (symbol counts, cable metres) is offered as quote lines, one tap, each symbol mapped to a prebuild in Settings > Prebuilds (the mapping is data, a column on the prebuild). This is the new build path of item 37 point 9; built last, as its own PR if the branch gets long.

**Done means.**
1. J7040 > Documents > the Rev 2 plan > first floor > Mark up > "ducted aircon upstairs, 14 kW" > Draft: an outlet in every room, the return in the hall, the outdoor unit under Bed 2, duct runs, a schedule.
2. Drag one outlet, delete another, then "add an outlet in the ensuite and clean up": the ensuite outlet appears, the runs straighten, the list says what changed, Undo puts it back.
3. Save as new: the PDF opens with the marks; open it again: every object is still movable.
4. A ground floor plan on a staging job > "rough in, 3 bed house": GPOs on the walls, lights and switches at the doors, smoke alarms, cables to the switchboard, the schedule counts match what is drawn.
5. Ask Sparky in chat "how many double GPOs on J7040's ground floor": the answer matches the schedule.
6. On the quote: Add lines from the plan: one line per symbol with the mapped prebuild and the counts.

**Not in scope.** Sparky saving a document by itself; markup on photos; the client portal; sizing the aircon or battery (the brief says the size).

- Touches: `public/js/supabase-client.js` (the editor loads and saves shapes, the Sparky bar, the change list and Undo), `public/js/electrical-symbols.js`, new `netlify/functions/plan-markup-background.js`, new `agents/prompts/plan-markup.js`, `netlify/functions/_shared/sparky-tools.js`, `netlify/functions/ai-chat-background.js`, `netlify/functions/_shared/chat-ai.js`, `public/project.html` (the quote's Add lines from the plan, in its own file), `public/settings.html` (the prebuild mapping column), one migration (`plan_markups`, a prebuild column), `?v=` bumps.
- Overlaps: item 90 (same Sparky files and `supabase-client.js`): build 90 first, then 89, in one chat or one after the other; item 88 (PR 461) on `supabase-client.js`; item 37 (waiting on yes) on `sparky-tools.js`.
- Kind: feature (into `staging`); migration yes (`plan_markups`, additions only); money no (part 5 adds quote lines through the quote's own line code, prices from the prebuild as a hand-added line would); RLS yes (the new table).
- Size: large (two to three days in parts: 1 and 2 a day, 3 and 4 a day, 5 half a day).
- Test on staging: admin@staging.test, upload a floor plan PDF to a staging job's Documents, then the Done means clicks; the Anthropic key is on the staging site.
- Simpler: nobody redraws an outlet or GPO layout by hand on every plan, a marked-up plan can be changed later instead of started again, and the quote's lines come off the drawing instead of a count by eye. The manual step kept on purpose: the person's Save.
- Best model: Fable 5.1, effort high, because it is a new agent plus a migration with RLS, and a wrong placement rule lands on quotes.
