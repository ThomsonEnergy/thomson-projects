// The parts of the worksheet on the job page's Variations tab (backlog item 192, docs/spec "Variations"):
//   timeSection       a schedule of rates variation's hours, one row each, changed in place. Time clocked
//                     on My Day shows as its own rows, read only (it is changed on Timesheets).
//   materialSection   its Stock items, prebuilds, other items, credits and discounts.
//   linesSection      the priced lines of a quoted price variation, and the estimate on a schedule of rates
//                     one (item 147), priced the way a quote stage is: labour at a rate tier of the
//                     Schedule of Rates (or a typed rate), materials at cost plus the variation's one
//                     markup, a credit as a minus quantity, a discount in dollars or a percent of the other
//                     lines. The server prices every line again when they are saved.
//   totalsBar         the foot of the worksheet: markup, labour, materials, discount, total, cost, margin.
// Pricing roles (Admin, Finance, Sales) see the money; for anyone else no dollar figure is drawn at all.
// Loaded by js/variations-tab.js, which owns the data, the saving and everything else on the tab: each part
// takes its sheet (s) and gives back { el, refresh() }, refresh() writing the figures again without
// touching a box someone may be typing in.
// Writes job_variation_hours (insert, update, delete) and job_variation_materials (a discount or other item,
// and a row's note; Stock and prebuilds go in with variation_material_add, a changed quantity through
// variation_material_set_quantity and every row out with variation_material_delete, which move the Warehouse
// count in the same step). A schedule of rates variation's markup and any rate or cost typed here are saved
// with it by variation_set_pricing (job_variation_pricing, pricing roles), so the invoice panel bills the
// same figures. Reads materials (a Stock item's cost price).
// Needs supabase-client.js (supabaseClient, escapeHtml, money, friendlyError, showToast, logActivity,
// projectRef, getPrebuilds, loadStockPicker) and js/hold-confirm.js (holdToConfirm).
(function () {
  const esc = (v) => escapeHtml(v);
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const qtyText = (n) => String(r2(n));
  const dayText = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  const NO_PRICE = '<span class="vs-red">no price</span>';

  // one cell: its label shows above it on a phone, where a row is a small card
  const td = (cls, label, inner) => `<td class="vc-${cls}" data-l="${label}">${inner}</td>`;
  const xButton = (label) => `<button type="button" class="secondary vs-x" aria-label="${label}">&times;</button>`;
  const amountHtml = (n) => `<span${n < 0 ? ' class="vs-red"' : ''}>${money(n)}</span>`;
  function table(kind, heads, rows) {
    return `<table class="vs-table vs-${kind}"><thead><tr>${heads.map(([cls, text]) => `<th class="vc-${cls}">${text}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
  }
  function section(title, adds) {
    const el = document.createElement('section');
    el.className = 'vs-sec';
    el.innerHTML = `<div class="vs-head"><h3>${title}</h3><span class="subtitle vs-head-sum"></span><div class="vs-adds">${adds.map(([key, text]) => `<button type="button" class="secondary" data-add="${key}">${text}</button>`).join('')}</div></div><div class="vs-body"></div>`;
    return el;
  }
  // A row's x: held down, it goes (docs/MOTION.md, hold to confirm); a short tap says so. A row not saved
  // yet (blank()) goes on the tap.
  function holdToRemove(btn, remove, blank = () => false) {
    let held = false;
    const go = () => { held = true; remove(); };
    holdToConfirm(btn, go);
    btn.addEventListener('click', () => {
      if (!held && blank()) go(); else if (!held) showToast('Hold the x down to remove this row');
      held = false;
    });
  }
  const failed = (err, what) => showToast(`${what}: ${friendlyError(err)}`, { error: true });
  let madeRows = 0; // a new time row's key until the page loads again: never the same twice

  // The server's figure for each line, by its key (price-variations.js), or null while it is not read.
  function priceOf(s) {
    const priced = s.tab.priced[s.row.id];
    if (!priced) return null;
    return { ...priced, markup: num(priced.markup ?? s.tab.defaultMarkup), by: Object.fromEntries(priced.lines.map(l => [l.key, l])) };
  }

  // The saved prices of a schedule of rates variation: its markup on materials, and the rate or cost typed
  // on a line by the line's key. One save for all of them (variation_set_pricing, one database step); the
  // figures on screen are always the server's, read again after it.
  function savedPrices(s) {
    if (s.prices) return s.prices;
    // only what was typed since the last save goes: { markup?, overrides? } (null: the company's own again)
    let patch = {};
    const typedNumber = (v, max) => (String(v).trim() === '' || Number.isNaN(parseFloat(v)) ? null : Math.min(max, Math.max(0, r2(parseFloat(v)))));
    const saver = s.saver(async () => {
      const sending = patch;
      patch = {};
      const { error } = await supabaseClient.rpc('variation_set_pricing', { p_variation_id: s.row.id, p_patch: sending });
      // not saved (no signal): it goes again with anything typed since on top
      if (error && error.code !== 'P0001') { patch = { ...sending, ...patch, overrides: { ...sending.overrides, ...patch.overrides } }; throw error; }
      if (error) showToast(friendlyError(error), { error: true }); // the database said no: the saved figures come back
      await s.priceNow();
      if (error) throw Object.assign(new Error(error.message), { settled: true });
    });
    s.prices = {
      setMarkup(v) { patch.markup = typedNumber(v, 1000); saver.touch(); },
      set(key, v) { patch.overrides = { ...patch.overrides, [key]: typedNumber(v, 9999999) }; saver.touch(); },
      flush: () => saver.flush(),
    };
    return s.prices;
  }
  // A rate or cost box in a row's cell: made once, then only its figure changes (never while it is typed in).
  function priceBox(cell, line, label) {
    let box = cell.querySelector('input');
    if (!box) {
      cell.innerHTML = `<input type="number" data-price min="0" step="0.01" inputmode="decimal" aria-label="${label}" />`;
      box = cell.firstChild;
    }
    box.dataset.price = line.key;
    if (document.activeElement !== box) box.value = line.unitCost ?? '';
    box.placeholder = line.unitCost == null ? 'no price' : '';
    box.classList.toggle('vs-own', !!line.overridden);
    box.title = line.overridden ? `Typed for this variation${line.baseCost == null ? '' : `. Clear the box to go back to ${money(line.baseCost)}`}` : 'Type over it to change it for this variation';
  }

  // ---------- Time (schedule of rates) ----------
  function timeSection(s) {
    const { tab, row, pricing } = s;
    const open = row.status === 'to_bill';
    const el = section('Time', open ? [['time', '+ Add time']] : []);
    const body = el.querySelector('.vs-body');
    const mine = () => tab.hours.filter(h => h.variation_id === row.id);
    const canEdit = (h) => open && (pricing || h.created_by === tab.me.id);
    const personName = (h) => (h.profiles && h.profiles.full_name) || tab.staff.find(p => p.id === h.staff_id)?.full_name || 'Someone';
    const saverOf = new Map(); // a row's saver belongs to this worksheet, not to the row

    async function save(h) {
      const hours = num(h.hours);
      if (!(hours > 0)) throw new Error('Type the hours, more than 0');
      if (!h.work_date) throw new Error('Pick the date of the time');
      const values = { work_date: h.work_date, hours, note: String(h.note || '').trim() || null, ...(pricing ? { staff_id: h.staff_id } : {}) };
      if (h.id) {
        const { data, error } = await supabaseClient.from('job_variation_hours').update(values).eq('id', h.id).select('id');
        if (error) throw error;
        if (!data || !data.length) throw new Error('This time cannot be changed any more');
      } else {
        const { data, error } = await supabaseClient.from('job_variation_hours')
          .insert({ variation_id: row.id, project_id: tab.project.id, staff_id: tab.me.id, created_by: tab.me.id, ...values })
          .select('id, created_by, profiles:staff_id(full_name)').single();
        if (error) throw error;
        Object.assign(h, data); // what was typed meanwhile stays, and is saved next
        s.logSoon(`time ${h.id}`, 'variation_hours_logged', () => `${qtyText(num(h.hours))} hrs logged on variation: ${row.description}`);
      }
      s.workChanged();
    }

    async function remove(h) {
      if (!tab.hours.includes(h)) return;
      const saver = saverOf.get(h);
      saverOf.delete(h);
      if (saver) await saver.drop();
      if (h.id) {
        const { error } = await supabaseClient.from('job_variation_hours').delete().eq('id', h.id);
        if (error) { failed(error, 'Could not remove the hours'); return; }
      }
      tab.hours.splice(tab.hours.indexOf(h), 1);
      draw();
      s.showStatus();
      if (h.id) s.workChanged();
    }

    function whoCell(h) {
      if (!pricing || !tab.staff.length) return esc(personName(h));
      const people = tab.staff.some(p => p.id === h.staff_id) ? tab.staff : [{ id: h.staff_id, full_name: personName(h) }, ...tab.staff];
      return `<select data-f="staff_id" aria-label="Who">${people.map(p => `<option value="${esc(p.id)}" ${p.id === h.staff_id ? 'selected' : ''}>${esc(p.full_name)}</option>`).join('')}</select>`;
    }
    // the rate is the person's, so it is the same on each of their rows
    const moneyCells = pricing ? td('rate', 'Rate', '') + td('amt', 'Amount', '') : '';
    function handRow(h) {
      h.k ||= h.id || `new${++madeRows}`;
      const who = `data-k="${esc(h.k)}" data-who="staff:${esc(h.staff_id)}"`;
      if (!canEdit(h)) return `<tr ${who}>${td('date', 'Date', dayText(h.work_date))}${td('who', 'Who', esc(personName(h)))}${td('hours', 'Hours', qtyText(h.hours))}${moneyCells}${td('note', 'Note', esc(h.note || ''))}${td('x', '', '')}</tr>`;
      return `<tr ${who}>
        ${td('date', 'Date', `<input type="date" data-f="work_date" value="${esc(h.work_date)}" aria-label="Date" />`)}
        ${td('who', 'Who', whoCell(h))}
        ${td('hours', 'Hours', `<input type="number" data-f="hours" step="0.25" min="0" inputmode="decimal" value="${h.hours === '' ? '' : num(h.hours)}" placeholder="2.5" aria-label="Hours" />`)}
        ${moneyCells}
        ${td('note', 'Note', `<input data-f="note" value="${esc(h.note || '')}" maxlength="300" placeholder="Note" aria-label="Note" />`)}
        ${td('x', '', xButton('Remove this time'))}</tr>`;
    }
    const fixedRow = (key, hours, date, name, note) => `<tr data-who="${esc(key)}" data-hours="${hours}">${td('date', 'Date', date)}${td('who', 'Who', esc(name))}${td('hours', 'Hours', qtyText(hours))}${moneyCells}${td('note', 'Note', `<span class="subtitle">${note}</span>`)}${td('x', '', '')}</tr>`;

    function draw() {
      const hand = mine(), clocked = tab.clockedBy(row);
      const rows = [
        ...clocked.map(c => fixedRow(`staff:${c.staff_id || 'unknown'}`, r2(c.hours), 'My Day', c.name, 'Clocked on My Day: change the hours on Timesheets')),
        // an entry from before each day had its own row: the one figure typed when it was logged
        ...(!hand.length && !clocked.length && num(row.hours) ? [fixedRow('legacy', num(row.hours), dayText(row.work_date), (row.profiles && row.profiles.full_name) || 'Someone', 'Noted when this was logged')] : []),
        ...hand.map(handRow),
      ];
      body.innerHTML = rows.length
        ? table('time', [['date', 'Date'], ['who', 'Who'], ['hours', 'Hours'], ...(pricing ? [['rate', 'Rate'], ['amt', 'Amount']] : []), ['note', 'Note'], ['x', '']], rows.join(''))
        : `<p class="subtitle vs-empty">No time yet${open ? `: clock in to Variation ${esc(row.variation_number || '')} on My Day, or + Add time` : ''}.</p>`;
      body.querySelectorAll('tr[data-k]').forEach((tr) => {
        const h = mine().find(x => x.k === tr.dataset.k), x = tr.querySelector('.vs-x');
        if (x) holdToRemove(x, () => remove(h), () => !h.id);
      });
      refresh();
    }
    function refresh() {
      const total = tab.hoursOf(row);
      el.querySelector('.vs-head-sum').textContent = total ? `${qtyText(total)} hrs` : '';
      const price = pricing && priceOf(s);
      if (!price) return;
      body.querySelectorAll('tr[data-who]').forEach((tr) => {
        const line = price.by[tr.dataset.who], none = line && line.unitCost == null;
        const hours = tr.dataset.k ? num(mine().find(h => h.k === tr.dataset.k)?.hours) : num(tr.dataset.hours);
        // the rate is the person's on this variation: change it on one of their rows and each follows
        if (line) priceBox(tr.querySelector('.vc-rate'), line, 'Rate an hour'); else tr.querySelector('.vc-rate').innerHTML = '';
        tr.querySelector('.vc-amt').innerHTML = !line ? '' : none ? NO_PRICE : money(r2(hours * line.unitCost));
      });
    }

    el.addEventListener('input', (e) => {
      const tr = e.target.closest('tr[data-k]'), field = e.target.dataset.f;
      if (e.target.dataset.price) { savedPrices(s).set(e.target.dataset.price, e.target.value); return; }
      if (!tr || !field) return;
      const h = mine().find(x => x.k === tr.dataset.k);
      h[field] = e.target.value;
      if (field === 'staff_id') { h.profiles = null; tr.dataset.who = `staff:${h.staff_id}`; }
      refresh();
      // a new row waits for its hours: there is nothing to keep before that (the bar says so, pending())
      if (h.id || num(h.hours) > 0) {
        if (!saverOf.has(h)) saverOf.set(h, s.saver(() => save(h)));
        saverOf.get(h).touch();
      } else s.showStatus();
    });
    el.addEventListener('change', (e) => {
      if (e.target.dataset.price) { savedPrices(s).flush(); return; }
      const h = mine().find(x => x.k === e.target.closest('tr')?.dataset.k);
      if (h) saverOf.get(h)?.flush();
    });
    el.querySelector('[data-add="time"]')?.addEventListener('click', () => {
      const h = { variation_id: row.id, staff_id: tab.me.id, created_by: tab.me.id, work_date: tab.today(), hours: '', note: '', profiles: { full_name: tab.me.name } };
      tab.hours.push(h);
      draw();
      body.querySelector(`tr[data-k="${h.k}"] [data-f="hours"]`).focus();
    });
    draw();
    // a new row with a note typed and no hours yet: it is not saved, and the worksheet says so
    const pending = () => mine().some(h => !h.id && !saverOf.has(h) && String(h.note || '').trim());
    return { el, refresh, pending };
  }

  // ---------- Materials (schedule of rates) ----------
  function materialSection(s) {
    const { tab, row, pricing } = s;
    const open = row.status === 'to_bill';
    const el = section('Materials', open ? [['stock', '+ From Stock or prebuild'], ...(pricing ? [['other', '+ Other item'], ['credit', '+ Credit'], ['discount', '+ Discount']] : [])] : []);
    const body = el.querySelector('.vs-body');
    const mine = () => tab.materials.filter(m => m.variation_id === row.id);

    async function readAgain() {
      const { data, error } = await supabaseClient.from('job_variation_materials').select('*').eq('variation_id', row.id).order('created_at');
      if (error) throw error;
      tab.materials = [...tab.materials.filter(m => m.variation_id !== row.id), ...(data || [])];
      draw();
      s.workChanged();
    }

    // One server step: the row plus, for a Stock material, the Warehouse count (stops at 0 and logs a
    // correction when the app had fewer). A prebuild is not one Stock item, and a credit takes nothing.
    async function addPicked(picked) {
      const { error } = await supabaseClient.rpc('variation_material_add', {
        p_variation_id: row.id, p_kind: picked.kind,
        p_material_id: picked.kind === 'material' ? picked.id : null,
        p_prebuild_id: picked.kind === 'prebuild' ? picked.id : null,
        p_description: picked.name, p_quantity: picked.quantity,
      });
      if (error) throw error;
      await logActivity('project', tab.project.id, 'variation_materials_added', `${picked.quantity} x ${picked.name} added to variation: ${row.description}`);
    }
    async function addRow(values) {
      const { error } = await supabaseClient.from('job_variation_materials').insert({ variation_id: row.id, project_id: tab.project.id, created_by: tab.me.id, ...values });
      if (error) throw error;
    }
    // each opens its picker or form (js/stock-picker.js) and gives false when nothing was picked
    const ADD = {
      stock: async () => {
        const picked = await openVariationStockPicker(pricing, false, { credit: pricing }); // its Credit tick, pricing roles (item 136)
        if (!picked) return false;
        await addPicked(picked);
      },
      credit: async () => {
        const picked = await openVariationStockPicker(true, true, { title: 'Credit: take an item off the price (nothing moves in Stock)' });
        if (!picked) return false;
        await addPicked({ ...picked, quantity: -Math.abs(picked.quantity) });
      },
      other: async () => {
        const item = await openOneOffItemPrompt(`a variation on ${projectRef(tab.project)}`);
        if (!item) return false;
        await addRow({ kind: 'other', description: item.description, quantity: item.quantity, other_unit_cost: item.unitCost });
      },
      discount: async () => {
        const d = await openDiscountPrompt();
        if (!d) return false;
        await addRow({ kind: 'discount', quantity: 1, description: d.description, other_unit_cost: d.dollars, discount_percent: d.percent });
      },
    };
    el.querySelectorAll('[data-add]').forEach(btn => btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await loadStockPicker();
        if ((await ADD[btn.dataset.add]()) !== false) await readAgain();
      } catch (err) { failed(err, 'Could not add it'); }
      btn.disabled = false;
    }));

    // A quantity or a note typed on a row: kept by the row's id until it is saved (the rows are read again
    // whenever one is added or removed), each with its own saver.
    const typed = { quantity: new Map(), note: new Map() }, saverOf = new Map();
    const SAVE = { quantity: saveQuantity, note: saveNote };
    function saverFor(field, id) {
      const key = `${field}:${id}`;
      if (!saverOf.has(key)) saverOf.set(key, s.saver(() => SAVE[field](id)));
      return saverOf.get(key);
    }
    // One database step: the row's quantity, and for a Stock item the Warehouse count by the difference.
    async function saveQuantity(id) {
      const m = mine().find(x => x.id === id), want = typed.quantity.get(id);
      if (!m || want == null) return;
      if (want !== Number(m.quantity)) {
        const { error } = await supabaseClient.rpc('variation_material_set_quantity', { p_id: id, p_quantity: want });
        if (error && error.code !== 'P0001') throw error;
        if (error) { // the database said no: nothing moved, and the saved quantity is back in the box
          typed.quantity.delete(id);
          draw();
          showToast(friendlyError(error), { error: true });
          throw Object.assign(new Error(error.message), { settled: true });
        }
        m.quantity = want;
        s.logSoon(`quantity ${id}`, 'variation_materials_added', () => `${qtyText(m.quantity)} x ${m.description} now on variation: ${row.description}`);
        s.workChanged();
      }
      if (typed.quantity.get(id) === want) typed.quantity.delete(id);
    }
    async function saveNote(id) {
      const m = mine().find(x => x.id === id), note = typed.note.get(id);
      if (!m || note === undefined) return;
      const { data, error } = await supabaseClient.from('job_variation_materials').update({ note: note.trim() || null }).eq('id', id).select('id');
      if (error) throw error;
      if (!data.length) { typed.note.delete(id); draw(); throw Object.assign(new Error('This note cannot be changed any more'), { settled: true }); }
      m.note = note.trim() || null;
      if (typed.note.get(id) === note) typed.note.delete(id);
    }
    el.addEventListener('input', (e) => {
      const id = e.target.closest('tr[data-id]')?.dataset.id, field = e.target.dataset.f;
      if (e.target.dataset.price) { savedPrices(s).set(e.target.dataset.price, e.target.value); return; }
      if (!id || !field) return;
      if (field === 'quantity') {
        // a credit stays a credit and a charge a charge, whichever sign is typed; an empty box waits
        const m = mine().find(x => x.id === id), n = Math.abs(num(e.target.value));
        if (!(n > 0)) { typed.quantity.delete(id); return; }
        typed.quantity.set(id, Number(m.quantity) < 0 ? -n : n);
      } else typed.note.set(id, e.target.value);
      saverFor(field, id).touch();
    });
    el.addEventListener('change', (e) => {
      const id = e.target.closest('tr[data-id]')?.dataset.id, field = e.target.dataset.f;
      if (e.target.dataset.price) { savedPrices(s).flush(); return; }
      if (!id || !field) return;
      if (field === 'quantity') {
        const m = mine().find(x => x.id === id);
        if (!typed.quantity.has(id) && num(e.target.value) !== Number(m.quantity)) showToast('Type a quantity. To take the item off, hold its x', { error: true });
        e.target.value = typed.quantity.get(id) ?? num(m.quantity);
      }
      saverOf.get(`${field}:${id}`)?.flush();
    });

    async function remove(m) {
      // nothing typed on the row is saved after it has gone
      await Promise.all(['quantity', 'note'].map((field) => { const key = `${field}:${m.id}`, saver = saverOf.get(key); saverOf.delete(key); typed[field].delete(m.id); return saver && saver.drop(); }));
      // Stock goes back on the Warehouse shelf and the row is deleted in one database step, all or nothing.
      const { error } = await supabaseClient.rpc('variation_material_delete', { p_id: m.id });
      if (error) { failed(error, 'Could not remove it, nothing was changed'); return; }
      if (m.stock_deducted && m.material_id) showToast('Removed, and back in Warehouse stock');
      await readAgain().catch(err => failed(err, 'Removed, but the list could not be read again'));
    }

    function itemWords(m) {
      const tag = m.kind === 'discount' ? (m.discount_percent != null ? `${qtyText(m.discount_percent)}% off the total` : 'discount')
        : [Number(m.quantity) < 0 && 'credit, no stock moved', m.kind === 'prebuild' && 'prebuild', m.kind === 'other' && 'not from Stock'].filter(Boolean).join(', ');
      return `${esc(m.description)}${tag ? ` <span class="subtitle">(${tag})</span>` : ''}`;
    }
    function draw() {
      const rows = mine().map((m) => {
        const off = m.kind === 'discount', canChange = open && (pricing || m.created_by === tab.me.id);
        // the database's own rule (variation_material_set_quantity): a credit or an item not from Stock is the office's
        const canQty = canChange && !off && (pricing || (Number(m.quantity) > 0 && m.kind !== 'other'));
        const note = typed.note.get(m.id) ?? m.note ?? '';
        return `<tr data-id="${esc(m.id)}"${off || Number(m.quantity) < 0 ? ' class="vs-red"' : ''}>
          ${td('qty', 'Qty', off ? '' : canQty ? `<input type="number" data-f="quantity" step="any" inputmode="decimal" value="${typed.quantity.get(m.id) ?? num(m.quantity)}" aria-label="Quantity" />` : qtyText(m.quantity))}
          ${td('item', 'Item', itemWords(m))}
          ${pricing ? td('cost', 'Cost each', '') + td('markup', 'Markup', '') + td('sell', 'Sell each', '') + td('amt', 'Amount', '') : ''}
          ${td('note', 'Note', canChange ? `<input data-f="note" value="${esc(note)}" maxlength="300" placeholder="Note" aria-label="Note (office only)" />` : esc(note))}
          ${td('x', '', canChange ? xButton('Remove this item') : '')}</tr>`;
      });
      body.innerHTML = rows.length
        ? table('mats', [['qty', 'Qty'], ['item', 'Item'], ...(pricing ? [['cost', 'Cost each'], ['markup', 'Markup'], ['sell', 'Sell each'], ['amt', 'Amount']] : []), ['note', 'Note'], ['x', '']], rows.join(''))
        : '<p class="subtitle vs-empty">No materials yet.</p>';
      body.querySelectorAll('tr[data-id]').forEach((tr) => {
        const x = tr.querySelector('.vs-x');
        if (x) holdToRemove(x, () => remove(mine().find(m => m.id === tr.dataset.id)));
      });
      refresh();
    }
    function refresh() {
      const price = pricing && priceOf(s);
      if (!price) return;
      const factor = 1 + price.markup / 100;
      const sellOf = (l) => r2(l.quantity * l.unitCost * (l.itemType === 'labour' ? 1 : factor));
      body.querySelectorAll('tr[data-id]').forEach((tr) => {
        const id = tr.dataset.id, m = mine().find(x => x.id === id);
        const put = (cls, html) => { tr.querySelector(`.vc-${cls}`).innerHTML = html; };
        if (m.kind === 'discount') {
          const d = (price.totals.discounts || []).find(x => x.key === `disc:${id}`);
          put('amt', d ? amountHtml(num(d.amount)) : '');
          return;
        }
        const own = price.by[`mat:${id}`], parts = price.lines.filter(l => l.key.startsWith(`pb:${id}:`));
        if (!own && !parts.length) return;
        if (own) priceBox(tr.querySelector('.vc-cost'), own, 'Cost each');
        if (own && own.unitCost == null) { put('markup', ''); put('sell', ''); put('amt', NO_PRICE); return; }
        if (own) put('markup', `${qtyText(price.markup)}%`);
        // a prebuild is its components added up: its labour at its own rate, its materials marked up
        const amount = own ? sellOf(own) : r2(parts.reduce((t, l) => t + sellOf(l), 0));
        put('sell', money(own ? own.unitCost * factor : amount / (num(m.quantity) || 1)));
        put('amt', amountHtml(amount));
      });
    }
    draw();
    return { el, refresh };
  }

  // ---------- Priced lines (a quoted price variation, or the estimate on a schedule of rates one) ----------
  // A line's sell amount, the same sum the server does (_shared/fixed-variation-lines.js). A discount is
  // worked out from the others (discountOf), so it is 0 here.
  const signedQty = (l) => r2(Math.abs(num(l.quantity))) * (l.credit ? -1 : 1);
  function lineAmount(l, markup) {
    if (l.item_type === 'discount') return 0;
    return r2(signedQty(l) * r2(l.unit_cost) * (l.item_type === 'labour' ? 1 : 1 + markup / 100));
  }
  // What a discount takes off: its dollars, or its percent of the other lines.
  function discountOf(l, subtotal) {
    const v = Math.abs(num(l.discount_value));
    return -(l.discount_mode === 'percent' ? (subtotal > 0 ? r2(subtotal * Math.min(100, v) / 100) : 0) : r2(v));
  }
  // A saved line as the boxes hold it. One saved before 4 Nov 2026 has only { description, item_type,
  // amount }, the amount being the sell price: quantity 1 at that price, materials taken back to cost.
  function loadLine(l, markup) {
    if (l.item_type === 'discount') return { description: l.description || '', note: l.note || '', item_type: 'discount', discount_mode: l.discount_percent ? 'percent' : 'dollars', discount_value: l.discount_percent ? num(l.discount_percent) : Math.abs(num(l.amount)) };
    if (l.quantity != null) return { ...l, quantity: Math.abs(num(l.quantity)), credit: num(l.quantity) < 0 };
    const amount = num(l.amount);
    return blankLine(l.item_type === 'labour' ? 'labour' : 'material', { description: l.description || '', quantity: 1, unit_cost: l.item_type === 'labour' ? amount : r2(amount / (1 + markup / 100)) });
  }
  function blankLine(type, values = {}) {
    if (type === 'discount') return { description: '', item_type: 'discount', discount_mode: 'dollars', discount_value: '' };
    return { description: '', item_type: type === 'labour' ? 'labour' : 'material', credit: type === 'credit', quantity: '', unit_cost: '', rate_tier_id: '', prebuild_group_id: null, prebuild_client_description: null, ...values };
  }

  // opts: estimate (its own markup box, in its heading), editable, onEdit() after every change.
  function linesSection(s, { estimate = false, editable, onEdit }) {
    const { tab, row } = s;
    const tierById = (id) => tab.tiers.find(t => t.id === id);
    const saved = row.fixed_lines || [];
    const savedMarkup = saved.find(l => l.item_type !== 'labour' && l.markup_percent != null);
    let markup = savedMarkup ? num(savedMarkup.markup_percent) : num(tab.defaultMarkup);
    const lines = saved.map(l => loadLine(l, markup));
    let sent = [];

    const el = section(estimate ? '' : 'Priced lines (ex GST)', editable ? [['stock', '+ From Stock or prebuild'], ['labour', '+ Labour'], ['material', '+ Material'], ['credit', '+ Credit'], ['discount', '+ Discount']] : []);
    if (estimate) el.querySelector('h3').outerHTML = `<label class="vs-markup">Markup on materials <input type="number" data-markup min="0" step="0.1" inputmode="decimal" value="${markup}" ${editable ? '' : 'disabled'} /> %</label>`;
    const body = el.querySelector('.vs-body'), off = editable ? '' : 'disabled';

    const nameOf = (l) => String(l.description || '').trim() || (l.item_type === 'labour' && tierById(l.rate_tier_id)?.name) || '';
    const finished = (l) => (l.item_type === 'discount' ? Math.abs(num(l.discount_value)) > 0 : !!nameOf(l) && signedQty(l) !== 0 && r2(l.unit_cost) > 0);
    const started = (l) => !!(l.description || num(l.item_type === 'discount' ? l.discount_value : l.quantity) || num(l.unit_cost));
    const subtotal = () => r2(lines.reduce((t, l) => t + lineAmount(l, markup), 0));
    // l.saved: the amount the server answered with, until something on the lines changes
    const amountOf = (l) => l.saved ?? (l.item_type === 'discount' ? discountOf(l, subtotal()) : lineAmount(l, markup));

    // The same figures the stage gets when the client approves (stageFromFixedLines on the server).
    function totals() {
      const add = (type) => r2(lines.filter(l => l.item_type === type).reduce((t, l) => t + amountOf(l), 0));
      const labour = add('labour'), material = add('material'), discount = add('discount'), sub = r2(labour + material);
      const share = sub > 0 ? Math.max(0, Math.min(1, labour / sub)) : 0; // a discount's share of labour
      return { labour, material, discount, total: r2(sub + discount), materialCost: r2((material + discount * (1 - share)) / (1 + markup / 100)), labourSell: r2(labour + discount * share) };
    }
    // What a save sends: finished lines, then discounts as their dollars or percent (the server works out
    // what each takes off). Keeps the order, so the answer can be read back onto the rows.
    function payload() {
      sent = [...lines.filter(l => l.item_type !== 'discount' && finished(l)), ...lines.filter(l => l.item_type === 'discount' && finished(l))];
      // a line's note is the office's: the server keeps it on the saved line, and the client's page and PDF never get it
      const noteOf = (l) => (String(l.note || '').trim() ? { note: String(l.note).trim() } : {});
      return sent.map(l => (l.item_type === 'discount' ? {
        description: String(l.description || '').trim(), item_type: 'discount', ...noteOf(l),
        ...(l.discount_mode === 'percent' ? { discount_percent: Math.min(100, Math.abs(num(l.discount_value))) } : { amount: Math.abs(num(l.discount_value)) }),
      } : {
        description: nameOf(l), item_type: l.item_type, quantity: signedQty(l), unit_cost: r2(l.unit_cost),
        rate_tier_id: l.rate_tier_id || null, prebuild_group_id: l.prebuild_group_id || null, prebuild_client_description: l.prebuild_client_description || null, ...noteOf(l),
      }));
    }
    // the lines as the server priced them: its rate and amount go on the rows they came from
    function savedAs(priced) {
      if (!priced || priced.length !== sent.length) return;
      priced.forEach((p, i) => { sent[i].saved = num(p.amount); if (sent[i].rate_tier_id) sent[i].unit_cost = num(p.unit_cost); });
      refresh();
    }
    const halfTyped = () => lines.filter(l => started(l) && !finished(l)).length;
    // a % discount takes nothing off lines that come to $0 or less, so the server would drop it
    const emptyPercent = () => lines.some(l => l.item_type === 'discount' && l.discount_mode === 'percent' && finished(l)) && !(subtotal() > 0);
    const unfinished = () => halfTyped() + (emptyPercent() ? 1 : 0); // what stops the lines being saved as they stand
    // Why these lines cannot go to the client yet, or '' when they can.
    function problem() {
      const n = halfTyped();
      if (n) return `${n === 1 ? 'A line is' : `${n} lines are`} not finished: each needs a description, a quantity and a price`;
      if (emptyPercent()) return 'A % discount needs lines that add up to more than $0. Use a $ discount instead';
      if (!lines.some(l => l.item_type !== 'discount' && finished(l))) return 'Add at least one priced line first';
      return totals().total === 0 ? 'This comes to $0.00. Change a line so there is something to charge or credit' : '';
    }

    function changed(redraw) {
      lines.forEach(l => { delete l.saved; });
      if (redraw) draw(); else refresh();
      onEdit();
    }
    const TYPES = [['labour', 'Labour'], ['material', 'Materials'], ['credit', 'Credit'], ['discount', 'Discount']];
    const box = (f, value, more = '') => `<input type="number" data-f="${f}" min="0" step="0.01" inputmode="decimal" value="${value === '' || value == null ? '' : num(value)}" ${more} ${off} />`;
    function lineRow(l, i) {
      const labour = l.item_type === 'labour', discount = l.item_type === 'discount', percent = l.discount_mode === 'percent';
      const type = discount ? 'discount' : l.credit ? 'credit' : l.item_type;
      const hint = labour ? 'Optional: the rate tier\'s name' : discount ? 'e.g. Loyalty discount' : l.credit ? 'What is coming off, e.g. Isolator not needed' : 'Description';
      const rate = labour ? `<select data-f="rate_tier_id" aria-label="Rate" ${off}><option value="">Typed rate</option>${tab.tiers.map(t => `<option value="${esc(t.id)}" ${l.rate_tier_id === t.id ? 'selected' : ''}>${esc(t.name)} (${money(t.sell_rate)}/hr)</option>`).join('')}</select>`
        : discount ? `<select data-f="discount_mode" aria-label="Kind of discount" ${off}><option value="dollars">$ off</option><option value="percent" ${percent ? 'selected' : ''}>% off the other lines</option></select>` : '';
      return `<tr data-i="${i}" class="${l.prebuild_group_id ? 'vs-in-group' : ''}${discount || l.credit ? ' vs-red' : ''}${rate ? '' : ' vs-no-rate'}">
        ${td('type', 'Type', `<select data-f="type" aria-label="Type" ${off}>${TYPES.map(([v, t]) => `<option value="${v}" ${type === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}
        ${td('item', 'Description', `<input data-f="description" value="${esc(l.description)}" placeholder="${hint}" maxlength="300" aria-label="Description" ${off} />`)}
        ${td('rate', discount ? 'Kind' : 'Rate', rate)}
        ${td('qty', labour ? 'Hours' : 'Qty', discount ? '' : box('quantity', l.quantity, `aria-label="${labour ? 'Hours' : 'Quantity'}" placeholder="${labour ? 'Hours' : 'Qty'}"`))}
        ${td('cost', labour ? '$ an hour' : discount ? (percent ? '%' : '$') : 'Cost each', discount ? box('discount_value', l.discount_value, `aria-label="Discount" placeholder="${percent ? '%' : '$'}"`) : box('unit_cost', l.unit_cost, `aria-label="${labour ? 'Rate an hour' : 'Cost each'}" placeholder="${labour ? '$/hr' : 'Cost $'}" ${labour && l.rate_tier_id ? 'readonly' : ''}`))}
        ${td('markup', 'Markup', '')}${td('sell', 'Sell each', '')}${td('amt', 'Amount', '')}
        ${td('note', 'Note', `<input data-f="note" value="${esc(l.note || '')}" maxlength="300" placeholder="${editable ? 'Office only' : ''}" aria-label="Note (office only)" ${off} />`)}
        ${td('x', '', editable ? xButton('Remove this line') : '')}</tr>`;
    }
    function draw() {
      const heads = [['type', 'Type'], ['item', 'Description'], ['rate', 'Rate'], ['qty', 'Qty'], ['cost', 'Cost each'], ['markup', 'Markup'], ['sell', 'Sell each'], ['amt', 'Amount'], ['note', 'Note'], ['x', '']];
      const at = body.contains(document.activeElement) ? document.activeElement : null, row = at?.closest('tr')?.dataset.i;
      let group = null;
      const rows = lines.map((l, i) => {
        const head = l.prebuild_group_id && l.prebuild_group_id !== group ? `<tr class="vs-group"><td colspan="${heads.length}">Prebuild: <b>${esc(l.prebuild_client_description || '')}</b> <span class="subtitle">(the client sees it as one line)</span></td></tr>` : '';
        group = l.prebuild_group_id || null;
        return head + lineRow(l, i);
      });
      body.innerHTML = rows.length ? table('lines', heads, rows.join('')) : `<p class="subtitle vs-empty">${editable ? 'No lines yet. Labour is priced at the Schedule of Rates, materials at cost plus the markup.' : 'No priced lines.'}</p>`;
      if (row != null) body.querySelector(`tr[data-i="${row}"] [data-f="${at.dataset.f}"]`)?.focus(); // the same box, drawn again
      // a line with something on it is held to remove (the save follows by itself); a blank one goes on a tap
      body.querySelectorAll('tr[data-i] .vs-x').forEach((x) => {
        const l = lines[x.closest('tr').dataset.i];
        holdToRemove(x, () => { lines.splice(lines.indexOf(l), 1); changed(true); }, () => !started(l));
      });
      refresh();
    }
    function refresh() {
      body.querySelectorAll('tr[data-i]').forEach((tr) => {
        const l = lines[tr.dataset.i], amount = amountOf(l);
        tr.querySelector('.vc-amt').innerHTML = amountHtml(amount);
        if (l.item_type === 'discount') return;
        const labour = l.item_type === 'labour';
        tr.querySelector('.vc-markup').textContent = labour ? '' : `${qtyText(markup)}%`;
        tr.querySelector('.vc-sell').textContent = num(l.unit_cost) ? money(r2(l.unit_cost) * (labour ? 1 : 1 + markup / 100)) : '';
        if (l.rate_tier_id) tr.querySelector('[data-f="unit_cost"]').value = num(l.unit_cost);
      });
      if (estimate) el.querySelector('.vs-head-sum').textContent = lines.length ? `${money(totals().total)} ex GST` : '';
    }

    el.addEventListener('input', (e) => {
      if (e.target.matches('[data-markup]')) { setMarkup(e.target.value); return; }
      const field = e.target.dataset.f, l = lines[e.target.closest('tr')?.dataset.i];
      if (!l || e.target.tagName === 'SELECT') return;
      l[field] = e.target.value;
      changed();
    });
    el.addEventListener('change', (e) => {
      const field = e.target.dataset.f, value = e.target.value, l = lines[e.target.closest('tr')?.dataset.i];
      if (!l) return;
      if (field === 'type') {
        // a credit is a materials line that comes off; a discount keeps only its words
        l.item_type = value === 'credit' ? 'material' : value;
        l.credit = value === 'credit';
        if (value !== 'labour') l.rate_tier_id = '';
        if (value === 'discount') Object.assign(l, { discount_mode: l.discount_mode || 'dollars', discount_value: l.discount_value ?? '', prebuild_group_id: null, prebuild_client_description: null });
        changed(true);
      } else if (field === 'rate_tier_id') {
        l.rate_tier_id = value;
        if (value) l.unit_cost = num(tierById(value).sell_rate);
        changed(true);
      } else if (field === 'discount_mode') {
        l.discount_mode = value;
        changed(true);
      } else if (field === 'quantity' && num(value) < 0) {
        // a minus quantity on materials is a credit: the line turns into one, so what is saved is what shows
        l.quantity = String(Math.abs(num(value)));
        if (l.item_type !== 'labour') l.credit = true;
        setTimeout(() => changed(true)); // after Tab has reached the next box
      }
    });
    el.querySelectorAll('[data-add]').forEach(btn => btn.addEventListener('click', async () => {
      if (btn.dataset.add === 'stock') {
        btn.disabled = true;
        try { await loadStockPicker(); await addFromStock(); } catch (err) { failed(err, 'Could not add it'); }
        btn.disabled = false;
        return;
      }
      lines.push(blankLine(btn.dataset.add));
      draw(); // nothing to save until it has a price
      body.querySelector('tr:last-child [data-f="description"]').focus();
    }));

    // Priced like a quote stage: Stock at its cost price, a prebuild's components one line each, grouped so
    // the client sees the prebuild's one line. Price only, nothing leaves Stock.
    async function addFromStock() {
      const pick = await openVariationStockPicker(true, true);
      if (!pick) return;
      const quantity = num(pick.quantity) || 1;
      if (pick.kind === 'material') {
        const { data: m } = await supabaseClient.from('materials').select('cost_price').eq('id', pick.id).maybeSingle();
        lines.push(blankLine('material', { description: pick.name, quantity, unit_cost: r2(m?.cost_price) }));
      } else {
        const pb = (await getPrebuilds()).find(p => p.id === pick.id);
        // a component with no price is left out: a $0 line is never saved, and would hold the others back
        const parts = ((pb && pb.prebuild_components) || []).filter(c => r2(c.unit_cost) > 0 && num(c.quantity)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        const group = { prebuild_group_id: crypto.randomUUID(), prebuild_client_description: (pb && (pb.client_description || pb.name)) || pick.name };
        parts.forEach(c => lines.push(blankLine(c.item_type === 'labour' ? 'labour' : 'material', { description: `${pick.name} - ${c.description}`, quantity: r2(num(c.quantity) * quantity), unit_cost: r2(c.unit_cost), ...group })));
        if (!parts.length) lines.push(blankLine('material', { description: pick.name, quantity }));
      }
      changed(true);
    }

    function setMarkup(value) { markup = Math.max(0, num(value)); changed(); }
    draw();
    return { el, refresh, totals, payload, savedAs, problem, setMarkup, unfinished, markup: () => markup };
  }

  // ---------- The totals bar ----------
  // What the figures come from: a quoted one's own lines, the server's prices for a schedule of rates one
  // still open, and the stage once it has been priced onto it (billed).
  function figures(s) {
    const { tab, row } = s;
    if (row.variation_type === 'fixed') return s.lines.totals();
    const price = priceOf(s);
    if (price) {
      const t = price.totals, off = t.discounts || [], shares = (k) => off.reduce((n, d) => n + num(d[k]), 0);
      return { labour: r2(t.labour - shares('labour')), material: r2(t.material - shares('material')), discount: r2(shares('amount')), total: num(t.total), materialCost: num(t.materialCost), labourSell: num(t.labour), missing: (t.missing || []).length };
    }
    const stage = tab.stages[row.cost_centre_id];
    if (!stage || !num(stage.quoted_amount)) return null;
    const labour = num(stage.estimated_labour_cost);
    return { labour, material: r2(num(stage.quoted_amount) - labour), discount: 0, total: num(stage.quoted_amount), materialCost: num(stage.estimated_material_cost), labourSell: labour };
  }

  // onMarkup(value): the quoted one's markup box. save: a Save changes button (an approved one).
  function totalsBar(s, { onMarkup, save }) {
    const { tab, row, pricing } = s;
    const el = document.createElement('div');
    el.className = 'var-totals';
    const fixed = row.variation_type === 'fixed';
    // A quoted one's markup is its lines' own (onMarkup). A schedule of rates one's is saved with it while it
    // is still to bill: the box fills in, and opens, once the server's prices are read.
    const markupBox = pricing && (fixed || row.status === 'to_bill');
    el.innerHTML = `<div class="vt-save"><span class="vt-status" role="status"></span>${save ? '<button type="button" class="vt-save-btn" disabled>Save changes</button>' : ''}</div>
      ${markupBox ? `<label class="vs-markup">Markup on materials <input type="number" min="0" max="1000" step="0.1" inputmode="decimal" value="${fixed ? s.lines.markup() : ''}" ${fixed && onMarkup ? '' : 'disabled'} /> %</label>` : ''}
      <div class="vt-figures"></div>`;
    const markupInput = el.querySelector('.vs-markup input');
    if (markupInput && fixed && onMarkup) markupInput.addEventListener('input', (e) => onMarkup(e.target.value));
    if (markupInput && !fixed) {
      markupInput.addEventListener('input', (e) => savedPrices(s).setMarkup(e.target.value));
      markupInput.addEventListener('change', () => savedPrices(s).flush());
    }
    const box = el.querySelector('.vt-figures');
    const figure = (label, value, cls = '') => `<span class="vt-fig ${cls}"><small>${label}</small>${value}</span>`;

    function refresh() {
      if (!pricing) { const h = tab.hoursOf(row); box.innerHTML = h ? figure('Hours', qtyText(h), 'vt-total') : ''; return; }
      const f = figures(s), price = !fixed && priceOf(s);
      if (markupInput && !fixed) {
        markupInput.disabled = !price; // priced onto its stage for an invoice, or not read yet: nothing to change here
        if (price && document.activeElement !== markupInput) markupInput.value = price.markup;
        markupInput.placeholder = String(tab.defaultMarkup); // cleared: the company's own again
      }
      if (!f) {
        box.innerHTML = `<span class="subtitle">${row.status === 'no_charge' ? 'No charge' : row.status === 'billed' ? 'Marked billed by hand, no price kept' : tab.priceError ? `Prices could not be read: ${esc(tab.priceError)}` : tab.pricesRead ? '' : 'Working out the price...'}</span>`;
        return;
      }
      // cost as the job's quoted stages show it (js/project-money.js): labour back to cost at the
      // company's own factor, materials at cost
      const cost = r2(f.labourSell / jobMoney(tab.project, overheadRates).labourFactor + f.materialCost), margin = r2(f.total - cost);
      box.innerHTML = [
        figure('Labour', money(f.labour)), figure('Materials', money(f.material)),
        f.discount ? figure('Discount', amountHtml(f.discount)) : '',
        figure('Cost', money(cost)), figure('Margin', `${amountHtml(margin)}${f.total > 0 ? ` <small>${Math.round(margin / f.total * 100)}%</small>` : ''}`),
        f.missing ? `<span class="vs-red vt-words">${f.missing === 1 ? '1 row has' : `${f.missing} rows have`} no price</span>` : '',
        fixed && f.total < 0 ? '<span class="vs-red vt-words">A credit: it comes off the next invoice</span>' : '',
        figure('Total ex GST', amountHtml(f.total), 'vt-total'), figure('Inc GST', money(r2(f.total * 1.1)), 'vt-gst'),
      ].join('');
    }
    refresh();
    return { el, refresh, status: el.querySelector('.vt-status'), saveBtn: el.querySelector('.vt-save-btn') };
  }

  window.variationWorksheet = { timeSection, materialSection, linesSection, totalsBar };
})();
