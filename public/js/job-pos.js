// The Purchase Orders tab on a job (backlog item 191): the heading with the count, the total and the
// two buttons, one line for supplier bills with no PO, then one row per PO with the ones that need
// someone first and the closed ones folded at the end. Loaded by project.html, which draws the tab
// with jobPosPanelHtml() and calls loadPurchaseOrders() when the job opens and after a PO is made.
// Reads purchase_orders and supplier_bill_inbox (pricing roles). Writes nothing itself: the buttons
// open openCreatePoPanel and openSuggestPoPanel in project.html. Needs supabase-client.js
// (renderPoRow, poJobShare, poBillNeedsDecision, poTotalAmount), po-bills-match.js, motion.css and motion.js (magnet).

function jobPosPanelHtml(pricingVisible, sm8CostsHtml) {
  return `
    <div class="card job-pos">
      <div class="job-pos-head">
        <div>
          <h2>Purchase orders &amp; supplier invoices</h2>
          <p class="subtitle" id="po-summary">Loading orders...</p>
        </div>
        <div class="job-pos-btns">
          ${pricingVisible ? '<button type="button" id="suggest-po-btn" class="secondary" title="Suggests purchase orders from the materials on the quote">Suggest from quote</button>' : ''}
          <button type="button" id="create-po-btn">+ Create purchase order</button>
        </div>
      </div>
      ${sm8CostsHtml}
      <div id="po-list">${'<div class="te-shimmer"></div>'.repeat(4)}</div>
    </div>`;
}

// Where a PO sits on the tab: a bill to decide (even on a closed PO), all received, part received,
// ordered, then closed.
const JOB_PO_CLOSED = 4;
function jobPoRank(po) {
  if ((po.supplier_bills || []).some(poBillNeedsDecision)) return 0;
  if (po.closed_at) return JOB_PO_CLOSED;
  return { received: 1, part_received: 2 }[po.status] || 3;
}

async function loadPurchaseOrders(projectId, centres) {
  // Wired before anything is read, so the buttons work the moment the tab opens and on a job with no PO
  const createBtn = document.getElementById('create-po-btn');
  // the lean toward the cursor (docs/MOTION.md) is fetched on the first hover, so a phone never loads it
  if (!createBtn.onclick) createBtn.addEventListener('pointerenter', () => loadJsOnce('/js/motion.js?v=3', () => typeof magnet === 'function').then(() => magnet(createBtn)).catch(() => {}), { once: true });
  createBtn.onclick = () => openCreatePoPanel(projectId, centres);
  const suggestBtn = document.getElementById('suggest-po-btn');
  if (suggestBtn) suggestBtn.onclick = () => openSuggestPoPanel(projectId, centres);

  const { data: movedIn } = await supabaseClient.from('purchase_order_line_items').select('po_id').or(`destination_job_id.eq.${projectId},for_job_id.eq.${projectId}`);
  const otherPoIds = [...new Set((movedIn || []).map(r => r.po_id))];
  let poQuery = supabaseClient
    .from('purchase_orders')
    .select('*, purchase_order_line_items(*, destination_job:projects!destination_job_id(name, job_number), for_job:projects!for_job_id(name, job_number), for_vehicle:fleet_vehicles!for_vehicle_id(vehicle_name, rego)), suppliers(name), projects(name, job_number), supplier_bills(id, paid, check_status)')
    .order('created_at', { ascending: false });
  poQuery = otherPoIds.length ? poQuery.or(`project_id.eq.${projectId},id.in.(${otherPoIds.join(',')})`) : poQuery.eq('project_id', projectId);
  const { data: pos, error } = await poQuery;

  const listEl = document.getElementById('po-list');
  const headEl = document.getElementById('po-summary');
  const summaryEl = document.getElementById('summary-po-line');
  if (error) {
    const box = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`;
    headEl.textContent = '';
    listEl.innerHTML = box;
    if (summaryEl) summaryEl.innerHTML = box;
    return;
  }
  if (summaryEl) summaryEl._pos = pos; // Needs attention on a phone names the ones to act on (js/job-tiles.js)
  if (!pos.length) {
    headEl.textContent = '';
    listEl.innerHTML = '<p class="subtitle">No purchase orders logged yet.</p>';
    if (summaryEl) summaryEl.innerHTML = '<p class="subtitle">No purchase orders yet.</p>';
    return;
  }

  if (summaryEl) {
    const receivedCount = pos.filter(po => po.received).length;
    // (POs from other jobs that only had a line moved here are counted too)
    summaryEl.innerHTML = `<p class="subtitle">${receivedCount} of ${pos.length} purchase order${pos.length === 1 ? '' : 's'} fully received.</p>`;
  }

  // One short row per PO (backlog item 31); everything about a PO happens on its own page.
  // A PO with a line on another job, the Warehouse or a van shows only this job's share
  // (poJobShare), with the whole PO's figure under it so the supplier's bill still adds up.
  const shares = new Map(pos.map(po => [po, poJobShare(po, projectId)]));
  const total = [...shares.values()].reduce((sum, share) => sum + share.amount, 0);
  headEl.textContent = `${pos.length} order${pos.length === 1 ? '' : 's'}, ${money(total)} on this job`;

  // Emailed bills still waiting for a PO (js/po-bills-match.js, item 83), pricing roles. One we are
  // sure about is noted on its own PO; the rest are counted once, in one line above the orders.
  const openSuppliers = [...new Set(pos.filter(po => !po.closed_at).map(po => po.supplier_id).filter(Boolean))];
  const toMatch = openSuppliers.length && isPricingRole(await getMyRole()) ? await loadBillsToMatch(openSuppliers) : [];
  const noPo = toMatch.filter(billHasNoPo);

  const stageName = (id) => (centres.find(c => c.id === id) || {}).name || '';
  const rowHtml = (po) => {
    const share = shares.get(po);
    const stage = stageName(po.cost_centre_id);
    const note = [stage ? `<span class="subtitle">${escapeHtml(stage)}</span>` : '', billsToMatchNote(toMatch, po)].filter(Boolean).join(' ');
    if (share.whole) return renderPoRow(po, { showWhere: false, note });
    return renderPoRow(po, { showWhere: false, note: share.note + note, progress: share.progress, total: share.amount, totalNote: `of PO ${money(poTotalAmount(po))}` });
  };

  const sorted = [...pos].sort((a, b) => jobPoRank(a) - jobPoRank(b)); // newest first inside each, as read
  const live = sorted.filter(po => jobPoRank(po) !== JOB_PO_CLOSED);
  const closed = sorted.filter(po => jobPoRank(po) === JOB_PO_CLOSED);
  const wasOpen = listEl.querySelector('.po-fold')?.open; // a redraw keeps the fold as the person left it
  listEl.innerHTML = [
    noPo.length ? billsWithNoPoLine(noPo) : '',
    ...live.map(rowHtml),
    closed.length ? `<details class="po-fold" ${wasOpen ?? !live.length ? 'open' : ''}><summary>Closed (${closed.length})</summary>${closed.map(rowHtml).join('')}</details>` : '',
  ].join('');
  listEl.classList.add(listEl.classList.contains('te-reveal') ? 'still' : 'te-reveal'); // sweeps in once, not on a redraw
}
