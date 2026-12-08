// Product sheets (backlog item 133): the sums and words every screen shares about the exact parts
// on a quote. A product sheet is one row of the products table (Settings > Products): brand, part
// number, the name a client reads, nominal and usable kWh, and whether it is on the CEC approved
// list. A quote keeps the parts picked for it as a snapshot of those rows with a quantity each
// (projects.system_products), so a sent proposal does not change when a sheet is edited later.
//
// Who calls it: js/settings-products.js (Settings), js/quote-system-products.js (the picker on a
// quote's bill card), quote.html (the proposal's Your system table) and
// netlify/functions/_shared/solar-compliance-rules.js (the CEC check). Pure functions: no page,
// no database.

const PRODUCT_KINDS = { battery: 'Battery', inverter: 'Inverter', gateway: 'Gateway', panel: 'Solar panels', ev_charger: 'EV charger', other: 'Other' };

// When a brand's pro or con matters. A point with no tag matters on every job.
const BRAND_POINT_TAGS = {
  backup: 'Whole-home backup',
  off_grid: 'Off-grid',
  generator: 'Generator on site',
  three_phase: 'Three-phase',
  ev: 'EV charging',
  expand: 'Adding more later',
  big_solar: 'A lot of solar',
  vpp: 'VPP',
  budget: 'Tight budget',
};

const psNum = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const psRound = (n, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;
const psList = (system) => (Array.isArray(system) ? system.filter(p => p && typeof p === 'object') : []);

// What a quote keeps of a product sheet: enough to print the proposal without reading the sheet again.
function productSnapshot(product, qty) {
  const p = product || {};
  return {
    product_id: p.id || p.product_id || null,
    brand: p.brand || '', part_number: p.part_number || '', name: p.name || '', kind: p.kind || 'other',
    nominal_kwh: p.nominal_kwh == null ? null : psNum(p.nominal_kwh),
    usable_kwh: p.usable_kwh == null ? null : psNum(p.usable_kwh),
    cec_listed: !!p.cec_listed, cec_checked_on: p.cec_checked_on || null,
    qty: Math.max(1, Math.round(psNum(qty) || 1)),
  };
}

// The usable (or nominal) kWh of every battery part picked, times its quantity.
function systemKwh(system, field = 'usable_kwh') {
  return psRound(psList(system).filter(p => p.kind === 'battery').reduce((s, p) => s + psNum(p[field]) * (psNum(p.qty) || 1), 0));
}

// The parts the CEC keeps an approved list for (batteries, inverters, panels) that are not marked
// listed. Empty means every such part on the quote is marked CEC listed.
function systemNotCecListed(system) {
  return psList(system).filter(p => ['battery', 'inverter', 'panel'].includes(p.kind) && !p.cec_listed);
}
// True when the quote has a battery picked and every battery picked is marked CEC listed.
function systemBatteriesCecListed(system) {
  const batteries = psList(system).filter(p => p.kind === 'battery');
  return batteries.length > 0 && batteries.every(p => p.cec_listed);
}

// ---------- battery STCs ----------
// rules: company_settings.bstc_rules = { factors: [{ from, to, factor }], tiers: [{ up_to, share }] }.
// The factor is the one for the period the install date falls in; the tiers say how much of the
// factor each slice of usable kWh earns (all of it to 14 kWh, 60% to 28, 15% to 50, from 1 May
// 2026). Whole certificates, rounded down, as the CER's calculator does.

// The period an install date (yyyy-mm-dd) falls in, or null when no period covers it.
function bstcPeriod(rules, date) {
  const d = String(date || '');
  return ((rules && rules.factors) || []).find(f => f && psNum(f.factor) > 0 && String(f.from || '') <= d && (!f.to || d <= String(f.to))) || null;
}
// The period after the one given (the next step down), or null.
function bstcNextPeriod(rules, period) {
  if (!period || !period.to) return null;
  return ((rules && rules.factors) || []).filter(f => f && psNum(f.factor) > 0 && String(f.from || '') > String(period.to))
    .sort((a, b) => String(a.from).localeCompare(String(b.from)))[0] || null;
}
// Battery STCs for a usable size on an install date: { count, factor, from, to, countedKwh }, or
// null when the size is nothing or no period covers the date (staff then type the count).
function bstcCount(usableKwh, rules, date) {
  const kwh = psNum(usableKwh);
  const period = bstcPeriod(rules, date);
  if (!(kwh > 0) || !period) return null;
  const tiers = ((rules && rules.tiers) || []).map(t => ({ upTo: psNum(t.up_to), share: psNum(t.share) })).filter(t => t.upTo > 0).sort((a, b) => a.upTo - b.upTo);
  let weighted = 0, counted = 0, from = 0;
  if (!tiers.length) { weighted = kwh; counted = kwh; }
  tiers.forEach(t => {
    const slice = Math.max(0, Math.min(kwh, t.upTo) - from);
    weighted += slice * t.share;
    counted += slice;
    from = Math.max(from, t.upTo);
  });
  // the tiny nudge stops 95.2 + 53.04 landing on 148.23999 and losing a certificate it should not
  return { count: Math.floor(weighted * psNum(period.factor) + 1e-9), factor: psNum(period.factor), from: period.from, to: period.to || null, countedKwh: psRound(counted) };
}

// The proposal's table of the parts quoted, with the battery's usable size and its battery STCs
// under it. esc: the page's own HTML escaper. bstcQty: the count claimed on the quote (0 for none).
function systemProductsTableHtml(system, esc, bstcQty) {
  const rows = psList(system);
  if (!rows.length) return '';
  const listed = (p) => (p.cec_listed ? 'Listed' : (['battery', 'inverter', 'panel'].includes(p.kind) ? '-' : 'Not required'));
  const usable = systemKwh(rows);
  const stcs = Math.round(psNum(bstcQty));
  // the part number sits under the name, so the table is four columns and fits a phone
  const under = (p) => [p.part_number ? `Part number ${esc(p.part_number)}` : '', p.kind === 'battery' && psNum(p.usable_kwh) > 0 ? `${esc(String(psNum(p.usable_kwh)))} kWh usable each` : ''].filter(Boolean).join(', ');
  return `
    <table class="split">
      <thead><tr><th>Item</th><th>Equipment</th><th>CEC approved list</th><th class="num">Qty</th></tr></thead>
      <tbody>${rows.map(p => `<tr>
        <td>${esc(PRODUCT_KINDS[p.kind] || 'Other')}</td>
        <td>${esc([p.brand, p.name].filter(Boolean).join(' '))}${under(p) ? `<br><span style="font-size:12px; opacity:.75; overflow-wrap:anywhere;">${under(p)}</span>` : ''}</td>
        <td>${listed(p)}</td>
        <td class="num">${esc(String(psNum(p.qty) || 1))}</td></tr>`).join('')}</tbody>
    </table>
    ${usable > 0 ? `<p style="margin:8px 0 16px; font-size:13px;">Battery: <strong>${esc(String(usable))} kWh usable</strong> in total${stcs > 0 ? `, earning <strong>${esc(String(stcs))} battery STCs</strong> (the federal discount on the Investment summary)` : ''}.</p>` : ''}`;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { PRODUCT_KINDS, BRAND_POINT_TAGS, productSnapshot, systemKwh, systemNotCecListed, systemBatteriesCecListed, bstcPeriod, bstcNextPeriod, bstcCount, systemProductsTableHtml };
}
