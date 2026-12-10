// Picking or adding a Stock item, the same on every screen (backlog item 121). Loaded on demand by
// loadStockPicker (js/supabase-client.js); js/po-lines.js loads with it.
//   * loadStockFacts and its text helpers: what a picker shows beside an item (how many are where,
//     each supplier's last price), read once per page and again after a change.
//   * openVariationStockPicker: the search over Stock and the prebuild library used by variations on the
//     job page (project.html, js/variation-fixed-editor.js) and items added to a do-and-charge invoice
//     (js/project-invoice-actuals.js), and openStockPicker, the same panel on a stage of a quote. A
//     name that is not in Stock can be added from the panel.
//   * the "Add to Stock" tick for a one-off item typed on an invoice or a variation, and
//     openOneOffItemPrompt, the variation's "+ Other item".
// Adding always goes through stock_item_from_line (migration 20261226000000): the item that name or
// part number already is comes back instead of a second one, and with a supplier the typed cost is
// kept as that supplier's price.
// Needs supabaseClient, getPrebuilds, matchesAllWords, escapeHtml, money, openModal, friendlyError, poQty,
// addPrebuildToStage (js/supabase-client.js).

// ---------- what the pickers show beside an item: how many are where, each supplier's price ----------
let stockFactsPromise = null;
function loadStockFacts() {
  if (!stockFactsPromise) {
    stockFactsPromise = (async () => {
      const [mats, counts, vans, prices] = await Promise.all([
        supabaseClient.from('materials').select('id, name, cost_price, part_number, kind, pack_qty').order('name'),
        supabaseClient.from('material_stock_by_location').select('material_id, location_type, vehicle_id, quantity'),
        supabaseClient.from('fleet_vehicles').select('id, vehicle_name, rego'),
        supabaseClient.rpc('stock_supplier_prices'),
      ]);
      if (mats.error) throw mats.error;
      const vanName = Object.fromEntries((vans.data || []).map(v => [v.id, v.vehicle_name || v.rego || 'Vehicle']));
      const where = {}, bySupplier = {};
      (counts.data || []).forEach(r => {
        const qty = Number(r.quantity) || 0;
        if (!qty) return;
        (where[r.material_id] = where[r.material_id] || []).push({ label: r.location_type === 'vehicle' ? (vanName[r.vehicle_id] || 'Vehicle') : 'Warehouse', qty, shelf: r.location_type !== 'vehicle' });
      });
      Object.values(where).forEach(list => list.sort((a, b) => (b.shelf - a.shelf) || a.label.localeCompare(b.label)));
      (prices.data || []).forEach(p => { (bySupplier[p.material_id] = bySupplier[p.material_id] || []).push({ ...p, last_cost: Number(p.last_cost) || 0 }); });
      Object.values(bySupplier).forEach(list => list.sort((a, b) => a.last_cost - b.last_cost));
      return { materials: mats.data || [], where, bySupplier };
    })().catch((err) => { stockFactsPromise = null; console.error('stock facts:', err); return { materials: [], where: {}, bySupplier: {} }; });
  }
  return stockFactsPromise;
}
// after something that changes a count or a price, the next picker reads again
function stockFactsChanged() { stockFactsPromise = null; }

// "Warehouse 4, Van 1 2": where the item is on hand ('' when there is none anywhere)
function stockWhereText(facts, materialId) {
  return (facts.where[materialId] || []).map(w => `${w.label} ${poQty(w.qty)}`).join(', ');
}
// "Ideal $10.50, MM Electrical $11.00": each supplier's last price, cheapest first. per: what one
// of the item is multiplied by on this line (a drum's metres on a PO line for cable, else 1).
function stockSupplierPricesText(facts, materialId, per = 1) {
  return (facts.bySupplier[materialId] || []).map(p => `${p.supplier_name} ${money(Math.round(p.last_cost * per * 100) / 100)}`).join(', ');
}
// One muted line for a picker result: where it is and who sells it for what.
function stockFactsLineHtml(facts, material, { per = 1, showPrices = true } = {}) {
  const parts = [stockWhereText(facts, material.id) || 'None on hand'];
  const prices = showPrices ? stockSupplierPricesText(facts, material.id, per) : '';
  if (prices) parts.push(prices);
  return `<div class="subtitle" style="font-size:11px; margin-top:2px;">${escapeHtml(parts.join(' · '))}</div>`;
}

