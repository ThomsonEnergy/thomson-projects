# 213. Price list job: a typed invoice price sticks

**Status:** Built 24 Dec 2026 (Jasper), live on `main` (PR 1313). Written up in `docs/spec/item-109-price-list-jobs.md`.

**Stage:** on staging

**By:** Jasper

**Summary:** On a Disconnect and reconnect job, Finance and Admin can change Price each on the invoice and it saves; for everyone else the box is locked instead of quietly changing back

**The problem (Jasper, 24 Dec 2026):** SI3070 on J7074. "I can't edit the rates in the invoice, they are the price list ones but I want to edit them to suit the SM8 quote." "I just want to be able to edit those amounts, when I edit them it saves as the price list amount."

**The cause (checked 24 Dec 2026):** when an invoice on a price list job is opened again (Edit amounts), its own price list lines come back with the Price each box open (`js/project-invoice-actuals.js` only locks lines not yet on an invoice). On save `forceServicePrices` (`_shared/service-jobs.js`, item 109) puts the price list price back without a word. So the box takes a number and saves another.

## Fix

1. **Server.** A new small shared file, `_shared/service-invoice-prices.js`, called by `create-invoice.js` and `update-invoice-lines.js` in place of `forceServicePrices`. It asks `forceServicePrices` which lines are price list lines and what they cost (on a copy, so `service-jobs.js` is not changed: item 165 is rewriting that file), then:
   - Admin and Finance: the price sent is kept (a number, zero or more). The line's wording still comes from the price list.
   - Sales: the price the invoice already holds for that line is kept (so a later save by Sales does not undo Finance's price); a line new to the invoice goes on at the price list price, as today.
2. **History.** The invoice's history line names each price list price that was changed, old and new ("Remove and refit solar panels on Reconnection: $64.00 to $70.00 each").
3. **Panel.** `job-actuals.js` tells the panel each stage's price list lines and their list price. A price list line shows "Price list" and its box is open for Admin and Finance, locked for Sales, both before the invoice is made and when it is opened again. When the price differs from the list the line says "price list $64.00".
4. The price is for that invoice only. The job's own price list price (and what the other visit's invoice starts at) is not changed: that belongs with item 165's rewrite of the price list engine, noted there.

**Done means:**
1. Admin or Finance login, a Disconnect and reconnect job with an invoice not in Xero: Edit amounts, type a new Price each on a price list line, Save. Open it again: the new price is there, and the total followed.
2. The invoice's history shows the old and new price.
3. Sales login, the same invoice: the box on that line is locked, and saving another change keeps Finance's price.
4. A new invoice on a price list job with nothing changed still goes on at the price list price.

Touches: `supabase-client.js` (`?v=` of the panel only), `public/js/project-invoice-actuals.js`, `netlify/functions/_shared/service-invoice-prices.js` (new), `netlify/functions/_shared/job-actuals.js`, `netlify/functions/create-invoice.js`, `netlify/functions/update-invoice-lines.js`.

Overlaps: item 165 (Jasper, building in `claude/vigilant-cannon-x955i5`) rewrites `_shared/service-jobs.js`, which this fix does not change; its item names `js/project-invoice-actuals.js` but its branch has not changed that file (24 Dec 2026), so it picks this up when it merges `staging`. Items 174 and 212 change `update-invoice-lines.js` later and start from this.

Kind: bug fix into `main`. Migration no. Money yes (invoice prices, checked on the server by role), no database change so no backup.

Size: small, under an hour of chat build time, 1 PR.

Test on staging: admin@staging.test, finance@staging.test and sales@staging.test (password in `docs/STAGING.md`) on a Disconnect and reconnect job, then the Done means clicks. No key needed.

Simpler: the price box does what it shows. Finance fixes a price where they see it, and nobody else can type a price that is thrown away. No toggle added.

Best model: Fable 5.2, effort xhigh, because it changes who may set an invoice price, on the server.
