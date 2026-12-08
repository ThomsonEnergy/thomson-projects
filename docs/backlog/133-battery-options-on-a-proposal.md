# 133. Battery options on a proposal: recommended brand, an alternative, the client picks

**Status:** Planned 8 Dec 2026, waiting on yes and the owner's answers (below).

**Summary:** One proposal shows the recommended battery (Sigenergy) and an alternative (Fox ESS or another) side by side with each price, saving and payback, says which we recommend and why, and the client picks one when they accept

Owner, 8 Dec 2026 (Q1047, a Fox ESS 27 kWh quote): "add options to the battery proposal ... show why we recommend Sigenergy over fox or someone else so we can do the proposal for sig but also show the price for fox and allow them to select which one they want and also show which one is better and why".

**Plan:**
- A. On a Solar or Battery quote, "Add an alternative" copies the battery stages into a second option. Staff swap the battery in it (the prebuild or stock lines). The first option is marked Recommended; staff can move the mark. No limit of two, but two is the normal case.
- B. The proposal shows the options side by side: brand and model, usable kWh, price after rebates, yearly saving and payback (each worked out by `solar-roi.js` on its own size and price), and a comparison table of facts.
- C. "Why we recommend it": brand facts kept as data in Settings (one row per brand: warranty, throughput, backup, expandability, EV charging, plus our own reasons in our words), so a quote never has typed comparison text. Facts only from the maker's Australian documents or the owner.
- D. The client picks an option on the proposal before accepting. Accepting records the choice on the server; the job, deposit and invoices are built from the chosen option only. The other option's stages are kept on the quote but never reach the job.

**What the web search found, 8 Dec 2026 (unverified, the makers' sites could not be opened from the session):**
- Both are LFP, both carry a 10 year battery warranty to 70% capacity in Australia.
- Fox ESS EQ4800: 4.66 kWh modules, up to 9 in a stack (41.93 kWh), IP65, throughput warranty 19.66 MWh a module (about 4.2 MWh per kWh). Sold at the cheaper end.
- Sigenergy SigenStor: battery and inverter (energy controller) in one stack, 10 years on both, gateway 5 years; throughput warranty about 3.04 MWh per usable kWh (lower than Fox on paper); DC EV charging module (12 or 25 kW) that Fox does not have.
- So the case for Sigenergy is not the warranty numbers. It has to come from the owner: what we see on installs, backup, support, the app, expandability, three-phase, EV charging.

**Questions for the owner:**
1. Your reasons for recommending Sigenergy, in your words (the search does not make the case on its own).
2. Should the alternative ever be the recommended one on a quote, or is Sigenergy always recommended when it is on the quote?
3. On Q1047: what Sigenergy size goes against the Fox 27 kWh?

**Done means**
- On a battery quote, "Add an alternative" gives a second option with its own price.
- The proposal shows both with price, saving and payback, the Recommended mark and the reasons.
- The client picks one and accepts; the job has only the chosen option's stages and the deposit matches its price.
- Accepting without picking is not possible.

Touches: `project.html` (wiring only), `quote.html`, `settings.html` (wiring only), `supabase-client.js`, `netlify/functions/accept-quote.js`, `netlify/functions/_shared/create-job-from-quote.js`, `public/js/solar-roi.js`, a new `public/js/quote-options.js`, a migration (option on `cost_centres`, the chosen option on `projects`, a brand facts table, `get_quote_by_token`).
