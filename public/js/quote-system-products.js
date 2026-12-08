// The exact parts on a quote (backlog item 133): a small table under "What we are quoting" on the
// bill card where staff pick the parts from the product sheets (Settings > Products) with a
// quantity each. The quote keeps them as a snapshot (projects.system_products) and the proposal
// prints them with their part numbers and "CEC approved list".
//
// What it does by itself, so nothing is typed twice or worked out by hand:
//   - the battery's usable kWh box on the bill card follows the batteries picked;
//   - the battery STC count on step 3 follows too, worked out from the usable kWh, the factor for
//     the expected install date (today plus the usual lead time) and the size tiers, both kept in
//     company_settings.bstc_rules. Staff can still type over it;
//   - while the quote is a draft, a part picked earlier follows its product sheet (a CEC tick or a
//     corrected kWh). Once sent, the snapshot stands and a changed sheet is offered, not applied.
//     An alternative counts as sent once its main quote is (the client reads both on the one
//     proposal). A battery STC count someone typed over is left alone by this automatic follow.
//
// Who calls it: project.html, buildQuoting(), as
//   renderSystemProducts(box, { project, save, batteryKwhBox, bstcBox, bstcOffBox })
// where save(system) saves projects.system_products and the three ids are the boxes to fill.
// Reads: products, company_settings (bstc_rules, plan_lead_weeks). Writes nothing itself.
// Needs js/product-sheets.js (loaded here), supabaseClient, escapeHtml, loadJsOnce.

