// Tick and send, and splitting a quantity (backlog item 127, owner 6 Dec 2026: "tick the ones you
// want to move and move to another job, also quantities. If one line is 20 and I want 2 on this
// job, 5 on another and the rest in stock make it super simple").
//
// Four things, the first two the same on Create PO, the Gear arrived screen and the PO page:
//   openPlacePicker   pick a job (and stage), Stock or a vehicle (or Don't know, on Gear arrived)
//   openSplitEditor   "2 here, 5 there, the rest fills itself" for one quantity
//   openSendPanel / openSplitSheet   the two above on real PO lines, saved in one database step
//                     (po_lines_send: a received line moves, a line not in yet is planned)
//   openFinanceAsks   the lines of a PO waiting on Finance, in the panel below, places already picked
//                     (the amber note on the line, or the bell link /purchase-order.html?id=...&ask=1)
// An item still billed on an invoice (item 174): po_lines_billed says so before anything moves, and
// openBilledPanel sorts the invoice (update-invoice-lines takes the lines off one not in Xero and not
// paid, create-credit-note credits just those items on any other) and moves them in one press. A login
// that may not do it gets Ask Finance (po_lines_ask_finance, saved on the PO line as finance_ask).
// Loaded on demand: loadPoSend() in supabase-client.js. Needs from supabase-client.js:
// supabaseClient, escapeHtml, openModal, wirePanelJobSearch, stockVehicles, friendlyError, money,
// showToast, loadJsOnce, poQty, poLineWhere, poLinePlaceOf; from email-compose.js (on the PO page):
// emailPostFn; js/motion.js for the button to progress, loaded when the panel opens. Used by js/po-delivery.js too (openPlacePicker, openSplitEditor).

// A place a line can go: { dest: 'job' | 'warehouse' | 'vehicle', job_id, cost_centre_id, vehicle_id, label }.
// Resolves with the place, or null when cancelled.
// unknown: offer "Don't know" (Gear arrived, item 129): { dest: 'unallocated', label: 'Not allocated' }.
async function openPlacePicker({ title = 'Send to...', unknown = false } = {}) {
  const vehicles = await stockVehicles();
  return new Promise(resolve => {
    const overlay = openModal(`
      <h2 style="margin-bottom:10px;">${escapeHtml(title)}</h2>
      <div class="te-sheet">
        ${unknown ? '<button type="button" class="te-sheet-item" data-dest="unallocated">Don\'t know<span class="te-sheet-hint">It waits on the PO for the office to send it somewhere</span></button>' : ''}
        <button type="button" class="te-sheet-item" data-dest="warehouse">Stock<span class="te-sheet-hint">The Warehouse</span></button>
        ${vehicles.map(v => `<button type="button" class="te-sheet-item" data-dest="vehicle" data-id="${escapeHtml(v.id)}">${escapeHtml(v.vehicle_name || v.rego)}<span class="te-sheet-hint">Vehicle stock</span></button>`).join('')}
      </div>
      <label style="margin-top:12px;">A job</label>
      <input id="pp-job-search" placeholder="Search for the job..." autocomplete="off" />
      <div id="pp-job-results"></div>
      <div id="pp-job-picked" style="display:none; margin-top:8px;">
        <label style="margin-top:0;">Stage</label>
        <select id="pp-stage"></select>
        <button type="button" id="pp-job-go" style="margin-top:10px; width:100%;">Send to this job</button>
      </div>
      <button type="button" class="secondary" id="pp-cancel" style="margin-top:12px; width:100%;">Cancel</button>`, { maxWidth: 400, zIndex: 120 });
    const done = (place) => { overlay.remove(); resolve(place); };
    overlay.querySelector('#pp-cancel').addEventListener('click', () => done(null));
    overlay.querySelectorAll('.te-sheet-item').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.dest === 'unallocated') return done({ dest: 'unallocated', job_id: null, cost_centre_id: null, vehicle_id: null, label: 'Not allocated' });
      if (b.dataset.dest === 'warehouse') return done({ dest: 'warehouse', job_id: null, cost_centre_id: null, vehicle_id: null, label: 'Stock' });
      const v = vehicles.find(x => x.id === b.dataset.id);
      done({ dest: 'vehicle', job_id: null, cost_centre_id: null, vehicle_id: v.id, label: v.vehicle_name || v.rego });
    }));
    let job = null;
    wirePanelJobSearch(overlay, { input: '#pp-job-search', results: '#pp-job-results' }, async (j) => {
      job = j;
      const picked = overlay.querySelector('#pp-job-picked');
      if (!j) { picked.style.display = 'none'; return; }
      const { data: centres } = await supabaseClient.from('cost_centres').select('id, name').eq('project_id', j.id).order('sort_order');
      if (job !== j) return; // another job was picked while the stages loaded
      const stage = overlay.querySelector('#pp-stage');
      stage.innerHTML = `<option value="">Whole job</option>${(centres || []).map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('')}`;
      stage.parentElement.querySelector('label').style.display = stage.style.display = (centres || []).length ? '' : 'none';
      picked.style.display = 'block';
    });
    overlay.querySelector('#pp-job-go').addEventListener('click', () => {
      if (!job) return;
      const stage = overlay.querySelector('#pp-stage');
      const stageName = stage.value ? stage.options[stage.selectedIndex].textContent : '';
      done({ dest: 'job', job_id: job.id, cost_centre_id: stage.value || null, vehicle_id: null, label: job.label + (stageName ? ` (${stageName})` : '') });
    });
  });
}

