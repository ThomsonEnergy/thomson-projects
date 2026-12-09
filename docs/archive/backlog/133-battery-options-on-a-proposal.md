# 133. Battery options on a proposal: recommended, an alternative, client picks

**Status:** Built 8 Dec 2026 in three parts (spec A39), PR 772. On `staging` 10 Dec 2026 with migration 20270103000000 run on the staging database. Goes live at the next release (production migration, backup first).

**Summary:** One proposal shows the recommended battery and an alternative with each price, saving and payback, exact part numbers with CEC listing, usable kWh and STCs, pros and cons per brand, an AI pick for this job, and the client chooses when they accept

Owner, 8 Dec 2026 (Q1047, a Fox ESS 27 kWh quote): "add options to the battery proposal ... show why we recommend Sigenergy over fox or someone else so we can do the proposal for sig but also show the price for fox and allow them to select which one they want and also show which one is better and why".

Owner's answers, 8 Dec 2026:
1. Why Sigenergy: PV oversizing, safety, throughput, black start, bypass in case of a fault, generator input, can run off-grid, can be added to; Fox cannot have multiple stacks and cannot black start; Sigenergy has better Australian support.
2. Sigenergy is usually the pick, but sometimes Victron or Sungrow suits better. Wanted: a pros and cons list for each brand, pulled from the makers, the AI saying which is better for this job, asking us when unsure, and ticks for which points apply.
3. Wanted: somewhere to hold exact part numbers, to show they are CEC listed, their STCs and usable capacity.

**Built in three parts, in this order (each is whole on its own):**

