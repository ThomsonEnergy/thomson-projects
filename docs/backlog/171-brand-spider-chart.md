# 171. Brand spider chart: Settings, the quote and the proposal

**Status:** Approved 22 Dec 2026 (Cooper). Ready to build. Jasper builds it on Fable; held until Jasper's item 157 is on staging.

**Stage:** ready to build

**Who builds:** Jasper, in his own chat on Fable 5.2 (Cooper, 22 Dec 2026: Fable suits this build better). Cooper's chats leave it on the pile.

**The ask (Cooper, 22 Dec 2026):** a spider diagram on the section that compares the inverters we use, to see each one's strengths and weaknesses. Each its own colour, toggled on and off, see-through so they overlay and compare directly.

**Answers and yes (Cooper, 22 Dec 2026):** one shape per brand; add Warranty as a spoke; show it on a quote too; yes to the chart on the quote, a minimal best fit line ("we will already have an idea of what will be used"), the AI first fill, and the chart on the proposal as an option; batteries fleshed out below.

**What exists:**
- Settings > Company Details > **Brand pros and cons** (`js/settings-products.js`, table `brand_points`, spec A39): one brand at a time, pros beside cons, each point tagged with when it matters (`BRAND_POINT_TAGS`, `js/product-sheets.js`). Admin only, behind the Dev mode unlock.
- Live and staging on 22 Dec 2026: Fox ESS (3 pros, 4 cons), Sigenergy (10, 1), Sungrow (3, 0), Victron (5, 2), none ticked Checked. `products` is empty on live, and no live quote has an alternative or picked parts yet (options went live 16 Dec).
- The options strip on every quote (`js/quote-options.js`, pricing roles), its reasons panel on a quote with an alternative (`js/quote-option-advice.js`: the AI pick, the points ticked for the client in `projects.option_advice.points_on`), and the client's "Your options" section (`js/proposal-options.js` on `quote.html`, from `get_quote_options(token)`). Which brands an option is built from: `optionBrands()` in `js/quote-option-pick.js`.
- No chart library: charts are plain SVG (`js/plan-chart.js`, `js/project-money.js`). The AI pick (`suggest-quote-option.js`) is the pattern for an AI call: `getIntegrationKey('anthropic')`, Sonnet 5.5, `runAgent` logging, prompt in `agents/prompts/`.
- Counting pros and cons as a score was looked at and dropped: Sigenergy has 10 pros because more was written about it.

## Part A: Settings (PR 1)

1. **Ten spokes:** the nine tags plus **Warranty**, added to `BRAND_POINT_TAGS` as the tenth tag, so a point about warranty can be tagged and explains that spoke. One list for the chart, the pros and cons and the AI pick.
2. **A score of 0 to 5 per brand per spoke.** On the right of the card, above the open brand's pros and cons, ten short rows (spoke name, five dots, the AI's reason under it in small grey). Tap a dot, it saves itself. A blank spoke shows "(2 to score)" on the brand's button, like "(2 to check)".
3. **Checked tick per brand**, "Scores checked: a client can see them", with who and when, like a pro or con. Changing any score clears it (done in the database, so it cannot be missed). Only checked scores ever reach a proposal.
4. **AI first fill, by itself:** when the card opens and a brand has no scores yet (the four today, and any brand added later), the server fills its ten scores and a one line reason for each, from that brand's pros and cons (checked or not) and the maker's documents in the Knowledge base (`search_knowledge_pages` on the brand name). A spoke it has nothing to go on is left blank, not guessed. It writes only for a brand with no scores, so it never overwrites a person's, and what it writes arrives unchecked. New `netlify/functions/suggest-brand-scores.js` (Admin only, Sonnet 5.5, logged to the ops manager as "brand-scores"), prompt `agents/prompts/brand-scores.js`, eval set `agents/evals/brand-scores/` (clear points give matching scores, nothing over 5, no information gives a blank). One AI call per brand, once.
5. **The chart** (new `js/brand-radar.js`, plain SVG, used by all three places): rings 1 to 5, ten spokes, one shape per brand filled about 20% see-through with a solid outline and dots. Colours from the dataviz palette, readable in light and dark, fixed per brand (set when its scores row is made, never changes; a new brand takes the next free colour; no picker). One chip per brand in its colour, all on, tap to hide or show (toggle squash, `docs/MOTION.md` move 1), remembered on that device. Hover a chip or shape: it comes to the front, the rest fade. Tap a spoke name: each shown brand's score on it and its pros and cons tagged that spoke, under the chart. Tap a shape: that brand opens on the right.
6. **Whole screen:** on a laptop the card is two columns, the chart and chips on the left staying in view, the open brand's scores and pros and cons on the right scrolling on their own. A phone stacks them, chart first. Skeleton handoff (move 5) while it loads.