// One quantity shared between places. The last row is always "the rest", worked out by itself, so
// the numbers cannot fail to add up.
//   total: the quantity. restLabel: where the rest is now ("J7040", "Stock", "this PO").
//   parts: [{ qty, place }] already set (Create PO rows keep theirs). restPlace: a changed place for the rest.
//   fillFirst: the first place picked takes the whole quantity until a smaller number is typed (Create PO:
//   "this line is for J7040" is the common case there).
// unknown: the place picker offers Don't know.
// Resolves { parts: [{ qty, place }], restQty, restPlace } (restPlace null: the rest stays where it is), or null.
function openSplitEditor({ title, total, restLabel, parts = [], restPlace = null, saveLabel = 'Save', fillFirst = false, unknown = false }) {
  return new Promise(resolve => {
    const state = { parts: parts.map(p => ({ ...p })), restPlace };
    const overlay = openModal(`
      <h2 style="margin-bottom:4px;">${escapeHtml(title)}</h2>
      <p class="subtitle" style="margin-bottom:10px;">${escapeHtml(poQty(total))} in total. Type how many go somewhere else: the rest is worked out.</p>
      <div id="se-parts"></div>
      <button type="button" class="secondary btn-sm" id="se-add">+ Another place</button>
      <div id="se-rest" style="margin-top:12px; padding:10px 12px; border:1px solid var(--border); border-radius:8px; display:flex; justify-content:space-between; align-items:center; gap:8px;"></div>
      <div style="margin-top:14px;">
        <button type="button" id="se-save">${escapeHtml(saveLabel)}</button>
        <button type="button" class="secondary" id="se-cancel">Cancel</button>
      </div>
      <div id="se-msg"></div>`, { maxWidth: 440, zIndex: 110 });
    const partsEl = overlay.querySelector('#se-parts');
    const restEl = overlay.querySelector('#se-rest');
    const used = () => state.parts.reduce((s, p) => s + (Number(p.qty) || 0), 0);
    const drawRest = () => {
      const rest = Math.round((Number(total) - used()) * 100) / 100;
      restEl.innerHTML = `<span><strong>The rest: ${escapeHtml(poQty(rest))}</strong> ${state.restPlace ? 'to' : 'stays for'} ${escapeHtml(state.restPlace ? state.restPlace.label : restLabel)}</span>
        <a href="#" class="link-quiet" id="se-rest-change" style="font-size:13px; white-space:nowrap;">Change</a>`;
      restEl.style.borderColor = rest < 0 ? 'var(--red)' : 'var(--border)';
      restEl.querySelector('#se-rest-change').addEventListener('click', async (e) => {
        e.preventDefault();
        const place = await openPlacePicker({ title: 'Where does the rest go?', unknown });
        if (place) { state.restPlace = place; drawRest(); }
      });
    };
    const draw = () => {
      partsEl.innerHTML = state.parts.map((p, i) => `
        <div style="display:grid; grid-template-columns:84px 1fr auto; gap:6px; margin-bottom:6px; align-items:center;">
          <input type="number" inputmode="decimal" min="0" step="1" class="se-qty" data-i="${i}" value="${p.qty === '' ? '' : escapeHtml(String(p.qty))}" placeholder="Qty" aria-label="How many" />
          <button type="button" class="secondary se-place" data-i="${i}" style="text-align:left;">${p.place ? escapeHtml(p.place.label) : 'Pick where...'}</button>
          <button type="button" class="secondary se-del" data-i="${i}" aria-label="Remove" style="padding:6px 10px;">&times;</button>
        </div>`).join('');
      partsEl.querySelectorAll('.se-qty').forEach(inp => inp.addEventListener('input', () => { state.parts[Number(inp.dataset.i)].qty = inp.value; drawRest(); }));
      partsEl.querySelectorAll('.se-place').forEach(b => b.addEventListener('click', async () => {
        const place = await openPlacePicker({ title: 'Where do these go?', unknown });
        if (place) { state.parts[Number(b.dataset.i)].place = place; draw(); }
      }));
      partsEl.querySelectorAll('.se-del').forEach(b => b.addEventListener('click', () => { state.parts.splice(Number(b.dataset.i), 1); draw(); }));
      drawRest();
    };
    const add = async () => {
      // the place first, then the number: two taps and one number for each split
      const place = await openPlacePicker({ title: 'Where do some of these go?', unknown });
      if (!place) return;
      state.parts.push({ qty: fillFirst && !state.parts.length ? Number(total) : '', place });
      draw();
      const inputs = partsEl.querySelectorAll('.se-qty');
      inputs[inputs.length - 1].focus();
    };
    overlay.querySelector('#se-add').addEventListener('click', add);
    overlay.querySelector('#se-cancel').addEventListener('click', () => { overlay.remove(); resolve(null); });
    overlay.querySelector('#se-save').addEventListener('click', () => {
      const msg = overlay.querySelector('#se-msg');
      const clean = state.parts.filter(p => Number(p.qty) > 0);
      if (clean.some(p => !p.place)) { msg.innerHTML = '<div class="error-box">Pick where each lot goes.</div>'; return; }
      const rest = Math.round((Number(total) - clean.reduce((s, p) => s + Number(p.qty), 0)) * 100) / 100;
      if (rest < 0) { msg.innerHTML = `<div class="error-box">That is more than the ${escapeHtml(poQty(total))} on the line.</div>`; return; }
      overlay.remove();
      resolve({ parts: clean.map(p => ({ qty: Number(p.qty), place: p.place })), restQty: rest, restPlace: state.restPlace });
    });
    draw();
    if (!state.parts.length) add();
  });
}

