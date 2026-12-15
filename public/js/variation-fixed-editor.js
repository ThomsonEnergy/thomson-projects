// The fixed-price (quoted price) variation editor, also the estimate on a schedule of rates one (item 147) (backlog item 43, docs/PROJECT_SPEC.md "Variations"): pricing roles
// set up, or rewrite the draft of, a fixed-price variation: the reason the client will read and the
// priced lines, priced the way a quote stage is. A Labour line picks a rate tier from the Schedule of
// Rates (billable_rate_tiers) and hours (a typed rate when no tier fits); a Materials line is quantity
// x cost price, marked up by the variation's one Markup box (default from Settings > Company).
// "+ From Stock or prebuild" adds Stock at its cost price and a prebuild's components grouped under
// the prebuild's name, which the client's document shows as one line. Item 136: a line's type can also
// be Credit (a Materials line that comes off the price: its quantity is saved below zero) or Discount
// (dollars, or a percent of the other lines, never marked up), and the total may come out below $0 (a
// credit that comes off the job's next invoice). Saving keeps it a draft and goes
// through /.netlify/functions/create-variation, which prices every line again on the server.
// An approved variation can be edited too (11 Dec 2026): its stage takes the new price in one step
// (variation_restage), and the Approved on date can be set there (approval-actions set_approved_on).
// Downloaded by project.html the first time the editor is opened (openFixedVariationEditor there); needs supabase-client.js (supabaseClient, escapeHtml, money, friendlyError,
// getPrebuilds, logActivity, loadStockPicker for openVariationStockPicker) and the page's markupOr45.
(function () {
  const esc = (s) => escapeHtml(s);
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

  // A line's sell amount, the same sum the server does (_shared/fixed-variation-lines.js).
  // A Discount line is worked out from the others (discountAmount below), so it is 0 here.
  function lineAmount(l, markup) {
    if (l.item_type === 'discount') return 0;
    const qty = Math.abs(num(l.quantity)) * (l.credit ? -1 : 1), rate = num(l.unit_cost); // the same sum the save sends
    return l.item_type === 'labour' ? r2(qty * rate) : r2(qty * rate * (1 + markup / 100));
  }
  // What a Discount line takes off: its dollars, or its percent of the other lines' total.
  function discountAmount(l, subtotal) {
    const v = Math.abs(num(l.discount_value));
    return -(l.discount_mode === 'percent' ? (subtotal > 0 ? r2(subtotal * Math.min(100, v) / 100) : 0) : r2(v));
  }

  // Lines saved before 4 Nov 2026 have only { description, item_type, amount }: the amount is the sell
  // price. Loaded as quantity 1 at that price (materials taken back to cost so the markup box leaves
  // the total as it was).
  function loadLine(l, markup) {
    if (l.item_type === 'discount') return { description: l.description || '', item_type: 'discount', discount_mode: l.discount_percent ? 'percent' : 'dollars', discount_value: l.discount_percent ? num(l.discount_percent) : Math.abs(num(l.amount)) };
    if (l.quantity != null) return { ...l, quantity: Math.abs(num(l.quantity)), credit: num(l.quantity) < 0 };
    const amount = num(l.amount);
    return {
      description: l.description || '', item_type: l.item_type === 'labour' ? 'labour' : 'material', quantity: 1,
      unit_cost: l.item_type === 'labour' ? amount : r2(amount / (1 + markup / 100)), rate_tier_id: null,
      prebuild_group_id: null, prebuild_client_description: null,
    };
  }

  const blankLine = () => ({ description: '', item_type: 'labour', quantity: '', unit_cost: '', rate_tier_id: '', prebuild_group_id: null, prebuild_client_description: null });

  // opts.estimate (item 147): the estimate on a schedule of rates (do and charge) variation, the same
  // lines; it is what the client reads when they sign, billing still uses what is logged.
  async function openFixedVariationEditor(project, entry, onSaved, opts = {}) {
    const estimate = !!opts.estimate;
    const [TIERS, { data: cs }] = await Promise.all([
      loadRateTiersForProject(project),  // at the job's charge rate level (item 46, js/rate-cards.js)
      supabaseClient.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle(),
    ]);
    const tierById = (id) => TIERS.find(t => t.id === id);
    const saved = entry && entry.fixed_lines && entry.fixed_lines.length ? entry.fixed_lines : [];
    const savedMarkup = saved.find(l => l.item_type !== 'labour' && l.markup_percent != null);
    let markup = savedMarkup ? num(savedMarkup.markup_percent) : markupOr45(cs?.default_markup_percent);
    const lines = saved.length ? saved.map(l => loadLine(l, markup)) : [blankLine()];
    const approved = !estimate && !!entry && entry.approval_status === 'approved';
    const sydneyDay = (d) => (d ? new Date(d) : new Date()).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const approvedOn = approved && entry.approved_at ? sydneyDay(entry.approved_at) : '';

    // The figures row of each line: four across on a desktop, two by two on a phone.
    if (!document.getElementById('fv-style')) {
      const st = document.createElement('style');
      st.id = 'fv-style';
      st.textContent = '.fv-row2{display:grid;grid-template-columns:90px minmax(0,1fr) 100px 90px;gap:6px;margin-bottom:10px;align-items:center}.fv-row2 .fv-l-amt{text-align:right;font-weight:600;font-size:13px;white-space:nowrap}@media(max-width:600px){.fv-row2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}';
      document.head.appendChild(st);
    }
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:110; padding:max(8px, min(16px, 2vw));';
    overlay.innerHTML = `
      <div class="card" style="max-width:680px; width:100%; max-height:90vh; overflow-y:auto;">
        <h2>${estimate ? `Estimate for Variation ${esc(entry.variation_number || '')}` : entry ? 'Edit quoted price variation' : 'New quoted price variation'}</h2>
        ${approved ? `<p class="subtitle" style="margin-bottom:10px;">Approved already: saving changes its stage on the job to the new price. It cannot go below what has already been invoiced on it.</p>
        <label style="margin-top:0;">Approved on</label><input id="fv-approved-on" type="date" max="${sydneyDay()}" value="${approvedOn}" style="max-width:200px;" />` : ''}
        <p class="subtitle" style="margin-bottom:10px;${approved ? ' display:none;' : ''}">${estimate ? 'The client sees this as a guide when they sign. It is still billed on the hours and materials logged.' : 'The client gets this as its own variation document (referencing their original quote), then signs to approve it. Once signed it\'s added to the job as a stage at this price.'}</p>
        <label style="margin-top:0;">What is the extra work?</label>
        <input id="fv-desc" value="${esc(entry ? entry.description : '')}" placeholder="e.g. Move meter box and run new sub-main" />
        <label>Reason for the variation (the client reads this${estimate ? ', optional' : ''})</label>
        <textarea id="fv-reason" style="min-height:80px;" placeholder="e.g. The builder moved the meter location after the quote was accepted, which needs a longer cable run.">${esc(entry ? entry.reason || '' : '')}</textarea>
        <div style="display:flex; align-items:end; gap:12px; flex-wrap:wrap; margin-top:12px;">
          <div style="flex:1;"><label style="margin-top:0;">Priced lines (ex GST)</label><p class="subtitle" style="margin:0; font-size:12px;">Labour at the Schedule of Rates, materials at cost plus markup, like a quote stage.</p></div>
          <div><label style="margin-top:0;">Markup on materials %</label><input id="fv-markup" type="number" min="0" step="0.1" inputmode="decimal" value="${markup}" style="width:110px; margin:0;" /></div>
        </div>
        <div id="fv-lines" style="margin-top:8px;"></div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
          <button type="button" class="secondary" id="fv-add-line" style="font-size:12px; padding:6px 10px;">+ Add a line</button>
          <button type="button" class="secondary" id="fv-add-stock" style="font-size:12px; padding:6px 10px;">+ From Stock or prebuild</button>
          <button type="button" class="secondary" id="fv-add-discount" style="font-size:12px; padding:6px 10px;">+ Discount</button>
        </div>
        <p style="margin:12px 0 0; font-size:14px;">Total: <strong id="fv-total">$0.00</strong> ex GST <span class="subtitle" id="fv-total-gst"></span></p>
        <p class="subtitle" id="fv-credit-note" style="margin:4px 0 0; font-size:12px; display:none;">This variation is a credit. Once the client approves it, it comes off the job's next invoice by itself.</p>
        <div id="fv-msg"></div>
        <div style="margin-top:12px;"><button type="button" id="fv-save">${approved ? 'Save changes' : 'Save draft'}</button> <button type="button" class="secondary" id="fv-cancel">Cancel</button></div>
      </div>`;
    document.body.appendChild(overlay);
    const $ = (sel) => overlay.querySelector(sel);
    const linesEl = $('#fv-lines');
    const subtotal = () => r2(lines.reduce((s, l) => s + lineAmount(l, markup), 0));
    const amountOf = (l) => (l.item_type === 'discount' ? discountAmount(l, subtotal()) : lineAmount(l, markup));
    const sum = () => r2(lines.reduce((s, l) => s + amountOf(l), 0));
    const refreshTotal = () => {
      const total = sum();
      $('#fv-total').textContent = money(total);
      $('#fv-total').style.color = total < 0 ? 'var(--red)' : '';
      $('#fv-total-gst').textContent = `(${money(total * 1.1)} inc GST)`;
      $('#fv-credit-note').style.display = total < 0 ? '' : 'none';
      lines.forEach((l, i) => {
        const el = linesEl.querySelector(`.fv-l-amt[data-i="${i}"]`);
        if (el) { const amt = amountOf(l); el.textContent = money(amt); el.style.color = amt < 0 ? 'var(--red)' : ''; }
      });
    };

    const tierOptions = (l) => `<option value="">Rate typed below</option>${TIERS.map(t => `<option value="${esc(t.id)}" ${l.rate_tier_id === t.id ? 'selected' : ''}>${esc(t.name)} (${money(t.sell_rate)}/hr)</option>`).join('')}`;
    const renderLines = () => {
      let lastGroup = null;
      linesEl.innerHTML = lines.map((l, i) => {
        const isLabour = l.item_type === 'labour', isDiscount = l.item_type === 'discount';
        const typeValue = isDiscount ? 'discount' : l.credit ? 'credit' : l.item_type;
        const groupHead = l.prebuild_group_id && l.prebuild_group_id !== lastGroup
          ? `<p class="subtitle" style="margin:8px 0 4px; font-size:12px;">Prebuild: <b>${esc(l.prebuild_client_description || '')}</b> (the client sees it as one line)</p>` : '';
        lastGroup = l.prebuild_group_id || null;
        return `${groupHead}
          <div style="display:grid; grid-template-columns:1fr 110px auto; gap:6px; margin-bottom:4px; align-items:center; ${l.prebuild_group_id ? 'padding-left:12px; border-left:2px solid var(--border);' : ''}">
            <input class="fv-l-desc" data-i="${i}" value="${esc(l.description)}" placeholder="${isLabour ? 'Optional - defaults to the rate tier name' : isDiscount ? 'Optional - e.g. Loyalty discount' : l.credit ? 'What is coming off, e.g. Isolator not needed' : 'Description'}" style="margin:0;" />
            <select class="fv-l-type" data-i="${i}" style="margin:0;">${[['labour', 'Labour'], ['material', 'Materials'], ['credit', 'Credit'], ['discount', 'Discount']].map(([v, t]) => `<option value="${v}" ${typeValue === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
            <button type="button" class="secondary fv-l-del" data-i="${i}" style="font-size:12px; padding:4px 9px;">&times;</button>
          </div>
          ${isDiscount ? `<div class="fv-row2">
            <select class="fv-l-dmode" data-i="${i}" style="margin:0;"><option value="dollars" ${l.discount_mode === 'percent' ? '' : 'selected'}>$ off</option><option value="percent" ${l.discount_mode === 'percent' ? 'selected' : ''}>% off</option></select>
            <span class="subtitle" style="font-size:12px;">${l.discount_mode === 'percent' ? 'of the other lines, ex GST' : 'ex GST, no markup'}</span>
            <input class="fv-l-dval" data-i="${i}" type="number" min="0" step="0.01" inputmode="decimal" value="${l.discount_value === '' ? '' : num(l.discount_value)}" placeholder="${l.discount_mode === 'percent' ? '%' : '$'}" style="margin:0;" />
            <span class="fv-l-amt" data-i="${i}"></span>
          </div>` : `
          <div class="fv-row2" style="${l.prebuild_group_id ? 'padding-left:12px; border-left:2px solid var(--border);' : ''}">
            <input class="fv-l-qty" data-i="${i}" type="number" min="0" step="0.01" inputmode="decimal" value="${l.quantity === '' ? '' : num(l.quantity)}" placeholder="${isLabour ? 'Hours' : 'Qty'}" style="margin:0;" />
            ${isLabour ? `<select class="fv-l-tier" data-i="${i}" style="margin:0; min-width:0;">${tierOptions(l)}</select>` : `<span class="subtitle" style="font-size:12px;">at cost each + ${num(markup)}%</span>`}
            <input class="fv-l-cost" data-i="${i}" type="number" min="0" step="0.01" inputmode="decimal" value="${l.unit_cost === '' ? '' : num(l.unit_cost)}" placeholder="${isLabour ? '$/hr' : 'Cost $'}" style="margin:0;" ${isLabour && l.rate_tier_id ? 'readonly' : ''} />
            <span class="fv-l-amt" data-i="${i}"></span>
          </div>`}`;
      }).join('');
      linesEl.querySelectorAll('.fv-l-desc').forEach(el => el.addEventListener('input', () => { lines[el.dataset.i].description = el.value; }));
      linesEl.querySelectorAll('.fv-l-type').forEach(el => el.addEventListener('change', () => {
        const l = lines[el.dataset.i];
        // Credit is a Materials line that comes off; Discount keeps only its words
        l.item_type = el.value === 'credit' ? 'material' : el.value;
        l.credit = el.value === 'credit';
        if (l.item_type !== 'labour') l.rate_tier_id = '';
        if (l.item_type === 'discount') { l.discount_mode = l.discount_mode || 'dollars'; l.discount_value = l.discount_value ?? ''; l.prebuild_group_id = null; l.prebuild_client_description = null; }
        renderLines(); refreshTotal();
      }));
      // a minus quantity typed on a Materials line is a credit: the line turns into a Credit line by
      // itself (positive quantity, Credit type), so what is saved is what the total showed
      linesEl.querySelectorAll('.fv-l-qty').forEach(el => el.addEventListener('input', () => { lines[el.dataset.i].quantity = el.value; refreshTotal(); }));
      linesEl.querySelectorAll('.fv-l-qty').forEach(el => el.addEventListener('change', () => {
        const l = lines[el.dataset.i];
        if (!(num(el.value) < 0)) return;
        if (l.item_type === 'labour') { l.quantity = String(Math.abs(num(el.value))); el.value = l.quantity; refreshTotal(); return; }
        l.quantity = String(Math.abs(num(el.value))); l.credit = true; l.item_type = 'material';
        renderLines(); refreshTotal();
      }));
      linesEl.querySelectorAll('.fv-l-dmode').forEach(el => el.addEventListener('change', () => { lines[el.dataset.i].discount_mode = el.value; renderLines(); }));
      linesEl.querySelectorAll('.fv-l-dval').forEach(el => el.addEventListener('input', () => { lines[el.dataset.i].discount_value = el.value; refreshTotal(); }));
      linesEl.querySelectorAll('.fv-l-cost').forEach(el => el.addEventListener('input', () => { lines[el.dataset.i].unit_cost = el.value; refreshTotal(); }));
      linesEl.querySelectorAll('.fv-l-tier').forEach(el => el.addEventListener('change', () => {
        const l = lines[el.dataset.i];
        const t = tierById(el.value);
        l.rate_tier_id = t ? t.id : '';
        if (t) l.unit_cost = num(t.sell_rate);
        renderLines(); refreshTotal();
      }));
      linesEl.querySelectorAll('.fv-l-del').forEach(el => el.addEventListener('click', () => { lines.splice(Number(el.dataset.i), 1); if (!lines.length) lines.push(blankLine()); renderLines(); refreshTotal(); }));
      refreshTotal();
    };
    renderLines();
    $('#fv-markup').addEventListener('input', () => { markup = Math.max(0, num($('#fv-markup').value)); renderLines(); });
    $('#fv-add-line').addEventListener('click', () => { lines.push(blankLine()); renderLines(); });
    $('#fv-add-discount').addEventListener('click', () => { lines.push({ description: '', item_type: 'discount', discount_mode: 'dollars', discount_value: '' }); renderLines(); });

    // Priced like a quote stage: Stock at its cost price (the markup box marks it up), a prebuild's
    // components one line each (its labour at the prebuild's own rate, its materials at cost), grouped
    // so the client sees the prebuild's one line. Price only, nothing leaves Stock.
    $('#fv-add-stock').addEventListener('click', async () => {
      await loadStockPicker(); // js/stock-picker.js, on demand
      const pick = await openVariationStockPicker(true, true); // price only: no low-stock warning
      if (!pick) return;
      const qty = num(pick.quantity) || 1;
      const added = [];
      if (pick.kind === 'material') {
        const { data: m } = await supabaseClient.from('materials').select('cost_price').eq('id', pick.id).maybeSingle();
        added.push({ description: pick.name, item_type: 'material', quantity: qty, unit_cost: r2(m?.cost_price), rate_tier_id: '', prebuild_group_id: null, prebuild_client_description: null });
      } else {
        const pb = (await getPrebuilds()).find(p => p.id === pick.id);
        const comps = ((pb && pb.prebuild_components) || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        const groupId = crypto.randomUUID();
        const clientDescription = (pb && (pb.client_description || pb.name)) || pick.name;
        comps.forEach(c => added.push({
          description: `${pick.name} - ${c.description}`, item_type: c.item_type === 'labour' ? 'labour' : 'material',
          quantity: r2(num(c.quantity) * qty), unit_cost: r2(c.unit_cost), rate_tier_id: '',
          prebuild_group_id: groupId, prebuild_client_description: clientDescription,
        }));
        if (!added.length) added.push({ description: pick.name, item_type: 'material', quantity: qty, unit_cost: '', rate_tier_id: '', prebuild_group_id: null, prebuild_client_description: null });
      }
      // fill the blank starting line rather than leaving it empty above
      if (lines.length === 1 && !lines[0].description && !(num(lines[0].quantity) > 0)) lines.splice(0, 1);
      lines.push(...added);
      renderLines();
    });
    $('#fv-cancel').addEventListener('click', () => overlay.remove());
    // what Save sends, built the same way when the editor opens so a date-only change sends no lines
    const payload = () => {
      const description = $('#fv-desc').value.trim();
      const reason = $('#fv-reason').value.trim();
      // a Discount goes up as its dollars or its percent: the server works out what it takes off
      const discounts = lines.filter(l => l.item_type === 'discount' && Math.abs(num(l.discount_value)) > 0).map(l => ({
        description: String(l.description || '').trim(), item_type: 'discount',
        ...(l.discount_mode === 'percent' ? { discount_percent: Math.min(100, Math.abs(num(l.discount_value))) } : { amount: Math.abs(num(l.discount_value)) }),
      }));
      const clean = lines.filter(l => l.item_type !== 'discount').map(l => ({
        description: String(l.description || '').trim() || (l.item_type === 'labour' && tierById(l.rate_tier_id) ? tierById(l.rate_tier_id).name : ''),
        item_type: l.item_type === 'labour' ? 'labour' : 'material', quantity: Math.abs(num(l.quantity)) * (l.credit ? -1 : 1), unit_cost: num(l.unit_cost),
        rate_tier_id: l.rate_tier_id || null, prebuild_group_id: l.prebuild_group_id || null, prebuild_client_description: l.prebuild_client_description || null,
      })).filter(l => l.description && l.quantity !== 0);
      return { description, reason, discounts, clean };
    };
    const opened = JSON.stringify({ ...payload(), markup });
    $('#fv-save').addEventListener('click', async () => {
      const msg = $('#fv-msg');
      const { description, reason, discounts, clean } = payload();
      if (!description) { msg.innerHTML = `<div class="error-box">Say what the extra work is.</div>`; return; }
      if (!reason && !estimate) { msg.innerHTML = `<div class="error-box">Add the reason, so the client knows why.</div>`; return; }
      if (!clean.length) { msg.innerHTML = `<div class="error-box">Add at least one priced line: a description and hours or a quantity.</div>`; return; }
      if (clean.some(l => !(l.unit_cost > 0))) { msg.innerHTML = `<div class="error-box">Every line needs a rate tier or rate (labour) or a cost each (materials).</div>`; return; }
      if (discounts.some(l => l.discount_percent) && !(subtotal() > 0)) { msg.innerHTML = `<div class="error-box">A % discount needs lines that add up to more than $0. Use a $ discount instead.</div>`; return; }
      if (sum() === 0) { msg.innerHTML = `<div class="error-box">This comes to $0.00. Change a line so there is something to charge or credit.</div>`; return; }
      const saveBtn = $('#fv-save');
      const newDate = approved ? $('#fv-approved-on').value : '';
      if (approved && !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) { msg.innerHTML = `<div class="error-box">Pick the day it was approved.</div>`; return; }
      const linesChanged = JSON.stringify({ description, reason, discounts, clean, markup }) !== opened;
      saveBtn.disabled = true;
      try {
        const { data: { session } } = await supabaseClient.auth.getSession();
        const call = async (fn, body) => {
          const res = await fetch(`/.netlify/functions/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body) });
          const d = await res.json().catch(() => ({}));
          if (!res.ok || !d.ok) throw new Error(d.error || 'Could not save it');
          return d;
        };
        let d = {};
        if (!approved || linesChanged) d = await call('create-variation', { projectId: project.id, entryId: entry ? entry.id : null, type: estimate ? 'do_and_charge' : 'fixed', description, reason, lines: [...clean, ...discounts], markupPercent: markup });
        if (approved && newDate !== approvedOn) await call('approval-actions', { kind: 'variation', id: entry.id, action: 'set_approved_on', approvedOn: newDate });
        if (estimate) await logActivity('project', project.id, 'variation_logged', `Estimate set on Variation ${entry.variation_number || ''}: ${money(sum())} ex GST`);
        else if (!entry) await logActivity('project', project.id, 'variation_logged', `Fixed-price variation ${d.number} drafted: ${description}`);
        overlay.remove();
        await onSaved();
      } catch (err) {
        msg.innerHTML = `<div class="error-box">${esc(friendlyError(err))}</div>`;
        saveBtn.disabled = false;
      }
    });
  }

  window.openFixedVariationEditorPanel = openFixedVariationEditor;
})();
