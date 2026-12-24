// "Invoice actual costs" panel on a job with no quote behind it (project.html, Direct Job:
// dashboard.html's "+ New job (no quote)"). There is no quoted amount to claim a % of, so
// this invoices what has actually accrued, per cost centre, from get-invoiceable-actuals.js:
//   Labour   one row per clocked shift not yet billed (item 41): date, start and finish,
//            who and their rate tier, hours, $/hr, total. "As per Schedule of Rates" (the
//            default) prices each shift by its bands (after hours, Saturday, Sunday, public
//            holiday multipliers) and rounds a person's day up to the 2 hour minimum;
//            "Flat" is one row per person at the base rate. A rate tier dropdown next to each
//            person (item 59) bills all of that person's rows on this invoice at another tier
//            (bands applied again, typed hours kept). Every row can be edited,
//            "+ Add labour" adds a row by rate tier (travel, someone who did not clock on),
//            and a "Less" line under the rows takes an amount or a percent off, lawyer
//            style. A job under a commercial agreement (item 48) shows one more line, the
//            agreement's percent off the labour rows (after Less), which create-invoice.js
//            works out and adds itself; the $/hr above it stay the full Schedule of Rates. Each row becomes a labour line on the invoice (invoice_line_items, kind
//            labour) naming the shifts it billed, so the next invoice offers only what is left.
//   Materials  "Itemised" (the default): one row per PO line received to the job or Stock
//            draw not yet billed (job_material_usage), at cost plus the cost centre's markup,
//            each editable; "Bulk": one editable Materials amount. Stock materials and
//            prebuilds can be added straight onto the invoice too (Stock comes out of the
//            warehouse when the invoice is created), and a one-off item (item 63): something
//            bought for this job that is not in Stock and is not added to Stock, typed in with
//            its price each (and cost each, for the job's margin).
//            A shift tagged Travelling or Packing (item 141) is its own row, named Travel or Packing
//            on screen and on the invoice line, in both rate modes.
//   Bill tick  every clocked shift and costed material has a Bill tick. Unticked, it is left
//            off this invoice and marked not billable on the job when the invoice is created,
//            so it stays off the next one (it shows greyed at the bottom: tick it to bill it).
//   Price list  a disconnect and reconnect job (item 109) bills its sheet's lines at the price list
//            price: they arrive as added items, and no labour or material rows. Admin and Finance can
//            type another price each for this invoice (item 213); for Sales the box is locked, before
//            the invoice is made and when it is opened again. A changed line shows the price list price.
//   Notes    "Work completed" (item 59, invoices.notes), written from the site notes by
//            generate-invoice-notes.js (js/invoice-notes.js) and edited, printed above the terms.
// Tick the cost centres to invoice, then raise ONE invoice covering all of them (one Xero
// invoice, a Labour / Materials line per cost centre) or a separate invoice for each.
// create-invoice.js prices and checks everything again on the server.
//
// Edit mode (item 64): openInvoiceActualCostsPanel(project, { invoice, onDone }) reopens an unpushed,
// unpaid do-and-charge invoice with its own lines (shifts, materials, Stock and prebuild items, one-off
// items, the Less line, the notes) ticked and editable, and everything on the job not yet on any invoice
// underneath, ticked too, so a PO that arrived after the invoice was made is not missed. Save sends the
// whole set to update-invoice-lines.js, which saves it into the same invoice in one step. The create
// panel offers "Add to SI123 instead" when such an invoice already exists on the job.
//
// Straight after creating (item 175): one invoice made reopens here in edit mode (the made option), so a
// change made after Create is saved like any other edit. Save shows only when something differs from
// what is saved, Email saves first, and Close asks when a change is not saved. Separate invoices (or one
// billed only as a lump) end on a list, each with Open (the invoice's own panel) and Email.
// Needs from supabase-client.js: supabaseClient, escapeHtml, money, friendlyError, getPrebuilds, getMyRole, isFinanceRole,
// loadStockPicker (js/stock-picker.js), wireInvoiceDueDate, shareOrigin, openModal, loadInvoiceActions (which brings
// emailInvoiceToClient from js/invoice-actions.js). Loaded on demand by loadInvoiceActuals.