// label rides along for the words in the panel and on the credit note; the database reads the rest.
const poMove = (lineId, qty, place) => ({ line_id: lineId, qty, dest: place.dest, job_id: place.job_id, cost_centre_id: place.cost_centre_id, vehicle_id: place.vehicle_id, label: place.label });

// Sends the moves. Nothing billed: straight away, as ever. Billed: the panel takes over and does it on
// its button. said: the toast once they have moved.
async function poSendMoves(moves, po, said, onComplete) {
  const { data: billed, error } = await supabaseClient.rpc('po_lines_billed', { p_moves: moves });
  if (error) { alert(friendlyError(error)); return; }
  if (billed && billed.length) { await openBilledPanel({ moves, billed, po, said, onComplete }); return; }
  const { error: sendError } = await supabaseClient.rpc('po_lines_send', { p_moves: moves });
  if (sendError) { alert(friendlyError(sendError)); return; }
  showToast(said);
  if (onComplete) await onComplete();
}

// The lines waiting on Finance, as the moves that were asked for. Opened from a waiting line or the bell.
async function openFinanceAsks(po, onComplete) {
  const lines = (po.purchase_order_line_items || []).filter(li => li.finance_ask);
  if (!lines.length) return;
  const moves = lines.map(li => poMove(li.id, Math.min(Number(li.finance_ask.qty) || Number(li.quantity), Number(li.quantity)), li.finance_ask));
  const { data: billed, error } = await supabaseClient.rpc('po_lines_billed', { p_moves: moves });
  if (error) { alert(friendlyError(error)); return; }
  const places = poPlacesOf(moves);
  await openBilledPanel({ moves, billed: billed || [], po, said: `${moves.length === 1 ? lines[0].description : `${moves.length} lines`} sent to ${places}`, onComplete });
}

