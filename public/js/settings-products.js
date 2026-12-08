// Settings > Company Details > Products, and Brand pros and cons (backlog item 133).
//
// Products: one row per exact part the business quotes (a battery module, an inverter, a gateway):
// brand, part number, the name a client reads, nominal and usable kWh, and whether it is on the
// CEC approved list (ticking it stamps today's date as the day it was checked). A quote's bill
// card picks from these (js/quote-system-products.js) and the proposal prints the part numbers.
// Under the table: the battery STC factor for each period and the size tiers
// (company_settings.bstc_rules), which is what turns usable kWh into battery STCs.
//
// Brand pros and cons: for each brand, its pros beside its cons. Every point says where it came
// from (the maker's document, or our experience), when it matters (tags), and carries a
// "checked" tick. Only a checked point can ever reach a client: a claim about a product we
// compare against has to be right first, so that tick is never automatic.
//
// Who calls it: settings.html, loadSettings(), as loadProductSheetsCards(data) with the company
// settings row. Reads and writes products, brand_points and company_settings.bstc_rules (Admin
// writes, migration 20270103000000). Every change saves itself: there is no Save to press.
// Needs js/product-sheets.js (loaded here), supabaseClient, escapeHtml, friendlyError, loadJsOnce.

async function loadProductSheetsCards(settings) {
  const productsCard = document.getElementById('products-card');
  const pointsCard = document.getElementById('brand-points-card');
  if (!productsCard || !pointsCard) return;
  try { await loadJsOnce('/js/product-sheets.js?v=1', () => typeof bstcCount === 'function'); } catch (_) { return; }

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  let products = [], points = [], openBrand = null;
  let rules = (settings && settings.bstc_rules) || { factors: [], tiers: [] };
  const me = (await supabaseClient.auth.getSession()).data.session?.user.id || null;
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : null; };
  const brandKey = (b) => String(b || '').trim().toLowerCase();

  async function load() {
    const [p, b] = await Promise.all([
      supabaseClient.from('products').select('*').order('brand').order('kind').order('name'),
      supabaseClient.from('brand_points').select('*, checker:profiles!brand_points_checked_by_fkey(full_name)').order('sort_order').order('created_at'),
    ]);
    if (p.error || b.error) return false; // the tables arrive with migration 20270103000000
    products = p.data || [];
    points = b.data || [];
    return true;
  }

  // ---------- products ----------
  function renderProducts(note = '') {
    const stcs = (p) => { const r = p.kind === 'battery' ? bstcCount(p.usable_kwh, rules, today) : null; return r ? `${r.count} on its own` : ''; };
    const kindOptions = (sel) => Object.entries(PRODUCT_KINDS).map(([k, label]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('');
    const period = bstcPeriod(rules, today);
    productsCard.innerHTML = `
      <h2>Products</h2>
      <p class="subtitle" style="margin-bottom:10px;">The exact parts you quote. A quote's bill card picks from this list, and the proposal prints the part numbers, "CEC approved list" and the usable kWh. Battery STCs are worked out from the usable kWh, never typed here. Changes save themselves.</p>
      <div style="overflow-x:auto;"><table style="width:100%; font-size:13px;">
        <thead><tr><th style="text-align:left;">Brand</th><th style="text-align:left;">Part number</th><th style="text-align:left;">Name the client reads</th><th style="text-align:left;">Kind</th><th>Nominal kWh</th><th>Usable kWh</th><th>CEC listed</th><th style="text-align:left;">Battery STCs today</th><th></th></tr></thead>
        <tbody>
          ${products.map(p => `<tr data-id="${escapeHtml(p.id)}">
            <td><input type="text" class="pr-f" data-f="brand" maxlength="60" value="${escapeHtml(p.brand)}" style="min-width:110px;" /></td>
            <td><input type="text" class="pr-f" data-f="part_number" maxlength="80" value="${escapeHtml(p.part_number)}" style="min-width:140px;" /></td>
            <td><input type="text" class="pr-f" data-f="name" maxlength="120" value="${escapeHtml(p.name)}" style="min-width:180px;" /></td>
            <td><select class="pr-f" data-f="kind">${kindOptions(p.kind)}</select></td>
            <td><input type="number" class="pr-f" data-f="nominal_kwh" step="0.01" min="0" inputmode="decimal" value="${p.nominal_kwh ?? ''}" style="width:84px;" /></td>
            <td><input type="number" class="pr-f" data-f="usable_kwh" step="0.01" min="0" inputmode="decimal" value="${p.usable_kwh ?? ''}" style="width:84px;" /></td>
            <td style="text-align:center; white-space:nowrap;"><input type="checkbox" class="pr-cec" style="width:auto;" ${p.cec_listed ? 'checked' : ''} />${p.cec_listed && p.cec_checked_on ? `<br><span class="subtitle" style="font-size:11px;">checked ${escapeHtml(new Date(`${p.cec_checked_on}T00:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }))}</span>` : ''}</td>
            <td class="subtitle" style="font-size:12px;">${escapeHtml(stcs(p))}</td>
            <td><button type="button" class="link-quiet pr-remove" style="background:none; border:none; padding:0; min-height:0; color:var(--link); font-size:12px; cursor:pointer;">Remove</button></td>
          </tr>`).join('')}
          <tr id="pr-new">
            <td><input type="text" id="pr-new-brand" maxlength="60" placeholder="Sigenergy" style="min-width:110px;" /></td>
            <td><input type="text" id="pr-new-part" maxlength="80" placeholder="Exact part number" style="min-width:140px;" /></td>
            <td><input type="text" id="pr-new-name" maxlength="120" placeholder="SigenStor battery 10 kWh" style="min-width:180px;" /></td>
            <td><select id="pr-new-kind">${kindOptions('battery')}</select></td>
            <td><input type="number" id="pr-new-nominal" step="0.01" min="0" inputmode="decimal" style="width:84px;" /></td>
            <td><input type="number" id="pr-new-usable" step="0.01" min="0" inputmode="decimal" style="width:84px;" /></td>
            <td style="text-align:center;"><input type="checkbox" id="pr-new-cec" style="width:auto;" /></td>
            <td colspan="2"><button type="button" id="pr-add" class="secondary" style="min-height:0; padding:6px 12px;">Add</button></td>
          </tr>
        </tbody>
      </table></div>
      <div id="pr-msg" style="font-size:12px; min-height:18px; margin-top:6px;">${note}</div>

      <label style="margin-top:14px; font-weight:600;">Battery STC rules</label>
      <p class="subtitle" style="margin:2px 0 8px; font-size:12px;">The factor for each period of install dates, from the Clean Energy Regulator's battery STC calculator, and how much of it each slice of usable kWh earns. ${period ? `Today's factor is ${escapeHtml(String(period.factor))}.` : '<strong>No period covers today</strong>, so quotes ask for the battery STC count to be typed.'} A date no period covers gives no figure, so add the next period when the regulator publishes it.</p>
      <div style="display:flex; gap:24px; flex-wrap:wrap; align-items:flex-start;">
        <table style="font-size:13px;"><thead><tr><th style="text-align:left;">Installed from</th><th style="text-align:left;">to</th><th>Factor</th><th></th></tr></thead><tbody>
          ${(rules.factors || []).map((f, i) => `<tr data-i="${i}">
            <td><input type="date" class="br-f" data-f="from" value="${escapeHtml(f.from || '')}" /></td>
            <td><input type="date" class="br-f" data-f="to" value="${escapeHtml(f.to || '')}" /></td>
            <td><input type="number" class="br-f" data-f="factor" step="0.1" min="0" inputmode="decimal" value="${f.factor ?? ''}" style="width:76px;" /></td>
            <td><button type="button" class="link-quiet br-remove" style="background:none; border:none; padding:0; min-height:0; color:var(--link); font-size:12px; cursor:pointer;">Remove</button></td></tr>`).join('')}
          <tr><td colspan="4"><button type="button" id="br-add" class="link-quiet" style="background:none; border:none; padding:0; min-height:0; color:var(--link); font-size:12px; cursor:pointer;">+ Add a period</button></td></tr>
        </tbody></table>
        <table style="font-size:13px;"><thead><tr><th style="text-align:left;">Usable kWh up to</th><th>Share of the factor (%)</th></tr></thead><tbody>
          ${(rules.tiers || []).map((t, i) => `<tr data-i="${i}">
            <td><input type="number" class="bt-f" data-f="up_to" step="1" min="0" inputmode="decimal" value="${t.up_to ?? ''}" style="width:90px;" /></td>
            <td><input type="number" class="bt-f" data-f="share" step="1" min="0" max="100" inputmode="decimal" value="${t.share == null ? '' : Math.round(Number(t.share) * 1000) / 10}" style="width:90px;" /></td></tr>`).join('')}
        </tbody></table>
      </div>`;
    const msg = productsCard.querySelector('#pr-msg');
    const fail = (err) => { msg.innerHTML = `<div class="error-box">${escapeHtml(/duplicate|unique/i.test(String(err && err.message)) ? 'That brand and part number is already in the list.' : friendlyError(err))}</div>`; };
    const saved = () => { msg.innerHTML = '<span class="subtitle">Saved.</span>'; };

    productsCard.querySelectorAll('tr[data-id]').forEach(tr => {
      const row = products.find(p => p.id === tr.dataset.id);
      if (!row) return;
      tr.querySelectorAll('.pr-f').forEach(input => input.addEventListener('change', async () => {
        const f = input.dataset.f;
        const isNum = f === 'nominal_kwh' || f === 'usable_kwh';
        const value = isNum ? num(input.value) : input.value.trim();
        if (!isNum && f !== 'kind' && !value) { input.value = row[f]; return; } // brand, part number and name cannot be blank
        if (value === row[f]) return;
        const { error } = await supabaseClient.from('products').update({ [f]: value }).eq('id', row.id);
        if (error) { input.value = row[f] ?? ''; fail(error); return; }
        row[f] = value;
        if (isNum || f === 'kind') renderProducts('<span class="subtitle">Saved.</span>'); else saved();
      }));
      tr.querySelector('.pr-cec').addEventListener('change', async (e) => {
        const patch = { cec_listed: e.target.checked, cec_checked_on: e.target.checked ? today : null };
        const { error } = await supabaseClient.from('products').update(patch).eq('id', row.id);
        if (error) { e.target.checked = row.cec_listed; fail(error); return; }
        Object.assign(row, patch);
        renderProducts('<span class="subtitle">Saved.</span>');
      });
      tr.querySelector('.pr-remove').addEventListener('click', async () => {
        if (!confirm(`Remove ${row.brand} ${row.part_number} from the product list? Quotes that already picked it keep their copy.`)) return;
        const { error } = await supabaseClient.from('products').delete().eq('id', row.id);
        if (error) { fail(error); return; }
        products = products.filter(p => p.id !== row.id);
        renderProducts();
        renderPoints();
      });
    });
    productsCard.querySelector('#pr-add').addEventListener('click', async () => {
      const v = (id) => productsCard.querySelector(id).value.trim();
      const row = { brand: v('#pr-new-brand'), part_number: v('#pr-new-part'), name: v('#pr-new-name'), kind: v('#pr-new-kind'), nominal_kwh: num(v('#pr-new-nominal')), usable_kwh: num(v('#pr-new-usable')) };
      if (!row.brand || !row.part_number || !row.name) { msg.innerHTML = '<div class="error-box">Type the brand, the exact part number and the name first.</div>'; return; }
      const cec = productsCard.querySelector('#pr-new-cec').checked;
      const { data, error } = await supabaseClient.from('products').insert({ ...row, cec_listed: cec, cec_checked_on: cec ? today : null, created_by: me }).select().single();
      if (error) { fail(error); return; }
      products.push(data);
      products.sort((a, b) => a.brand.localeCompare(b.brand) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
      renderProducts('<span class="subtitle">Added.</span>');
      renderPoints();
    });

    // the rules: one save for the whole set, sorted by date, a bad row refused rather than half saved
    const saveRules = async (next) => {
      const factors = (next.factors || []).filter(f => f.from && Number(f.factor) > 0).sort((a, b) => String(a.from).localeCompare(String(b.from)));
      const overlap = factors.some((f, i) => i > 0 && (!factors[i - 1].to || factors[i - 1].to >= f.from));
      if (overlap) { msg.innerHTML = '<div class="error-box">Two periods overlap: give the earlier one an end date before the next one starts.</div>'; return false; }
      const tiers = (next.tiers || []).filter(t => Number(t.up_to) > 0).sort((a, b) => a.up_to - b.up_to);
      const clean = { factors, tiers };
      const { error } = await supabaseClient.from('company_settings').update({ bstc_rules: clean }).eq('id', 1);
      if (error) { fail(error); return false; }
      // a new period still waiting for its factor stays on the page with what was typed in it
      const waiting = (next.factors || []).filter(f => !(f.from && Number(f.factor) > 0));
      rules = { factors: [...factors, ...waiting], tiers };
      renderProducts('<span class="subtitle">Saved.</span>');
      return true;
    };
    // A saved period keeps its start date and factor, and a tier its size: a blanked box is put back
    // (Remove is how a period goes), so tabbing out of an emptied box never deletes a rule.
    const putBack = (input, old, what) => {
      input.value = old == null ? '' : old;
      msg.innerHTML = `<div class="error-box">${what} cannot be left blank, so the old figure is back. Type the new one over it.</div>`;
    };
    const copyRules = () => ({ factors: (rules.factors || []).map(f => ({ ...f })), tiers: (rules.tiers || []).map(t => ({ ...t })) });
    productsCard.querySelectorAll('.br-f').forEach(input => input.addEventListener('change', () => {
      const next = copyRules();
      const row = next.factors[Number(input.closest('tr').dataset.i)];
      const field = input.dataset.f;
      const value = field === 'factor' ? num(input.value) : (input.value || null);
      const isSaved = !!(row.from && Number(row.factor) > 0);
      if (isSaved && field !== 'to' && !(field === 'factor' ? value > 0 : value)) {
        putBack(input, field === 'factor' ? row.factor : row.from, field === 'factor' ? 'A period\'s factor' : 'A period\'s start date');
        return;
      }
      row[field] = value;
      // a new period saves once it has a start date and a factor; until then what was typed is kept
      if (row.from && Number(row.factor) > 0) saveRules(next); else rules = next;
    }));
    productsCard.querySelectorAll('.br-remove').forEach(btn => btn.addEventListener('click', () => {
      const next = copyRules();
      next.factors.splice(Number(btn.closest('tr').dataset.i), 1);
      saveRules(next);
    }));
    productsCard.querySelector('#br-add').addEventListener('click', () => {
      // starts the day after the last period ends; saved once it has a factor
      const last = (rules.factors || []).slice(-1)[0];
      const from = last && last.to ? new Date(new Date(`${last.to}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10) : today;
      rules = { ...rules, factors: [...(rules.factors || []), { from, to: null, factor: null }] };
      renderProducts('<span class="subtitle">Type the new period\'s factor and it saves.</span>');
    });
    productsCard.querySelectorAll('.bt-f').forEach(input => input.addEventListener('change', () => {
      const next = copyRules();
      const row = next.tiers[Number(input.closest('tr').dataset.i)];
      const n = num(input.value);
      if (input.dataset.f !== 'share' && !(n > 0)) { putBack(input, row.up_to, 'A tier\'s size'); return; }
      row[input.dataset.f] = input.dataset.f === 'share' ? (n == null ? 0 : Math.min(100, n) / 100) : n;
      saveRules(next);
    }));
  }

  // ---------- brand pros and cons ----------
  function brands() {
    const seen = new Map();
    [...products.map(p => p.brand), ...points.map(p => p.brand), openBrand].filter(Boolean).forEach(b => { if (!seen.has(brandKey(b))) seen.set(brandKey(b), b.trim()); });
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }
  function renderPoints(note = '') {
    const pointHtml = (p) => `
      <div class="bp-row" data-id="${escapeHtml(p.id)}" style="border:1px solid var(--border); border-radius:8px; padding:8px 10px; margin-bottom:8px;">
        <textarea class="bp-point" rows="2" maxlength="400" style="width:100%; margin:0 0 6px;">${escapeHtml(p.point)}</textarea>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; font-size:12px;">
          <select class="bp-source" style="width:auto;"><option value="maker" ${p.source === 'maker' ? 'selected' : ''}>From the maker's document</option><option value="experience" ${p.source === 'experience' ? 'selected' : ''}>Our experience</option></select>
          <input type="text" class="bp-note" maxlength="200" placeholder="Which document or page (so it can be checked again)" value="${escapeHtml(p.source_note || '')}" style="flex:1; min-width:160px; margin:0;" />
        </div>
        <div style="display:flex; gap:4px 10px; flex-wrap:wrap; margin-top:6px; font-size:12px;">
          <span class="subtitle">Matters for:</span>
          ${Object.entries(BRAND_POINT_TAGS).map(([k, label]) => `<label style="display:inline-flex; align-items:center; gap:4px; margin:0; font-weight:400; font-size:12px; cursor:pointer;"><input type="checkbox" class="bp-tag" value="${k}" style="width:auto; margin:0;" ${(p.applies_when || []).includes(k) ? 'checked' : ''} />${escapeHtml(label)}</label>`).join('')}
          <span class="subtitle">(none ticked: every job)</span>
        </div>
        <div style="display:flex; gap:12px; align-items:center; margin-top:6px; font-size:12px;">
          <label style="display:inline-flex; align-items:center; gap:6px; margin:0; font-weight:600; cursor:pointer;"><input type="checkbox" class="bp-checked" style="width:auto; margin:0;" ${p.checked ? 'checked' : ''} />Checked: a client can see this</label>
          ${p.checked && p.checked_at ? `<span class="subtitle">${escapeHtml((p.checker && p.checker.full_name) || 'Someone')}, ${escapeHtml(new Date(p.checked_at).toLocaleDateString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short', year: 'numeric' }))}</span>` : ''}
          <button type="button" class="link-quiet bp-remove" style="margin-left:auto; background:none; border:none; padding:0; min-height:0; color:var(--link); font-size:12px; cursor:pointer;">Remove</button>
        </div>
      </div>`;
    const column = (brand, side, title) => {
      const list = points.filter(p => brandKey(p.brand) === brandKey(brand) && p.side === side);
      return `<div style="flex:1; min-width:280px;">
        <div style="font-weight:600; font-size:13px; margin-bottom:6px;">${title} (${list.length})</div>
        ${list.map(pointHtml).join('')}
        <button type="button" class="link-quiet bp-add" data-brand="${escapeHtml(brand)}" data-side="${side}" style="background:none; border:none; padding:0; min-height:0; color:var(--link); font-size:12px; cursor:pointer;">+ Add a ${side === 'pro' ? 'pro' : 'con'}</button>
      </div>`;
    };
    const list = brands();
    if (!openBrand || !list.some(b => brandKey(b) === brandKey(openBrand))) openBrand = list[0] || null;
    const waiting = (b) => points.filter(p => brandKey(p.brand) === brandKey(b) && !p.checked).length;
    pointsCard.innerHTML = `
      <h2>Brand pros and cons</h2>
      <p class="subtitle" style="margin-bottom:10px;">What is good and not so good about each brand you quote. A proposal with more than one option shows the points that apply to that job, and the AI uses them to say which option suits. <strong>Only a point ticked "Checked" can reach a client</strong>, so read each one and tick it once you are sure it is right. Changes save themselves.</p>
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
        ${list.map(b => `<button type="button" class="bp-brand ${brandKey(b) === brandKey(openBrand) ? '' : 'secondary'}" data-brand="${escapeHtml(b)}" style="min-height:0; padding:6px 12px;">${escapeHtml(b)}${waiting(b) ? ` <span style="font-weight:400;">(${waiting(b)} to check)</span>` : ''}</button>`).join('')}
        <input type="text" id="bp-new-brand" maxlength="60" placeholder="Another brand" style="width:150px; margin:0;" />
        <button type="button" id="bp-add-brand" class="secondary" style="min-height:0; padding:6px 12px;">Add brand</button>
      </div>
      ${openBrand ? `<div style="display:flex; gap:16px; flex-wrap:wrap; align-items:flex-start;">${column(openBrand, 'pro', 'Pros')}${column(openBrand, 'con', 'Cons')}</div>` : '<p class="subtitle" style="margin:0;">No brands yet. Add a product above, or type a brand here.</p>'}
      <div id="bp-msg" style="font-size:12px; min-height:18px; margin-top:6px;">${note}</div>`;
    const msg = pointsCard.querySelector('#bp-msg');
    const fail = (err) => { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; };
    const saved = () => { msg.innerHTML = '<span class="subtitle">Saved.</span>'; };
    const save = async (row, patch, redraw) => {
      const { error } = await supabaseClient.from('brand_points').update(patch).eq('id', row.id);
      if (error) { fail(error); return false; }
      Object.assign(row, patch);
      if (redraw) renderPoints('<span class="subtitle">Saved.</span>'); else saved();
      return true;
    };

    pointsCard.querySelectorAll('.bp-brand').forEach(b => b.addEventListener('click', () => { openBrand = b.dataset.brand; renderPoints(); }));
    pointsCard.querySelector('#bp-add-brand').addEventListener('click', () => {
      const name = pointsCard.querySelector('#bp-new-brand').value.trim();
      if (!name) return;
      openBrand = name; // it stays in the list once it has a point or a product
      renderPoints('<span class="subtitle">Add its first pro or con.</span>');
    });
    pointsCard.querySelectorAll('.bp-add').forEach(btn => btn.addEventListener('click', async () => {
      const side = btn.dataset.side;
      const text = prompt(side === 'pro' ? `A pro for ${btn.dataset.brand}:` : `A con for ${btn.dataset.brand}:`);
      if (!text || !text.trim()) return;
      const sort = points.filter(p => brandKey(p.brand) === brandKey(btn.dataset.brand) && p.side === side).length;
      const { data, error } = await supabaseClient.from('brand_points').insert({ brand: btn.dataset.brand, side, point: text.trim().slice(0, 400), source: 'experience', sort_order: sort, created_by: me }).select('*, checker:profiles!brand_points_checked_by_fkey(full_name)').single();
      if (error) { fail(error); return; }
      points.push(data);
      renderPoints('<span class="subtitle">Added. Tick "Checked" once you are sure it is right.</span>');
    }));
    pointsCard.querySelectorAll('.bp-row').forEach(el => {
      const row = points.find(p => p.id === el.dataset.id);
      if (!row) return;
      el.querySelector('.bp-point').addEventListener('change', (e) => {
        const value = e.target.value.trim();
        if (!value) { e.target.value = row.point; return; }
        // changed words are a new claim: it has to be checked again before a client sees it
        if (value !== row.point) save(row, { point: value, checked: false, checked_by: null, checked_at: null }, row.checked);
      });
      el.querySelector('.bp-source').addEventListener('change', (e) => save(row, { source: e.target.value }));
      el.querySelector('.bp-note').addEventListener('change', (e) => save(row, { source_note: e.target.value.trim() || null }));
      el.querySelectorAll('.bp-tag').forEach(t => t.addEventListener('change', () => save(row, { applies_when: [...el.querySelectorAll('.bp-tag:checked')].map(x => x.value) })));
      el.querySelector('.bp-checked').addEventListener('change', async (e) => {
        const on = e.target.checked;
        const ok = await save(row, { checked: on, checked_by: on ? me : null, checked_at: on ? new Date().toISOString() : null });
        if (!ok) { e.target.checked = !on; return; }
        await load();
        renderPoints('<span class="subtitle">Saved.</span>');
      });
      el.querySelector('.bp-remove').addEventListener('click', async () => {
        if (!confirm('Remove this point?')) return;
        const { error } = await supabaseClient.from('brand_points').delete().eq('id', row.id);
        if (error) { fail(error); return; }
        points = points.filter(p => p.id !== row.id);
        renderPoints();
      });
    });
  }

  if (!(await load())) {
    productsCard.innerHTML = '<h2>Products</h2><p class="subtitle">Not set up on this database yet.</p>';
    pointsCard.innerHTML = '<h2>Brand pros and cons</h2><p class="subtitle">Not set up on this database yet.</p>';
    return;
  }
  renderProducts();
  renderPoints();
}
