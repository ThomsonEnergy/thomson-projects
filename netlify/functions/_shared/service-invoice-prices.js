// The price of a price list line on an invoice (backlog item 213, 24 Dec 2026: SI3070 on J7074 was sold at
// the ServiceM8 quote's rates, not the price list's). On a price list job (item 109) an invoice's price
// list lines used to take the price list price whatever was sent, so a price typed on the invoice was
// thrown away without a word. Now:
//   Admin and Finance   the price they send is the price (zero or more). For that invoice only: the
//                       job's own price (job_service_lines) and the price list are not changed.
//   Sales               a price the invoice already holds for that line can be sent back as it is (a later
//                       save does not undo Finance's price); any other price, and a line new to the
//                       invoice, is the price list price.
//   No price sent       the price the invoice holds for that line, else the price list price.
// The line's wording always comes from the price list. Which lines are price list lines, and what they
// cost, is asked of forceServicePrices (_shared/service-jobs.js) on a copy that carries no price, so the
// rule lives in one place. Called by create-invoice.js and update-invoice-lines.js. Writes nothing.
//
//   setServicePrices(admin, projectId, claims, { role, savedLines, stageName })
//     claims      as those two functions take them ({ costCentreId, items: [...] }); changed in place
//     role        the caller's role (requirePricingRole)
//     savedLines  the invoice's own lines before this save (invoice_line_items rows); none on a new invoice
//     stageName   (costCentreId) => the stage's name, for the history words
//   -> { error } when a price sent is not a price (or a prebuild is not named by one id), else { words }: one phrase for each price list price
//      this save changed ("Remove and refit solar panels on Reconnection: $64.00 to $70.00 each")

const { forceServicePrices } = require('./service-jobs');
const { FINANCE_ROLES } = require('./require-finance-role');
const { moneyText } = require('./invoice-events');
const { r2 } = require('./invoice-items');

const MAX_PRICE = 1000000;

async function setServicePrices(admin, projectId, claims, { role, savedLines = [], stageName = () => '' } = {}) {
  // a prebuild is named by one id: anything else (a list) would be read one way here and another when priced
  const odd = (claims || []).some((c) => ((c && Array.isArray(c.items) && c.items) || []).some((it) => it && it.kind === 'prebuild' && typeof it.prebuildId !== 'string'));
  if (odd) return { error: 'A prebuild on this invoice is not one from the library.' };
  const probe = (claims || []).map((c) => ({
    costCentreId: c && c.costCentreId,
    items: ((c && Array.isArray(c.items) && c.items) || []).map((it) => (it && it.kind === 'prebuild' ? { kind: 'prebuild', prebuildId: it.prebuildId } : null)),
  }));
  await forceServicePrices(admin, projectId, probe);

  const maySet = FINANCE_ROLES.includes(role);
  const words = [];
  for (let i = 0; i < probe.length; i++) {
    for (let j = 0; j < probe[i].items.length; j++) {
      const listed = probe[i].items[j];
      if (!listed || typeof listed.unitPrice !== 'number') continue; // not a price list line
      const it = claims[i].items[j];
      const list = r2(listed.unitPrice);
      // what the invoice holds for this line now (more than one when the same line is on the stage twice)
      const held = (savedLines || []).filter((l) => l.kind === 'prebuild' && l.cost_centre_id === probe[i].costCentreId && l.prebuild_id === listed.prebuildId).map((l) => r2(l.unit_price));
      const sent = it.unitPrice == null ? null : Number(it.unitPrice);
      let price = held.length ? held[0] : list;
      if (sent !== null && maySet) {
        if (it.unitPrice === '' || !Number.isFinite(sent) || sent < 0 || sent > MAX_PRICE) return { error: `The price each on ${listed.description} is not a price.` };
        price = r2(sent);
      } else if (sent !== null) {
        price = Number.isFinite(sent) && held.some((h) => Math.abs(h - r2(sent)) < 0.005) ? r2(sent) : list;
      }
      const before = held.some((h) => Math.abs(h - price) < 0.005) ? price : (held.length ? held[0] : list);
      it.unitPrice = price;
      it.description = listed.description;
      if (Math.abs(price - before) >= 0.005) {
        const stage = stageName(probe[i].costCentreId);
        words.push(`${listed.description}${stage ? ` on ${stage}` : ''}: ${moneyText(before)} to ${moneyText(price)} each`);
      }
    }
  }
  return { words };
}

module.exports = { setServicePrices };
