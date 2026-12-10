// The claim panel on a quoted job: "Invoice project" and each stage's "Invoice next claim" on the job
// page, and the Variations tab's invoice button (moved out of project.html 2 Dec 2026, backlog item
// 124; item 123 B2, the quote's payment schedule in this panel, builds on this file).
// Loaded on demand by loadInvoiceClaim (js/supabase-client.js).
//
// What it sends: create-invoice (the claims, each with its invoice description, and Show every line)
// after bill-variations has priced any ticked variations. Amounts are worked out here for the preview
// and checked again on the server.
// Item 124: each stage being claimed has an Invoice description (from the stage's description on the
// quote, typed over for this invoice) and the invoice has one tick, Show every line. Unticked (the
// default) the client sees each stage's name, its description and the amount.
// Item 136: a logged variation can carry credit lines (a minus quantity) and discounts, and a variation
// that comes to less than $0 is a credit. Nobody ticks a credit onto an invoice: create-invoice takes
// every waiting one off the first invoice big enough to carry it, and this panel shows that
// (waitingCredits and the "Less" lines under the total) with the same sum.
// Needs from project.html: stageClaimSummary, quoteCreditSummary, splitLabourMaterial, loadProject,
// render; from supabase-client.js: supabaseClient, escapeHtml, money, friendlyError, shareOrigin,
// wireInvoiceDueDate, autoGenerateInvoicePdf, loadInvoiceActions (emailInvoiceToClient).