// Resolves to { kind: 'material' | 'prebuild', id, name, quantity, costPrice } (costPrice for a Stock
// item), or null if cancelled. Costs and supplier prices only show to pricing roles. priceOnly: the
// caller only wants a price, so there is no low-stock question. title: the panel's heading.
// onNewPrebuild(qty): shows "+ New prebuild" and hands over to the caller when it is pressed.
// credit: shows the "Credit" tick (a variation, item 136); ticked, the quantity comes back below zero
// and there is no low-stock question, because a credit takes nothing off the shelf.
async function openVariationStockPicker(pricingVisible, priceOnly, { title = 'Add from Stock', onNewPrebuild = null, credit = false } = {}) {
  const [{ data: materialsData }, prebuilds, facts] = await Promise.all([
    supabaseClient.from('materials').select('id, name, category, cost_price, quantity_on_hand, part_number').order('name'),
    getPrebuilds(),
    loadStockFacts(),
  ]);
  const materials = materialsData || [];
  if (!materials.length && !prebuilds.length && !onNewPrebuild) { alert('No materials or prebuilds set up yet. Add stock under the Stock tab.'); return null; }
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:110; padding:16px;';
    overlay.innerHTML = `
      <div class="card" style="max-width:480px; width:100%; max-height:80vh; overflow-y:auto;">
        <h2>${escapeHtml(title)}</h2>
        <label style="margin-top:0">Quantity</label>
        <input id="vsp-qty" type="number" value="1" min="0.01" step="0.01" style="margin-bottom:12px;" />
        ${credit ? '<label style="display:flex; align-items:center; gap:8px; margin:0 0 12px;"><input id="vsp-credit" type="checkbox" style="width:auto; margin:0;" /> Credit: take this off the price (nothing moves in Stock)</label>' : ''}
        <label>Search</label>
        <input id="vsp-search" placeholder="Name, part number, category..." autocomplete="off" />
        <div id="vsp-results" style="margin-top:8px;"></div>
        <div style="margin-top:16px; display:flex; justify-content:${onNewPrebuild ? 'space-between' : 'flex-end'}; gap:8px; flex-wrap:wrap;">
          ${onNewPrebuild ? '<button type="button" class="secondary" id="vsp-new-prebuild" title="Make a prebuild the library does not have yet, save it to the library and add it here">+ New prebuild</button>' : ''}
          <button type="button" class="secondary" id="vsp-cancel">Cancel</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const done = (val) => { overlay.remove(); resolve(val); };
    overlay.querySelector('#vsp-new-prebuild')?.addEventListener('click', () => {
      const qty = parseFloat(overlay.querySelector('#vsp-qty').value) || 1;
      done(null);
      onNewPrebuild(qty);
    });
    overlay.querySelector('#vsp-cancel').addEventListener('click', () => done(null));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) done(null); });
    const resultsEl = overlay.querySelector('#vsp-results');
    const render = () => {
      const q = overlay.querySelector('#vsp-search').value.trim();
      const pbs = (q ? prebuilds.filter(p => matchesAllWords(`${p.name} ${p.category} ${p.subcategory || ''}`, q)) : prebuilds).slice(0, 25);
      const mts = (q ? materials.filter(m => matchesAllWords(`${m.name} ${m.part_number || ''} ${m.category || ''}`, q)) : materials).slice(0, 25);
      // a name that is not in Stock yet: add it here, then it is picked
      const addRow = q.length >= 2 && !materials.some(m => m.name.trim().toLowerCase() === q.toLowerCase())
        ? `<div class="vsp-add" style="padding:10px; cursor:pointer; border-bottom:0.5px solid var(--border); color:var(--accent); font-weight:600;">+ Add "${escapeHtml(q)}" to Stock</div>` : '';
      if (!pbs.length && !mts.length && !addRow) { resultsEl.innerHTML = `<p class="subtitle">No matches.</p>`; return; }
      resultsEl.innerHTML = [
        ...pbs.map(p => `<div class="vsp-row" data-kind="prebuild" data-id="${p.id}" style="padding:10px; cursor:pointer; border-bottom:0.5px solid var(--border);">
          <div style="font-weight:600;">${escapeHtml(p.name)} <span class="subtitle" style="font-weight:400;">Prebuild</span></div>
          <div class="subtitle" style="font-size:12px;">${escapeHtml(p.category || '')}${p.subcategory ? ' / ' + escapeHtml(p.subcategory) : ''}</div></div>`),
        ...mts.map(m => `<div class="vsp-row" data-kind="material" data-id="${m.id}" style="padding:10px; cursor:pointer; border-bottom:0.5px solid var(--border);">
          <div style="font-weight:600;">${escapeHtml(m.name)}${pricingVisible ? ` <span class="subtitle" style="font-weight:400;">${money(m.cost_price)}</span>` : ''}</div>
          <div class="subtitle" style="font-size:12px;">${escapeHtml([m.part_number, m.category].filter(Boolean).join(' \u00b7 '))}</div>${stockFactsLineHtml(facts, m, { showPrices: pricingVisible })}</div>`),
        addRow,
      ].join('');
      resultsEl.querySelector('.vsp-add')?.addEventListener('click', async () => {
        const qty = parseFloat(overlay.querySelector('#vsp-qty').value) || 0;
        if (!(qty > 0)) { alert('Enter a quantity first.'); return; }
        const made = await openAddToStockPanel({ name: q, pricingVisible, from: 'the Stock picker' });
        if (made) done({ kind: 'material', id: made.material_id, name: made.name, quantity: qty, costPrice: Number(made.cost_price) || 0 });
      });
      resultsEl.querySelectorAll('.vsp-row').forEach(row => row.addEventListener('click', () => {
        const qty = parseFloat(overlay.querySelector('#vsp-qty').value) || 0;
        if (!(qty > 0)) { alert('Enter a quantity first.'); return; }
        const isCredit = !!overlay.querySelector('#vsp-credit')?.checked;
        const signed = isCredit ? -qty : qty;
        if (row.dataset.kind === 'material') {
          const m = materials.find(x => x.id === row.dataset.id);
          if (!priceOnly && !isCredit && Number(m.quantity_on_hand) < qty && !confirm(`Only ${qtyOnHand(m)} of ${m.name} in stock. Add ${qty} anyway? Stock will go to zero.`)) return;
          done({ kind: 'material', id: m.id, name: m.name, quantity: signed, costPrice: Number(m.cost_price) || 0 });
        } else {
          const p = prebuilds.find(x => x.id === row.dataset.id);
          done({ kind: 'prebuild', id: p.id, name: p.name, quantity: signed });
        }
      }));
    };
    const qtyOnHand = (m) => Math.round((Number(m.quantity_on_hand) || 0) * 100) / 100;
    overlay.querySelector('#vsp-search').addEventListener('input', render);
    render();
  });
}

// "Add material or prebuild" on a stage of a quote or Edit stages (project.html): the same picker,
// price only (a quote takes nothing from Stock). A Stock item becomes one line at its cost price, a
// prebuild its components as one group. Uses the page's addLineItem and supabase-client.js's
// addPrebuildToStage; "+ New prebuild" opens the Prebuilds form (js/prebuild-form.js).
async function openStockPicker(stageRow) {
  const pick = await openVariationStockPicker(true, true, {
    title: 'Add material or prebuild',
    onNewPrebuild: (qty) => {
      if (typeof openPrebuildForm !== 'function') { alert('The prebuild form did not load. Refresh the page and try again.'); return; }
      openPrebuildForm({ onSaved: (prebuild) => { _prebuildsCache = null; addPrebuildToStage(stageRow, prebuild, qty); } });
    },
  });
  if (!pick) return;
  if (pick.kind === 'material') { addLineItem(stageRow, { description: pick.name, item_type: 'material', quantity: pick.quantity, unit_cost: pick.costPrice }); return; }
  addPrebuildToStage(stageRow, (await getPrebuilds()).find(p => p.id === pick.id), pick.quantity);
}

// ---------- Add to Stock ----------
// The whole panel, for a name typed where there is no line yet (the Stock picker's "+ Add ... to
// Stock"). Resolves to stock_item_from_line's answer { material_id, name, cost_price, existed } or null.
// A person who does not see prices makes it at $0, needs a price, as clock-out does.
function openAddToStockPanel({ name = '', cost = null, pricingVisible = false, from = null } = {}) {
  return new Promise((resolve) => {
    const overlay = openModal(`
      <h2>Add to Stock</h2>
      <label style="margin-top:0;">Name</label><input id="ats-name" value="${escapeHtml(name)}" maxlength="300" />
      ${pricingVisible ? `<label>Cost each (ex GST)</label><input id="ats-cost" type="number" min="0" step="0.01" inputmode="decimal" value="${cost == null ? '' : escapeHtml(String(cost))}" placeholder="Leave empty if not known yet" />` : ''}
      ${addToStockFieldsHtml('ats', pricingVisible)}
      <div id="ats-msg"></div>
      <div style="margin-top:12px;"><button type="button" id="ats-ok">Add to Stock</button> <button type="button" class="secondary" id="ats-cancel">Cancel</button></div>`, { maxWidth: 420, zIndex: 120 });
    wireAddToStockFields(overlay, 'ats', true);
    overlay.querySelector('#ats-cancel').addEventListener('click', () => { overlay.remove(); resolve(null); });
    overlay.querySelector('#ats-ok').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try {
        const made = await addTypedItemToStock(overlay, 'ats', {
          name: overlay.querySelector('#ats-name').value, cost: pricingVisible ? overlay.querySelector('#ats-cost').value : null, from,
        });
        overlay.remove();
        resolve(made);
      } catch (err) {
        overlay.querySelector('#ats-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
        e.target.disabled = false;
      }
    });
  });
}

// The two boxes that go with adding to Stock: the part number and (for people who see prices) who it
// was bought from, so the cost is kept as that supplier's price.
function addToStockFieldsHtml(prefix, withSupplier) {
  return `<div id="${prefix}-stock-fields" class="grid ${withSupplier ? 'cols-2' : ''}">
      <div><label>Part number (optional)</label><input id="${prefix}-part" autocomplete="off" maxlength="80" /></div>
      ${withSupplier ? `<div><label>Bought from (optional)</label><select id="${prefix}-supplier"><option value="">Not said</option></select></div>` : ''}
    </div>`;
}
// The tick under a one-off item typed on an invoice or a variation, with the two boxes shown once ticked.
function addToStockTickHtml(prefix, withSupplier) {
  return `<label style="display:flex; align-items:center; gap:8px; font-weight:400; margin-top:10px;"><input type="checkbox" id="${prefix}-to-stock" style="width:auto;" /> Add it to Stock too, so it can be picked next time</label>
    <div id="${prefix}-stock-wrap" style="display:none;">${addToStockFieldsHtml(prefix, withSupplier)}</div>`;
}
// Fills the supplier list the first time it is needed. always: there is no tick (the panel above).
function wireAddToStockFields(overlay, prefix, always = false) {
  const fill = async () => {
    const sel = overlay.querySelector(`#${prefix}-supplier`);
    if (!sel || sel.options.length > 1) return;
    const { data } = await supabaseClient.from('suppliers').select('id, name').order('name');
    (data || []).forEach(sp => sel.add(new Option(sp.name, sp.id)));
  };
  if (always) { fill(); return; }
  const tick = overlay.querySelector(`#${prefix}-to-stock`);
  if (tick) tick.addEventListener('change', () => { overlay.querySelector(`#${prefix}-stock-wrap`).style.display = tick.checked ? 'block' : 'none'; if (tick.checked) fill(); });
}
// Makes the Stock item for a typed item (or finds the one it already is). With a tick on the form and
// the tick off it does nothing and gives null. Throws what the database refused.
async function addTypedItemToStock(overlay, prefix, { name, cost = null, quantity = null, from = null } = {}) {
  const tick = overlay.querySelector(`#${prefix}-to-stock`);
  if (tick && !tick.checked) return null;
  const { data, error } = await supabaseClient.rpc('stock_item_from_line', { p: {
    name: String(name || '').trim(), part_number: (overlay.querySelector(`#${prefix}-part`)?.value || '').trim() || null,
    cost: cost === '' || cost == null ? null : cost, supplier_id: overlay.querySelector(`#${prefix}-supplier`)?.value || null,
    quantity, from,
  } });
  if (error) throw error;
  stockFactsChanged();
  return data;
}

