// The job page's money figures (backlog item 120): the sums behind the money strip, the cost bars,
// the Quoted split and Job split charts, the labour card and each stage's cost and margin card, and
// the HTML for each. One place, so every figure on the page comes from the same numbers.
// Called by project.html (loadProject and render). Reads only: job_material_costs (migration
// 20261225000000) and jobs-left-to-invoice.js through js/left-to-invoice.js.
// Needs from supabase-client.js: money, escapeHtml, costCentreNumber.
//
// The rules (owner, 30 Nov 2026):
//   Labour, actual    each shift at that person's own pay rate and overhead, worked out on the server
//                     (_shared/compute-labour-cost.js); this file only adds the stages up.
//   Labour, estimate  the labour sell price divided by 1.45 (the company's default markup, sent with
//                     the labour figures as rates.labourMarkup), the same on every job whatever a
//                     stage's own materials markup is. Nothing is added on top.
//   Materials         job_material_costs: PO lines received to the job, stock used on it, one-off
//                     items typed onto an invoice, and on a job from ServiceM8 the cost ServiceM8
//                     held for its materials (the bigger of that and what is costed here).
//   Profit            a quoted job: the quote less actual cost. A do and charge job: invoiced plus
//                     left to invoice, less actual cost.

// Puts job_material_costs' rows onto the job and its stages. rows is the function's answer, or
// { error } when it could not be read (then the cost and profit figures show "-", never a low one).
function jobApplyMaterialCosts(project, rows) {
  const failed = !Array.isArray(rows);
  const sum = { costed: 0, oneOff: 0, sm8: 0, total: 0, failed };
  const byStage = {};
  (failed ? [] : rows).forEach((r) => {
    sum.costed += Number(r.costed) || 0;
    sum.oneOff += Number(r.one_off) || 0;
    sum.sm8 += Number(r.sm8) || 0;
    sum.total += Number(r.materials) || 0;
    if (r.cost_centre_id) byStage[r.cost_centre_id] = Number(r.materials) || 0;
  });
  project.material_costs = sum;
  const stages = project.cost_centres || [];
  stages.forEach((c) => { c.actual_material_cost = byStage[c.id] || 0; });
  // Most PO lines received to a job carry no stage. On a job with one stage they can only be that
  // stage's, so its card shows the job's whole figure; with more stages they stay with the job.
  if (stages.length === 1) stages[0].actual_material_cost = sum.total;
}

// Every figure the job page shows, from the job as loadProject leaves it. rates is
// get-accrued-labour-cost's overheadRates (null for a role that is not shown costs).
function jobMoney(project, rates) {
  const centres = (project.cost_centres || []).slice().sort((a, b) => a.sort_order - b.sort_order);
  const total = (pick) => centres.reduce((s, c) => s + (Number(pick(c)) || 0), 0);
  // no rates (a role not shown costs, or the labour figures could not be read): the usual 45%
  const markup = rates && rates.labourMarkup != null ? Number(rates.labourMarkup) : NaN;
  const labourFactor = 1 + (Number.isFinite(markup) && markup > -100 ? markup : 45) / 100;
  const indirectRate = Number(rates && rates.indirectRate) || 0;

  const quoted = total((c) => c.quoted_amount);
  const invoiced = total((c) => c.invoiced_amount);
  const labourSell = total((c) => c.estimated_labour_cost);
  const labourEstimate = labourSell / labourFactor;
  const materialEstimate = total((c) => c.estimated_material_cost);
  const estimate = labourEstimate + materialEstimate;
  const quotedHours = total((c) => c.quoted_hours);
  // The job's own labour totals where the server sent them (a shift on no stage is in the job's
  // total and in no stage's, and the Jobs list reads the same totals); the stages added up if not.
  const t = project.labour_totals || {};
  const own = (key, pick) => (t[key] != null ? Number(t[key]) || 0 : total(pick));
  const labour = own('totalActualLabourCost', (c) => c.actual_labour_cost);
  const hours = own('totalActualHours', (c) => c.actual_hours);
  const indirect = own('totalIndirectOverhead', (c) => c.actual_indirect_overhead);
  const materials = project.material_costs || { costed: 0, oneOff: 0, sm8: 0, total: 0, failed: false };
  const warranty = Number(project.net_warranty_cost) || 0;
  const actual = labour + materials.total + warranty;
  const budgetPercent = project.labour_budget_percent != null ? project.labour_budget_percent
    : (labourEstimate > 0 ? Math.round((labour / labourEstimate) * 100) : 0);
  return {
    centres, labourFactor, quoted, invoiced,
    remaining: Math.max(0, quoted - invoiced),
    pctInvoiced: quoted ? Math.min(100, Math.round((invoiced / quoted) * 100)) : 0,
    labourSell, labourEstimate, materialEstimate, estimate,
    estimatedProfit: quoted - estimate,
    quotedHours, quotedIndirect: quotedHours * indirectRate,
    labour, hours, indirect, materials, warranty, actual,
    // the materials or the labour could not be read: cost and profit show "-", never a low figure
    unread: !!materials.failed || !!project.labour_unread,
    actualProfit: quoted - actual,
    budgetPercent, overBudget: budgetPercent > 100,
    // do and charge: made with "+ New job (no quote)" or switched to it (js/job-type.js)
    quoteFree: project.proposal_template === 'direct_job',
    isJob: !!project.job_number,
  };
}