**Part 1. Product and brand sheets (Settings, data only).**
- Products: brand, exact part number, what it is (battery module, inverter, gateway), nominal and usable kWh, CEC listed (yes, the listing name, date checked), linked to the stock item or prebuild it is sold as. Battery STCs are worked out from usable kWh by the existing STC maths, never typed.
- Brands: a list of points, each a pro or a con, with where it came from (maker's document, or our experience), when it matters (off-grid, backup, generator on site, three-phase, EV, will add more later, tight budget, VPP), and a "checked" tick. Only checked points can reach a client. That tick cannot be automatic: a claim about a product we are comparing against has to be right before a client reads it.
- First fill: Sigenergy, Fox ESS, Victron, Sungrow, from the owner's points and the makers' Australian documents.
- The proposal's system section lists the quoted part numbers with "CEC listed", usable kWh and the battery STCs.

**Part 2. Options on the quote and the proposal.**
- "Add an alternative" copies the battery stages into a second option; staff swap the battery in it. One option carries the Recommended mark.
- The proposal shows the options side by side: brand, part numbers, usable kWh, price after rebates, yearly saving and payback (each from `solar-roi.js` on its own size and price), then the pros and cons that apply.
- The client picks one before accepting. The server records it; the job, deposit and invoices are built from the chosen option only.

**Part 3. The AI pick for this job (read-only agent).**
- Reads the quote (step 1 answers, bill, site, the options) and the checked brand points, and drafts: which option suits this job and why, and which points apply. Where it cannot tell (generator on site? plans to add more? EV?), it asks staff a short question instead of guessing.
- Staff see the draft on the quote with a tick per point, change what they like, and nothing reaches the proposal until they have looked. The Recommended mark follows the result unless staff move it.
- Prompt in `agents/prompts/`, logged like the other agents, never writes to the quote by itself.

**What the web search found, 8 Dec 2026 (search summaries only: the makers' sites cannot be opened from a cloud session):**
- Both Sigenergy and Fox ESS are LFP with a 10 year battery warranty to 70% in Australia.
- Sigenergy SigenStor: DC to AC ratio up to 2 on single phase (brochure); "multi-source black start" and on and off-grid listed in the Australian brochure; off-grid needs the Gateway; a Victorian off-grid job ran seven units in parallel (336 kWh); five layers of protection in each pack with its own fire suppression; about 5 ms switch to backup (a reviewer's figure); DC EV charging module, 12 or 25 kW; generator input exists (SolarQuotes doubted how well it works). Not found: how the bypass works, a three-phase oversizing figure, anything on Australian support.
- Fox ESS EQ4800: 4.66 kWh modules, up to 9 in one stack (41.93 kWh), IP65, sold at the cheaper end. Its throughput warranty is higher than Sigenergy's on paper (19.66 MWh a module, about 4.2 MWh per kWh, against about 3.04 MWh per usable kWh), so throughput is not a point for Sigenergy unless the owner means something else by it. Not found either way: more than one stack on an inverter, black start.
- So "Fox cannot black start", "Fox cannot have multiple stacks" and "better Australian support" go in as our experience (the owner's), not as the maker's facts, until a document confirms them.

**Throughput, the owner's meaning (8 Dec 2026):** not the warranty figure. It is how much load the backed-up circuits can draw while the grid is on. Sigenergy: the Gateway passes up to 63 A to the backup side whatever the inverter size (a 21 A inverter still runs a 63 A load with the grid on; without the grid it is limited to the inverter and will overload past it). Fox ESS: the backup side only ever gets what the inverter can carry (43 A on the 10 kW). Goes in as a Sigenergy pro, "our experience" until the Gateway and Fox datasheets confirm the amps; matters when the whole home is on backup.

**Q1047, the owner's answer (8 Dec 2026):** the Sigenergy option against the Fox ESS 27 kWh is "10s-27": a 10 kW energy controller with 3 of the 10 kWh battery modules. The exact part numbers go in the product sheet (part 1). No open questions; waiting on the yes to build.

**Done means**
- Settings has a product with its part number, CEC listing and usable kWh, and its battery STCs show without being typed.
- On a battery quote, "Add an alternative" gives a second option with its own price.
- The proposal shows both options with part numbers, CEC listed, usable kWh, STCs, price, saving, payback and the checked pros and cons.
- The AI draft names the better option for this job, or asks a question; a point ticked off disappears from the proposal.
- The client picks one and accepts; the job has only that option's stages and the deposit matches its price. Accepting without picking is not possible.

**What was built, 8 Dec 2026 (spec A39 has the detail):**
- Part 1: Settings cards for products, battery STC rules and brand pros and cons (28 points seeded unchecked); the parts picker on the quote's bill card, which fills the battery kWh and the BSTC count; the parts table on the proposal's "Your system" page; the CEC pre-send check reads the picked parts.
- Part 2: an alternative is a quote of its own on the same quote number (`alternative_of`), added from the strip at the top of the main quote; the proposal's "Your options" page; the client picks one in the sign form; the server holds the quote for one option (`claim_quote_option`), builds the job from it and declines the rest (`settle_quote_options`).
- Part 3: "Ask the AI which suits this job" (`suggest-quote-option.js`, read only), the review panel, and the reasons on the proposal once a person has put them there.
- Changed from the plan: the option is a whole quote, not a mark on `cost_centres`, so every existing total, deposit, saving and job copy works on it unchanged. `solar-roi.js` was not touched; `supabase-client.js` changed only in the review fixes (`searchProjects`, `deleteProject`, `findLinkedSiteInspection`).
- Not built: linking a product sheet to the stock item or prebuild it is sold as.
- Tested on a scratch database (100 checks), in a browser against stubs (the Settings cards, the picker, the strip, the review panel, the proposal with options at sheet and phone size), the server paths over an in-memory database (job from an alternative, accept, decline, reopen, approve by email, delete) and with `scripts/proposal-fits.js`. The 6 model cases in `agents/evals/quote-option-pick/` and the click-through on the PR preview wait for the migration on staging (the preview needs its tables, and the AI key is only on the site).

After the review (8 Dec 2026): an alternative is left out of the client portal, the job pickers, the top search and the AI lookups; the job keeps the exact parts; costs logged on any option go to the job; the quote's lead and referrer move to the accepted option once its job exists (`quote_option_take_lead`), so the lead reward and link bonus are earned whichever option is chosen; a hold counts for two minutes (`chosen_option_at`); deleting a quote checks its alternatives first. Second round: a just-made alternative stays off the client's proposal until it differs from the main quote (and cannot be accepted until then); Mark declined, Extend and Reopen on an alternative act on the quote itself; approving an alternative by email takes an email tagged to the main quote; the site inspection shows on every option and the job; removing the last battery clears its size and STC count; a blanked Settings box never deletes a rule. Third round: an alternative made on a quote the client already has waits for "Put it on the proposal"; the reasons come off when an option is renamed or its parts change; `accept-quote` checks the client picked the option being signed; the option cards show part numbers, CEC listing and battery STCs; removing the last battery clears the BSTC dollars too; an ordinary quote's proposal is built once. Detail in spec A39.

Touches: `supabase-client.js` (`searchProjects`, `deleteProject`; `?v=` bumped on every page), `project.html` (wiring only), `settings.html` (wiring only), `quote.html`, `quotes.html`, `clients.html`, `leads.html`, `global-search.js`, new `public/js/product-sheets.js`, `settings-products.js`, `quote-system-products.js`, `quote-duplicate.js`, `quote-options.js`, `proposal-options.js`, `quote-option-pick.js`, `quote-option-advice.js`, `netlify/functions/accept-quote.js`, `decline-by-client.js`, `_shared/create-job-from-quote.js`, `_shared/solar-compliance-rules.js`, `_shared/agent-log.js`, `_shared/portal-data.js`, `_shared/ai-actions.js`, `_shared/chat-ai.js`, `_shared/client-duplicates.js`, `approval-actions.js`, `manually-approve-quote.js`, new `suggest-quote-option.js`, `agents/prompts/quote-option-pick.js`, `agents/evals/quote-option-pick/`, `scripts/proposal-fits.js`, `netlify.toml`, migration `20270103000000_product_sheets_and_quote_options.sql`.
