# 147. Variations signed on site: estimate at schedule of rates or a quoted price

**Status:** Planned 15 Dec 2026, waiting on the owner's yes to the plan and two questions.

**Summary:** The client signs a variation on the spot on the tech's phone or tablet, or by email; two kinds: an estimate billed at our schedule of rates, or a quoted price.

Owner, 15 Dec 2026: "Need the ability to have the client sign variations onsite give them a estimate but billed per our schedule of rates or quoted we can email for them to sign or they can sign in the app".

**What is there today (read from the code, 15 Dec 2026):**
- **Fixed price** (quoted): pricing roles only (`create-variation.js`). Emailed with a sign online link, the client draws a signature on `quote.html?variation=` (`accept-variation.js`). Staff can record "approved in person" with a note, but no signature.
- **Do and charge**: any staff, billed on hours and stock logged. No estimate, nothing for the client to see or sign.

**Plan:**
1. **Two kinds, plain names.** "Quoted price" (today's fixed price) and "Schedule of rates" (today's do and charge). Both use the same line editor (`variation-fixed-editor.js`): labour hours at the Schedule of Rates tiers, Stock and prebuilds, priced on the server.
2. **Schedule of rates gets an estimate.** The lines become the estimate. The client's page and PDF say "Estimate $X: billed at our schedule of rates for the time and materials used, this estimate is a guide", with the rates table (the one estimate quotes already print). It still gets its stage at once so the team can clock on, and is still billed on actuals (`price-variations.js`, `bill-variations.js` unchanged in how they price).
3. **Sign on this device.** A button on every variation card opens the client's own variation page full screen on the tech's phone or tablet; the client types their name and draws. Same path as signing online (`accept-variation.js`, `_shared/approve-variation.js`), so the signature, PDF and stage are the same; the record says "signed on site, on <staff>'s device".
4. **Email to sign** as now, for both kinds.
5. **Estimate vs actual.** The variation card and the claim panel show "Estimate $X, so far $Y".
6. **Who can do what:** any staff can create and get a schedule of rates variation signed (billed on actuals, no price risk). Quoted price stays with pricing roles unless the owner says otherwise (question 1).

**Questions for the owner:**
1. Can techs on site give a quoted (fixed) price, priced by the app from the rates and stock, or does a quoted price stay office only?
2. Should a schedule of rates variation that is not signed (or recorded approved) be held back from invoicing, or bill with a red "Not signed" mark?

Touches: `project.html` (Variations tab hooks only, no new inline code), `supabase-client.js`, `public/quote.html`, `public/js/variation-fixed-editor.js`, new `public/js/variation-sign.js`, `create-variation.js`, `accept-variation.js`, `_shared/approve-variation.js`, `approval-actions.js`, `generate-client-document-pdf.js`, `invoice-claim.js`, `price-variations.js`, `bill-variations.js`, migration `20270119000000_variation_estimates.sql` (estimate lines and signing on do and charge, `get_variation_by_token` returns the kind and rates).
