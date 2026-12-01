// Purchase order lines (backlog item 121): the item row every Create PO panel and "+ Add an item"
// use, saving a PO's lines, Edit the lines, and Add to Stock from a line. Every role uses all of it
// (owner, 1 Dec 2026: field staff do every PO step except closing one).
// Loaded on demand: loadPoLines() in supabase-client.js; a Create PO panel gets it with loadPoScan().
//
// What the database does once a line is saved (migration 20261226000000), so nothing here sets a
// price: a line that is a Stock item puts its cost (or its bill's) on the item as that supplier's
// price, with the part number; stock_item_from_line makes the Stock item for a line ticked "Add to
// Stock", or hands back the one that name or part number already is.
// Needs from supabase-client.js: supabaseClient, escapeHtml, money, friendlyError, poOverlay,
// getPrebuilds, matchesAllWords, getMyRole, isPricingRole, poQty, poPlaceLabel, logActivity.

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

// ---------- the item row ----------
// Shared searchable item row for PO lines: type-ahead over Stock (name or part number) and the
// prebuild library, or a free-text item that is not in Stock. A prebuild adds one row per material
// component. A result shows where the item is on hand and each supplier's last price; picking one
// fills the unit cost with the price of the supplier the PO is going to (else our cost price).
// A typed item that is not in Stock gets a part number box and an "Add to Stock" tick.
// materials: the page's own list (used until the fuller one has loaded).
function buildMaterialSearchRow(materials, containerId) {
  const container = document.getElementById(containerId);
  const row = document.createElement('div');
  row.className = 'po-material-line';
  row.style.cssText = 'display:grid; grid-template-columns:2fr 1fr 1fr auto; gap:6px; margin-bottom:6px; position:relative;';
  row.innerHTML = `
    <span class="pml-lbl pml-lbl-item">Item</span>
    <div class="pml-item" style="position:relative;">
      <input class="po-line-search" placeholder="Search Stock or type a new item..." autocomplete="off" />
      <input type="hidden" class="po-line-material-id" />
      <div class="po-line-results" style="position:absolute; top:100%; left:0; right:0; z-index:10; background:var(--surface-2); border:1px solid var(--border); border-radius:8px; display:none; max-height:260px; overflow-y:auto;"></div>
    </div>
    <span class="pml-lbl pml-lbl-qty">Qty</span>
    <input class="po-line-qty" type="number" inputmode="decimal" min="0" step="1" value="1" placeholder="Qty" />
    <span class="pml-lbl pml-lbl-cost">Unit cost</span>
    <input class="po-line-cost" type="number" inputmode="decimal" min="0" step="0.01" value="" placeholder="Unit cost" />
    <button type="button" class="secondary po-remove-line" aria-label="Remove line" style="padding:6px 10px; font-size:12px;">&times;</button>
    <div class="pml-extra" style="grid-column:1 / -1; display:none; align-items:center; gap:10px; flex-wrap:wrap; font-size:12px; color:var(--muted);">
      <span>Not in Stock.</span>
      <input class="po-line-part" placeholder="Part number (optional)" autocomplete="off" style="flex:1 1 150px; max-width:220px; font-size:13px;" />
      <label style="display:flex; align-items:center; gap:6px; margin:0; font-weight:400; color:var(--text);"><input type="checkbox" class="po-line-to-stock" style="width:20px; height:20px; min-height:0 !important; padding:0 !important;" /> Add to Stock</label>
    </div>`;
  container.appendChild(row);

  const searchInput = row.querySelector('.po-line-search');
  const resultsEl = row.querySelector('.po-line-results');
  const materialIdInput = row.querySelector('.po-line-material-id');
  const extra = row.querySelector('.pml-extra');
  // the part number box and the tick only make sense for a named item that is not a Stock item
  const syncExtra = () => { extra.style.display = !materialIdInput.value && searchInput.value.trim().length >= 2 ? 'flex' : 'none'; };
  // the supplier the PO is going to: the panel's supplier picker, or the open PO it is being added to
  const supplierId = () => container.dataset.supplierId || row.closest('.te-modal')?.querySelector('[data-supplier-id]')?.dataset.supplierId || null;
  // filled in from a scanned invoice (js/po-scan.js)
  row._fill = ({ description, quantity, unit_cost, materialId, partNumber }) => {
    searchInput.value = description || '';
    row.querySelector('.po-line-qty').value = quantity == null ? 1 : quantity;
    row.querySelector('.po-line-cost').value = unit_cost == null ? '' : unit_cost;
    materialIdInput.value = materialId || '';
    row.querySelector('.po-line-part').value = partNumber || '';
    syncExtra();
  };

  searchInput.addEventListener('input', async (e) => {
    materialIdInput.value = ''; // typing again means whatever was selected no longer applies
    syncExtra();
    const q = e.target.value.trim().toLowerCase();
    if (q.length < 2) { resultsEl.style.display = 'none'; return; }
    const [prebuilds, facts] = await Promise.all([getPrebuilds(), loadStockFacts()]);
    if (searchInput.value.trim().toLowerCase() !== q) return; // a later keystroke is already being answered
    const list = facts.materials.length ? facts.materials : materials;
    const prebuildMatches = prebuilds.filter(p => matchesAllWords(`${p.name} ${p.category}`, q)).slice(0, 5);
    const materialMatches = list.filter(m => matchesAllWords(`${m.name} ${m.part_number || ''}`, q)).slice(0, 8);
    if (!prebuildMatches.length && !materialMatches.length) { resultsEl.style.display = 'none'; return; }
    const sup = supplierId();
    resultsEl.innerHTML = [
      ...prebuildMatches.map(p => `<div class="po-line-pick" data-kind="prebuild" data-id="${p.id}" style="padding:8px 10px; cursor:pointer; font-size:13px; border-bottom:1px solid var(--border);">${escapeHtml(p.name)} <span class="subtitle">(Prebuild - adds each material)</span></div>`),
      ...materialMatches.map(m => {
        // cable is priced and counted per metre but bought by the drum: the line is one drum at drum price (item 57)
        const per = m.kind === 'cable' && Number(m.pack_qty) > 0 ? Number(m.pack_qty) : 1;
        const theirs = sup ? (facts.bySupplier[m.id] || []).find(p => p.supplier_id === sup) : null;
        const cost = Math.round((theirs ? theirs.last_cost : Number(m.cost_price) || 0) * per * 100) / 100;
        return `<div class="po-line-pick" data-kind="material" data-id="${m.id}" data-name="${escapeHtml(m.name)}" data-cost="${cost}" style="padding:8px 10px; cursor:pointer; font-size:13px; border-bottom:1px solid var(--border);">${escapeHtml(m.name)}${m.part_number ? ` <span class="subtitle">${escapeHtml(m.part_number)}</span>` : ''} <span class="subtitle">${money(cost)}${per > 1 ? ` a drum (${per}m)` : ''}${theirs ? ', their price' : ''}</span>${stockFactsLineHtml(facts, m, { per })}</div>`;
      }),
    ].join('');
    resultsEl.style.display = 'block';
    resultsEl.querySelectorAll('.po-line-pick').forEach(pick => {
      pick.addEventListener('click', () => {
        if (pick.dataset.kind === 'prebuild') {
          const prebuild = prebuilds.find(p => p.id === pick.dataset.id);
          row.remove();
          (prebuild.prebuild_components || []).filter(c => c.item_type === 'material').forEach(comp => {
            const newRow = buildMaterialSearchRow(materials, containerId);
            newRow._fill({ description: `${prebuild.name} - ${comp.description}`, quantity: parseFloat(comp.quantity) || 1, unit_cost: comp.unit_cost });
          });
          return;
        }
        searchInput.value = pick.dataset.name;
        materialIdInput.value = pick.dataset.id;
        row.querySelector('.po-line-cost').value = pick.dataset.cost;
        resultsEl.style.display = 'none';
        syncExtra();
      });
    });
  });
  searchInput.addEventListener('blur', () => setTimeout(() => { resultsEl.style.display = 'none'; }, 200));

  row.querySelector('.po-remove-line').addEventListener('click', () => row.remove());
  return row;
}