async function renderSystemProducts(box, ctx) {
  if (!box || !ctx || !ctx.project) return;
  try { await loadJsOnce('/js/product-sheets.js?v=1', () => typeof bstcCount === 'function'); } catch (_) { return; }
  const [p, s] = await Promise.all([
    supabaseClient.from('products').select('*').order('brand').order('kind').order('name'),
    supabaseClient.from('company_settings').select('bstc_rules, plan_lead_weeks').eq('id', 1).maybeSingle(),
  ]);
  if (p.error || s.error) return; // the table arrives with migration 20270103000000
  const products = p.data || [];
  const rules = (s.data && s.data.bstc_rules) || { factors: [], tiers: [] };
  const leadWeeks = s.data && s.data.plan_lead_weeks != null ? Number(s.data.plan_lead_weeks) : 2;
  const project = ctx.project;
  // An alternative's own row stays a draft: what the client has been shown is its main quote's proposal.
  const shown = (status) => ['sent', 'approved', 'declined'].includes(status);
  let mainStatus = null;
  if (project.alternative_of) {
    const { data: main } = await supabaseClient.from('projects').select('status').eq('id', project.alternative_of).maybeSingle();
    mainStatus = main && main.status;
  }
  const isDraft = !shown(project.status) && !shown(mainStatus);
  let system = (Array.isArray(project.system_products) ? project.system_products : []).map(x => productSnapshot(x, x.qty));
  let lastUsable = systemKwh(system); // the usable kWh of the parts as last saved

  const sydney = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const installDate = sydney(new Date(Date.now() + leadWeeks * 7 * 86400000));
  const niceDate = (ymd) => new Date(`${ymd}T12:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  const sheetOf = (row) => products.find(x => x.id === row.product_id) || null;
  const same = (a, b) => ['brand', 'part_number', 'name', 'kind', 'nominal_kwh', 'usable_kwh', 'cec_listed', 'cec_checked_on'].every(k => String(a[k] ?? '') === String(b[k] ?? ''));
  const changed = (row) => { const sheet = sheetOf(row); return !!sheet && !same(row, productSnapshot(sheet, row.qty)); };

  // Put a figure in one of the page's boxes the way typing would, so the page's own saving runs.
  function fill(id, value) {
    const el = id && document.getElementById(id);
    if (!el || String(el.value) === String(value)) return;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  // Save the parts, and let the battery size and the battery STC count follow them. usableBefore is
  // given only by the automatic follow below: there the count is refilled only if step 3 still holds
  // the count worked out before, so a figure someone typed over is never replaced behind their back.
  function commit(usableBefore) {
    ctx.save(system);
    const usable = systemKwh(system);
    const had = usableBefore === undefined ? lastUsable : usableBefore;
    lastUsable = usable;
    if (!(usable > 0) && had > 0) {
      // the last battery came off: the size and the count it filled in go too (a solar-only alternative
      // must not keep a battery's rebate), unless someone typed their own figure over them
      const kwhEl = ctx.batteryKwhBox && document.getElementById(ctx.batteryKwhBox);
      const el = ctx.bstcBox && document.getElementById(ctx.bstcBox);
      const was = bstcCount(had, rules, installDate);
      if (kwhEl && Number(kwhEl.value) === had) fill(ctx.batteryKwhBox, '');
      if (el && was && Math.round(Number(el.value) || 0) === was.count) fill(ctx.bstcBox, '');
    }
    if (usable > 0) {
      fill(ctx.batteryKwhBox, usable);
      const off = ctx.bstcOffBox && document.getElementById(ctx.bstcOffBox);
      const el = ctx.bstcBox && document.getElementById(ctx.bstcBox);
      const stcs = bstcCount(usable, rules, installDate);
      const before = usableBefore === undefined ? null : bstcCount(usableBefore, rules, installDate);
      const typedOver = usableBefore !== undefined && (!before || !el || Math.round(Number(el.value) || 0) !== before.count);
      if (stcs && !(off && off.checked) && !typedOver) fill(ctx.bstcBox, stcs.count);
    }
    draw();
  }

  // What step 3 holds against the worked-out count: filled in, switched off, or typed over.
  function onStep3(count) {
    const off = ctx.bstcOffBox && document.getElementById(ctx.bstcOffBox);
    const el = ctx.bstcBox && document.getElementById(ctx.bstcBox);
    if (off && off.checked) return 'Not claimed on this quote: "No BSTC" is ticked on step 3.';
    if (!el) return '';
    const typed = Math.round(Number(el.value) || 0);
    return typed === count ? 'Filled in on step 3.' : `Step 3 says ${typed || 'nothing'}: change a quantity here to fill it in again.`;
  }
  function stcLine() {
    const usable = systemKwh(system);
    if (!(usable > 0)) return '';
    const now = bstcCount(usable, rules, installDate);
    if (!now) return `<p class="subtitle" style="margin:6px 0 0; font-size:12px;">No battery STC factor is set for an install around ${escapeHtml(niceDate(installDate))}: add it in Settings, Products, or type the count on step 3.</p>`;
    const next = bstcNextPeriod(rules, bstcPeriod(rules, installDate));
    const later = next ? bstcCount(usable, rules, next.from) : null;
    const nominal = systemKwh(system, 'nominal_kwh');
    return `<p class="subtitle" style="margin:6px 0 0; font-size:12px;"><strong>${now.count} battery STCs</strong> for ${usable} kWh usable${nominal > 0 && nominal !== usable ? ` (${nominal} kWh nominal)` : ''}, installed by ${escapeHtml(niceDate(installDate))} (factor ${now.factor}${now.countedKwh < usable ? `, the first ${now.countedKwh} kWh count` : ''}).${later ? ` Installed from ${escapeHtml(niceDate(next.from))}: ${later.count}.` : ''} ${onStep3(now.count)}</p>`;
  }

  function draw() {
    const brands = [...new Set(products.map(x => x.brand))];
    const options = brands.map(b => `<optgroup label="${escapeHtml(b)}">${products.filter(x => x.brand === b).map(x => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)} (${escapeHtml(x.part_number)})</option>`).join('')}</optgroup>`).join('');
    const cec = (row) => (row.cec_listed
      ? `Listed${row.cec_checked_on ? `, checked ${escapeHtml(niceDate(row.cec_checked_on))}` : ''}`
      : (['battery', 'inverter', 'panel'].includes(row.kind) ? '<span style="color:var(--warning, #b45309);">Not marked CEC listed</span>' : 'Not needed'));
    box.innerHTML = `
      <div style="margin-top:10px; padding-top:10px; border-top:0.5px solid var(--border);">
        <label style="margin-top:0; font-size:12px;">Exact parts (the proposal prints the part numbers)</label>
        ${system.length ? `<div style="overflow-x:auto;"><table style="width:100%; font-size:13px;">
          <thead><tr><th style="text-align:left;">Part</th><th style="text-align:left;">Part number</th><th style="text-align:left;">Usable kWh</th><th style="text-align:left;">CEC approved list</th><th style="text-align:left;">Qty</th><th></th></tr></thead>
          <tbody>${system.map((row, i) => `<tr>
            <td>${escapeHtml([row.brand, row.name].filter(Boolean).join(' '))}${changed(row) ? `<br><button type="button" class="link-quiet sp-refresh" data-i="${i}" style="background:none; border:0; padding:0; font-size:12px; cursor:pointer;">The product sheet has changed: use the latest</button>` : ''}</td>
            <td>${escapeHtml(row.part_number)}</td>
            <td>${row.kind === 'battery' && row.usable_kwh ? `${row.usable_kwh}${row.qty > 1 ? ` x ${row.qty} = ${Math.round(row.usable_kwh * row.qty * 100) / 100}` : ''}` : ''}</td>
            <td>${cec(row)}</td>
            <td><input type="number" class="sp-qty" data-i="${i}" min="1" step="1" inputmode="numeric" value="${row.qty}" style="width:64px; padding:4px 6px;" aria-label="Quantity" /></td>
            <td><button type="button" class="secondary sp-remove" data-i="${i}" style="font-size:12px; padding:4px 8px;" aria-label="Remove ${escapeHtml(row.name)}">Remove</button></td>
          </tr>`).join('')}</tbody></table></div>` : ''}
        ${products.length
          ? `<select class="sp-add" style="margin-top:6px; max-width:420px;" aria-label="Add a part"><option value="">Add a part...</option>${options}</select>`
          : '<p class="subtitle" style="margin:4px 0 0; font-size:12px;">No products yet. Add the parts you quote in <a href="/settings.html" class="link-quiet">Settings, Company Details, Products</a>.</p>'}
        ${stcLine()}
      </div>`;
    const add = box.querySelector('.sp-add');
    if (add) add.addEventListener('change', () => {
      const sheet = products.find(x => x.id === add.value);
      if (!sheet) return;
      const at = system.findIndex(x => x.product_id === sheet.id);
      if (at >= 0) system[at].qty += 1; else system.push(productSnapshot(sheet, 1));
      commit();
    });
    box.querySelectorAll('.sp-qty').forEach(el => el.addEventListener('change', () => {
      const row = system[Number(el.dataset.i)];
      if (!row) return;
      row.qty = Math.max(1, Math.round(Number(el.value) || 1));
      commit();
    }));
    box.querySelectorAll('.sp-remove').forEach(el => el.addEventListener('click', () => {
      system.splice(Number(el.dataset.i), 1);
      commit();
    }));
    box.querySelectorAll('.sp-refresh').forEach(el => el.addEventListener('click', () => {
      const row = system[Number(el.dataset.i)];
      const sheet = row && sheetOf(row);
      if (!sheet) return;
      system[Number(el.dataset.i)] = productSnapshot(sheet, row.qty);
      commit();
    }));
  }

  // a draft follows its product sheets by itself; a sent quote keeps what the client was shown
  if (isDraft && system.some(changed)) {
    const usableBefore = systemKwh(system);
    system = system.map(row => (changed(row) ? productSnapshot(sheetOf(row), row.qty) : row));
    commit(usableBefore);
  } else {
    draw();
  }
}
