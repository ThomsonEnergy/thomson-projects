// Gear arrived (backlog item 127): the apprentice in the shed takes one photo of the delivery note
// (or the invoice that came with the gear) and presses one button.
//
//   openGearArrivedPanel(po, onComplete)   po: only when opened from that PO's page, else null
//
// The server reads the photo and finds the supplier and the PO (netlify/functions/po-delivery.js).
// This screen shows what came, ticked, with how many and where each goes, and what is still to
// come in amber. "Receive" does it all in one database step (po_receive_delivery): received lines
// land on their job or stock count, the rest go back ordered, the photo is filed on the PO, and
// the supplier's invoice named on the note is linked by the server. Paper with no PO makes one.
// Item 129: paper already received shows who received it and no Receive button; more than the PO
// ordered is its own unticked red row; "Don't know" (one row or the lot) leaves it arrived and not
// allocated on the PO for the office to place.
// Loaded on demand: loadPoDelivery() in supabase-client.js. Needs from supabase-client.js:
// supabaseClient, escapeHtml, openModal, compressImage, fileToBase64, friendlyError, poQty, money,
// matchesAllWords; and from js/po-send.js (loaded with this file): openPlacePicker, openSplitEditor.

async function poDeliveryCall(body) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const res = await fetch('/.netlify/functions/po-delivery', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || 'That did not work. Try again.');
  return data;
}