// Reads every .po-material-line row inside a container into plain line objects. materialId is null
// for a free-text item not in Stock; addToStock is its tick.
function readMaterialLineRows(containerId) {
  return [...document.querySelectorAll(`#${containerId} .po-material-line`)].map(row => {
    const materialId = row.querySelector('.po-line-material-id').value || null;
    return {
      materialId,
      description: row.querySelector('.po-line-search').value.trim(),
      quantity: parseFloat(row.querySelector('.po-line-qty').value) || 0,
      unit_cost: parseFloat(row.querySelector('.po-line-cost').value) || 0,
      part_number: (row.querySelector('.po-line-part')?.value || '').trim() || null,
      addToStock: !materialId && !!row.querySelector('.po-line-to-stock')?.checked,
    };
  }).filter(l => l.description && l.quantity > 0);
}

// Checked before anything is saved: a named line with no quantity or no unit cost is an error
// instead of being dropped or ordered at $0. A blank spare row is ignored.
function materialLineRowsProblem(containerId) {
  const rows = [...document.querySelectorAll(`#${containerId} .po-material-line`)];
  for (let i = 0; i < rows.length; i++) {
    const desc = rows[i].querySelector('.po-line-search').value.trim();
    if (!desc) continue;
    const qty = parseFloat(rows[i].querySelector('.po-line-qty').value);
    const costRaw = rows[i].querySelector('.po-line-cost').value.trim();
    if (!(qty > 0)) return `Line ${i + 1} (${desc}) has no quantity.`;
    if (costRaw === '' || isNaN(parseFloat(costRaw))) return `Line ${i + 1} (${desc}) has no unit cost. Enter 0 if it is free.`;
  }
  return '';
}