// made: { invoiceNumber, invoiceToken, updated, emailed, emailNow, scroll, replace }, set by the panel itself
// when it reopens an invoice it has just created or saved; replace is the overlay it takes over from.
async function openInvoiceActualCostsPanel(project, { invoice: editTarget = null, onDone = null, made = null } = {}) {
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:100; padding:16px;';
  overlay.innerHTML = `<div class="card" style="max-width:440px; width:100%;"><p class="subtitle">${editTarget ? 'Opening the invoice...' : "Working out what's accrued..."}</p></div>`;
  // the panel it takes over from stays up (inert) until this one is ready, so nothing flashes
  const show = () => { if (made && made.replace.isConnected) made.replace.replaceWith(overlay); else if (!overlay.isConnected) document.body.appendChild(overlay); };
  if (!made) show();

  let actuals, prebuilds, maySetListPrice = false;
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const [res, pbs, role] = await Promise.all([
      fetch('/.netlify/functions/get-invoiceable-actuals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ projectId: project.id, invoiceId: editTarget ? editTarget.id : undefined }),
      }),
      getPrebuilds(),
      getMyRole(),
    ]);
    maySetListPrice = isFinanceRole(role); // the server checks again (_shared/service-invoice-prices.js)
    actuals = await res.json();
    if (!res.ok || !actuals.ok) throw new Error(actuals.error || 'Could not work out accrued costs');
    prebuilds = pbs || [];
  } catch (err) {
    const saved = made ? `<div class="success-box">${escapeHtml(made.invoiceNumber)} is ${made.updated ? 'saved' : 'created'}, but it could not be opened again here. Open it from the job's Invoices tab.</div>` : '';
    overlay.innerHTML = `<div class="card" style="max-width:440px; width:100%;">${saved}<div class="error-box">${escapeHtml(friendlyError(err))}</div><button type="button" class="secondary" id="ia-close-btn" style="margin-top:10px; width:100%;">Close</button></div>`;
    overlay.querySelector('#ia-close-btn').addEventListener('click', () => { if (made) window.location.reload(); else overlay.remove(); });
    show();
    return;
  }

  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const rules = actuals.rules || { minimumHours: 2, bands: { standard: { label: '', multiplier: 1 } } };
  const rateTiers = actuals.rateTiers || [];
  const edit = actuals.invoice || null; // the invoice being edited: its claims and line items
  const dateText = (key) => new Date(`${key}T00:00:00`).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  // Same pricing create-invoice.js uses (_shared/invoice-items.js), so
  // what's shown here is what gets charged unless it's typed over.
  const prebuildUnitPrice = (p, markup) => {
    const factor = 1 + (Number(markup) || 0) / 100;
    return r2((p.prebuild_components || []).reduce((s, c) => {
      const line = (Number(c.quantity) || 0) * (Number(c.unit_cost) || 0);
      return s + (c.item_type === 'labour' ? line : line * factor);
    }, 0));
  };

  let rateMode = 'schedule'; // labour: 'schedule' (as per Schedule of Rates) or 'flat'
  let materialMode = 'itemised'; // materials: 'itemised' or 'bulk' (edit mode is always itemised)
  let mode = 'combined';
  let rowKey = 0;
  // A different rate tier picked for a person on this invoice (item 59): staffId -> tier. Kept across
  // rebuilds (rate mode switch, Bill tick), so every clocked row of theirs is billed at it.
  const tierOverride = {};
  const tierFor = (l) => {
    const t = tierOverride[l.staffId];
    return t ? { rateTierId: t.id, tierName: t.name, rate: t.sellRate } : { rateTierId: l.rateTierId, tierName: l.tierName, rate: l.rate };
  };
  const tierName = (id) => (rateTiers.find(t => t.id === id) || {}).name || '';

  // The invoice's own lines, by cost centre (edit mode). Shifts already on it are rows of their own
  // (source 'invoice'), not rebuilt from the clocked data, so the hours and rates saved last time stay.
  const editLines = (edit && edit.invoice_line_items) || [];
  const onInvoiceEntries = new Set(editLines.flatMap(l => l.time_entry_ids || []));
  const onInvoiceUsage = new Map(editLines.filter(l => l.job_material_usage_id).map(l => [l.job_material_usage_id, l]));
  const isAgreementLine = (l) => /^Commercial agreement \(/.test(l.description || '');
  const isLessLine = (l) => /^Less: /.test(l.description || '') && !(l.time_entry_ids || []).length;

  // A credit variation taken off this invoice when it was made (item 176): a stage below zero with no lines.
  // Shown under the lines and counted in the total, never typed over or sent: the server keeps it.
  const credits = ((edit && edit.invoice_claims) || [])
    .map(k => ({ id: k.cost_centre_id, amount: r2((Number(k.labour_amount) || 0) + (Number(k.material_amount) || 0)) }))
    .filter(k => k.amount < 0 && !editLines.some(l => l.cost_centre_id === k.id))
    .map(k => ({ ...k, name: (actuals.centres.find(c => c.costCentreId === k.id) || {}).name || 'Variation' }));
  const creditTotal = r2(credits.reduce((s, k) => s + k.amount, 0));

  const centres = actuals.centres.filter(c => !credits.some(k => k.id === c.costCentreId)).map((c) => {
    const unbilledHours = r2((c.labourLines || []).filter(l => l.billable && !onInvoiceEntries.has(l.timeEntryId)).reduce((s, l) => s + l.hours, 0));
    // Bulk materials not yet invoiced: what has accrued less what earlier invoices took as a lump
    // (labour lines and itemised materials are already left out of both sides by the server).
    let material = r2(Math.max(0, c.materialSell - c.invoicedAmount));
    const materialRows = (c.materialLines || []).map((m) => {
      const on = onInvoiceUsage.get(m.usageId);
      return on
        ? { ...m, key: `m${rowKey++}`, source: 'usage', onInvoice: true, billable: true, quantity: Number(on.quantity) || 0, unitPrice: Number(on.unit_price) || 0, description: on.description || m.description }
        : { ...m, key: `m${rowKey++}`, source: 'usage' };
    });
    // A price list line (item 213): it carries its price list price (listPrice), and its price each is
    // locked unless this person may set it. The server holds the same rule, so a locked box is never typed over.
    const listed = (it) => (it.prebuildId in (c.servicePrices || {}) ? { ...it, listPrice: Number(c.servicePrices[it.prebuildId]) || 0, fixed: !maySetListPrice } : it);
    // the rest of the invoice's lines on this stage: added labour, the Less line, prebuilds and one-off items
    const mine = editLines.filter(l => l.cost_centre_id === c.costCentreId);
    const items = [];
    const invoiceRows = [];
    const less = { value: 0, unit: '$', reason: '' };
    mine.forEach((l) => {
      if (isAgreementLine(l)) return; // the server adds it again from the labour total
      if (l.kind === 'labour') {
        if (isLessLine(l)) { less.value = r2(-(Number(l.unit_price) || 0)); less.unit = '$'; less.reason = l.description.replace(/^Less: /, ''); return; }
        if ((l.time_entry_ids || []).length) {
          // the clocked shift(s) this line bills: the date and time come from the shift itself when the server has it
          const shift = (c.labourLines || []).find(x => l.time_entry_ids.includes(x.timeEntryId));
          invoiceRows.push({ key: `r${rowKey++}`, source: 'invoice', lineId: l.id, timeEntryIds: l.time_entry_ids, staffId: l.staff_id || (shift && shift.staffId) || null, staffName: shift ? shift.staffName : (l.description || '').split(':').pop().trim(), rateTierId: l.rate_tier_id || null, tierName: tierName(l.rate_tier_id), dateKey: shift ? shift.dateKey : null, start: shift ? shift.start : '', end: shift ? shift.end : '', hours: Number(l.quantity) || 0, rate: Number(l.unit_price) || 0, mult: 1, description: l.description, billable: true, activity: shift ? shift.activity : 'onsite' });
        } else {
          const name = tierName(l.rate_tier_id);
          invoiceRows.push({ key: `r${rowKey++}`, source: 'added', lineId: l.id, timeEntryIds: [], staffId: null, staffName: '', rateTierId: l.rate_tier_id || null, tierName: name, hours: Number(l.quantity) || 0, rate: Number(l.unit_price) || 0, note: name && l.description.startsWith(name) ? l.description.slice(name.length).replace(/^:\s*/, '') : l.description, billable: true });
        }
        return;
      }
      if (l.kind === 'prebuild') { items.push(listed({ kind: 'prebuild', lineId: l.id, prebuildId: l.prebuild_id, name: l.description, quantity: Number(l.quantity) || 0, unitPrice: Number(l.unit_price) || 0 })); return; }
      if (l.kind === 'custom') { items.push({ kind: 'custom', lineId: l.id, name: l.description, quantity: Number(l.quantity) || 0, unitPrice: Number(l.unit_price) || 0, unitCost: Number(l.unit_cost) || 0 }); return; }
      // kind material: a line with a usage row shows in materialRows above; one without (never made today) is a one-off
      if (l.kind === 'material' && !l.job_material_usage_id) items.push({ kind: 'custom', lineId: l.id, name: l.description, quantity: Number(l.quantity) || 0, unitPrice: Number(l.unit_price) || 0, unitCost: Number(l.unit_cost) || 0 });
    });
    // A price list job's lines not yet on an invoice (item 109, disconnect and reconnect): each at its
    // price list price.
    (c.serviceItems || []).filter(s => !s.invoiced && s.quantity > 0).forEach(s => items.push(listed({ kind: 'prebuild', prebuildId: s.prebuildId, name: s.name, quantity: s.quantity, unitPrice: s.unitPrice })));
    let bulkOnly = false;
    if (edit) {
      // materials billed as one amount on this invoice (made in Bulk mode): what the stage's claim holds
      // beyond its lines, kept as a one-amount row. The job's usage rows were covered by that amount, so
      // they are not offered as itemised lines here (that would bill them twice): the amount is typed over.
      const claim = (edit.invoice_claims || []).find(k => k.cost_centre_id === c.costCentreId);
      const linesMaterial = mine.reduce((s, l) => s + (Number(l.material_amount) || 0), 0);
      material = claim ? r2(Math.max(0, (Number(claim.material_amount) || 0) - linesMaterial)) : 0;
      bulkOnly = material > 0.004;
    }
    const onInvoice = mine.length > 0 || material > 0.004;
    const include = edit ? onInvoice : (unbilledHours > 0 || material > 0.004 || materialRows.some(m => m.billable) || items.length > 0);
    // Just created: the person has already said what this invoice bills, so a stage on it offers its own
    // lines and the ones they unticked, never something ticked by itself (it waits for the next invoice).
    const settled = !!made && onInvoice;
    let rows = bulkOnly ? materialRows.filter(m => m.onInvoice) : materialRows;
    if (settled) rows = rows.filter(m => m.onInvoice || !m.billable);
    return {
      ...c, unbilledHours, material, bulkOnly, materialRows: rows, labourRows: invoiceRows, less, include,
      labourLines: settled ? (c.labourLines || []).filter(l => onInvoiceEntries.has(l.timeEntryId) || !l.billable) : c.labourLines,
      items: settled ? items.filter(it => it.lineId) : items,
    };
  });
  // Nothing accrued anywhere yet (e.g. invoicing straight from a prebuild): start with every cost centre ticked.
  if (!centres.some(c => c.include)) centres.forEach(c => { c.include = true; });

  // Labour rows from the clocked shifts, by the chosen rate mode. Hand-added rows, the invoice's own
  // rows and the Less line survive a switch; edits to clocked rows are rebuilt. Not-billable rows sort last.
  function buildLabourRows() {
    centres.forEach((c) => {
      const kept = c.labourRows.filter(r => r.source === 'added' || r.source === 'invoice');
      const rows = [];
      const lines = (c.labourLines || []).filter(l => !onInvoiceEntries.has(l.timeEntryId));
      if (rateMode === 'flat') {
        const byStaff = new Map();
        lines.forEach((l) => {
          // travel and packing stay their own rows (item 141), so they can be re-rated or left off
          const k = `${l.staffId}|${l.billable ? 1 : 0}|${l.activity || 'onsite'}`;
          if (!byStaff.has(k)) byStaff.set(k, { key: `r${rowKey++}`, source: 'shift', timeEntryIds: [], staffId: l.staffId, staffName: l.staffName, ...tierFor(l), mult: 1, hours: 0, billable: l.billable, activity: l.activity || 'onsite' });
          const row = byStaff.get(k);
          row.timeEntryIds.push(l.timeEntryId);
          row.hours = r2(row.hours + l.hours);
        });
        rows.push(...byStaff.values());
      } else {
        lines.forEach((l) => {
          Object.keys(rules.bands).forEach((band) => {
            const hours = Number(l.bands?.[band]) || 0;
            if (hours <= 0) return;
            const b = rules.bands[band];
            const t = tierFor(l);
            rows.push({ key: `r${rowKey++}`, source: 'shift', timeEntryIds: [l.timeEntryId], staffId: l.staffId, staffName: l.staffName, rateTierId: t.rateTierId, tierName: t.tierName, bandLabel: b.label, dateKey: l.dateKey, start: l.start, end: l.end, hours, rate: r2(t.rate * b.multiplier), mult: b.multiplier, minTag: false, billable: l.billable, activity: l.activity || 'onsite' });
          });
        });
      }
      rows.sort((a, b) => (a.billable === b.billable ? 0 : a.billable ? -1 : 1));
      // the invoice's own rows first, then what has come in since, then hand-added rows
      c.labourRows = [...kept.filter(r => r.source === 'invoice'), ...rows, ...kept.filter(r => r.source === 'added')];
    });
    if (rateMode === 'schedule') applyMinimum();
  }
  // Minimum charge per person per day on the job (across its cost centres): a short day is
  // rounded up on that person's first billable row of the day.
  function applyMinimum() {
    const min = Number(rules.minimumHours) || 0;
    if (!min) return;
    const byDay = new Map();
    centres.forEach(c => c.labourRows.forEach((r) => {
      if ((r.source !== 'shift' && r.source !== 'invoice') || !r.dateKey || !r.billable) return;
      const k = `${r.staffId}|${r.dateKey}`;
      if (!byDay.has(k)) byDay.set(k, { total: 0, first: null });
      const day = byDay.get(k);
      day.total += r.hours;
      if (r.source === 'shift' && !day.first) day.first = r; // rows already on the invoice were rounded when they were made
    }));
    byDay.forEach(({ total, first }) => {
      if (first && total > 0 && total < min) { first.hours = r2(first.hours + (min - total)); first.minTag = true; }
    });
  }
  buildLabourRows();

  const rowDescription = (r) => {
    if (r.source === 'added') return `${r.tierName}${r.note ? `: ${r.note}` : ''}`;
    if (r.source === 'invoice') return r.description || r.staffName;
    // "Travel: " or "Packing: " in front of the person on a row that was not on site (item 141)
    const what = r.activity === 'travel' ? 'Travel: ' : r.activity === 'packing' ? 'Packing: ' : '';
    const who = `${what}${r.staffName}${r.tierName ? ` (${r.tierName}${r.bandLabel ? `, ${r.bandLabel}` : ''})` : ''}`;
    if (!r.dateKey) return who;
    return `${dateText(r.dateKey)}, ${r.start} to ${r.end}: ${who}${r.minTag ? ` (min. ${rules.minimumHours} hrs)` : ''}`;
  };
  const billedLabour = (c) => c.labourRows.filter(r => r.billable !== false);
  const rowsTotal = (c) => r2(billedLabour(c).reduce((s, r) => s + r2((Number(r.hours) || 0) * (Number(r.rate) || 0)), 0));
  // The Less line: a dollar amount or a percent off the labour rows, never more than they add up to.
  const lessAmount = (c) => {
    const v = Number(c.less.value) || 0;
    if (v <= 0) return 0;
    const off = c.less.unit === '%' ? r2(rowsTotal(c) * v / 100) : r2(v);
    return -Math.min(off, rowsTotal(c));
  };
  // The commercial agreement's own line (item 48): its percent off the labour after the Less line, the
  // same figure create-invoice.js adds (the panel never sends it).
  const percentOff = Number(actuals.rateCard?.percentOff) || 0;
  const agreementAmount = (c) => (percentOff > 0 ? -r2((rowsTotal(c) + lessAmount(c)) * percentOff / 100) : 0);
  const labourTotal = (c) => r2(rowsTotal(c) + lessAmount(c) + agreementAmount(c));
  const billedMaterials = (c) => c.materialRows.filter(m => m.billable);
  const bulkAmount = (c) => (materialMode === 'bulk' || (edit && c.material > 0.004) ? r2(Number(c.material) || 0) : 0);
  const materialTotal = (c) => (materialMode === 'bulk'
    ? bulkAmount(c)
    : r2(bulkAmount(c) + billedMaterials(c).reduce((s, m) => s + r2((Number(m.quantity) || 0) * (Number(m.unitPrice) || 0)), 0)));
  const centreTotal = (c) => r2(labourTotal(c) + materialTotal(c) + c.items.reduce((s, it) => s + r2(it.quantity * it.unitPrice), 0));

  const openInvoices = edit ? [] : (actuals.openInvoices || []);
  overlay.innerHTML = `
    <style>
      .ia-foot { position:sticky; bottom:-14px; margin:14px -16px -14px; padding:10px 16px 12px; background:var(--surface); border-top:1px solid var(--border); z-index:1; }
      #ia-msg .error-box { margin:0 0 8px; }
      .ia-foot [hidden] { display:none; }
      .ia-working { position:relative; overflow:hidden; }
      .ia-working::after { content:''; position:absolute; left:0; right:0; bottom:0; height:3px; background:currentColor; transform-origin:left; animation:ia-work 6s ease-out forwards; }
      @keyframes ia-work { from { transform:scaleX(0); } to { transform:scaleX(0.92); } }
      @media (prefers-reduced-motion: reduce) { .ia-working::after { animation:none; transform:none; } }
    </style>
    <div class="card" style="max-width:900px; width:100%; max-height:90vh; overflow-y:auto;">
      <h2>${edit ? `Edit ${escapeHtml(edit.invoice_number)}` : 'Invoice actual costs'}</h2>
      ${edit
        ? `<p class="subtitle" style="margin-bottom:10px;">This invoice is not in Xero yet, so its lines can still change. What is on it now is ticked; anything on the job not yet invoiced sits underneath, ticked too, so nothing that has arrived since is missed. Untick Bill to leave a line off (it stays off the next invoice as well), change any figure or add a line, and Save shows at the bottom. Stock comes out of or goes back into the warehouse to match.</p>`
        : `<p class="subtitle" style="margin-bottom:10px;">Tick the cost centres to invoice. Labour is every clocked shift not yet billed and materials every PO line or Stock draw costed to the job; change any line or the rate tier next to a person, untick Bill to leave one off (it stays off next time too), add a line, or take some off at the bottom. Stock comes out of the warehouse when an added Stock item is invoiced.</p>`}
      ${openInvoices.length ? `
        <div class="success-box" style="margin-bottom:10px;">
          ${openInvoices.map(o => `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;"><span>${escapeHtml(o.invoiceNumber)} (dated ${new Date(o.sentAt).toLocaleDateString('en-AU')}) is not in Xero yet.</span><button type="button" class="secondary ia-add-to" data-id="${escapeHtml(o.id)}" style="font-size:12px; padding:4px 10px;">Add to ${escapeHtml(o.invoiceNumber)} instead</button></div>`).join('')}
          <p class="subtitle" style="margin:6px 0 0; font-size:12px;">Or carry on below to make a new invoice.</p>
        </div>` : ''}
      <div style="display:flex; gap:14px; flex-wrap:wrap; align-items:center; margin-bottom:6px;">
        <span style="font-weight:600;">Labour rates</span>
        <label style="display:flex; align-items:center; gap:6px; margin:0; font-weight:400;"><input type="radio" name="ia-rate-mode" value="schedule" checked style="width:auto;" /> As per Schedule of Rates</label>
        <label style="display:flex; align-items:center; gap:6px; margin:0; font-weight:400;"><input type="radio" name="ia-rate-mode" value="flat" style="width:auto;" /> Flat</label>
      </div>
      <p class="subtitle" id="ia-rate-note" style="font-size:12px; margin:0 0 8px;"></p>
      ${edit ? '' : `
      <div style="display:flex; gap:14px; flex-wrap:wrap; align-items:center; margin-bottom:12px;">
        <span style="font-weight:600;">Materials</span>
        <label style="display:flex; align-items:center; gap:6px; margin:0; font-weight:400;"><input type="radio" name="ia-material-mode" value="itemised" checked style="width:auto;" /> Itemised (each PO line and Stock draw)</label>
        <label style="display:flex; align-items:center; gap:6px; margin:0; font-weight:400;"><input type="radio" name="ia-material-mode" value="bulk" style="width:auto;" /> Bulk (one amount)</label>
      </div>`}
      <div id="ia-centres"></div>
      ${credits.map(k => `<p class="ia-credit" style="display:flex; justify-content:space-between; gap:8px; margin:0 0 6px; padding:0 12px; font-weight:600;"><span>Less credit: ${escapeHtml(k.name)}</span><span>${money(k.amount)}</span></p>`).join('')}
      <div id="ia-mode-wrap" style="margin-top:12px;"></div>
      <div class="grid cols-2">
        <div><label>Invoice date</label><input type="date" id="ia-date" value="${edit && edit.sent_at ? sydneyDateKey(new Date(edit.sent_at)) : new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' })}" /></div>
        <div><label>Due date</label><input type="date" id="ia-due-date" value="${edit && edit.due_date ? escapeHtml(edit.due_date) : ''}" /><p class="subtitle" id="ia-due-note" style="font-size:12px; margin:4px 0 0;"></p></div>
      </div>
      <label style="display:flex; align-items:center; gap:8px; font-weight:400; flex-wrap:wrap;"><input type="checkbox" id="ia-show-lines" ${edit && (edit.show_quote_lines || edit.keep_own_lines) ? 'checked' : ''} style="width:auto;" /> <strong>Show every line on the client's invoice</strong> <span class="subtitle" style="font-size:12px;">Unticked, the client sees each stage's name, its description and the amount.</span></label>
      <label>Notes on the invoice (Work completed)</label>
      <textarea id="ia-notes" rows="4" maxlength="2000" placeholder="What was done on site. Printed on the client's invoice above the terms.">${edit ? escapeHtml(edit.notes || '') : ''}</textarea>
      <button type="button" class="secondary" id="ia-notes-write-btn" style="margin-top:6px; font-size:13px;">Write from the site notes</button>
      <div id="ia-notes-msg"></div>
      <div class="ia-foot">
        ${made ? `<div class="success-box" style="margin:0 0 8px;">${made.updated ? `${escapeHtml(made.invoiceNumber)} updated.` : `Created ${escapeHtml(made.invoiceNumber)}.`}</div>` : ''}
        <div id="ia-msg"></div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <span id="ia-total" style="font-weight:600; margin-right:auto;"></span>
          <button type="button" id="ia-confirm-btn" ${edit ? 'hidden' : ''}>${edit ? `Save changes to ${escapeHtml(edit.invoice_number)}` : 'Create invoice'}</button>
          ${made ? `<button type="button" class="secondary" id="ia-email-btn">Email ${made.emailed && made.updated ? 'updated ' : ''}${escapeHtml(made.invoiceNumber)} to client</button>` : ''}
          <button type="button" class="secondary" id="ia-cancel-btn">${edit ? 'Close' : 'Cancel'}</button>
        </div>
        ${made ? `<input readonly aria-label="${escapeHtml(made.invoiceNumber)} link" value="${escapeHtml(`${shareOrigin()}/invoice.html?token=${made.invoiceToken}`)}" onclick="this.select()" style="margin:8px 0 0; padding:6px 8px; font-size:12px;" />` : ''}
      </div>
    </div>`;

  wireInvoiceDueDate(overlay, { dateSel: '#ia-date', dueSel: '#ia-due-date', noteSel: '#ia-due-note', clientId: project.client_id });
  if (edit && edit.due_date) { // the saved due date is the person's own (put back: a job with no client fills the box straight away)
    const dueEl = overlay.querySelector('#ia-due-date');
    dueEl.value = edit.due_date;
    dueEl.dispatchEvent(new Event('input'));
  }
  const centresEl = overlay.querySelector('#ia-centres');
  const modeWrap = overlay.querySelector('#ia-mode-wrap');
  const rateNote = overlay.querySelector('#ia-rate-note');
  const levelNote = percentOff > 0
    ? ` Commercial agreement: ${actuals.rateCard.name}, ${percentOff}% off labour, added as its own line under the full rates.`
    : (actuals.rateCard && Number(actuals.rateCard.percent) > 100 ? ` Charge rates: ${actuals.rateCard.name} (${actuals.rateCard.percent}% of the Schedule of Rates).` : '');
  const setRateNote = () => {
    rateNote.textContent = levelNote + (rateMode === 'schedule'
      ? `${rules.standardHours || 'Standard hours'}; outside them ${rules.bands.after_hours?.multiplier || 1.5}x, Saturday ${rules.bands.saturday?.multiplier || 1.5}x, Sunday ${rules.bands.sunday?.multiplier || 2}x, public holiday ${rules.bands.public_holiday?.multiplier || 2.5}x; minimum ${rules.minimumHours} hours per person per day. Switching rebuilds the clocked rows${edit ? ' not yet on the invoice' : ''}.`
      : `Every hour at the person's base rate, as clocked. Switching rebuilds the clocked rows${edit ? ' not yet on the invoice' : ''}.`);
  };
  setRateNote();
  overlay.querySelectorAll('input[name="ia-rate-mode"]').forEach(r => r.addEventListener('change', () => {
    rateMode = r.value;
    setRateNote();
    buildLabourRows();
    renderCentres();
  }));
  overlay.querySelectorAll('input[name="ia-material-mode"]').forEach(r => r.addEventListener('change', () => { materialMode = r.value; renderCentres(); }));
  // "Add to SI123 instead": the same panel, in edit mode, for that invoice
  overlay.querySelectorAll('.ia-add-to').forEach(b => b.addEventListener('click', () => {
    overlay.remove();
    openInvoiceActualCostsPanel(project, { invoice: { id: b.dataset.id }, onDone });
  }));

  let refreshSave = () => {}; // edit mode: shows or hides Save (set once the form is up)
  function refreshTotals() {
    const picked = centres.filter(c => c.include);
    const total = r2(picked.reduce((s, c) => s + centreTotal(c), 0) + creditTotal);
    const wasTotal = edit ? r2((edit.invoice_claims || []).reduce((s, k) => s + (Number(k.labour_amount) || 0) + (Number(k.material_amount) || 0), 0)) : 0;
    overlay.querySelector('#ia-total').textContent = picked.length
      ? `${mode === 'separate' && picked.length > 1 ? `${picked.length} invoices, ` : ''}${money(total)} ex GST${edit && Math.abs(total - wasTotal) > 0.004 ? ` (was ${money(wasTotal)})` : ''}`
      : 'Tick at least one cost centre.';
    centres.forEach((c, i) => {
      const box = centresEl.querySelector(`[data-ci="${i}"]`);
      if (!box) return;
      box.querySelector('.ia-centre-total').textContent = money(centreTotal(c));
      const set = (sel, text) => { const el = box.querySelector(sel); if (el) el.textContent = text; };
      set('.ia-less-amount', lessAmount(c) ? money(lessAmount(c)) : '');
      set('.ia-agreement-amount', agreementAmount(c) ? money(agreementAmount(c)) : '');
      set('.ia-labour-total', money(labourTotal(c)));
      set('.ia-material-total', money(materialTotal(c)));
    });
    modeWrap.innerHTML = !edit && picked.length > 1 ? `
      <label style="margin-top:0;">How to invoice the ${picked.length} cost centres</label>
      <label style="display:flex; align-items:center; gap:8px; margin-top:4px; font-weight:400;"><input type="radio" name="ia-mode" value="combined" ${mode === 'combined' ? 'checked' : ''} style="width:auto;" /> One invoice covering all of them</label>
      <label style="display:flex; align-items:center; gap:8px; margin-top:4px; font-weight:400;"><input type="radio" name="ia-mode" value="separate" ${mode === 'separate' ? 'checked' : ''} style="width:auto;" /> A separate invoice for each</label>` : '';
    modeWrap.querySelectorAll('input[name="ia-mode"]').forEach(r => r.addEventListener('change', () => { mode = r.value; refreshTotals(); }));
    refreshSave();
  }

  const num = (v) => `type="number" step="0.01" inputmode="decimal" value="${v}" style="padding:4px 6px; margin:0; min-width:70px;"`;
  const billTick = (cls, on) => `<input type="checkbox" class="${cls}" ${on ? 'checked' : ''} title="Bill this line" style="width:auto; margin:0;" />`;
  const removeBtn = (cls) => `<button type="button" class="secondary ${cls}" aria-label="Remove" title="Remove" style="font-size:14px; padding:2px 8px;">&times;</button>`;
  const onTag = ' <span class="subtitle" style="font-size:11px;">on this invoice</span>';
  // The rate tier a clocked person is billed at (item 59): picking one reprices all their rows.
  const staffTierPick = (r, off) => (rateTiers.length
    ? ` <select class="ia-staff-tier" title="Bill this person's hours at another rate tier" ${off ? 'disabled' : ''} style="padding:2px 4px; margin:2px 0 0; width:auto; display:inline-block; font-size:12px;">${r.rateTierId && rateTiers.some(t => t.id === r.rateTierId) ? '' : `<option value="">${escapeHtml(r.tierName || 'No rate tier')}</option>`}${rateTiers.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === r.rateTierId ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}</select>`
    : (r.tierName ? ` <span class="subtitle" style="font-size:11px;">${escapeHtml(r.tierName)}</span>` : ''));
  // Travel or Packing in front of the person, so the row can be re-rated or its Bill tick taken off
  const activityTag = (r) => (r.activity === 'travel' || r.activity === 'packing' ? `<span class="badge draft" style="margin-right:6px;">${r.activity === 'travel' ? 'Travel' : 'Packing'}</span>` : '');
  function labourRowHtml(r, j) {
    const schedule = rateMode === 'schedule';
    const off = r.billable === false;
    const who = r.source === 'added'
      ? `<select class="ia-row-tier" style="padding:4px 6px; margin:0; min-width:120px;">${rateTiers.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === r.rateTierId ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}</select>
         <input class="ia-row-note" value="${escapeHtml(r.note || '')}" placeholder="Note (e.g. travel)" style="padding:4px 6px; margin:4px 0 0; min-width:120px;" />${r.lineId ? onTag : ''}`
      : `${activityTag(r)}${escapeHtml(r.staffName)}${staffTierPick(r, off)}${r.bandLabel ? ` <span class="subtitle" style="font-size:11px;">${escapeHtml(r.bandLabel)}</span>` : ''}${r.minTag ? ` <span class="subtitle" style="font-size:11px;">min. ${rules.minimumHours} hrs</span>` : ''}${r.source === 'invoice' ? onTag : ''}${off ? ` <span class="subtitle" style="font-size:11px;">not billable</span>` : ''}`;
    return `
      <tr data-lr="${j}" style="${off ? 'opacity:0.5;' : ''}">
        <td>${r.source === 'added' ? '' : billTick('ia-row-bill', !off)}</td>
        ${schedule ? `<td style="white-space:nowrap;">${r.dateKey ? escapeHtml(dateText(r.dateKey)) : ''}</td><td style="white-space:nowrap;">${r.start ? `${escapeHtml(r.start)} to ${escapeHtml(r.end)}` : ''}</td>` : ''}
        <td>${who}</td>
        <td class="num"><input class="ia-row-hours" ${num(r.hours)} min="0" ${off ? 'disabled' : ''} /></td>
        <td class="num"><input class="ia-row-rate" ${num(r.rate)} min="0" ${off ? 'disabled' : ''} /></td>
        <td class="num ia-row-total" style="white-space:nowrap;">${off ? '' : money(r2(r.hours * r.rate))}</td>
        <td>${r.source === 'added' ? removeBtn('ia-row-remove') : ''}</td>
      </tr>`;
  }
  function materialRowHtml(m, j) {
    const off = !m.billable;
    return `
      <tr data-mr="${j}" style="${off ? 'opacity:0.5;' : ''}">
        <td>${billTick('ia-mat-bill', !off)}</td>
        <td>${escapeHtml(m.description)}${m.onInvoice ? onTag : ''}${off ? ` <span class="subtitle" style="font-size:11px;">not billable</span>` : ''}</td>
        <td style="white-space:nowrap;">${escapeHtml(m.from || '')}</td>
        <td class="num"><input class="ia-mat-qty" ${num(m.quantity)} min="0" ${off ? 'disabled' : ''} /></td>
        <td class="num" style="white-space:nowrap;">${money(m.unitCost)}</td>
        <td class="num"><input class="ia-mat-price" ${num(m.unitPrice)} min="0" ${off ? 'disabled' : ''} /></td>
        <td class="num ia-mat-total" style="white-space:nowrap;">${off ? '' : money(r2(m.quantity * m.unitPrice))}</td>
      </tr>`;
  }
  // beside a price list line whose price each was changed: what the price list says
  const listPriceNote = (it) => (it.listPrice != null && Math.abs(it.unitPrice - it.listPrice) >= 0.005 ? `price list ${money(it.listPrice)}` : '');
  const itemKindLabel = (it) => (it.listPrice != null ? 'Price list' : it.kind === 'prebuild' ? 'Prebuild' : it.kind === 'custom' ? 'One-off' : 'Stock');

  function renderCentres() {
    const schedule = rateMode === 'schedule';
    const labourCols = schedule ? 8 : 6;
    // What the client's invoice says each stage is for (item 124): the invoice's own when editing, else
    // the stage's description on the job; typed over here for this invoice.
    centres.forEach((c) => {
      if (c.description !== undefined) return;
      const onInvoice = edit ? (edit.invoice_claims || []).find(k => k.cost_centre_id === c.costCentreId) : null;
      const stage = (project.cost_centres || []).find(k => k.id === c.costCentreId);
      c.description = (onInvoice ? onInvoice.description : stage && stage.description) || '';
    });
    centresEl.innerHTML = centres.map((c, i) => `
      <div data-ci="${i}" style="border:1px solid var(--border); border-radius:8px; padding:12px; margin-bottom:10px; ${c.include ? '' : 'opacity:0.6;'}">
        <label style="margin-top:0; display:flex; align-items:center; gap:8px; justify-content:space-between;">
          <span style="display:flex; align-items:center; gap:8px;"><input type="checkbox" class="ia-include" ${c.include ? 'checked' : ''} style="width:auto;" /><strong>${escapeHtml(c.name)}</strong></span>
          <span class="ia-centre-total" style="font-weight:600;"></span>
        </label>
        <p class="subtitle" style="margin:4px 0 0; font-size:12px;">${c.unbilledHours} hrs not yet billed (${c.actualHours} logged) &middot; ${money(c.materialCost)} materials at cost (${money(c.materialSell)} with ${c.markupPercent}% markup) &middot; ${money(c.invoicedAmount)} already invoiced</p>
        ${c.include ? `
        <input class="ia-desc" maxlength="1000" value="${escapeHtml(c.description)}" placeholder="Invoice description: what the client sees for this stage" aria-label="Invoice description" style="margin:8px 0 0;" />
          <p style="margin:10px 0 4px; font-weight:600;">Labour</p>
          <div style="overflow-x:auto;">
            <table style="font-size:13px; min-width:${schedule ? '660px' : '460px'};">
              <thead><tr><th style="width:36px;">Bill</th>${schedule ? '<th>Date</th><th>Time</th>' : ''}<th>Who</th><th class="num" style="width:80px;">Hours</th><th class="num" style="width:90px;">$/hr</th><th class="num">Total</th><th></th></tr></thead>
              <tbody>
                ${c.labourRows.length ? c.labourRows.map((r, j) => labourRowHtml(r, j)).join('') : `<tr><td colspan="${labourCols}" class="subtitle">No labour on this cost centre yet.</td></tr>`}
                <tr>
                  <td colspan="${labourCols - 4}" style="white-space:nowrap;">Less
                    <input class="ia-less-value" type="number" step="0.01" inputmode="decimal" min="0" value="${c.less.value || ''}" placeholder="0" style="padding:4px 6px; margin:0 4px; width:80px; display:inline-block;" />
                    <select class="ia-less-unit" style="padding:4px 6px; margin:0; width:auto; display:inline-block;"><option value="$" ${c.less.unit === '$' ? 'selected' : ''}>$</option><option value="%" ${c.less.unit === '%' ? 'selected' : ''}>%</option></select>
                    <input class="ia-less-reason" value="${escapeHtml(c.less.reason)}" placeholder="Reason (e.g. goodwill)" style="padding:4px 6px; margin:4px 0 0; min-width:140px; display:inline-block; width:auto;" />
                  </td>
                  <td colspan="2"></td>
                  <td class="num ia-less-amount" style="white-space:nowrap;"></td>
                  <td></td>
                </tr>
                ${percentOff > 0 ? `<tr><td colspan="${labourCols - 2}">Commercial agreement (${escapeHtml(actuals.rateCard.name)}): ${percentOff}% off labour</td><td class="num ia-agreement-amount" style="white-space:nowrap;"></td><td></td></tr>` : ''}
                <tr><td colspan="${labourCols - 2}" style="text-align:right; font-weight:600;">Labour total</td><td class="num ia-labour-total" style="font-weight:600; white-space:nowrap;"></td><td></td></tr>
              </tbody>
            </table>
          </div>
          <button type="button" class="secondary ia-add-labour" style="margin-top:8px; font-size:13px;" ${rateTiers.length ? '' : 'disabled title="Set up Billable Rates first"'}>+ Add labour</button>
          <p style="margin:14px 0 4px; font-weight:600;">Materials</p>
          ${materialMode === 'bulk' ? `
            <div class="grid cols-2">
              <div><label style="margin-top:0;">Materials (one amount)</label><input type="number" step="0.01" inputmode="decimal" class="ia-material" value="${c.material}" /></div>
            </div>
            <p class="subtitle" style="font-size:12px; margin:4px 0 0;">${c.materialRows.filter(m => m.billable).length} costed line${c.materialRows.filter(m => m.billable).length === 1 ? '' : 's'} are billed as this one amount; switch to Itemised to see them.</p>` : `
            ${edit && c.bulkOnly ? `
            <div class="grid cols-2">
              <div><label style="margin-top:0;">Materials billed as one amount on this invoice</label><input type="number" step="0.01" inputmode="decimal" class="ia-material" value="${c.material}" /></div>
            </div>
            <p class="subtitle" style="font-size:12px; margin:4px 0 8px;">This invoice billed the stage's materials as one amount, so its PO lines and Stock draws are not listed here (they would be billed twice). Change the amount to add what has arrived since.</p>` : ''}
            <div style="overflow-x:auto;">
              <table style="font-size:13px; min-width:620px;">
                <thead><tr><th style="width:36px;">Bill</th><th>Item</th><th>From</th><th class="num" style="width:80px;">Qty</th><th class="num">Cost each</th><th class="num" style="width:100px;">Price each</th><th class="num">Total</th></tr></thead>
                <tbody>
                  ${c.materialRows.length ? c.materialRows.map((m, j) => materialRowHtml(m, j)).join('') : `<tr><td colspan="7" class="subtitle">No materials costed to this cost centre yet.</td></tr>`}
                  <tr><td colspan="6" style="text-align:right; font-weight:600;">Materials total</td><td class="num ia-material-total" style="font-weight:600; white-space:nowrap;"></td></tr>
                </tbody>
              </table>
            </div>`}
          ${c.items.length ? `
            <table style="margin-top:10px; font-size:13px;">
              <thead><tr><th>Added item</th><th class="num" style="width:70px;">Qty</th><th class="num" style="width:110px;">Price each</th><th class="num">Total</th><th></th></tr></thead>
              <tbody>
                ${c.items.map((it, j) => `
                  <tr data-ii="${j}">
                    <td>${escapeHtml(it.name)} <span class="subtitle" style="font-size:11px;">${itemKindLabel(it)}</span>${it.lineId ? onTag : ''} <span class="subtitle ia-item-list" style="font-size:11px;">${listPriceNote(it)}</span></td>
                    <td class="num"><input type="number" step="0.01" min="0.01" class="ia-item-qty" value="${it.quantity}" style="padding:4px 6px;" /></td>
                    <td class="num"><input type="number" step="0.01" min="0" class="ia-item-price" value="${it.unitPrice}" ${it.fixed ? 'disabled title="Set on the price list. Admin and Finance can change it on this invoice."' : ''} style="padding:4px 6px;" /></td>
                    <td class="num ia-item-total">${money(it.quantity * it.unitPrice)}</td>
                    <td>${removeBtn('ia-item-remove')}</td>
                  </tr>`).join('')}
              </tbody>
            </table>` : ''}
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
            <button type="button" class="secondary ia-add-item" style="font-size:13px;">+ Add from Stock / prebuild</button>
            <button type="button" class="secondary ia-add-custom" style="font-size:13px;" title="Something bought for this job that is not in Stock (it can be added to Stock from here)">+ One-off item</button>
          </div>
        ` : ''}
      </div>`).join('');

    centresEl.querySelectorAll('[data-ci]').forEach((box) => {
      const c = centres[Number(box.dataset.ci)];
      box.querySelector('.ia-include').addEventListener('change', (e) => { c.include = e.target.checked; renderCentres(); });
      if (!c.include) return;
      box.querySelector('.ia-desc').addEventListener('input', (e) => { c.description = e.target.value; });
      box.querySelectorAll('[data-lr]').forEach((tr) => {
        const r = c.labourRows[Number(tr.dataset.lr)];
        const sync = () => { tr.querySelector('.ia-row-total').textContent = money(r2(r.hours * r.rate)); refreshTotals(); };
        tr.querySelector('.ia-row-hours').addEventListener('input', (e) => { r.hours = parseFloat(e.target.value) || 0; r.minTag = false; sync(); });
        tr.querySelector('.ia-row-rate').addEventListener('input', (e) => { r.rate = parseFloat(e.target.value) || 0; sync(); });
        const bill = tr.querySelector('.ia-row-bill');
        if (bill) bill.addEventListener('change', (e) => {
          if (r.source === 'invoice') {
            // a shift already on the invoice: off takes it off the invoice (and marks it not billable on the job)
            r.billable = e.target.checked;
            renderCentres();
            return;
          }
          // The tick is per shift: a shift split into bands (or a person's rows in Flat) moves together.
          // Set on the clocked shifts themselves, since the rows are rebuilt from them (setting it on the
          // rows alone came straight back ticked).
          const ids = new Set(r.timeEntryIds);
          centres.forEach(cc => (cc.labourLines || []).forEach((l) => { if (ids.has(l.timeEntryId)) l.billable = e.target.checked; }));
          buildLabourRows();
          renderCentres();
        });
        const rm = tr.querySelector('.ia-row-remove');
        if (rm) rm.addEventListener('click', () => { c.labourRows.splice(Number(tr.dataset.lr), 1); renderCentres(); });
        const staffTier = tr.querySelector('.ia-staff-tier');
        if (staffTier) staffTier.addEventListener('change', (e) => {
          const t = rateTiers.find(x => x.id === e.target.value);
          if (!t) return;
          tierOverride[r.staffId] = t;
          centres.forEach(cc => cc.labourRows.forEach((x) => {
            if (x.source === 'shift' && x.staffId === r.staffId) { x.rateTierId = t.id; x.tierName = t.name; x.rate = r2(t.sellRate * (x.mult || 1)); }
            if (x.source === 'invoice' && x.staffId === r.staffId) { x.rateTierId = t.id; x.tierName = t.name; } // its $/hr stays as saved
          }));
          renderCentres();
        });
        const tierSel = tr.querySelector('.ia-row-tier');
        if (tierSel) tierSel.addEventListener('change', (e) => {
          const t = rateTiers.find(x => x.id === e.target.value);
          r.rateTierId = t?.id || null; r.tierName = t?.name || ''; r.rate = t ? t.sellRate : r.rate;
          tr.querySelector('.ia-row-rate').value = r.rate;
          sync();
        });
        const noteEl = tr.querySelector('.ia-row-note');
        if (noteEl) noteEl.addEventListener('input', (e) => { r.note = e.target.value.trim(); });
      });
      box.querySelector('.ia-less-value').addEventListener('input', (e) => { c.less.value = parseFloat(e.target.value) || 0; refreshTotals(); });
      box.querySelector('.ia-less-unit').addEventListener('change', (e) => { c.less.unit = e.target.value; refreshTotals(); });
      box.querySelector('.ia-less-reason').addEventListener('input', (e) => { c.less.reason = e.target.value.trim(); });
      box.querySelector('.ia-add-labour').addEventListener('click', () => {
        const t = rateTiers[0];
        c.labourRows.push({ key: `r${rowKey++}`, source: 'added', timeEntryIds: [], staffId: null, staffName: '', rateTierId: t.id, tierName: t.name, hours: 1, rate: t.sellRate, note: '', billable: true });
        renderCentres();
      });
      const bulk = box.querySelector('.ia-material');
      if (bulk) bulk.addEventListener('input', (e) => { c.material = parseFloat(e.target.value) || 0; refreshTotals(); });
      box.querySelectorAll('[data-mr]').forEach((tr) => {
        const m = c.materialRows[Number(tr.dataset.mr)];
        const sync = () => { tr.querySelector('.ia-mat-total').textContent = money(r2(m.quantity * m.unitPrice)); refreshTotals(); };
        tr.querySelector('.ia-mat-qty').addEventListener('input', (e) => { m.quantity = parseFloat(e.target.value) || 0; sync(); });
        tr.querySelector('.ia-mat-price').addEventListener('input', (e) => { m.unitPrice = parseFloat(e.target.value) || 0; sync(); });
        tr.querySelector('.ia-mat-bill').addEventListener('change', (e) => {
          m.billable = e.target.checked;
          c.materialRows.sort((a, b) => (a.billable === b.billable ? 0 : a.billable ? -1 : 1));
          renderCentres();
        });
      });
      box.querySelectorAll('[data-ii]').forEach((row) => {
        const it = c.items[Number(row.dataset.ii)];
        const sync = () => { row.querySelector('.ia-item-total').textContent = money(it.quantity * it.unitPrice); row.querySelector('.ia-item-list').textContent = listPriceNote(it); refreshTotals(); };
        row.querySelector('.ia-item-qty').addEventListener('input', (e) => { it.quantity = parseFloat(e.target.value) || 0; sync(); });
        row.querySelector('.ia-item-price').addEventListener('input', (e) => { it.unitPrice = parseFloat(e.target.value) || 0; sync(); });
        row.querySelector('.ia-item-remove').addEventListener('click', () => { c.items.splice(Number(row.dataset.ii), 1); renderCentres(); });
      });
      box.querySelector('.ia-add-item').addEventListener('click', async () => {
        await loadStockPicker();
        const picked = await openVariationStockPicker(true);
        if (!picked) return;
        if (picked.kind === 'material') {
          // the picker's own cost: an item just added to Stock from the picker is not in this panel's list
          c.items.push({ kind: 'material', materialId: picked.id, name: picked.name, quantity: picked.quantity, unitPrice: r2((Number(picked.costPrice) || 0) * (1 + c.markupPercent / 100)) });
        } else {
          const p = prebuilds.find(x => x.id === picked.id);
          // one that is on this job's price list goes on at the price list price, as the server prices it
          const list = (c.servicePrices || {})[picked.id];
          c.items.push(list != null
            ? { kind: 'prebuild', prebuildId: picked.id, name: picked.name, quantity: picked.quantity, unitPrice: Number(list) || 0, listPrice: Number(list) || 0, fixed: !maySetListPrice }
            : { kind: 'prebuild', prebuildId: picked.id, name: picked.name, quantity: picked.quantity, unitPrice: p ? prebuildUnitPrice(p, c.markupPercent) : 0 });
        }
        renderCentres();
      });
      box.querySelector('.ia-add-custom').addEventListener('click', async () => {
        await loadStockPicker(); // the Add to Stock tick (js/stock-picker.js)
        const it = await openOneOffItemForm(c.markupPercent, `an invoice on ${projectRef(project)}`);
        if (!it) return;
        c.items.push(it);
        renderCentres();
      });
    });
    refreshTotals();
  }
  renderCentres();

  // What this invoice bills, for the notes writer: materials and hand-added labour say what was
  // fitted; clocked rows only say who and when, so they are left out.
  const billedLines = () => centres.filter(c => c.include).flatMap(c => [
    `Cost centre: ${c.name}`,
    ...billedMaterials(c).map(m => `Material: ${m.description} x ${m.quantity}`),
    ...c.items.map(it => `Material: ${it.name} x ${it.quantity}`),
    ...c.labourRows.filter(r => r.source === 'added' && r.note).map(r => `Labour: ${r.note}`),
  ]).slice(0, 80);
  const notesWriteBtn = overlay.querySelector('#ia-notes-write-btn');
  loadJsOnce('/js/invoice-notes.js?v=4', () => typeof wireInvoiceNotesWrite === 'function')
    .then(() => wireInvoiceNotesWrite(overlay.querySelector('#ia-notes'), notesWriteBtn, overlay.querySelector('#ia-notes-msg'), () => ({ projectId: project.id, invoiceId: edit ? edit.id : undefined, lines: billedLines() })))
    .catch(() => { notesWriteBtn.disabled = true; });

  const card = overlay.querySelector('.card');
  const confirmBtn = overlay.querySelector('#ia-confirm-btn');
  const cancelBtn = overlay.querySelector('#ia-cancel-btn');
  const msg = overlay.querySelector('#ia-msg');
  const showError = (text) => { msg.innerHTML = `<div class="error-box">${escapeHtml(text)}</div>`; };

  // What is wrong with the ticked cost centres, in words, or '' when they can be sent.
  const problem = (picked) => {
    if (notesWriteBtn.disabled && notesWriteBtn.textContent === 'Writing...') return 'The notes are still being written. Try again in a moment.';
    if (!picked.length) return 'Tick at least one cost centre.';
    const empty = picked.find(c => centreTotal(c) <= 0);
    if (empty) return `${empty.name} has nothing to invoice. Enter an amount, add a line, or untick it.`;
    if (creditTotal < 0 && r2(picked.reduce((s, c) => s + centreTotal(c), 0) + creditTotal) <= 0) return `This invoice carries a ${money(-creditTotal)} credit, so it needs more than ${money(-creditTotal)} of work on it.`;
    if (picked.some(c => c.items.some(it => !(it.quantity > 0)))) return 'Every added item needs a quantity.';
    if (picked.some(c => billedLabour(c).some(r => !(r.hours > 0) || r.rate < 0))) return 'Every labour line needs hours and a rate. Untick Bill on a line you do not want to bill.';
    if (materialMode === 'itemised' && picked.some(c => billedMaterials(c).some(m => !(m.quantity > 0) || m.unitPrice < 0))) return 'Every material line needs a quantity and a price. Untick Bill on a line you do not want to bill.';
    return '';
  };

  const toClaim = (c) => ({
    costCentreId: c.costCentreId, labourAmount: 0, materialAmount: bulkAmount(c), claimPercent: null,
    description: (c.description || '').trim() || null,
    items: [
      ...billedLabour(c).map(r => ({ kind: 'labour', staffId: r.staffId || null, rateTierId: r.rateTierId || null, timeEntryIds: r.timeEntryIds, quantity: r.hours, unitPrice: r.rate, description: rowDescription(r) })),
      ...(lessAmount(c) < 0 ? [{ kind: 'labour', quantity: 1, unitPrice: lessAmount(c), description: `Less: ${c.less.reason || 'adjustment'}` }] : []),
      ...(materialMode === 'itemised' ? billedMaterials(c).map(m => ({ kind: 'material', jobMaterialUsageId: m.usageId, materialId: m.materialId || null, quantity: m.quantity, unitPrice: m.unitPrice, description: m.description })) : []),
      ...c.items.map(it => (it.kind === 'custom'
        ? { kind: 'custom', description: it.name, quantity: it.quantity, unitPrice: it.unitPrice, unitCost: it.unitCost || 0 }
        : { kind: it.kind, materialId: it.materialId || null, prebuildId: it.prebuildId || null, quantity: it.quantity, unitPrice: it.unitPrice })),
    ],
  });
  // The Bill ticks, saved on the job when the invoice is created or changed (create-invoice.js, update-invoice-lines.js).
  const marks = (list) => {
    const on = { timeEntryIds: [], usageIds: [] }, off = { timeEntryIds: [], usageIds: [] };
    list.forEach((c) => {
      c.labourRows.filter(r => r.source === 'shift' || r.source === 'invoice').forEach(r => (r.billable === false ? off : on).timeEntryIds.push(...r.timeEntryIds));
      c.materialRows.forEach(m => (m.billable ? on : off).usageIds.push(m.usageId));
    });
    return { billable: on, notBillable: off };
  };
  const details = () => ({
    sentAt: overlay.querySelector('#ia-date').value || null,
    dueDate: overlay.querySelector('#ia-due-date').value || null,
    notes: overlay.querySelector('#ia-notes').value.trim() || null,
    showLines: overlay.querySelector('#ia-show-lines').checked,
  });
  const post = async (name, body) => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch(`/.netlify/functions/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || (edit ? 'Could not save the invoice' : 'Could not create invoice'));
    return data;
  };
  // While the server works the form is inert, so nothing can be typed that the save would miss.
  const working = (text) => { card.inert = true; confirmBtn.dataset.label = confirmBtn.dataset.label || confirmBtn.textContent; confirmBtn.textContent = text; confirmBtn.classList.add('ia-working'); };
  const idle = () => { card.inert = false; confirmBtn.textContent = confirmBtn.dataset.label; confirmBtn.classList.remove('ia-working'); };
  const wireEmail = (btn, invoiceId, msgEl, onSent) => btn.addEventListener('click', async () => {
    card.inert = true; // a change typed while the PDF is made would not be on it
    try {
      await loadInvoiceActions();
      await emailInvoiceToClient(invoiceId, project, { btn, msgEl, onSent });
    } catch (err) { msgEl.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; }
    card.inert = false;
  });

  if (edit) {
    const picked = () => centres.filter(c => c.include);
    // what would be saved, in a fixed order: a line unticked and ticked again moves on screen but is no change
    const sorted = (list) => list.map(x => JSON.stringify(x)).sort();
    const snapshot = () => {
      const { billable, notBillable } = marks(picked());
      return JSON.stringify([picked().map(toClaim).map(c => ({ ...c, items: sorted(c.items) })), ...[billable, notBillable].flatMap(m => [sorted(m.timeEntryIds), sorted(m.usageIds)]), details()]);
    };
    const opened = snapshot();
    const changed = () => snapshot() !== opened;
    // something on the job not yet on any invoice starts ticked, so Save is offered from the start
    const arrived = picked().some(c => billedLabour(c).some(r => r.source === 'shift') || c.materialRows.some(m => m.billable && !m.onInvoice) || c.items.some(it => !it.lineId));
    refreshSave = () => { confirmBtn.hidden = !(arrived || changed()); };
    ['input', 'change'].forEach(type => {
      overlay.addEventListener(type, () => refreshSave());
      overlay.querySelector('#ia-notes').addEventListener(type, () => refreshSave()); // the notes writer's own event does not bubble
    });
    refreshSave();

    // after: 'stay' (the default), 'email' or 'close'. A fresh read follows a save, because a Stock item
    // just added now has its own usage row: sending it again as new would take it out of Stock twice.
    const save = async (after = 'stay') => {
      const wrong = problem(picked());
      if (wrong) { showError(wrong); return; }
      msg.innerHTML = '';
      confirmBtn.hidden = false;
      working('Saving...');
      let data;
      try {
        data = await post('update-invoice-lines', { invoiceId: edit.id, claims: picked().map(toClaim), ...marks(picked()), ...details() });
      } catch (err) {
        idle();
        showError(friendlyError(err));
        return;
      }
      if (made && after !== 'close') {
        openInvoiceActualCostsPanel(project, { invoice: { id: edit.id }, onDone, made: { ...made, updated: true, emailNow: after === 'email', scroll: card.scrollTop, replace: overlay } });
        return;
      }
      overlay.remove();
      if (typeof showToast === 'function') showToast(`${data.invoiceNumber} saved: ${money(data.oldTotal)} to ${money(data.newTotal)} ex GST`);
      if (onDone) onDone(); else window.location.reload();
    };
    const leave = () => { if (!made) overlay.remove(); else if (onDone) { overlay.remove(); onDone(); } else window.location.reload(); };
    confirmBtn.addEventListener('click', () => save());
    cancelBtn.addEventListener('click', () => {
      if (!changed()) { leave(); return; }
      msg.innerHTML = `
        <div class="error-box" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <span style="margin-right:auto;">Your changes to ${escapeHtml(edit.invoice_number)} are not saved.</span>
          <button type="button" id="ia-save-close-btn">Save and close</button>
          <button type="button" class="secondary" id="ia-discard-btn">Discard</button>
        </div>`;
      msg.querySelector('#ia-save-close-btn').addEventListener('click', () => save('close'));
      msg.querySelector('#ia-discard-btn').addEventListener('click', leave);
    });
    show();
    if (made) {
      card.scrollTop = made.scroll;
      const emailBtn = overlay.querySelector('#ia-email-btn');
      // unsaved changes go in first: this click saves, and the panel that comes back opens the email
      emailBtn.addEventListener('click', (e) => {
        const wrong = problem(picked());
        if (wrong) { e.stopImmediatePropagation(); showError(wrong); } else if (changed()) { e.stopImmediatePropagation(); save('email'); }
      });
      wireEmail(emailBtn, edit.id, msg, () => { made.emailed = true; });
      if (made.emailNow) emailBtn.click();
    }
    return;
  }

  cancelBtn.addEventListener('click', () => overlay.remove());
  confirmBtn.addEventListener('click', async () => {
    const picked = centres.filter(c => c.include);
    const wrong = problem(picked);
    if (wrong) { showError(wrong); return; }
    const batches = mode === 'separate' ? picked.map(c => ({ claims: [toClaim(c)], ...marks([c]) })) : [{ claims: picked.map(toClaim), ...marks(picked) }];
    const dates = details();
    msg.innerHTML = '';
    working('Creating...');
    const created = [];
    let failed = '';
    try {
      for (const batch of batches) created.push(await post('create-invoice', { projectId: project.id, ...batch, ...dates }));
    } catch (err) { failed = friendlyError(err); }
    if (!created.length) { idle(); showError(failed); return; }
    // An invoice with no lines of its own (materials as one amount only) is edited on its own panel.
    if (batches.length === 1 && batches[0].claims.some(c => c.items.length)) {
      const { invoiceId, invoiceNumber, invoiceToken } = created[0];
      openInvoiceActualCostsPanel(project, { invoice: { id: invoiceId }, onDone, made: { invoiceNumber, invoiceToken, scroll: card.scrollTop, replace: overlay } });
      return;
    }
    showCreatedList(created, failed);
  });

  // Several invoices made at once: the form goes, so no box is left that saves nothing.
  function showCreatedList(created, failed) {
    card.inert = false;
    card.style.maxWidth = '560px';
    card.innerHTML = `
      <h2>Created ${escapeHtml(created.map(d => d.invoiceNumber).join(', '))}</h2>
      ${failed ? `<div class="error-box">The rest were not made: ${escapeHtml(failed)} Close this and press Invoice actual costs again for what is left.</div>` : ''}
      ${created.map(d => `
        <div class="ia-made" style="border-top:1px solid var(--border); padding:10px 0;">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <strong style="margin-right:auto;">${escapeHtml(d.invoiceNumber)}</strong>
            <button type="button" class="secondary ia-open-btn">Open</button>
            <button type="button" class="ia-email-btn">Email to client</button>
          </div>
          <input readonly aria-label="${escapeHtml(d.invoiceNumber)} link" value="${escapeHtml(`${shareOrigin()}/invoice.html?token=${d.invoiceToken}`)}" onclick="this.select()" style="margin:8px 0 0; padding:6px 8px; font-size:12px;" />
          <div class="ia-email-msg"></div>
        </div>`).join('')}
      <button type="button" class="secondary" id="ia-close-btn">Close</button>`;
    card.querySelectorAll('.ia-made').forEach((row, i) => {
      const id = created[i].invoiceId, rowMsg = row.querySelector('.ia-email-msg');
      wireEmail(row.querySelector('.ia-email-btn'), id, rowMsg);
      row.querySelector('.ia-open-btn').addEventListener('click', () => loadInvoiceActions().then(() => openInvoicePanel(id))
        .catch(err => { rowMsg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; }));
    });
    card.querySelector('#ia-close-btn').addEventListener('click', () => window.location.reload());
  }
}

