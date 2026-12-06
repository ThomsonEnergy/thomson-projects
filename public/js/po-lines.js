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
// getPrebuilds, matchesAllWords, getMyRole, isPricingRole, poQty, poPlaceLabel, logActivity; from
// js/stock-picker.js (loaded with this file): loadStockFacts, stockFactsChanged, stockFactsLineHtml;
// and from js/po-send.js (loaded with this file): openSplitEditor.
//
// One PO for several jobs and Stock (item 127): every row has a "For" line. Left alone the row is for
// wherever the PO is for; tapped, it is shared between jobs, Stock and vehicles (openSplitEditor) and
// savePoLines writes one line per place, tied together by line_group so the supplier sees one line.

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
    </div>
    <div class="pml-for" style="grid-column:1 / -1; font-size:12px; color:var(--muted); margin-top:-2px;">
      <a href="#" class="link-quiet po-line-for"></a>
    </div>`;
  // a new row is for the same place as the row above it (several lines for one other job in a row)
  const above = [...container.querySelectorAll('.po-material-line')].pop();
  row._for = above && above._for && !above._for.parts.length ? { parts: [], restPlace: above._for.restPlace } : null;
  container.appendChild(row);
  const forLink = row.querySelector('.po-line-for');
  const drawFor = () => {
    const f = row._for;
    forLink.textContent = !f ? 'For: same as the PO. Split it or send it elsewhere'
      : 'For: ' + f.parts.map(p => `${poQty(p.qty)} ${p.place.label}`).concat(f.parts.length ? [`the rest ${f.restPlace ? f.restPlace.label : 'same as the PO'}`] : [f.restPlace.label]).join(', ') + '. Change';
    forLink.style.color = f ? 'var(--text)' : '';
  };
  // a Tools PO, or adding to a PO that pulls from our own stock: lines have no place of their own
  if (container.dataset.noFor) row.querySelector('.pml-for').style.display = 'none';
  forLink.addEventListener('click', async (e) => {
    e.preventDefault();
    const total = parseFloat(row.querySelector('.po-line-qty').value) || 0;
    if (!(total > 0)) { alert('Type the quantity first.'); return; }
    const result = await openSplitEditor({
      title: row.querySelector('.po-line-search').value.trim() || 'This line', total, restLabel: 'the same place as the PO',
      parts: row._for ? row._for.parts : [], restPlace: row._for ? row._for.restPlace : null, saveLabel: 'Done', fillFirst: true,
    });
    if (!result) return;
    // all of it to one place is "this line is for there", not a split
    if (result.parts.length === 1 && result.restQty === 0) row._for = { parts: [], restPlace: result.parts[0].place };
    else row._for = result.parts.length || result.restPlace ? { parts: result.parts, restPlace: result.restPlace } : null;
    drawFor();
  });
  drawFor();

  const searchInput = row.querySelector('.po-line-search');
  const resultsEl = row.querySelector('.po-line-results');
  const materialIdInput = row.querySelector('.po-line-material-id');
  const extra = row.querySelector('.pml-extra');
  // the part number box and the tick only make sense for a named item that is not a Stock item
  const syncExtra = () => { extra.style.display = !materialIdInput.value && searchInput.value.trim().length >= 2 ? 'flex' : 'none'; };
  // the supplier the PO is going to: the open PO it is being added to, or the supplier picked in the
  // panel this row sits in (wireSupplierPicker marks its "Selected" line with the supplier's id)
  const supplierId = () => {
    if (container.dataset.supplierId) return container.dataset.supplierId;
    for (let el = container.parentElement; el; el = el.parentElement) {
      const picked = el.querySelector('[id$="supplier-selected"]');
      if (picked) return picked.dataset.supplierId || null;
    }
    return null;
  };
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
      for: row._for || null,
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
    const shared = rows[i]._for ? rows[i]._for.parts.reduce((s, p) => s + Number(p.qty), 0) : 0;
    if (shared > qty + 0.001) return `Line ${i + 1} (${desc}): ${poQty(shared)} are sent to other places but the line is only ${poQty(qty)}. Tap its For line to fix it.`;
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
    const base = {
      po_id: po.id, material_id: materialId, description: l.description, unit_cost: l.unit_cost,
      part_number: l.part_number || null, added_by: userId,
      ...(tools ? { is_tool: true, tool_kind: tools.kind } : {}),
    };
    // every insert names the same columns (one multi-row insert), so a line with no place of its own says so with nulls
    const forCols = (place) => ({
      for_type: place ? place.dest : null, for_job_id: place ? place.job_id : null,
      for_cost_centre_id: place ? place.cost_centre_id : null, for_vehicle_id: place ? place.vehicle_id : null,
    });
    const f = tools ? null : l.for;
    if (!f || !f.parts.length) { lines.push({ ...base, quantity: l.quantity, line_group: null, ...forCols(f ? f.restPlace : null) }); continue; }
    // shared between places: one line each, tied together so the page and the supplier see one ordered line
    const group = crypto.randomUUID();
    const rest = Math.round((l.quantity - f.parts.reduce((s, p) => s + Number(p.qty), 0)) * 100) / 100;
    f.parts.forEach(p => lines.push({ ...base, quantity: Number(p.qty), line_group: group, ...forCols(p.place) }));
    if (rest > 0) lines.push({ ...base, quantity: rest, line_group: group, ...forCols(f.restPlace) });
  }
  if (!lines.length) return lines;
  const { error } = await supabaseClient.from('purchase_order_line_items').insert(lines);
  if (error) throw error;
  stockFactsChanged();
  return lines;
}

// A PO made with no lines takes them from the supplier's bill or the delivery note ('open'); one with
// lines is matched against them ('fixed'). Nobody picks this any more (item 127).
function poTypeForRows(containerId) { return readMaterialLineRows(containerId).length ? 'fixed' : 'open'; }

// "+ Add an item" on an open PO.
async function openAddPoItemPanel(po, onComplete) {
  const overlay = poOverlay(`
    <h2>Add to PO ${escapeHtml(po.po_number || '')}</h2>
    <div id="api-items" data-supplier-id="${escapeHtml(po.supplier_id || '')}"${po.po_kind === 'tools' || po.stock_source ? ' data-no-for="1"' : ''}></div>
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