// "+ Discount" on a do-and-charge variation (pricing roles, item 136): dollars ex GST, or a percent of
// what the variation comes to when it is billed. Resolves to { description, percent, dollars } (one of
// the two figures, the other null) or null.
function openDiscountPrompt() {
  return new Promise((resolve) => {
    const overlay = openModal(`
        <h2>Discount</h2>
        <p class="subtitle" style="margin-bottom:10px;">Comes off this variation when it is invoiced. No markup is added to a discount.</p>
        <label style="margin-top:0;">What the client reads (optional)</label><input id="vd-desc" placeholder="e.g. Loyalty discount" />
        <div class="grid cols-2"><div><label>Kind</label><select id="vd-mode"><option value="dollars">$ off (ex GST)</option><option value="percent">% off the variation's total</option></select></div>
        <div><label>Amount</label><input id="vd-val" type="number" min="0" step="0.01" inputmode="decimal" /></div></div>
        <div id="vd-msg"></div>
        <div style="margin-top:12px;"><button type="button" id="vd-ok">Add</button> <button type="button" class="secondary" id="vd-cancel">Cancel</button></div>`, { maxWidth: 420, zIndex: 110 });
    const done = (val) => { overlay.remove(); resolve(val); };
    overlay.querySelector('#vd-cancel').addEventListener('click', () => done(null));
    overlay.querySelector('#vd-ok').addEventListener('click', () => {
      const percent = overlay.querySelector('#vd-mode').value === 'percent';
      const value = parseFloat(overlay.querySelector('#vd-val').value);
      if (!(value > 0) || (percent && value > 100)) { overlay.querySelector('#vd-msg').innerHTML = `<div class="error-box">${percent ? 'Enter a percent from 1 to 100.' : 'Enter the dollars to take off.'}</div>`; return; }
      const typed = overlay.querySelector('#vd-desc').value.trim();
      done({ description: typed || (percent ? `Discount ${value}%` : 'Discount'), percent: percent ? value : null, dollars: percent ? null : value });
    });
  });
}