// ---------- saving lines ----------
// Saves lines read with readMaterialLineRows onto a PO (a new one, or "+ Add an item" on an open
// one). A line ticked "Add to Stock" becomes a Stock item first, then every line goes on with its
// part number. po needs id, po_number, supplier_id. tools: { kind } on a Tools PO, whose lines are
// tools and never Stock items.
async function savePoLines(po, rows, { userId, tools = null } = {}) {
  const lines = [];
  for (const l of rows) {
    let materialId = tools ? null : l.materialId;
    if (!tools && !materialId && l.addToStock) {
      const { data, error } = await supabaseClient.rpc('stock_item_from_line', { p: {
        name: l.description, part_number: l.part_number, cost: l.unit_cost, supplier_id: po.supplier_id || null,
        quantity: l.quantity, per_drum: true, from: `PO ${po.po_number || ''}`.trim(),
      } });
      if (error) throw error;
      materialId = data.material_id;
    }
    lines.push({
      po_id: po.id, material_id: materialId, description: l.description, quantity: l.quantity, unit_cost: l.unit_cost,
      part_number: l.part_number || null, added_by: userId,
      ...(tools ? { is_tool: true, tool_kind: tools.kind } : {}),
    });
  }
  if (!lines.length) return lines;
  const { error } = await supabaseClient.from('purchase_order_line_items').insert(lines);
  if (error) throw error;
  stockFactsChanged();
  return lines;
}

// "+ Add an item" on an open PO.
async function openAddPoItemPanel(po, onComplete) {
  const overlay = poOverlay(`
    <h2>Add to PO ${escapeHtml(po.po_number || '')}</h2>
    <div id="api-items" data-supplier-id="${escapeHtml(po.supplier_id || '')}"></div>
    <button type="button" class="secondary btn-sm" id="api-add-line">+ Add another</button>
    <div style="margin-top:14px;">
      <button id="api-save-btn">Add</button>
      <button type="button" class="secondary" id="api-cancel-btn">Cancel</button>
    </div>
    <div id="api-msg"></div>`, 560);
  buildMaterialSearchRow([], 'api-items');
  overlay.querySelector('#api-add-line').addEventListener('click', () => buildMaterialSearchRow([], 'api-items'));
  overlay.querySelector('#api-cancel-btn').addEventListener('click', () => overlay.remove());
  overlay.querySelector('#api-save-btn').addEventListener('click', async () => {
    const btn = overlay.querySelector('#api-save-btn');
    const label = btn.textContent;
    const msg = overlay.querySelector('#api-msg');
    const lineProblem = materialLineRowsProblem('api-items');
    if (lineProblem) { msg.innerHTML = `<div class="error-box">${escapeHtml(lineProblem)}</div>`; return; }
    const rows = readMaterialLineRows('api-items');
    if (!rows.length) { msg.innerHTML = `<div class="error-box">Add an item with a quantity.</div>`; return; }
    btn.disabled = true; btn.textContent = 'Adding...';
    try {
      const { data: { user } } = await supabaseClient.auth.getUser();
      const lines = await savePoLines(po, rows, { userId: user.id, tools: po.po_kind === 'tools' ? { kind: 'tool' } : null });
      const text = `PO ${po.po_number || ''}: added ${lines.map(l => `${l.description} x${l.quantity} at ${money(l.unit_cost)}`).join(', ')}`;
      await logActivity('purchase_order', po.id, 'po_item_added', text);
      if (po.project_id) await logActivity('project', po.project_id, 'po_item_added', text);
      overlay.remove();
      if (onComplete) await onComplete();
    } catch (err) {
      msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
    } finally { btn.disabled = false; btn.textContent = label; }
  });
}