const jobMoneyNote = (text) => `<div class="subtitle" style="margin:2px 0 0; font-size:12px;">${text}</div>`;
const jobInclOverheads = (amount) => jobMoneyNote(`incl. overheads ${money(amount)}`);
const jobSigned = (n) => (n >= 0 ? 'positive' : 'negative');
// A cost or a profit: "-" when the materials or the labour could not be read.
const jobCostMoney = (m, n) => (m.unread ? '-' : money(n));

// Shown under Actual profit when the quote has materials and none are costed to the job though
// work has started: the profit above it is reading high.
function jobMaterialsWarning(m) {
  if (m.quoteFree || !m.isJob || m.unread) return '';
  if (!(m.materialEstimate > 0) || m.materials.total > 0) return '';
  if (!(m.hours > 0) && !(m.quoted > 0 && m.invoiced >= m.quoted - 0.01)) return '';
  return `<div class="subtitle" style="margin:2px 0 0; font-size:12px; color:var(--amber, #d97706);">Materials costed ${money(0)} of ${money(m.materialEstimate)} quoted, profit reads high</div>`;
}

// The money strip under the job's heading. The data-oh-* values feed project.html's
// applyOverheadsToCosts (the "incl. overheads" note for pricing roles).
function jobMoneyStripHtml(m) {
  const stat = (label, value, { cls = '', attrs = '', extra = '' } = {}) =>
    `<div class="stat"${attrs}><div class="label">${label}</div><div class="value ${cls}">${value}</div>${extra}</div>`;
  // (left off an actual cost tile whose materials could not be read: the note would add overheads to a low figure)
  const oh = (cost, ohIndirect, price, profit, more = '') => (more.includes('data-oh-actual') && m.unread ? ''
    : ` data-oh-cost="${cost}" data-oh-indirect="${ohIndirect}" data-oh-price="${price}" data-oh-profit="${profit}"${more}`);
  if (m.quoteFree) {
    return `<div class="job-money">
      ${stat('Actual cost so far', jobCostMoney(m, m.actual), { attrs: oh(m.actual, m.indirect, m.invoiced, m.invoiced - m.actual, ' data-oh-actual="1"') })}
      ${stat('Invoiced', money(m.invoiced))}
      <div class="stat" title="Work done and not yet on an invoice, at the price the next invoice would carry"><div class="label">Left to invoice</div><div class="value" id="job-left-to-invoice">...</div></div>
      <div class="stat" title="Invoiced plus left to invoice, less actual cost"><div class="label">Profit</div><div class="value" id="job-profit">...</div><div id="job-profit-note"></div></div>
    </div>`;
  }
  return `<div class="job-money">
    ${stat('Quote total', money(m.quoted))}
    ${stat('Cost estimate', money(m.estimate), { attrs: oh(m.estimate, m.quotedIndirect, m.quoted, m.estimatedProfit, ` data-oh-hours="${m.quotedHours}"`) })}
    ${stat('Estimated profit', money(m.estimatedProfit), { cls: jobSigned(m.estimatedProfit) })}
    ${m.isJob ? `
    ${stat('Invoiced', money(m.invoiced))}
    ${stat('Left to invoice', money(m.remaining))}
    ${stat('Actual cost', jobCostMoney(m, m.actual), { attrs: oh(m.actual, m.indirect, m.quoted, m.actualProfit, ' data-oh-actual="1"') })}
    ${stat('Actual profit', jobCostMoney(m, m.actualProfit), { cls: m.unread ? '' : jobSigned(m.actualProfit), extra: jobMaterialsWarning(m) })}` : ''}
  </div>`;
}