// "+ Other item (not in Stock)" on a variation (pricing roles): something bought in for it, with its
// cost. Resolves to { description, quantity, unitCost } or null. Ticked, it goes into Stock as well.
function openOneOffItemPrompt(from) {
  return new Promise((resolve) => {
    const overlay = openModal(`
        <h2>Other item</h2>
        <p class="subtitle" style="margin-bottom:10px;">Something bought in for this variation that isn't in Stock. Enter what it cost you; the markup is added when it's billed.</p>
        <label style="margin-top:0;">Description</label><input id="voi-desc" placeholder="e.g. 2m galvanised cable tray" />
        <div class="grid cols-2"><div><label>Quantity</label><input id="voi-qty" type="number" value="1" min="0.01" step="0.01" /></div>
        <div><label>Cost each (ex GST)</label><input id="voi-cost" type="number" min="0" step="0.01" /></div></div>
        ${addToStockTickHtml('voi', true)}
        <div id="voi-msg"></div>
        <div style="margin-top:12px;"><button type="button" id="voi-ok">Add</button> <button type="button" class="secondary" id="voi-cancel">Cancel</button></div>`, { maxWidth: 420, zIndex: 110 });
    wireAddToStockFields(overlay, 'voi');
    const done = (val) => { overlay.remove(); resolve(val); };
    overlay.querySelector('#voi-cancel').addEventListener('click', () => done(null));
    overlay.querySelector('#voi-ok').addEventListener('click', async (e) => {
      const msg = overlay.querySelector('#voi-msg');
      const description = overlay.querySelector('#voi-desc').value.trim();
      const quantity = parseFloat(overlay.querySelector('#voi-qty').value);
      const unitCost = parseFloat(overlay.querySelector('#voi-cost').value);
      if (!description || !(quantity > 0) || !(unitCost >= 0)) { msg.innerHTML = `<div class="error-box">Fill in the description, quantity and cost.</div>`; return; }
      e.target.disabled = true;
      try { await addTypedItemToStock(overlay, 'voi', { name: description, cost: unitCost, quantity, from }); }
      catch (err) { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; e.target.disabled = false; return; }
      done({ description, quantity, unitCost });
    });
  });
}