const poPlacesOf = (moves) => [...new Set(moves.map(m => m.label))].join(' and ');

// One entry per invoice line: a line split between two places comes back once per place.
function poBilledItems(entry) {
  const items = [];
  entry.items.forEach(it => {
    const same = items.find(x => x.invoice_line_id === it.invoice_line_id);
    if (!same) { items.push({ ...it, qty: Number(it.qty) }); return; }
    same.qty += Number(it.qty);
    if (it.amount != null) same.amount = Number(same.amount) + Number(it.amount);
  });
  return items;
}
const poItemName = (it) => `${it.description}${it.qty === 1 ? '' : ` x${poQty(it.qty)}`}`;

// What the one button says: how the invoice lets go, then the move.
function poBilledButton(billed, places) {
  if (!billed.length) return `Move to ${places}`;
  if (billed.length > 1) return `Sort ${billed.length} invoices and move`;
  const [b] = billed;
  if (b.mode === 'credit') return `Credit ${money(b.amount)} + GST on ${b.invoice_number} and move`;
  return `Take ${poBilledItems(b).length === 1 ? 'it' : 'them'} off ${b.invoice_number} and move`;
}

// The panel for a move that an invoice is holding (item 174). billed: what po_lines_billed answered; none
// means nothing is held any more (a waiting line credited since), so the button just moves them. After a
// failure it asks po_lines_billed again, so what it shows and what the button does is always what is true,
// even when an answer was lost on the way: pressing again never credits the same item twice.
async function openBilledPanel({ moves, billed, po, said, onComplete }) {
  await loadJsOnce('/js/motion.js?v=5', () => typeof btnProgress === 'function').catch(() => {});
  const progressOn = (btn) => {
    if (typeof btnProgress === 'function') return btnProgress(btn);
    const label = btn.textContent;
    btn.disabled = true;
    return { step(text) { btn.textContent = text; }, async done(text) { btn.textContent = text; }, fail() { btn.textContent = label; btn.disabled = false; } };
  };
  const places = poPlacesOf(moves);
  const credited = []; // the invoices a credit note was made on from this panel
  const overlay = openModal('', { maxWidth: 480, zIndex: 120 });
  const card = overlay.querySelector('.card');

  const linesHtml = () => billed.map(b => {
    const items = poBilledItems(b);
    const all = items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
    const how = !b.can_do ? (b.mode === 'credit' ? `Only Finance or Admin can credit ${b.invoice_number}.` : `Only Admin, Finance or Sales can take ${items.length === 1 ? 'it' : 'them'} off ${b.invoice_number}.`)
      : b.mode === 'credit' ? `A credit note for ${items.length === 1 ? 'just this item' : 'just these items'}, ${money(b.amount)} + GST. Labour stays billed.`
      : `${b.invoice_number} is not in Xero and not paid, so its total just drops. No credit note.`;
    const notes = [how];
    if (b.can_do && b.mode === 'credit' && b.amount != null && Number(b.amount) < all - 0.005) notes.push(`Earlier credit notes leave only that much of these still billed.`);
    if (b.can_do && b.mode === 'credit' && b.paid) notes.push(`${b.invoice_number} is paid: the credit stays as account credit for the client. Refunds are done on the invoice.`);
    return `<div style="padding:10px 0; border-bottom:1px solid var(--border);">
      <div>Billed on <strong>${escapeHtml(b.invoice_number)}</strong>${b.job_ref ? ` (${escapeHtml(b.job_ref)})` : ''}: ${items.map(it => `${escapeHtml(poItemName(it))}${it.amount == null ? '' : ` <strong>${money(it.amount)}</strong>`}`).join(', ')}</div>
      ${notes.map(n => `<p class="subtitle" style="margin:4px 0 0; font-size:13px;">${escapeHtml(n)}</p>`).join('')}
    </div>`;
  }).join('');

  function draw(problem = '') {
    const cannot = billed.some(b => !b.can_do);
    const billedIds = new Set(billed.flatMap(b => b.items.map(it => it.line_id)));
    const waiting = (po.purchase_order_line_items || []).filter(li => li.finance_ask && billedIds.has(li.id));
    const asked = cannot && waiting.length === billedIds.size;
    const others = cannot ? new Set(moves.filter(m => !billedIds.has(m.line_id)).map(m => m.line_id)).size : 0;
    const shared = cannot && !asked ? moves.filter((m, i) => billedIds.has(m.line_id) && moves.findIndex(x => x.line_id === m.line_id) !== i).length : 0;
    card.innerHTML = `
      <h2 style="margin-bottom:4px;">Move to ${escapeHtml(places)}</h2>
      ${billed.length ? linesHtml() : problem ? '' : '<p class="subtitle" style="margin:6px 0 0;">Nothing here is still billed to a client, so it can move now.</p>'}
      ${asked ? `<p style="margin:10px 0 0; color:var(--amber);">Waiting on Finance: ${escapeHtml([...new Set(waiting.map(li => li.finance_ask.asked_by_name || 'someone'))].join(' and '))} asked</p>` : ''}
      ${others ? `<p class="subtitle" style="margin:10px 0 0; font-size:13px;">${others === 1 ? 'The other line can be sent on its own.' : `The other ${others} lines can be sent on their own.`}</p>` : ''}
      ${shared ? '<p class="subtitle" style="margin:10px 0 0; font-size:13px;">Finance is asked for one place at a time: the first place picked for each line. Send the rest once that has moved.</p>' : ''}
      <div id="pb-msg">${problem ? `<div class="error-box">${escapeHtml(problem)}</div>` : ''}</div>
      <div style="margin-top:14px; display:flex; gap:8px; flex-wrap:wrap;">
        ${asked ? '' : `<button type="button" id="pb-go">${escapeHtml(cannot ? 'Ask Finance' : poBilledButton(billed, places))}</button>`}
        <button type="button" class="secondary" id="pb-cancel">${asked ? 'Close' : 'Cancel'}</button>
      </div>`;
    card.querySelector('#pb-cancel').addEventListener('click', () => { overlay.remove(); if (credited.length && onComplete) onComplete(); });
    const go = card.querySelector('#pb-go');
    if (go) go.addEventListener('click', () => (cannot ? ask(go) : sortAndMove(go)));
  }

  async function ask(btn) {
    const cancel = card.querySelector('#pb-cancel');
    const bar = progressOn(btn);
    cancel.disabled = true;
    bar.step('Asking...', 0.5);
    const { error } = await supabaseClient.rpc('po_lines_ask_finance', { p_moves: moves });
    if (error) { bar.fail(); cancel.disabled = false; card.querySelector('#pb-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; return; }
    await bar.done('Asked');
    overlay.remove();
    showToast('Finance has been asked');
    if (onComplete) await onComplete();
  }

  // One invoice lets its lines go, its own way.
  async function letGo(b) {
    const items = poBilledItems(b);
    const lineIds = new Set(b.items.map(it => it.line_id));
    const to = poPlacesOf(moves.filter(m => lineIds.has(m.line_id)));
    if (b.mode === 'credit') {
      await emailPostFn('create-credit-note', {
        invoiceId: b.invoice_id, reason: `Moved to ${to}: ${items.map(poItemName).join(', ')}`, refund: false,
        lines: items.map(it => ({ invoiceLineId: it.invoice_line_id, quantity: it.qty })),
      }, 'Could not create the credit note');
      credited.push(b);
    } else {
      await emailPostFn('update-invoice-lines', { invoiceId: b.invoice_id, removeLineIds: items.map(it => it.invoice_line_id), note: `moved to ${to}` }, `Could not take the lines off ${b.invoice_number}`);
    }
  }

  async function sortAndMove(btn) {
    const bar = progressOn(btn);
    card.querySelector('#pb-cancel').disabled = true;
    card.querySelector('#pb-msg').innerHTML = '';
    const before = billed, steps = before.length + 1;
    try {
      for (const [i, b] of before.entries()) {
        bar.step(b.mode === 'credit' ? 'Crediting...' : 'Taking off...', (i + 0.4) / steps);
        await letGo(b);
      }
      bar.step('Moving...', (steps - 0.6) / steps);
      const { error } = await supabaseClient.rpc('po_lines_send', { p_moves: moves });
      if (error) throw error;
    } catch (err) {
      await sayWhatHappened(before, friendlyError(err)); // redraws the panel, button and all, once it knows what is true
      return;
    }
    await bar.done('Done');
    showToast(said);
    if (credited.length) drawCredited(); else overlay.remove();
    if (onComplete) await onComplete();
  }

  // Something failed part way: read again what is still billed, and say what was done and what was not.
  async function sayWhatHappened(before, why) {
    const { data, error } = await supabaseClient.rpc('po_lines_billed', { p_moves: moves });
    if (error) {
      draw(`${why} It is not certain how far it got.`);
      const go = card.querySelector('#pb-go');
      const again = go.cloneNode(false); // without the credit and move click: this press only looks again
      again.textContent = 'Check again';
      go.replaceWith(again);
      again.addEventListener('click', () => { again.disabled = true; sayWhatHappened(before, why); });
      return;
    }
    billed = data || [];
    const gone = before.filter(b => !billed.some(x => x.invoice_id === b.invoice_id));
    gone.filter(b => b.mode === 'credit' && !credited.includes(b)).forEach(b => credited.push(b)); // it landed, only its answer was lost
    const full = why.replace(/[.\s]*$/, '.');
    const did = gone.map(b => (b.mode === 'credit' ? `${b.invoice_number} has been credited.` : `The lines are off ${b.invoice_number}.`)).join(' ');
    draw(!billed.length ? `${did ? did + ' ' : ''}The move did not go through: ${full} Press again to just move ${moves.length === 1 ? 'it' : 'them'}.`
      : did ? `${did} The rest was not done: ${full} Nothing has moved yet. Press again to finish.`
      : `${full} Nothing was changed.`);
  }

  // Credit notes wait on the invoice with their Push to Xero button, so the panel ends by pointing there.
  function drawCredited() {
    card.innerHTML = `
      <h2 style="margin-bottom:8px;">Moved to ${escapeHtml(places)}</h2>
      ${credited.map(b => `<p style="margin:6px 0;">Credit note made: <a href="/invoices.html?id=${encodeURIComponent(b.invoice_id)}">${b.in_xero ? `push it to Xero from ${escapeHtml(b.invoice_number)}` : `it waits on ${escapeHtml(b.invoice_number)}`}</a>${b.in_xero ? '' : '. That invoice is not in Xero yet: push the invoice first, then the credit note.'}</p>`).join('')}
      <button type="button" id="pb-done" style="margin-top:12px;">Done</button>`;
    card.querySelector('#pb-done').addEventListener('click', () => overlay.remove());
  }

  draw();
}

// How many of one line go: the whole lot filled in, the rest stays where it is (item 129, after
// PO2075: "Send 1" read as 1 item and moved both). Resolves a number, or null when cancelled.
function askHowMany(li, place, where) {
  const total = Number(li.quantity);
  return new Promise(resolve => {
    const overlay = openModal(`
      <h2 style="margin-bottom:4px;">How many to ${escapeHtml(place.label)}?</h2>
      <p class="subtitle" style="margin-bottom:10px;">${escapeHtml(li.description)}: ${escapeHtml(poQty(total))} on this line.</p>
      <input type="number" id="hm-qty" inputmode="decimal" min="1" max="${escapeHtml(String(total))}" step="1" value="${escapeHtml(String(total))}" style="font-size:20px; text-align:center;" />
      <p class="subtitle" id="hm-rest" style="margin:8px 0 0; font-size:13px;"></p>
      <div style="margin-top:14px;"><button type="button" id="hm-go">Send</button> <button type="button" class="secondary" id="hm-cancel">Cancel</button></div>
      <div id="hm-msg"></div>`, { maxWidth: 380, zIndex: 120 });
    const input = overlay.querySelector('#hm-qty');
    const rest = () => {
      const n = Number(input.value) || 0;
      const left = Math.round((total - n) * 100) / 100;
      overlay.querySelector('#hm-rest').textContent = left > 0 ? `The other ${poQty(left)} stay${left === 1 ? 's' : ''} ${where}.` : 'All of them go.';
    };
    input.addEventListener('input', rest);
    rest();
    input.select();
    overlay.querySelector('#hm-cancel').addEventListener('click', () => { overlay.remove(); resolve(null); });
    overlay.querySelector('#hm-go').addEventListener('click', () => {
      const n = Number(input.value);
      if (!(n > 0) || n > total) { overlay.querySelector('#hm-msg').innerHTML = `<div class="error-box">Between 1 and ${escapeHtml(poQty(total))}.</div>`; return; }
      overlay.remove(); resolve(n);
    });
  });
}

// Ticked lines to one place. One line with more than 1 on it: asks how many first.
async function openSendPanel(lines, po, onComplete) {
  if (!lines.length) return;
  const place = await openPlacePicker({ title: `Send ${lines.length} line${lines.length === 1 ? '' : 's'} to...` });
  if (!place) return;
  if (lines.length === 1 && Number(lines[0].quantity) > 1) {
    const li = lines[0];
    const here = poLinePlaceOf(li, po);
    const n = await askHowMany(li, place, li.received ? here.on : `for ${here.label}`);
    if (n == null) return;
    await poSendMoves([poMove(li.id, n, place)], po, `${poQty(n)} ${li.description} sent to ${place.label}`, onComplete);
    return;
  }
  await poSendMoves(lines.map(li => poMove(li.id, Number(li.quantity), place)), po, `${lines.length} line${lines.length === 1 ? '' : 's'} sent to ${place.label}`, onComplete);
}

// The number on a line: share it between places.
async function openSplitSheet(li, po, onComplete) {
  const result = await openSplitEditor({ title: li.description, total: Number(li.quantity), restLabel: poLineWhere(li, po), saveLabel: 'Send' });
  if (!result) return;
  const moves = result.parts.map(p => poMove(li.id, p.qty, p.place));
  if (result.restPlace && result.restQty > 0) moves.push(poMove(li.id, result.restQty, result.restPlace));
  if (!moves.length) return;
  await poSendMoves(moves, po, `${li.description}: ${result.parts.map(p => `${poQty(p.qty)} to ${p.place.label}`).concat(result.restPlace && result.restQty > 0 ? [`${poQty(result.restQty)} to ${result.restPlace.label}`] : []).join(', ')}`, onComplete);
}