// Edit the lines of an open PO: name, part number, quantity, unit cost (e.g. the real invoice came
// in different). One database step (po_lines_edit), all or nothing, logged there.
function openEditPoLinesPanel(po, onComplete) {
  const items = po.purchase_order_line_items || [];
  const overlay = poOverlay(`
    <h2>Edit PO ${escapeHtml(po.po_number || '')}</h2>
    <p class="subtitle" style="margin-bottom:10px;">Name, part number, quantity and unit cost of each line.</p>
    ${items.map(li => `
      <div class="ov-line" data-id="${li.id}" style="display:grid; grid-template-columns:2fr 1.2fr 0.8fr 1fr; gap:6px; margin-bottom:6px;">
        <input class="ov-desc" value="${escapeHtml(li.description)}" aria-label="Name" style="font-size:13px;" />
        <input class="ov-part" value="${escapeHtml(li.part_number || '')}" placeholder="Part number" aria-label="Part number" autocomplete="off" style="font-size:13px;" />
        <input class="ov-qty" type="number" step="0.01" value="${li.quantity}" aria-label="Quantity" style="font-size:13px;" ${li.received ? 'disabled' : ''} />
        <input class="ov-cost" type="number" step="0.01" value="${li.unit_cost}" aria-label="Unit cost" style="font-size:13px;" ${li.received ? 'disabled' : ''} />
        ${li.received ? '<div style="grid-column:1 / -1; font-size:11px; color:var(--muted);">Received. Undo received first to change the quantity or cost.</div>' : ''}
      </div>`).join('')}
    <div style="margin-top:14px;">
      <button id="ov-save-btn">Save changes</button>
      <button type="button" class="secondary" id="ov-cancel-btn">Cancel</button>
    </div>
    <div id="ov-msg"></div>`, 600);
  overlay.querySelector('#ov-cancel-btn').addEventListener('click', () => overlay.remove());
  overlay.querySelector('#ov-save-btn').addEventListener('click', async () => {
    const btn = overlay.querySelector('#ov-save-btn');
    const msg = overlay.querySelector('#ov-msg');
    const lines = [...overlay.querySelectorAll('.ov-line')].map(row => ({
      id: row.dataset.id,
      description: row.querySelector('.ov-desc').value.trim(),
      part_number: row.querySelector('.ov-part').value.trim(),
      quantity: row.querySelector('.ov-qty').value,
      unit_cost: row.querySelector('.ov-cost').value,
    }));
    btn.disabled = true;
    const { error } = await supabaseClient.rpc('po_lines_edit', { p_po_id: po.id, p_lines: lines });
    btn.disabled = false;
    if (error) { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; return; }
    stockFactsChanged();
    overlay.remove();
    if (onComplete) await onComplete();
  });
}

