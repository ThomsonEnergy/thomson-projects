# 147. Variations signed on site: estimate at schedule of rates or a quoted price

**Status:** Built 16 Dec 2026 (owner: yes), PR into `staging` from `claude/variations-signed-on-site-17973716206051`; migration 20270119000000 needs a yes before production at release. Spec A03 "Variations signed on site".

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

**The two questions (the owner said yes without answering them, so the safe defaults were built, 16 Dec 2026):**
1. Quoted prices stay office only (sell rates and markup are pricing-role data); anyone on the job can get an office-priced one signed on their device. Letting techs price on site is a follow-up if wanted.
2. An unsigned schedule of rates variation still bills, with a red "not signed by the client" mark on the card and in the invoice panel (holding it back could stop a real invoice).

Touches: `project.html` (Variations tab hooks only), `supabase-client.js` (version bump), `public/quote.html`, `public/js/variation-fixed-editor.js`, new `public/js/variation-sign.js`, new `variation-sign.js` function, `create-variation.js`, `accept-variation.js`, `decline-by-client.js`, `_shared/approve-variation.js`, `_shared/variation-lines.js`, `finalize-quote-documents-background.js`, `generate-client-document-pdf.js`, `invoice-claim.js`, `price-variations.js`, migration `20270119000000_variation_signing.sql` (estimate lines and signing on do and charge, `get_variation_by_token` returns the kind and rates).