## Part B: the quote and the proposal (PR 2)

7. **On every quote, in the options strip (staff):** the chart with the brand of each option switched on and every other scored brand as a chip switched off, one tap to see how a brand you have not quoted compares. Works on a one option quote too, so before adding an alternative you can see what another brand would cover.
8. **Which shape an option gets:** its inverter's brand; no inverter (a battery added to an existing system), its battery's brand; nothing picked yet, a scored brand named in the option's name ("Fox ESS 27 kWh"). New `optionChartBrand()` beside `optionBrands()` in `js/quote-option-pick.js`; the proposal's token function does the same in SQL, each pointing at the other (as `quote_parts_key` and `pickPartsKey` do).
9. **What this job needs, drawn bold, by itself:** the spokes of the pros and cons ticked for the client in the reasons panel. Nothing to set.
10. **Best fit, minimal, staff only:** one grey line under the chart, only when two or more brands are on and some spokes are bold: "Best fit on what this job needs: Sigenergy (Backup 5, Three-phase 5)". No badge, no warning if it differs from the Recommended mark, never on the proposal.
11. **On the client's proposal, as an option:** a tick under the chart in the strip, "Show this chart on the proposal", off by default, saved on the main quote (`projects.show_brand_chart`). It can only be ticked once every brand it would show has its scores checked (otherwise it says which brand is not checked). With options it shows under "Your options", one shape per option labelled with the brand, each option card carrying a dot of its colour, bold spokes the same as staff see. With one option it shows that brand's shape alone beside the system's parts ("Your system at a glance"); other brands never appear on a client's proposal. The tick is the one manual step: whether a client sees a scored comparison is a sales call per client (Cooper asked for it as an option).
12. **New token function** `get_quote_brand_chart(token)`: null unless the main quote's tick is on; otherwise, for the options the client sees (`quote_option_on_proposal`), each option's chart brand and the checked scores and colour of those brands only, plus the bold spokes. `security definer`, `search_path = public`, token checked like `get_quote_options`, granted to `anon, authenticated` only.

## Batteries: one chart, not two (Cooper's question)

- A client buys a system, and the ten spokes are system questions (backs up the house, three-phase, add more later, VPP, warranty), so each brand's shape scores its inverter and battery as they are sold together. Sigenergy, Fox ESS and Sungrow sell both.
- Two charts (inverter and battery) would mean scoring every brand twice (20 dots each) and a client reading two pictures to weigh one choice.
- A mix of makers on one option takes its inverter's brand (point 8): the inverter decides most spokes (backup, off-grid, generator, three-phase, a lot of solar). The battery's brand still shows its checked pros and cons in the words, as now. A battery add-on job (no inverter on the quote) takes the battery's brand.
- Nothing extra to build: it falls out of points 1 and 8.

## Database (migration `20270204000000_brand_scores.sql`)