// Progress and Estimated vs accrued cost: a quoted job's two bars on the Summary tab.
function jobCostBarsHtml(m) {
  const max = Math.max(m.estimate, m.actual, 1);
  const over = m.actual > m.estimate;
  const colour = over ? 'var(--red)' : 'var(--green)';
  const bar = (pct, fill) => `<div style="background:var(--surface-2); border-radius:999px; height:10px; overflow:hidden;"><div style="background:${fill}; width:${Math.round(pct)}%; height:100%; border-radius:999px;"></div></div>`;
  return `
    <div class="card" data-in="costs" style="margin-top:20px;">
      <h2>Progress</h2>
      <div class="progress-track"><div class="progress-fill" style="width:${m.pctInvoiced}%"></div></div>
      <p class="subtitle" style="margin:8px 0 0;">${m.pctInvoiced}% invoiced (${money(m.invoiced)} of ${money(m.quoted)})</p>
    </div>
    <div class="card" data-in="costs" style="margin-top:20px;">
      <h2 style="margin-bottom:14px;">Estimated vs accrued cost</h2>
      <div style="display:flex; justify-content:space-between; margin-bottom:4px;"><span class="subtitle">Estimated</span><span style="font-weight:600;">${money(m.estimate)}</span></div>
      <div style="margin-bottom:14px;">${bar((m.estimate / max) * 100, 'var(--muted)')}</div>
      <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
        <span class="subtitle">Accrued (real)</span>
        <span id="cost-allocated-value" style="font-weight:600; cursor:pointer; text-decoration:underline dotted; text-underline-offset:4px; color:${colour};" title="Click to see the timesheets behind this figure">${jobCostMoney(m, m.actual)}</span>
      </div>
      ${bar(m.unread ? 0 : (m.actual / max) * 100, colour)}
      <p class="subtitle" style="margin-top:8px;">Estimated = the quote's labour at sell price / ${m.labourFactor.toFixed(2)} + its materials at cost. Accrued = labour from timesheets (each shift at that person's own cost, once it is clocked out) + purchase order lines received to the job + stock used on it + one-off items on its invoices${m.materials.sm8 > 0 ? ' + costs from ServiceM8 (Purchase Orders tab)' : ''}. Click the accrued figure to see the timesheets behind it.</p>
    </div>`;
}