// A one-off item (item 63): description, quantity, price each ex GST and, for the job's margin, what it
// cost. Resolves to { kind: 'custom', name, quantity, unitPrice, unitCost } or null. The price starts at
// the cost plus the cost centre's markup once a cost is typed, and can be typed over. Ticked "Add it to
// Stock too", the item also goes into Stock at that cost (as that supplier's price when one is picked);
// the invoice line stays a one-off line either way. from: where it was typed, for the item's log.
function openOneOffItemForm(markupPercent, from) {
  return new Promise((resolve) => {
    const overlay = openModal(`
      <h2>One-off item</h2>
      <p class="subtitle" style="margin-bottom:10px;">Something bought for this job that is not in Stock. It prints on the invoice as its own line and posts to Xero under materials.</p>
      <label style="margin-top:0;">Description</label><input id="ooi-desc" placeholder="e.g. Scissor lift hire, 1 day" maxlength="300" />
      <div class="grid cols-2">
        <div><label>Quantity</label><input id="ooi-qty" type="number" value="1" min="0.01" step="0.01" inputmode="decimal" /></div>
        <div><label>Cost each (ex GST, optional)</label><input id="ooi-cost" type="number" min="0" step="0.01" inputmode="decimal" placeholder="What it cost us" /></div>
      </div>
      <label>Price each (ex GST)</label><input id="ooi-price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="What the client pays" />
      <p class="subtitle" id="ooi-note" style="font-size:12px; margin:4px 0 0;">${Number(markupPercent) ? `Type a cost and the price fills in at ${Number(markupPercent)}% markup; type over it if you like.` : ''}</p>
      ${addToStockTickHtml('ooi', true)}
      <div id="ooi-msg"></div>
      <div style="margin-top:12px;"><button type="button" id="ooi-ok">Add</button> <button type="button" class="secondary" id="ooi-cancel">Cancel</button></div>`, { maxWidth: 440, zIndex: 110 });
    const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    const desc = overlay.querySelector('#ooi-desc'), qty = overlay.querySelector('#ooi-qty'), cost = overlay.querySelector('#ooi-cost'), price = overlay.querySelector('#ooi-price');
    let priceTouched = false;
    price.addEventListener('input', () => { priceTouched = !!price.value; });
    cost.addEventListener('input', () => { if (!priceTouched && cost.value !== '') price.value = r2(parseFloat(cost.value) * (1 + (Number(markupPercent) || 0) / 100)); });
    const done = (value) => { overlay.remove(); resolve(value); };
    overlay.querySelector('#ooi-cancel').addEventListener('click', () => done(null));
    wireAddToStockFields(overlay, 'ooi');
    overlay.querySelector('#ooi-ok').addEventListener('click', async (e) => {
      const msg = overlay.querySelector('#ooi-msg');
      const name = desc.value.trim();
      const q = parseFloat(qty.value), p = parseFloat(price.value), c = cost.value === '' ? 0 : parseFloat(cost.value);
      if (!name) { msg.innerHTML = '<div class="error-box">Give the item a description.</div>'; return; }
      if (!(q > 0)) { msg.innerHTML = '<div class="error-box">Quantity must be more than 0.</div>'; return; }
      if (!(p >= 0)) { msg.innerHTML = '<div class="error-box">Enter the price each (0 or more).</div>'; return; }
      if (c < 0) { msg.innerHTML = '<div class="error-box">The cost cannot be below zero.</div>'; return; }
      e.target.disabled = true;
      try { await addTypedItemToStock(overlay, 'ooi', { name, cost: cost.value === '' ? null : r2(c), quantity: q, from }); }
      catch (err) { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; e.target.disabled = false; return; }
      done({ kind: 'custom', name, quantity: q, unitPrice: r2(p), unitCost: r2(c) });
    });
    desc.focus();
  });
}