// One invoice, multiple stage-claim lines: either a single % of the
// whole project's contract value (distributed across every stage in
// proportion to its quoted amount, capped at each stage's own
// remaining balance and waterfalled to other stages if capped), or a
// hand-picked amount per stage. opts.preselectCentreId starts the
// panel in per-stage mode with just that one stage checked - the entry
// point from a single stage's own "Create & send next claim" button.
function openInvoiceProjectPanel(project, pricingVisible, opts = {}) {
  if (document.getElementById('inv-confirm-btn')) return; // already open (a double tap while the file was loading)
  const credit = quoteCreditSummary(project);
  const centres = (project.cost_centres || []).map(c => ({
    centre: c, ...stageClaimSummary(c),
    // the quote's credits are offered on the stage each is claimed with, once that stage is fully claimed
    stcRemaining: c.id === credit.stcStageId ? credit.stcRemaining : 0,
    bstcRemaining: c.id === credit.bstcStageId ? credit.bstcRemaining : 0,
  })).filter(x => x.remaining > 0.004); // a fully claimed stage is never listed for a credit on its own
  // opts.variationsOnly (from the Variations tab) opens the panel even when no stage
  // has anything left to claim, and starts it claiming 0% of the quote so only
  // the logged variations go on the invoice unless you change that.
  if (!centres.length && !opts.variationsOnly) return;
  const projectRemaining = centres.reduce((s, x) => s + x.remaining, 0);
  // The whole-project % is a share of the contract value (every quoted stage, claimed or not), so a job
  // 32.7% claimed can take at most 67.3% more (item 45). Rounded to a tenth of a percent.
  const allStages = (project.cost_centres || []).map(c => stageClaimSummary(c));
  const projectQuoted = allStages.reduce((s, x) => s + x.quotedAmt, 0);
  const projectClaimed = allStages.reduce((s, x) => s + x.claimedTotal, 0);
  const pctOf = (amt) => projectQuoted > 0 ? Math.round((amt / projectQuoted) * 1000) / 10 : 0;
  const maxPct = Math.max(0, Math.min(100, pctOf(projectRemaining)));
  const mode = opts.preselectCentreId ? 'stage' : 'project';
  // credit variations already approved or priced: stages below $0 that have not come off an invoice yet
  const waitingCredits = (project.cost_centres || []).filter(c => c.variation_entry_id).map(c => ({ name: c.name, sort: c.sort_order || 0, s: stageClaimSummary(c) }))
    .map(x => ({ name: x.name, sort: x.sort, amount: Math.min(0, Math.round((x.s.quotedAmt - x.s.claimedTotal) * 100) / 100) }))
    .filter(x => x.amount < -0.004).sort((a, b) => a.sort - b.sort);

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:100; padding:16px;';
  overlay.innerHTML = `
    <div class="card" style="max-width:640px; width:100%; max-height:88vh; overflow-y:auto;">
      <h2>Invoice project</h2>
      <p class="subtitle" style="margin-bottom:12px;">${centres.length ? `${money(projectRemaining)} remaining to claim across ${centres.length} stage${centres.length === 1 ? '' : 's'}.${projectClaimed > 0 ? ` Claimed so far: ${money(projectClaimed)} (${pctOf(projectClaimed)}% of ${money(projectQuoted)}).` : ''}` : 'No quoted stages left to claim.'}</p>

      <div id="inv-stage-part" style="${centres.length ? '' : 'display:none;'}">
      <div style="display:flex; gap:16px; margin-bottom:14px;">
        <label style="display:flex; align-items:center; gap:6px; margin-top:0;"><input type="radio" name="inv-mode" value="project" ${mode === 'project' ? 'checked' : ''} style="width:auto;" /> Whole project %</label>
        <label style="display:flex; align-items:center; gap:6px; margin-top:0;"><input type="radio" name="inv-mode" value="stage" ${mode === 'stage' ? 'checked' : ''} style="width:auto;" /> Choose per stage</label>
      </div>

      <div id="inv-mode-project" style="${mode === 'project' ? '' : 'display:none;'}">
        <label style="margin-top:0">Claim this % of the contract value${projectClaimed > 0 ? ` (up to ${maxPct}%, the rest is already claimed)` : ''}</label>
        <input type="number" id="inv-project-pct" min="0" max="${maxPct}" step="0.1" inputmode="decimal" value="${opts.variationsOnly ? 0 : maxPct}" />
        <p class="subtitle" id="inv-project-preview" style="margin-top:8px;"></p>
      </div>

      <div id="inv-mode-stage" style="${mode === 'stage' ? '' : 'display:none;'}">
        <table class="responsive-stack">
          <thead><tr><th></th><th>Stage</th><th class="num">Remaining</th><th class="num">Claim %</th><th class="num">Claim $</th></tr></thead>
          <tbody>
            ${centres.map(x => `
              <tr>
                <td data-label=""><input type="checkbox" class="inv-stage-check" data-id="${x.centre.id}" style="width:auto;" ${opts.preselectCentreId ? (opts.preselectCentreId === x.centre.id ? 'checked' : '') : 'checked'} /></td>
                <td data-label="Stage">${escapeHtml(x.centre.name)}${x.stcRemaining > 0 ? `<br><span class="subtitle" style="font-size:11px;">${money(x.stcRemaining)} STC credit outstanding</span>` : ''}${x.bstcRemaining > 0 ? `<br><span class="subtitle" style="font-size:11px;">${money(x.bstcRemaining)} BSTC credit outstanding</span>` : ''}</td>
                <td class="num" data-label="Remaining">${money(x.remaining)}</td>
                <td class="num" data-label="Claim %"><input type="number" inputmode="numeric" class="inv-stage-pct" data-id="${x.centre.id}" min="0" max="100" step="1" value="${!opts.preselectCentreId || opts.preselectCentreId === x.centre.id ? 100 : 0}" style="width:70px;" /></td>
                <td class="num" data-label="Claim $"><input type="number" inputmode="decimal" class="inv-stage-amt" data-id="${x.centre.id}" step="0.01" style="width:100px;" /></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      </div>

      <div id="inv-variations-section"></div>

      <div id="inv-desc-part" style="margin-top:14px; ${centres.length ? '' : 'display:none;'}">
        <p style="margin:0 0 2px; font-weight:600;">What the client's invoice says</p>
        <p class="subtitle" style="margin:0 0 6px; font-size:12px;">Each stage on this invoice prints its name, this description and the amount.</p>
        ${centres.map(x => `
          <div class="inv-desc-row" data-id="${x.centre.id}" style="display:grid; grid-template-columns:minmax(110px, 1fr) 2.2fr; gap:8px; align-items:center; margin-top:4px;">
            <span style="font-size:13px;">${escapeHtml(x.centre.name)}</span>
            <input class="inv-desc" data-id="${x.centre.id}" maxlength="1000" value="${escapeHtml(x.centre.description || '')}" placeholder="Invoice description" aria-label="Invoice description for ${escapeHtml(x.centre.name)}" style="margin:0;" />
          </div>`).join('')}
      </div>
      <label style="display:flex; align-items:center; gap:8px; font-weight:400; margin-top:10px; flex-wrap:wrap;"><input type="checkbox" id="inv-show-lines" style="width:auto;" /> <strong>Show every line</strong> <span class="subtitle" style="font-size:12px;">Ticked, the client also sees each line under the stage.</span></label>

      <div class="grid cols-2" style="margin-top:14px;">
        <div>
          <label style="margin-top:0">Invoice date</label>
          <input type="date" id="inv-date" value="${new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' })}" />
        </div>
        <div>
          <label style="margin-top:0">Due date</label>
          <input type="date" id="inv-due-date" />
          <p class="subtitle" id="inv-due-note" style="font-size:12px; margin:4px 0 0;"></p>
        </div>
      </div>

      <div id="inv-credits" class="subtitle" style="margin-top:12px; font-size:13px;"></div>
      <p style="margin-top:14px; font-size:16px;">Total this claim: <strong id="inv-total-display">$0.00</strong></p>

      <div style="margin-top:8px;">
        <button id="inv-confirm-btn">Create invoice</button>
        <button type="button" class="secondary" id="inv-cancel-btn">Cancel</button>
      </div>
      <div id="inv-panel-msg"></div>
    </div>`;

  // Returns the current claim per stage, as {costCentreId, labourAmount,
  // materialAmount, stcAmount, claimPercent}[] - the single source both
  // the live preview and the submit handler read from, so what's shown
  // is always exactly what gets sent.
  function computeClaims() {
    const selectedMode = overlay.querySelector('input[name="inv-mode"]:checked').value;
    if (selectedMode === 'project') {
      const pct = Math.max(0, Math.min(maxPct, parseFloat(overlay.querySelector('#inv-project-pct').value) || 0));
      const allocated = {};
      if (pct >= maxPct) {
        // Exactly 100% - claim each stage's remaining balance verbatim,
        // no proportional split or rounding involved. Matters because
        // the STC pickup below needs amt to land EXACTLY on x.remaining
        // (not a cent or two short from waterfall rounding), otherwise
        // a "final claim" can silently leave the STC credit unclaimed.
        centres.forEach(x => { allocated[x.centre.id] = x.remaining; });
      } else {
        let targetTotal = Math.min(projectRemaining, projectQuoted * (pct / 100));
        // Proportional-to-remaining, capped per stage, waterfalled: any
        // amount a stage can't absorb (because pct x its remaining alone
        // would be fine, but rounding/edge cases could push it over) is
        // redistributed across stages that still have headroom.
        let pool = centres.map(x => ({ id: x.centre.id, cap: x.remaining, given: 0 }));
        let toDistribute = targetTotal;
        for (let pass = 0; pass < 3 && toDistribute > 0.004 && pool.some(p => p.given < p.cap); pass++) {
          const headroomTotal = pool.reduce((s, p) => s + (p.cap - p.given), 0);
          if (headroomTotal <= 0) break;
          pool.forEach(p => {
            const share = (p.cap - p.given) / headroomTotal * toDistribute;
            const give = Math.min(share, p.cap - p.given);
            p.given += give;
          });
          const given = pool.reduce((s, p) => s + p.given, 0);
          toDistribute = targetTotal - given;
        }
        pool.forEach(p => { allocated[p.id] = Math.round(p.given * 100) / 100; });
      }
      return centres.map(x => {
        const amt = allocated[x.centre.id] || 0;
        const { labourAmount, materialAmount } = splitLabourMaterial(x.centre, amt);
        const stcAmount = amt >= x.remaining - 0.01 ? x.stcRemaining : 0; // full stage claimed -> pick up its STC credit too
        const bstcAmount = amt >= x.remaining - 0.01 ? x.bstcRemaining : 0;
        return { costCentreId: x.centre.id, labourAmount, materialAmount, stcAmount, bstcAmount, claimPercent: x.quotedAmt > 0 ? Math.round(((x.claimedTotal + amt) / x.quotedAmt) * 10000) / 100 : null };
      }).filter(c => c.labourAmount + c.materialAmount > 0); // never a claim that is only a credit (a negative invoice)
    }

    return centres
      .filter(x => overlay.querySelector(`.inv-stage-check[data-id="${x.centre.id}"]`)?.checked)
      .map(x => {
        const amtInput = overlay.querySelector(`.inv-stage-amt[data-id="${x.centre.id}"]`);
        const amt = Math.max(0, Math.min(x.remaining, parseFloat(amtInput.value) || 0));
        const { labourAmount, materialAmount } = splitLabourMaterial(x.centre, amt);
        const stcAmount = amt >= x.remaining - 0.01 ? x.stcRemaining : 0;
        const bstcAmount = amt >= x.remaining - 0.01 ? x.bstcRemaining : 0;
        return { costCentreId: x.centre.id, labourAmount, materialAmount, stcAmount, bstcAmount, claimPercent: x.quotedAmt > 0 ? Math.round(((x.claimedTotal + amt) / x.quotedAmt) * 10000) / 100 : null };
      })
      .filter(c => c.labourAmount + c.materialAmount > 0); // never a claim that is only a credit (a negative invoice)
  }

  function refreshStagePctFromDollar(centreId) {
    const x = centres.find(c => c.centre.id === centreId);
    const amtInput = overlay.querySelector(`.inv-stage-amt[data-id="${centreId}"]`);
    const pctInput = overlay.querySelector(`.inv-stage-pct[data-id="${centreId}"]`);
    const amt = Math.max(0, Math.min(x.remaining, parseFloat(amtInput.value) || 0));
    pctInput.value = x.remaining > 0 ? Math.round((amt / x.remaining) * 100) : 0;
  }
  function refreshStageDollarFromPct(centreId) {
    const x = centres.find(c => c.centre.id === centreId);
    const pctInput = overlay.querySelector(`.inv-stage-pct[data-id="${centreId}"]`);
    const amtInput = overlay.querySelector(`.inv-stage-amt[data-id="${centreId}"]`);
    const pct = Math.max(0, Math.min(100, parseFloat(pctInput.value) || 0));
    amtInput.value = Math.round(x.remaining * (pct / 100) * 100) / 100;
  }
  centres.forEach(x => refreshStageDollarFromPct(x.centre.id));

  // Logged variations still to bill (hours + Stock materials), priced by
  // price-variations.js. Ticked ones are turned into their own stages and
  // claimed on this invoice by bill-variations.js when you confirm.
  let varItems = [];
  let invoiceSubtotal = 0; // ex GST, credits taken off: what refresh() last worked out
  let invClientType = 'individual';
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  function varTotals(item) {
    const f = 1 + (Number(item.markup) || 0) / 100;
    let labour = 0, material = 0, missing = 0;
    item.lines.filter(l => l.itemType !== 'discount').forEach((l) => {
      if (l.input === '' || l.input == null || Number.isNaN(Number(l.input))) { missing++; return; }
      if (l.itemType === 'labour') labour += r2(l.quantity * Number(l.input));
      else material += r2(l.quantity * Number(l.input) * f);
    });
    // discounts: dollars, or a percent of the lines above (the server's sum, _shared/variation-discount.js)
    const sub = r2(labour + material);
    const off = {};
    item.lines.filter(l => l.itemType === 'discount').forEach((l) => {
      off[l.key] = l.percent ? (sub > 0 ? r2(sub * Math.min(100, Number(l.percent)) / 100) : 0) : Math.abs(r2(l.unitCost));
    });
    const discount = r2(Object.values(off).reduce((a, b) => a + b, 0));
    return { labour: r2(labour), material: r2(material), total: r2(sub - discount), missing, off };
  }
  function renderVarSection() {
    const sec = overlay.querySelector('#inv-variations-section');
    if (!varItems.length) {
      sec.innerHTML = opts.variationsOnly ? `<p class="subtitle" style="margin-top:14px;">No logged variations waiting to be billed.</p>` : '';
      return;
    }
    sec.innerHTML = `
      <div style="margin-top:16px;">
        <p style="margin:0 0 4px; font-weight:600;">Logged variations</p>
        <p class="subtitle" style="margin:0 0 6px; font-size:12px;">Tick the ones to add to this invoice. Each becomes its own line on it, priced from the hours and materials logged.</p>
        ${varItems.map((it) => `
          <div class="inv-var" data-id="${it.id}" style="border:1px solid var(--border); border-radius:8px; padding:10px; margin-top:8px;">
            <label style="display:flex; gap:8px; align-items:center; margin:0;">
              <input type="checkbox" class="inv-var-check" ${it.checked ? 'checked' : ''} ${it.lines.length ? '' : 'disabled'} style="width:auto;" />
              <strong style="flex:1;">${escapeHtml(it.description)}</strong>
              <span class="inv-var-total" style="font-weight:600;"></span>
            </label>
            <div class="subtitle" style="font-size:12px; margin:2px 0 6px;">${new Date(it.workDate + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
            ${it.lines.length ? it.lines.map((l) => l.itemType === 'discount' ? `
              <div style="display:flex; gap:8px; align-items:center; font-size:13px; margin-top:4px; color:var(--red);">
                <span style="flex:1;">${escapeHtml(l.description)}${l.percent ? ` <span class="subtitle">(${r2(l.percent)}% off)</span>` : ''}</span>
                <span class="inv-var-off" data-key="${escapeHtml(l.key)}"></span>
              </div>` : `
              <div style="display:flex; gap:8px; align-items:center; font-size:13px; margin-top:4px;${l.quantity < 0 ? ' color:var(--red);' : ''}">
                <span style="flex:1;">${r2(l.quantity)}${l.itemType === 'labour' ? ' hrs' : ' &times;'} ${escapeHtml(l.description)}</span>
                <span class="subtitle" style="font-size:11px;">${l.itemType === 'labour' ? '$/hr' : 'cost $'}</span>
                <input type="number" class="inv-var-line" data-key="${escapeHtml(l.key)}" step="0.01" min="0" value="${escapeHtml(l.input)}" placeholder="set" style="width:90px; margin:0;" />
              </div>`).join('') + `
              <div style="display:flex; gap:8px; align-items:center; font-size:12px; margin-top:6px;">
                <span class="subtitle" style="flex:1;">Markup on materials</span>
                <input type="number" class="inv-var-markup" min="0" step="1" value="${it.markup}" style="width:70px; margin:0;" /> <span class="subtitle">%</span>
              </div>` : `<p class="subtitle" style="margin:0; font-size:12px;">Nothing logged on this yet - add hours or materials to it on the Variations tab, or mark it No charge.</p>`}
          </div>`).join('')}
      </div>`;
    sec.querySelectorAll('.inv-var').forEach((el) => {
      const it = varItems.find(v => v.id === el.dataset.id);
      el.querySelector('.inv-var-check').addEventListener('change', (e) => { it.checked = e.target.checked; refresh(); });
      el.querySelectorAll('.inv-var-line').forEach(inp => inp.addEventListener('input', () => { it.lines.find(l => l.key === inp.dataset.key).input = inp.value; refresh(); }));
      const mk = el.querySelector('.inv-var-markup');
      if (mk) mk.addEventListener('input', () => { it.markup = mk.value; refresh(); });
    });
  }

  function refresh() {
    const claims = computeClaims();
    // only the stages on this invoice show their description box
    const onInvoice = new Set(claims.map(c => c.costCentreId));
    overlay.querySelectorAll('.inv-desc-row').forEach((row) => { row.style.display = onInvoice.has(row.dataset.id) ? 'grid' : 'none'; });
    // Same sum as the invoice's Balance due (calculate_balance_due): labour + materials,
    // plus 10% GST, less the STC credit (plus GST on it for a company client).
    let subtotal = claims.reduce((s, c) => s + c.labourAmount + c.materialAmount, 0);
    const stc = claims.reduce((s, c) => s + c.stcAmount + (c.bstcAmount || 0), 0);
    varItems.forEach((it) => {
      const t = varTotals(it);
      const el = overlay.querySelector(`.inv-var[data-id="${it.id}"] .inv-var-total`);
      if (el) el.textContent = t.missing ? 'set a price' : money(t.total);
      overlay.querySelectorAll(`.inv-var[data-id="${it.id}"] .inv-var-off`).forEach((o) => { o.textContent = money(-(t.off[o.dataset.key] || 0)); });
      if (it.checked && !t.missing && t.total > 0) subtotal += t.total;
    });
    subtotal = r2(subtotal);
    // Credits come off by themselves (create-invoice.js): each waiting one, and each ticked variation
    // that comes to less than $0, while the invoice stays above $0 and above its certificate credits.
    const stcGst = (n) => (invClientType === 'company' ? r2(n * 1.10) : r2(n));
    const credits = [...waitingCredits, ...varItems.filter(it => it.checked && !varTotals(it).missing && varTotals(it).total < 0).map(it => ({ name: it.description, amount: varTotals(it).total }))];
    let waiting = 0;
    const creditHtml = credits.map((c) => {
      const after = r2(subtotal + c.amount);
      const fits = after > 0 && stcGst(stc) <= r2(after * 1.10) + 0.01;
      if (fits) subtotal = after; else waiting = r2(waiting + c.amount);
      return `<div style="display:flex; justify-content:space-between; gap:8px;${fits ? ' color:var(--red);' : ''}"><span>${fits ? 'Less credit' : 'Credit waiting'}: ${escapeHtml(c.name)}</span><span>${money(c.amount)}</span></div>`;
    }).join('');
    overlay.querySelector('#inv-credits').innerHTML = creditHtml + (waiting < 0 ? `<div>This invoice is too small to carry ${money(-waiting)} of credit, so it waits for the next one. Claim more than that here to take it off now.</div>` : '');
    invoiceSubtotal = subtotal;
    const stcIncGst = invClientType === 'company' ? r2(stc * 1.10) : r2(stc);
    const total = r2(subtotal + r2(subtotal * 0.10) - stcIncGst);
    overlay.querySelector('#inv-total-display').textContent = `${money(total)} inc GST`;
    const pctPreview = overlay.querySelector('#inv-project-preview');
    if (pctPreview) {
      const pct = Math.max(0, Math.min(maxPct, parseFloat(overlay.querySelector('#inv-project-pct').value) || 0));
      const thisClaim = claims.reduce((s, c) => s + c.labourAmount + c.materialAmount, 0);
      pctPreview.textContent = `This claim ${money(thisClaim)} across ${claims.length} stage${claims.length === 1 ? '' : 's'}${projectQuoted > 0 ? `, taking the job to ${pctOf(projectClaimed + thisClaim)}% claimed` : ''}.`;
    }
  }

  overlay.querySelectorAll('input[name="inv-mode"]').forEach(r => r.addEventListener('change', () => {
    const selectedMode = overlay.querySelector('input[name="inv-mode"]:checked').value;
    overlay.querySelector('#inv-mode-project').style.display = selectedMode === 'project' ? '' : 'none';
    overlay.querySelector('#inv-mode-stage').style.display = selectedMode === 'stage' ? '' : 'none';
    refresh();
  }));
  overlay.querySelector('#inv-project-pct').addEventListener('input', refresh);
  overlay.querySelectorAll('.inv-stage-check').forEach(cb => cb.addEventListener('change', refresh));
  overlay.querySelectorAll('.inv-stage-pct').forEach(inp => inp.addEventListener('input', () => { refreshStageDollarFromPct(inp.dataset.id); refresh(); }));
  overlay.querySelectorAll('.inv-stage-amt').forEach(inp => inp.addEventListener('input', () => { refreshStagePctFromDollar(inp.dataset.id); refresh(); }));

  overlay.querySelector('#inv-cancel-btn').addEventListener('click', () => overlay.remove());
  overlay.querySelector('#inv-confirm-btn').addEventListener('click', async () => {
    const confirmBtn = overlay.querySelector('#inv-confirm-btn');
    const panelMsg = overlay.querySelector('#inv-panel-msg');
    const claims = computeClaims();
    claims.forEach((c) => { c.description = (overlay.querySelector(`.inv-desc[data-id="${c.costCentreId}"]`)?.value || '').trim() || null; });
    const chosenVars = varItems.filter(i => i.checked);
    if (!claims.length && !chosenVars.length) { panelMsg.innerHTML = `<div class="error-box">Select at least one stage with a non-zero labour or materials claim (a credit cannot be invoiced on its own), or tick a logged variation.</div>`; return; }
    const unpriced = chosenVars.find(i => varTotals(i).missing);
    if (unpriced) { panelMsg.innerHTML = `<div class="error-box">Set a price for every line of "${escapeHtml(unpriced.description)}", or untick it.</div>`; return; }
    if (!(invoiceSubtotal > 0)) { panelMsg.innerHTML = `<div class="error-box">This invoice has no work on it. A credit comes off an invoice that carries work: claim a stage or tick a variation with it.</div>`; return; }

    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Creating...';
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      const authHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` };

      // A variation stage that was set up earlier but never invoiced shows as a
      // normal stage above; claiming the lot of it also marks that variation billed.
      const variationEntryIds = [];
      claims.forEach((c) => {
        const x = centres.find(k => k.centre.id === c.costCentreId);
        if (x && x.centre.variation_entry_id && c.labourAmount + c.materialAmount >= x.remaining - 0.01) variationEntryIds.push(x.centre.variation_entry_id);
      });

      if (chosenVars.length) {
        const bres = await fetch('/.netlify/functions/bill-variations', {
          method: 'POST', headers: authHeaders,
          body: JSON.stringify({
            projectId: project.id,
            items: chosenVars.map(i => ({ id: i.id, markupPercent: i.markup, overrides: Object.fromEntries(i.lines.map(l => [l.key, l.input])) })),
          }),
        });
        const bdata = await bres.json();
        if (!bres.ok || !bdata.ok) throw new Error(bdata.error || 'Could not price the variations');
        bdata.claims.forEach((c) => {
          claims.push({ costCentreId: c.costCentreId, labourAmount: c.labourAmount, materialAmount: c.materialAmount, stcAmount: 0, bstcAmount: 0, claimPercent: c.claimPercent });
          variationEntryIds.push(c.variationId);
        });
      }

      const res = await fetch('/.netlify/functions/create-invoice', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          projectId: project.id,
          claims,
          variationEntryIds,
          sentAt: overlay.querySelector('#inv-date').value || null,
          dueDate: overlay.querySelector('#inv-due-date').value || null,
          showLines: overlay.querySelector('#inv-show-lines').checked,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not create the invoice');
      autoGenerateInvoicePdf(data.invoiceId);

      const invoiceUrl = `${shareOrigin()}/invoice.html?token=${data.invoiceToken}`;
      panelMsg.innerHTML = `
        <div class="success-box">Created as ${escapeHtml(data.invoiceNumber)}.</div>
        <div style="display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;">
          <button type="button" id="inv-email-btn">Email invoice to client</button>
          <a class="btn secondary" target="_blank" href="/invoice.html?token=${encodeURIComponent(data.invoiceToken)}&print=1">Download PDF</a>
        </div>
        <label>Invoice link (for pasting into a text)</label>
        <input readonly value="${escapeHtml(invoiceUrl)}" onclick="this.select()" />
        <div id="inv-email-msg"></div>`;
      overlay.querySelector('#inv-email-btn').addEventListener('click', (e) => { const btn = e.currentTarget; loadInvoiceActions().then(() => emailInvoiceToClient(data.invoiceId, project, { btn, msgEl: overlay.querySelector('#inv-email-msg') })).catch(err => alert(friendlyError(err))); });
      confirmBtn.style.display = 'none';
      overlay.querySelector('#inv-cancel-btn').textContent = 'Close';

      const refreshed = await loadProject();
      if (refreshed) render(refreshed, pricingVisible);
    } catch (err) {
      panelMsg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Create invoice';
    }
  });

  document.body.appendChild(overlay);
  refresh();
  wireInvoiceDueDate(overlay, { dateSel: '#inv-date', dueSel: '#inv-due-date', noteSel: '#inv-due-note', clientId: project.client_id });

  // The bill-to client's type decides whether the STC credit carries GST (as invoice_client_type does).
  if (project.client_id) {
    supabaseClient.from('clients').select('client_type').eq('id', project.client_id).maybeSingle()
      .then(({ data }) => { invClientType = data?.client_type || 'individual'; refresh(); });
  }

  // Price the logged variations (server side - it needs each person's sell rate).
  (async () => {
    const sec = overlay.querySelector('#inv-variations-section');
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      const res = await fetch('/.netlify/functions/price-variations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ projectId: project.id }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || 'Could not price them');
      varItems = (d.variations || []).map(v => ({
        id: v.id, description: v.description, workDate: v.workDate, markup: d.defaultMarkup,
        checked: v.lines.length > 0,
        lines: v.lines.map(l => ({ ...l, input: l.unitCost == null ? '' : String(l.unitCost) })), // a discount line has no price box: its figure is worked out
      }));
      renderVarSection();
    } catch (err) {
      sec.innerHTML = `<div class="error-box" style="margin-top:12px;">Couldn't price the logged variations: ${escapeHtml(friendlyError(err))}</div>`;
    }
    refresh();
  })();
}