// One ring: slices are [{ label, amount, colour, note }], shares of total. A slice that would go
// below zero cannot be drawn, so then the reason is said in words instead.
function jobRingHtml(slices, total, emptyText) {
  if (!(total > 0) || slices.some((s) => s.amount < 0)) return `<p class="subtitle">${emptyText}</p>`;
  let at = 0;
  const stops = slices.map((s) => {
    const from = at;
    at = Math.min(100, at + (s.amount / total) * 100);
    return `${s.colour} ${from.toFixed(1)}% ${at.toFixed(1)}%`;
  });
  const pct = (n) => Math.round((n / total) * 1000) / 10;
  return `
    <div style="display:flex; align-items:center; gap:24px; flex-wrap:wrap;">
      <div style="width:120px; height:120px; border-radius:50%; flex-shrink:0; background:conic-gradient(${stops.join(', ')});"></div>
      <div>${slices.map((s) => `
        <p style="margin:0 0 6px;"><span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:${s.colour}; margin-right:8px;"></span>${s.label} - ${money(s.amount)} (${pct(s.amount)}%)</p>${s.note ? `<div style="margin:-4px 0 6px 18px;">${s.note}</div>` : ''}`).join('')}
      </div>
    </div>`;
}

// What real spend made of a price: materials, labour, warranty work if any, and what is left.
function jobSplitRingHtml(m, price, emptyText) {
  const slices = [
    { label: 'Materials', amount: m.materials.total, colour: 'var(--accent)' },
    { label: 'Labour', amount: m.labour, colour: 'var(--green)', note: jobInclOverheads(m.labour + m.indirect) },
  ];
  if (m.warranty > 0) slices.push({ label: 'Warranty jobs', amount: m.warranty, colour: 'var(--red)' });
  slices.push({ label: 'Profit', amount: price - m.actual, colour: 'var(--muted)' });
  return jobRingHtml(slices, price, emptyText);
}

// Quoted split and Job split (Summary tab). A do and charge job has no quote to split, so it gets
// the Job split only, drawn by fillJobMoney once Left to invoice has landed.
function jobSplitCardsHtml(m) {
  if (m.quoteFree) {
    return `<div class="card" data-in="costs"><h2>Job split</h2><p class="subtitle" style="margin:0 0 12px;">Real spend so far against what the job is invoiced for.</p><div id="job-split-ring"><p class="subtitle">Working it out...</p></div></div>`;
  }
  const quotedRing = jobRingHtml([
    { label: 'Materials', amount: m.materialEstimate, colour: 'var(--accent)' },
    { label: 'Labour', amount: m.labourEstimate, colour: 'var(--green)', note: jobInclOverheads(m.labourEstimate + m.quotedIndirect) },
    { label: 'Profit', amount: m.estimatedProfit, colour: 'var(--muted)' },
  ], m.quoted, m.quoted > 0 ? `Cost (${money(m.estimate)}) has passed the quoted total (${money(m.quoted)}) - no split to show.` : 'Add quoted amounts to a stage to see the split.');
  const jobRing = m.unread ? '<p class="subtitle">The job\'s costs could not be read. Reload the page.</p>'
    : jobSplitRingHtml(m, m.quoted, m.quoted > 0 ? `Accrued cost (${money(m.actual)}) has passed the quoted total (${money(m.quoted)}) - no split to show.` : 'Add quoted amounts to a stage to see the split.');
  return `
    <div class="grid ${m.isJob ? 'cols-2' : ''}" data-in="costs">
      <div class="card"><h2>Quoted split</h2>${quotedRing}</div>
      ${m.isJob ? `<div class="card"><h2>Job split</h2><p class="subtitle" style="margin:0 0 12px;">Same breakdown, from real spend so far.</p>${jobRing}</div>` : ''}
    </div>`;
}

// The Summary tab's labour card: hours logged against hours quoted and how much of the labour
// estimate is used. A job with no labour quoted (do and charge) has no budget to measure against,
// so it shows the hours and the cost only. Field staff see hours and the % but never dollars.
function jobLabourCardHtml(m, pricingVisible) {
  const budgeted = m.labourSell > 0 || (!pricingVisible && m.quotedHours > 0);
  if (!budgeted && !(m.hours > 0)) return '';
  const cost = pricingVisible ? `<p style="margin:10px 0 0; font-size:14px;">Labour so far ${money(m.labour)} <span class="subtitle">(wages + direct overheads)</span></p>${jobInclOverheads(m.labour + m.indirect)}` : '';
  if (!budgeted) {
    return `<div class="card" data-in="costs"><h2 style="margin-bottom:2px;">Labour</h2><p class="subtitle" style="margin:0;">${m.hours.toFixed(1)} hrs logged.</p>${cost}</div>`;
  }
  const colour = m.overBudget ? 'var(--red)' : 'var(--green)';
  return `
    <div class="card" data-in="costs">
      <h2 style="margin-bottom:2px;">Overall labour budget</h2>
      <p class="subtitle" style="margin-bottom:14px;">${m.hours.toFixed(1)} hrs logged - ${m.quotedHours.toFixed(1)} hrs quoted, across every stage.</p>
      <div style="display:flex; justify-content:space-between; margin-bottom:6px;"><span class="subtitle">Labour budget</span><span style="font-weight:600; color:${colour};">${m.budgetPercent}%</span></div>
      <div style="background:var(--surface-2); border-radius:999px; height:10px; overflow:hidden;"><div style="background:${colour}; width:${Math.min(100, m.budgetPercent)}%; height:100%; border-radius:999px;"></div></div>
      <p class="subtitle" style="margin-top:8px; color:${colour};">${m.overBudget ? (m.budgetPercent - 100) + '% over' : (100 - m.budgetPercent) + '% remaining'}</p>
      ${cost}
    </div>`;
}

// One stage's cost and margin card on the Cost Centres tab (pricing roles). A stage with a quoted
// amount is measured against it; a stage with none (do and charge) against what it is invoiced for.
function jobStageMoneyCardHtml(project, c, position, m) {
  const figure = (label, value, colour = 'inherit') => `<div><p class="subtitle" style="margin:0 0 4px;">${label}</p><p style="font-size:20px; font-weight:600; margin:0; color:${colour};">${value}</p></div>`;
  const signed = (n) => (n === null ? 'inherit' : n >= 0 ? 'var(--green)' : 'var(--red)');
  const labourSell = Number(c.estimated_labour_cost) || 0;
  const labour = Number(c.actual_labour_cost) || 0;
  const materials = Number(c.actual_material_cost) || 0;
  const actual = labour + materials;
  const quoted = Number(c.quoted_amount) || 0;
  const invoiced = Number(c.invoiced_amount) || 0;
  const title = `<h2 style="margin-bottom:2px;">${costCentreNumber(project.job_number, position)} ${escapeHtml(c.name)} - cost &amp; margin</h2>`;
  const actualText = jobCostMoney(m, actual);
  if (!(quoted > 0)) {
    const profit = invoiced > 0 && !m.unread ? invoiced - actual : null;
    return `
      <div class="card">${title}
        <p class="subtitle" style="margin-bottom:14px;">No quoted amount on this stage: what it is invoiced for against real spend so far.</p>
        <div class="grid cols-3">
          ${figure('Invoiced', money(invoiced))}
          ${figure('Actual cost', actualText)}
          ${figure('Profit', profit === null ? '-' : `${money(profit)} (${Math.round((profit / invoiced) * 100)}%)`, signed(profit))}
        </div>
        <p class="subtitle" style="margin:14px 0 0;">Labour ${money(labour)}, materials ${money(materials)}.</p>
        ${jobInclOverheads(labour + (Number(c.actual_indirect_overhead) || 0))}
      </div>`;
  }
  const labourEstimate = labourSell / m.labourFactor;
  const materialEstimate = Number(c.estimated_material_cost) || 0;
  const gp = m.unread ? null : Math.round(((quoted - actual) / quoted) * 100);
  const labourMargin = labourSell > 0 ? Math.round(((labourSell - labour) / labourSell) * 100) : null;
  return `
    <div class="card">${title}
      <p class="subtitle" style="margin-bottom:14px;">Labour + materials, quoted cost vs real spend so far.</p>
      <div class="grid cols-3">
        ${figure('Quoted cost', money(labourEstimate + materialEstimate))}
        ${figure('Actual cost', actualText)}
        ${figure('Gross profit', gp === null ? '-' : gp + '%', signed(gp))}
      </div>
      <div class="grid cols-2" style="margin-top:14px; padding-top:14px; border-top:0.5px solid var(--border);">
        <div>
          <p class="subtitle" style="margin:0 0 4px;">Labour margin</p>
          <p style="font-size:15px; font-weight:600; margin:0; color:${signed(labourMargin)};">${labourMargin === null ? '-' : labourMargin + '%'} <span class="subtitle" style="font-weight:400;">(${money(labour)} of ${money(labourEstimate)})</span></p>
          ${jobInclOverheads(labour + (Number(c.actual_indirect_overhead) || 0))}
        </div>
        <div>
          <p class="subtitle" style="margin:0 0 4px;">Materials margin</p>
          <p style="font-size:15px; font-weight:600; margin:0;">${money(materials)} <span class="subtitle" style="font-weight:400;">of ${money(materialEstimate)} quoted</span></p>
        </div>
      </div>
    </div>`;
}

// Purchase Orders tab, on a job that came from ServiceM8 with costs on its lines (owner, 30 Nov
// 2026: "say in the po tab (costs from sm8)").
function jobSm8CostsHtml(m) {
  if (!(m.materials.sm8 > 0)) return '';
  const costedHere = m.materials.costed + m.materials.oneOff;
  return `<p class="subtitle" style="margin:0 0 14px; padding:8px 10px; background:var(--surface-2); border-radius:8px;">Costs from ServiceM8: <strong style="color:var(--text);">${money(m.materials.sm8)}</strong>. What the materials on this job's ServiceM8 lines cost in ServiceM8. The job's cost counts the bigger of this and what is costed here (${money(costedHere)} so far), so nothing is counted twice.</p>`;
}

// After each draw of a do and charge job: Left to invoice lands, then Profit and the Job split
// that depend on it. A figure that could not be read shows "-".
function fillJobMoney(project, m) {
  const leftEl = document.getElementById('job-left-to-invoice');
  if (!leftEl || !m.quoteFree) return;
  fetchLeftToInvoice([project.id]).then((answer) => {
    if (!leftEl.isConnected) return;
    const left = answer && answer[project.id] != null ? answer[project.id] : null;
    leftEl.textContent = left === null ? '-' : money(left);
    const known = left !== null && !m.unread;
    const price = known ? m.invoiced + left : 0;
    const profitEl = document.getElementById('job-profit');
    if (profitEl) {
      profitEl.textContent = known ? money(price - m.actual) : '-';
      profitEl.className = `value ${known ? jobSigned(price - m.actual) : ''}`;
    }
    const noteEl = document.getElementById('job-profit-note');
    if (noteEl) noteEl.innerHTML = known && left > 0 ? jobMoneyNote(`incl. ${money(left)} still to invoice`) : '';
    // the "incl. overheads" note (project.html, applyOverheadsToCosts) works company overhead out
    // from the tile's price and profit: give it the same ones the Profit tile uses
    const costTile = document.querySelector('.job-money [data-oh-actual]');
    if (costTile && known) {
      costTile.dataset.ohPrice = price;
      costTile.dataset.ohProfit = price - m.actual;
      if (typeof applyOverheadsToCosts === 'function') applyOverheadsToCosts(project);
    }
    const ringEl = document.getElementById('job-split-ring');
    if (ringEl) {
      ringEl.innerHTML = !known ? `<p class="subtitle">${m.unread ? 'The job\'s costs' : 'Left to invoice'} could not be read. Reload the page.</p>`
        : jobSplitRingHtml(m, price, price > 0 ? `Cost so far (${money(m.actual)}) has passed what the job is invoiced for (${money(price)}) - no split to show.` : 'Nothing invoiced or left to invoice yet.');
    }
  });
}