function openGearArrivedPanel(po, onComplete) {
  const overlay = openModal(`
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
      <h2 style="margin:0;">Gear arrived${po ? ` on PO ${escapeHtml(po.po_number || '')}` : ''}</h2>
      <button type="button" class="secondary btn-sm" id="ga-close" aria-label="Close">&times;</button>
    </div>
    <div id="ga-body"></div>
    <input type="file" id="ga-file" accept="image/*,application/pdf" capture="environment" style="display:none;" />`, { maxWidth: 620 });
  const body = overlay.querySelector('#ga-body');
  const fileInput = overlay.querySelector('#ga-file');
  overlay.querySelector('#ga-close').addEventListener('click', () => overlay.remove());

  const showStart = (problem) => {
    body.innerHTML = `
      ${problem ? `<div class="error-box" style="margin-bottom:10px;">${escapeHtml(problem)}</div>` : ''}
      <button type="button" id="ga-photo" style="width:100%; padding:18px; font-size:17px;">Take a photo of the delivery note</button>
      <p class="subtitle" style="margin:10px 0 0; font-size:13px;">The paper that came with the gear: a delivery note, a packing slip or the invoice. The whole page, flat, in good light.</p>`;
    body.querySelector('#ga-photo').addEventListener('click', () => fileInput.click());
  };

  fileInput.addEventListener('change', async () => {
    const picked = fileInput.files[0];
    fileInput.value = '';
    if (!picked) return;
    body.innerHTML = '<p class="subtitle" style="padding:18px 0; text-align:center;">Reading the delivery note...</p>';
    try {
      const file = await compressImage(picked);
      const { note } = await poDeliveryCall({ action: 'read', fileBase64: await fileToBase64(file), mediaType: file.type || 'image/jpeg', po_id: po ? po.id : null });
      if (note.already) showAlready(note.already); else showNote(note);
    } catch (err) { showStart(friendlyError(err)); }
  });

  // The same paper again: nothing to receive.
  function showAlready(already) {
    body.innerHTML = `
      <div class="error-box" style="margin-bottom:10px;">${escapeHtml(already.message)}</div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${already.po_id ? `<a class="btn" href="/purchase-order.html?id=${encodeURIComponent(already.po_id)}" style="flex:1 1 140px; text-align:center;">Open the PO</a>` : ''}
        <button type="button" class="secondary" id="ga-another" style="flex:1 1 140px;">Take a different photo</button>
      </div>`;
    body.querySelector('#ga-another').addEventListener('click', () => fileInput.click());
  }

  // What was read: which PO, what came (ticked), what is still to come.
  function showNote(note) {
    if (!note.lines.length && !note.pos.some(o => o.rows.length)) {
      showStart(note.to_come ? 'Nothing on that paper was supplied this time: every line is back ordered.' : 'No lines could be read off that. Try a clearer photo of the whole page.');
      return;
    }
    const state = {
      poId: note.picked || (note.pos.length ? undefined : null), // undefined: must pick; null: no PO for this
      supplier: note.supplier || null,
      rows: [],
    };
    // the rows for the choice made: a PO's plan, or the paper's own lines for a new PO (to Stock)
    const setRows = () => {
      const offer = note.pos.find(o => o.id === state.poId);
      const stock = { dest: 'warehouse', job_id: null, cost_centre_id: null, vehicle_id: null, label: 'Stock' };
      state.rows = (offer ? offer.rows : note.lines).map(r => ({ ...r, on: !r.over, newPlace: offer ? null : stock }));
    };
    const offerLabel = (o) => `PO ${o.po_number || ''} · ${o.where}`;
    const paper = [note.kind === 'invoice' ? 'Invoice' : 'Delivery note', note.docket_number, note.invoice_number ? (note.kind === 'invoice' ? note.invoice_number : `for invoice ${note.invoice_number}`) : '']
      .filter(Boolean).join(' ');

    const draw = () => {
      const offer = note.pos.find(o => o.id === state.poId);
      const rest = offer ? offer.rest : [];
      const supplierName = state.supplier ? state.supplier.name : (note.supplier_read && note.supplier_read.name) || '';
      body.innerHTML = `
        <p style="margin:0 0 8px; font-size:14px;"><strong>${escapeHtml(supplierName || 'Supplier not recognised')}</strong> · ${escapeHtml(paper)}${note.bill ? ` <span class="subtitle">(${note.invoice_number ? '' : `invoice ${escapeHtml(note.bill.number || '')} `}${money(note.bill.amount)}, ${note.bill.on_po ? 'already on that PO' : 'moves onto the PO'})</span>` : ''}</p>
        ${po ? '' : `
        <div id="ga-pos" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
          ${note.pos.map(o => `<button type="button" class="${state.poId === o.id ? '' : 'secondary'} btn-sm ga-po" data-id="${escapeHtml(o.id)}" title="${escapeHtml(o.description)}">${escapeHtml(offerLabel(o))}</button>`).join('')}
          <button type="button" class="${state.poId === null ? '' : 'secondary'} btn-sm ga-po" data-id="">No PO for this</button>
        </div>`}
        ${state.poId === undefined ? '<p class="subtitle" style="font-size:13px;">Which PO is this for? Pick one above.</p>' : ''}
        ${state.poId === null && !state.supplier ? `
          <label style="margin-top:0;">Supplier</label>
          <input id="ga-sup-search" placeholder="Search for the supplier..." autocomplete="off" />
          <div id="ga-sup-results"></div>` : ''}
        ${state.poId === null ? `<p class="subtitle" style="font-size:13px; margin:0 0 8px;">A PO is made from this paper. Everything goes to Stock unless you change a line. <a href="#" class="link-quiet" id="ga-all-to">Send it all somewhere else</a></p>` : ''}
        ${state.poId !== undefined ? `
        <div id="ga-rows">
          ${state.rows.map((r, i) => `
            <div class="po-line" style="align-items:center;">
              <label class="po-line-tick"><input type="checkbox" class="ga-on" data-i="${i}" ${r.on ? 'checked' : ''} aria-label="Arrived: ${escapeHtml(r.description)}" /></label>
              <div class="po-line-body">
                <div class="po-line-desc">${escapeHtml(r.description)}${r.over ? ` <span class="badge draft" style="color:var(--red);" title="The PO ordered fewer. Often the same paper read twice: tick it only if these really came.">${escapeHtml(poQty(r.qty))} more than the PO ordered</span>` : r.line_id ? '' : offer ? ' <span class="badge draft" title="Not on the PO. It is added, and the bill sets its price.">Not on the PO</span>' : ''}</div>
                <div class="po-line-meta">${r.part_number ? escapeHtml(r.part_number) + ' · ' : ''}<a href="#" class="link-quiet ga-place" data-i="${i}">to ${escapeHtml(r.newPlace ? r.newPlace.label : r.place || (offer ? offer.where : 'Stock'))}</a>${Number(r.qty) > 1 ? ` · <a href="#" class="link-quiet ga-split" data-i="${i}">Split</a>` : ''}</div>
              </div>
              <input type="number" inputmode="decimal" min="0" step="1" class="ga-qty" data-i="${i}" value="${escapeHtml(String(r.qty))}" aria-label="How many arrived" style="width:76px;" />
            </div>`).join('')}
        </div>
        <p class="subtitle" style="font-size:13px; margin:6px 0 0;"><a href="#" class="link-quiet" id="ga-all-unknown">Don't know where it goes</a>: it is received and waits on the PO for the office to send it to a job or Stock.</p>
        ${rest.length || note.to_come ? `<div style="margin-top:10px; padding:8px 12px; border:1px solid var(--amber); border-radius:8px; font-size:13px;">
          <strong style="color:var(--amber);">Still to come</strong>
          ${rest.length ? rest.map(r => `<div>${escapeHtml(r.description)} x${escapeHtml(poQty(r.qty))} <span class="subtitle">for ${escapeHtml(r.place || '')}</span></div>`).join('')
            : `<div>${note.to_come} line${note.to_come === 1 ? '' : 's'} on the paper marked back ordered.</div>`}
        </div>` : ''}
        <div style="margin-top:14px; display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="ga-receive" style="flex:1 1 200px;"></button>
          <button type="button" class="secondary" id="ga-again">Take it again</button>
        </div>` : ''}
        <div id="ga-msg"></div>`;

      const btn = body.querySelector('#ga-receive');
      const count = () => { if (btn) { const n = state.rows.filter(r => r.on && Number(r.qty) > 0).length; btn.textContent = `Receive ${n} line${n === 1 ? '' : 's'}`; btn.disabled = !n; } };
      count();
      body.querySelectorAll('.ga-po').forEach(b => b.addEventListener('click', () => { state.poId = b.dataset.id || null; setRows(); draw(); }));
      body.querySelectorAll('.ga-on').forEach(cb => cb.addEventListener('change', () => { state.rows[Number(cb.dataset.i)].on = cb.checked; count(); }));
      body.querySelectorAll('.ga-qty').forEach(inp => inp.addEventListener('input', () => { state.rows[Number(inp.dataset.i)].qty = inp.value; count(); }));
      body.querySelectorAll('.ga-place').forEach(a => a.addEventListener('click', async (e) => {
        e.preventDefault();
        const place = await openPlacePicker({ title: 'Where does this go?', unknown: true });
        if (place) { state.rows[Number(a.dataset.i)].newPlace = place; draw(); }
      }));
      // item 129: 10 arrived, 6 for one job and 4 for another, in the one Receive. Each piece is its own
      // row on the same PO line; the database receives them in order (po_receive_delivery splits the line).
      body.querySelectorAll('.ga-split').forEach(a => a.addEventListener('click', async (e) => {
        e.preventDefault();
        const i = Number(a.dataset.i);
        const r = state.rows[i];
        const here = r.newPlace ? r.newPlace.label : r.place || (offer ? offer.where : 'Stock');
        const result = await openSplitEditor({ title: r.description, total: Number(r.qty), restLabel: here, saveLabel: 'Done', unknown: true });
        if (!result || !result.parts.length) return;
        const pieces = result.parts.map(p => ({ ...r, qty: p.qty, newPlace: p.place, on: true }));
        if (result.restQty > 0) pieces.push({ ...r, qty: result.restQty, newPlace: result.restPlace || r.newPlace, on: true });
        state.rows.splice(i, 1, ...pieces);
        draw();
      }));
      body.querySelector('#ga-all-to')?.addEventListener('click', async (e) => {
        e.preventDefault();
        const place = await openPlacePicker({ title: 'Where does it all go?', unknown: true });
        if (place) { state.rows.forEach(r => { r.newPlace = place; }); draw(); }
      });
      body.querySelector('#ga-all-unknown')?.addEventListener('click', (e) => {
        e.preventDefault();
        state.rows.forEach(r => { r.newPlace = { dest: 'unallocated', job_id: null, cost_centre_id: null, vehicle_id: null, label: 'Not allocated' }; });
        draw();
      });
      body.querySelector('#ga-again')?.addEventListener('click', () => fileInput.click());
      wireSupplierSearch();
      if (btn) btn.addEventListener('click', () => receive(btn));
    };

    // paper from a supplier the reader did not recognise, and no PO: pick who it is from
    const wireSupplierSearch = () => {
      const input = body.querySelector('#ga-sup-search');
      if (!input) return;
      let all = null;
      input.addEventListener('input', async () => {
        const q = input.value.trim();
        const out = body.querySelector('#ga-sup-results');
        if (q.length < 2) { out.innerHTML = ''; return; }
        if (!all) all = (await supabaseClient.from('suppliers').select('id, name').order('name')).data || [];
        out.innerHTML = all.filter(s => matchesAllWords(s.name, q.toLowerCase())).slice(0, 6)
          .map(s => `<button type="button" class="secondary btn-sm ga-sup" data-id="${escapeHtml(s.id)}" style="margin:6px 6px 0 0;">${escapeHtml(s.name)}</button>`).join('')
          || '<p class="subtitle" style="font-size:13px;">No supplier by that name. The office adds new suppliers.</p>';
        out.querySelectorAll('.ga-sup').forEach(b => b.addEventListener('click', () => { state.supplier = all.find(s => s.id === b.dataset.id); draw(); }));
      });
    };

    const receive = async (btn) => {
      const msg = body.querySelector('#ga-msg');
      if (state.poId === null && !state.supplier) { msg.innerHTML = '<div class="error-box">Pick the supplier first.</div>'; return; }
      const lines = state.rows.filter(r => r.on && Number(r.qty) > 0).map(r => ({
        line_id: r.line_id || null, qty: Number(r.qty),
        dest: r.newPlace ? r.newPlace.dest : null, job_id: r.newPlace ? r.newPlace.job_id : null,
        cost_centre_id: r.newPlace ? r.newPlace.cost_centre_id : null, vehicle_id: r.newPlace ? r.newPlace.vehicle_id : null,
        description: r.description, part_number: r.part_number || null, qty_ordered: r.qty_ordered, qty_backordered: r.qty_backordered,
      }));
      const label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Receiving...';
      try {
        const done = await poDeliveryCall({ action: 'receive', file_path: note.file_path, po_id: state.poId, supplier_id: state.supplier ? state.supplier.id : null, lines });
        showDone(done);
      } catch (err) {
        msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
        btn.disabled = false; btn.textContent = label;
      }
    };

    setRows();
    draw();
  }

  function showDone({ result, bill, po: saved }) {
    const bits = result.received || !result.unallocated ? [`${result.received} line${result.received === 1 ? '' : 's'} received`] : [];
    if (result.unallocated) bits.push(`${result.unallocated} not allocated (the office is told)`);
    if (result.backordered) bits.push(`${result.backordered} back ordered`);
    body.innerHTML = `
      <div class="po-next-done" style="margin-bottom:8px;">&#10003; PO ${escapeHtml(result.po_number || '')}: ${escapeHtml(bits.join(', '))}</div>
      <p class="subtitle" style="font-size:13px; margin:0 0 4px;">The photo is filed on the PO.${bill ? ` Invoice ${escapeHtml(bill.number)}: ${bill.saved ? 'linked to the PO.' : escapeHtml(bill.why || 'not here yet. It links itself when it arrives.')}` : ''}</p>
      ${result.closed ? '<p class="subtitle" style="font-size:13px; margin:0 0 4px;">Everything is in and the bill matches: the PO closed itself and the bill is approved for payment.</p>' : ''}
      <div style="margin-top:14px; display:flex; gap:8px; flex-wrap:wrap;">
        ${po ? '' : `<a class="btn" href="/purchase-order.html?id=${encodeURIComponent((saved && saved.id) || result.po_id)}" style="flex:1 1 140px; text-align:center;">Open the PO</a>`}
        <button type="button" class="secondary" id="ga-another" style="flex:1 1 140px;">Another delivery</button>
        <button type="button" class="${po ? '' : 'secondary'}" id="ga-done" style="flex:1 1 100px;">Done</button>
      </div>`;
    body.querySelector('#ga-another').addEventListener('click', () => showStart());
    body.querySelector('#ga-done').addEventListener('click', () => overlay.remove());
    if (onComplete) Promise.resolve(onComplete()).catch(e => console.error('refresh after delivery failed:', e));
  }

  showStart();
}
