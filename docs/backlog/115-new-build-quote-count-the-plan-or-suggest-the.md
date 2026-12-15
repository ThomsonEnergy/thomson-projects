# 115. New Build quote: count the plan or suggest the spots

**Status:** Planned 24 Nov 2026, answers in, waiting on yes. Item 114 first.

**Stage:** waiting on you

**Summary:** New Build quote: upload the plan, Sparky counts the electrical already drawn on it (a mark on each point) or puts points in the suggested spots from a standard in Settings, people edit and add, the schedule becomes quote lines

**Status in full (as written 3 Dec 2026):** Planned 24 Nov 2026, answers in 24 Nov 2026, waiting on yes

**High lead time:** Y · **Depends on:** Item 114 first (the shared plan base; it lands whole)

**Was headed:** New Build quote: upload the plan, count the electrical on it or put it in the suggested spots (planned 24 Nov 2026, waiting on yes)

Owner, 24 Nov 2026: "Same for new builds allow us to upload the plan and either count the electrical that is already on the plan or put it in the suggested spots and allow us to edit and add."

**Today (from the code).** The plan editor has 23 electrical symbols, measured cable runs and a symbol schedule, all placed by hand, and a saved plan cannot be reopened with its marks movable. Nothing reads a plan. Item 89 (waiting on yes) planned Sparky's rough-in layout and the schedule becoming quote lines. Item 114 stage 1 builds the shared base: the House plan box on the quote, marks saved as data, Add lines from the plan.

**Plan (on top of item 114 stage 1)**

1. **House plan box on New Build and Renovation quotes**, the same one as Air Conditioning: upload the PDF, one or many pages, Draw on plan.
2. **Count what is on the plan.** For a plan that already shows the electrical (an architect's or builder's electrical layout): press Count. Sparky reads the plan's own legend, finds every point and puts one of our marks on top of each one it found (double power point, light, switch, fan, smoke alarm, data, oven, hot water, switchboard and so on), page by page. Because every counted item is a mark on the plan, a miss or a wrong one is seen and fixed by hand; the count is never just a number to trust. Anything on the legend it has no symbol for is listed as "not matched" with its count for a person to place.
3. **Put it in the suggested spots.** For a bare floor plan: press Suggest. Sparky finds the rooms and places the points by room type from a standard kept in Settings as data (for example a bedroom: two double power points, a light, a switch at the door, a smoke alarm; a kitchen: bench power points, oven, cooktop, rangehood, fridge, dishwasher), smoke alarms to AS 3786, cable runs back to the switchboard. The standard is editable (Settings > Plan standards), so the suggestion matches how Thomson quotes.
4. **Edit and add.** Every mark, counted or suggested, is an ordinary object: move, delete, add by hand, or ask Sparky in the bar ("add a double each side of the bed", "clean up") with a list of what changed and Undo. Nothing is saved until Save.
5. **To the quote.** Add lines from the plan: one line per symbol with its count, and cable metres, against the mapped prebuilds; per stage (rough in, fit off) where the prebuild says so. A plan changed later offers the difference, not a second set.
6. **In the proposal:** the marked plan prints as its own pages with the schedule.

**Owner's answers (24 Nov 2026)**

1. Draft a points per room standard for him to correct in Settings.
2. Count also flags what looks missing against the standard (a bedroom with no smoke alarm), listed separately so it can be offered to the client as an extra.

No questions left on this item.

**Done means**

- New quote > New Build: the House plan box shows; upload an electrical plan, Draw on plan, Count: a mark sits on each point and the schedule lists the counts, with anything not matched listed.
- Delete one wrong mark and add one missed: the schedule follows.
- A bare floor plan, Suggest: points in every room by the standard, cable runs to the switchboard.
- "Add a double each side of the bed in Bed 1 and clean up": the list says what changed, Undo puts it back.
- Save, reopen: every mark still moves. Add lines from the plan: the quote has one line per symbol with the counts.

Touches: `public/js/supabase-client.js` (the editor's Sparky bar, change list and Undo), `public/project.html` (no new inline code), `public/settings.html` (Plan standards as its own file), `public/js/electrical-symbols.js`, `public/js/template-questions.js`, `netlify/functions/plan-markup-background.js` and `agents/prompts/plan-markup.js` (shared with item 114 stage 2), `agents/evals/` (a set of plans with known counts), one migration (the plan standards as data).
Overlaps: item 114 (builds the base this needs, and shares the drafting function: build 114 stage 1, then this with 114 stage 2), item 89 (this is its rough-in part plus counting; what is left of 89 is Sparky answering questions about a plan in chat and the battery layout), item 90 (same Sparky files), item 99.
Kind: feature into `staging`; migration yes; money, stock, RLS or payroll no.
Size: large.
Test on staging: Admin test login; the Done means clicks; needs the AI key on staging.
Simpler: nobody counts points off a plan with a highlighter or types the counts into the quote. Counting is checked by eye on the plan itself because an AI count of a dense plan will miss some, which is why every counted point is a visible mark.
Best model: Fable 5.1, effort high, because it is a new agent on the shared plan editor.
