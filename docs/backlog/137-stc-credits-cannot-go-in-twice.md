# 137. STC credits cannot go in twice

**Status:** Planned 10 Dec 2026 after a read-only check, waiting on yes.

**Stage:** waiting on you

**Summary:** A quote can no longer be sent with a certificate credit that is doubled, left over or bigger than the system earns, and a job's STC list cannot hold the same certificates twice.

**Asked by the owner (10 Dec 2026):** "Check that stcs aren't able to be put in more than once accidentally."

**What the check found (10 Dec 2026, code on `staging` at e592b3ac).**

Already safe, nothing to change:
- The proposal, the option cards (item 133) and `quote_client_total` take each credit off once. An older quote that keeps its STCs on its stages uses those only when the quote itself holds none, never both.
- Invoices: `create-invoice.js` refuses a claim that carries more STC or BSTC credit than the quote's total less every earlier claim, with credit notes giving it back. Variations cannot carry a credit. The deposit invoice carries none.
- Xero gets one set of credit lines per invoice.
- With two options on a proposal only the accepted one becomes the job, so only its credits carry over.
- The parts picker (item 133) replaces the battery STC count, it never adds to it, and clears it when the last battery comes off.
- A Formbay payment advice imports once (its reference number is unique), and a ServiceM8 STC line is offered once per kind.

Gaps, worst first (none new from item 133, all four on the quote pass the ready-to-send check today):
1. A battery-only quote shows the solar STC boxes. Battery certificates typed there as well as in the BSTC box come off the price twice.
2. Nothing compares a count with the system. 500 battery STCs on a 9 kWh battery, or double the solar count, is accepted.
3. The dollar total of each credit is a box a person can type in. It can disagree with count x price, and clearing the count leaves the dollars on the quote.
4. Ticking "No BSTC on this quote" leaves the battery count and dollars in place, so the credit still comes off on the proposal while the check passes.
5. A job's STC list takes a second line of the same kind ("+ Add STCs" twice). The page only notes that the count is more than the quote credited.
6. A second Formbay form of the same kind linked to a job makes a new line with the quote's whole count again.

**Plan.**
1. Step 3 (the quote, and a job's Edit stages). The credit sums move out of `project.html` into `public/js/quote-credits.js`.
   - Each credit's dollars are count x price, shown, not typed. Clearing the count clears the dollars.
   - Ticking "No BSTC on this quote" clears the battery count and dollars.
   - A battery-only quote has no solar STC boxes. One that already holds a solar credit (a copied quote) shows it in red with "clear it".
   - Under each count: what the size earns, red when the count is over it.
2. The ready-to-send check (`solar-compliance-rules.js`, on the server, so a doubled credit cannot be sent):
   - a solar STC credit on a battery-only quote;
   - a battery STC count above what the battery earns (the largest of the parts' usable kWh and the quoted kWh, at the factor for the expected install date from `company_settings.bstc_rules`; skipped when no factor is set);
   - a solar STC count above what the system size earns (when the quote has a size);
   - a credit whose dollars are not count x price, dollars with no count, or "No BSTC" ticked with a battery credit still on the quote.
   Each message names the two numbers.
3. The job's STC list. A second line of a kind the job already has is refused unless it carries its own Formbay number ("This job's solar STCs are already recorded: edit that line"). A second Formbay form of the same kind takes the form's own count, not the quote's count again.

4. The counts fill themselves from the parts picked (owner, 10 Dec 2026: "Can the stcs be put in automatically based on panel and battery size?"). The battery side already does (item 133). The solar side follows the System size box, which comes from Pylon or is typed, because a panel's product sheet holds no wattage.
   - A panel's sheet gets "Watts per panel" (Settings, Products). Picking 30 x 440 W sets System size to 13.2 kW on step 3, and the count and dollars follow as they do now.
   - The install year follows the expected install date (today plus the usual lead time), the same date the battery factor uses, not today's calendar year. The line under the count shows the next period too ("Installed from 1 Jan 2027: 72"), because the deeming years step down each 1 January (13.2 kW in zone 3: 91 STCs in 2026, 72 in 2027).
   - With no panels picked the size stays as now (Pylon's design size, else typed).
   - Ready-to-send check: a System size that differs from the panels picked is listed with both figures.

**Migration** `20270107000000_product_watts.sql` (one added column, no data change, safe to run twice; 20270103 to 20270106 are taken by items 133, 136, 135 and 100):

```sql
alter table public.products add column if not exists watts numeric check (watts is null or watts > 0);
```

No change to invoices, Xero or stock.

**Done means.**
- A battery-only quote shows no solar STC boxes on step 3.
- Typing 500 in Number of BSTCs on a 9 kWh battery quote turns the line under it red, and the ready-to-send check lists it with both numbers.
- Clearing a count clears its dollars. Ticking "No BSTC on this quote" clears the battery count and dollars.
- The STC total and BSTC total cannot be typed in.
- Picking 30 panels of 440 W on a solar quote sets System size to 13.2 kW and fills the STC count and dollars, with the 1 January figure under it.
- On a job with its solar STCs recorded, "+ Add STCs" with Solar again is refused with the message.

**Touches:** `public/project.html` (smaller: the credit sums move out, one-line calls stay), new `public/js/quote-credits.js`, `netlify/functions/_shared/solar-compliance-rules.js`, `netlify/functions/check-solar-compliance.js`, `netlify/functions/_shared/formbay-sync.js`, `public/js/product-sheets.js`, `public/js/quote-system-products.js`, `public/js/settings-products.js`, migration `20270107000000_product_watts.sql`. Not `supabase-client.js`.

**Overlaps:** PR 629 (item 113, hot water) edits the same "+ Add STCs" line in `project.html` and a line each in `solar-compliance-rules.js` and `formbay-sync.js`; PR 782 (item 136) edits `project.html` in the variations part. Both are drafts. Follows item 133 (same step 3), so it is built in the item 133 chat and goes into `staging`.