- Table `brand_scores`, one row per brand: brand (unique on lower), `scores` jsonb (spoke key to 0 to 5, checked in the database), `reasons` jsonb (the AI's line per spoke), `colour` smallint (set once on insert, the next free), `checked`, `checked_by`, `checked_at`, `updated_by`, `updated_at`, `created_at`. Index on both profile columns. Staff read, Admin adds, changes and removes (as `brand_points`), plus the restrictive "Active staff only" policy. A trigger clears `checked` when `scores` changes.
- `projects.show_brand_chart boolean not null default false` (new column, every existing row off).
- `get_quote_brand_chart(text)` as in point 12, with `revoke ... from public` and the grant.
- Safe to run twice. No existing row changes, so no backup is needed.

**Done means:**
1. admin@staging.test, Settings, unlock Dev mode, Company Details, Brand pros and cons: the chart shows the four brands, filled by the AI with a reason under each dot row, ten spokes including Warranty, each brand "not checked".
2. Move a Sigenergy dot: its shape changes and its Checked tick clears. Tick it, reload: both stay.
3. Tap the Fox ESS chip off and on; tap the Warranty spoke: each brand's warranty score and its warranty points show under the chart.
4. A staging quote named "Sigenergy", Add an alternative named "Fox ESS" with a price: the strip shows both shapes on and the other brands as chips off. In the reasons panel tick a Three-phase point: the Three-phase spoke goes bold and the best fit line shows.
5. With both brands checked, tick "Show this chart on the proposal" and open the client link: the chart sits under Your options, each card with its colour dot. Untick: it is gone. A one option quote ticked shows its one shape.
6. A phone width: the Settings card stacks, chart first.

Touches: `project.html` (only the `?v=` of `quote-options.js`), `settings.html` (only the `?v=` of `settings-products.js`), `quote.html` (the `?v=` lines and one call to draw the chart), `js/settings-products.js`, `js/quote-options.js`, `js/proposal-options.js`, `js/quote-option-pick.js`, `js/product-sheets.js` (the Warranty tag), `js/quote-option-advice.js` and `js/quote-system-products.js` (only `?v=` lines), new `js/brand-radar.js`, new `netlify/functions/suggest-brand-scores.js`, new `agents/prompts/brand-scores.js`, new `agents/evals/brand-scores/`, `agents/evals/quote-option-pick/` (the tag list), migration `20270204000000_brand_scores.sql`, spec A39, `docs/AI_AGENTS_PLAN.md`.

Overlaps: `quote.html` is also open in Jasper's item 157 (building, PR 935), so the Build board holds this batch until 157 is on staging: that is Jasper's, build this after it lands or ask him. Item 137 (waiting on yes) shares `js/product-sheets.js`, `js/quote-system-products.js` and `js/settings-products.js`: if both are ready together they build as one batch. PR 877 (item 1) also edits `quote.html`, not building.

Kind: feature into `staging`; migration yes (new table, a new column on `projects`, one token function for the proposal); RLS yes (the new table, and a client token function); money, stock and payroll no; no backup needed.

Size: large, about 4 to 5 hours of chat build time, 2 PRs on one branch (Part A, then Part B). Owner time: the Anthropic key pasted into Settings > API Keys on the staging site if it is not there (the AI fill needs it), checking the AI's scores for the four brands (about 10 minutes, again on live after release), and the staging test.

Test on staging: admin@staging.test, the Done means clicks. Needs the Anthropic key on the staging site for the AI fill (staging's `api_keys` had none on 22 Dec 2026).

Simpler: every brand's strengths and weaknesses on one picture, on the quote where the choice is made, with the scores filled by the AI and what the job needs drawn bold by itself. Adds two manual steps: ticking a brand's scores Checked (a claim about a brand has to be read before a client sees it, the same rule as pros and cons) and the proposal tick (a sales call per client).

Best model: Fable 5.2, effort high (in Jasper's chat), because a client facing token function and RLS go in with the code, and it splits into three parts for agents (database to `supabase-builder`, pages to `ui-builder`, the AI fill).