// Turns a PO line that is not in Stock into a Stock item. Admin, Finance and Sales set the
// category, supplier, cost, sell price and minimum; anyone else gives the name and part number and
// the database makes it at the line's cost on the PO's supplier (po_line_add_to_stock). A name or
// part number already in Stock gets the line instead of a second item being made.
async function openAddLineToStockPanel(lineItem, po, onComplete) {
  const pricing = isPricingRole(await getMyRole());
  let suppliers = [], categories = [], markup = 45;
  if (pricing) {
    const [{ data: sups }, { data: cats }, { data: settings }] = await Promise.all([
      supabaseClient.from('suppliers').select('id, name').order('name'),
      supabaseClient.from('materials').select('category').not('category', 'is', null),
      supabaseClient.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle(),
    ]);
    suppliers = sups || [];
    categories = [...new Set((cats || []).map(c => c.category).filter(Boolean))].sort();
    const markupSetting = parseFloat(settings?.default_markup_percent);
    if (Number.isFinite(markupSetting)) markup = markupSetting;
  }
  const cost = Number(lineItem.unit_cost) || 0;
  const overlay = poOverlay(`
    <h2>Add to Stock</h2>
    <p class="subtitle" style="margin-bottom:10px;">From PO ${escapeHtml(po.po_number || '')}. ${lineItem.received && lineItem.destination_type !== 'job' ? `The ${poQty(lineItem.quantity)} already received to ${poPlaceLabel(lineItem.destination_type)} go onto its count.` : 'The line becomes this Stock item.'}</p>
    <label style="margin-top:0">Name</label>
    <input id="als-name" value="${escapeHtml(lineItem.description)}" />
    <label>Part number (optional)</label>
    <input id="als-part" value="${escapeHtml(lineItem.part_number || '')}" autocomplete="off" />
    ${pricing ? `
    <label>Category (optional)</label>
    <input id="als-category" list="als-categories" />
    <datalist id="als-categories">${categories.map(c => `<option value="${escapeHtml(c)}">`).join('')}</datalist>
    <label>Supplier</label>
    <select id="als-supplier"><option value="">None</option>${suppliers.map(sp => `<option value="${sp.id}" ${sp.id === po.supplier_id ? 'selected' : ''}>${escapeHtml(sp.name)}</option>`).join('')}</select>
    <div class="grid cols-3">
      <div><label>Cost price</label><input id="als-cost" type="number" step="0.01" value="${cost}" /></div>
      <div><label>Sell price</label><input id="als-sell" type="number" step="0.01" value="${Math.round(cost * (1 + markup / 100) * 100) / 100}" /></div>
      <div><label>Minimum qty</label><input id="als-min" type="number" step="1" value="0" /></div>
    </div>` : `<p class="subtitle" style="margin-top:8px; font-size:13px;">It is made at this line's cost (${money(cost)}).</p>`}
    <div style="margin-top:14px;">
      <button id="als-save-btn">Add to Stock</button>
      <button type="button" class="secondary" id="als-cancel-btn">Cancel</button>
    </div>
    <div id="als-msg"></div>`, 480);
  overlay.querySelector('#als-cost')?.addEventListener('input', (e) => {
    overlay.querySelector('#als-sell').value = Math.round((parseFloat(e.target.value) || 0) * (1 + markup / 100) * 100) / 100;
  });
  overlay.querySelector('#als-cancel-btn').addEventListener('click', () => overlay.remove());
  overlay.querySelector('#als-save-btn').addEventListener('click', async () => {
    const btn = overlay.querySelector('#als-save-btn');
    const label = btn.textContent;
    const msg = overlay.querySelector('#als-msg');
    const val = (id) => overlay.querySelector(id)?.value ?? '';
    btn.disabled = true; btn.textContent = 'Adding...';
    try {
      const { error } = await supabaseClient.rpc('po_line_add_to_stock', {
        p_line_id: lineItem.id,
        p_name: val('#als-name').trim(),
        p_part_number: val('#als-part').trim() || null,
        p_category: val('#als-category').trim() || null,
        p_supplier_id: val('#als-supplier') || null,
        p_cost: pricing ? parseFloat(val('#als-cost')) || 0 : null,
        p_sell: pricing ? parseFloat(val('#als-sell')) || 0 : null,
        p_minimum: parseFloat(val('#als-min')) || 0,
      });
      if (error) { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; return; }
      stockFactsChanged();
      overlay.remove();
      if (onComplete) await onComplete();
    } finally { btn.disabled = false; btn.textContent = label; }
  });
}
