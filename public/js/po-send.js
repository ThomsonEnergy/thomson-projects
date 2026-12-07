// Tick and send, and splitting a quantity (backlog item 127, owner 6 Dec 2026: "tick the ones you
// want to move and move to another job, also quantities. If one line is 20 and I want 2 on this
// job, 5 on another and the rest in stock make it super simple").
//
// Three things, the same on Create PO, the Gear arrived screen and the PO page:
//   openPlacePicker   pick a job (and stage), Stock or a vehicle (or Don't know, on Gear arrived)
//   openSplitEditor   "2 here, 5 there, the rest fills itself" for one quantity
//   openSendPanel / openSplitSheet   the two above on real PO lines, saved in one database step
//                     (po_lines_send: a received line moves, a line not in yet is planned)
// Loaded on demand: loadPoSend() in supabase-client.js. Needs from supabase-client.js:
// supabaseClient, escapeHtml, openModal, wirePanelJobSearch, stockVehicles, friendlyError,
// showToast, poQty, poLineWhere, poLinePlaceOf. Used by js/po-delivery.js too (openPlacePicker, openSplitEditor).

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

const poMove = (lineId, qty, place) => ({ line_id: lineId, qty, dest: place.dest, job_id: place.job_id, cost_centre_id: place.cost_centre_id, vehicle_id: place.vehicle_id });

async function poSendMoves(moves) {
  const { error } = await supabaseClient.rpc('po_lines_send', { p_moves: moves });
  if (error) { alert(friendlyError(error)); return false; }
  return true;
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
    if (!(await poSendMoves([poMove(li.id, n, place)]))) return;
    showToast(`${poQty(n)} ${li.description} sent to ${place.label}`);
    if (onComplete) await onComplete();
    return;
  }
  if (!(await poSendMoves(lines.map(li => poMove(li.id, Number(li.quantity), place))))) return;
  showToast(`${lines.length} lines sent to ${place.label}`);
  if (onComplete) await onComplete();
}

// The number on a line: share it between places.
async function openSplitSheet(li, po, onComplete) {
  const result = await openSplitEditor({ title: li.description, total: Number(li.quantity), restLabel: poLineWhere(li, po), saveLabel: 'Send' });
  if (!result) return;
  const moves = result.parts.map(p => poMove(li.id, p.qty, p.place));
  if (result.restPlace && result.restQty > 0) moves.push(poMove(li.id, result.restQty, result.restPlace));
  if (!moves.length) return;
  if (!(await poSendMoves(moves))) return;
  showToast(`${li.description}: ${result.parts.map(p => `${poQty(p.qty)} to ${p.place.label}`).concat(result.restPlace && result.restQty > 0 ? [`${poQty(result.restQty)} to ${result.restPlace.label}`] : []).join(', ')}`);
  if (onComplete) await onComplete();
}
