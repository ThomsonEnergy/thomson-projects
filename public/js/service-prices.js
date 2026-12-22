// The price lists a job can be billed from, edited on the Prebuilds page (items 109 and 165): one card
// per list in js/service-lists.js, folded shut until it is opened. Every prebuild in the list's own
// category is a row, and so is any other prebuild put on the list. Tick Shown to put a row on the list the
// client opens, the booking and the crew's sheet, and give it a price each (ex GST) and an optional
// minimum quantity charged. Each change saves itself. Jobs already counted keep the price they were
// counted at.
//   reconnect  also the share of the price that is the disconnect visit (the rest is the reconnect).
//   install    grouped under the rate card's headings; a row can follow its prebuild's own price, and can
//              be left off the crew's sheet (the office counts it); with the words printed on the card.
// Reads prebuilds; writes service_price_items and company_settings.install_card (pricing roles, RLS). The
// link and the prebuilds' own prices come from service-job.js.
// Needs supabase-client.js, service-lists.js, prebuild-form.js (PREBUILD_SUBCATEGORIES);
// loads css/motion.css itself.
//
// mountServicePrices(el, listKey) -> { refresh }   call refresh() after a prebuild is added or changed

function mountServicePrices(el, listKey) {
  const list = serviceListOf(listKey);
  const isCard = !!list.settings.card;       // the rate card: headings, prebuild prices, words
  const headings = PREBUILD_SUBCATEGORIES[list.name] || [];
  const openHeadings = new Set(headings.slice(0, 1));
  let rows = [];
  let others = [];      // prebuilds from other categories that are on no list
  let ownPrices = {};   // prebuild id -> what the prebuild itself works out to
  let fresh = false;

  el.innerHTML = `
    <details class="sp-box">
      <summary style="cursor:pointer;"><span style="display:inline-flex; width:calc(100% - 20px); justify-content:space-between; align-items:center; gap:8px; vertical-align:middle;">
        <strong style="font-size:13.5px;">${escapeHtml(list.editorTitle)}</strong>
        <button type="button" class="secondary btn-sm sp-link" style="white-space:nowrap; font-size:12px; padding:3px 8px;">Copy the ${escapeHtml(list.listName)} link</button>
      </span></summary>
      <p class="subtitle" style="margin:8px 0;">${isCard
    ? 'Tick Shown to put a prebuild on the card, the booking and the crew\'s sheet. Prices are each, before GST. Tick From prebuild and the price follows that prebuild by itself.'
    : `Prebuilds in the "${escapeHtml(list.name)}" category. Tick Shown to put one on the price list, the booking and the crew's sheet. Prices are each, before GST.`}</p>
      <div class="sp-rows"></div>
      ${isCard ? '<div class="sp-words"></div>' : ''}
    </details>`;
  const box = el.querySelector('.sp-box');
  const rowsEl = el.querySelector('.sp-rows');

  const api = async (action) => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch('/.netlify/functions/service-job', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ action, list: list.key }) });
    const out = await res.json();
    if (!res.ok || !out.ok) throw new Error(out.error || 'That did not work. Try again.');
    return out;
  };

  el.querySelector('.sp-link').addEventListener('click', async (e) => {
    e.preventDefault();   // the button sits on the fold's own line
    e.target.disabled = true;
    try {
      const out = await api('price-list-link');
      await navigator.clipboard.writeText(out.url);
      showToast(`${list.listName[0].toUpperCase()}${list.listName.slice(1)} link copied. Paste it into an email.`);
    } catch (err) { showToast(friendlyError(err), { error: true }); }
    e.target.disabled = false;
  });
  box.addEventListener('toggle', () => { if (box.open && !fresh) load(); });

  function refresh() {
    fresh = false;
    if (box.open) load();
  }

  async function load() {
    fresh = true;
    // the shimmer and its handoff, fetched the first time a card is opened
    if (!document.querySelector('link[href^="/css/motion.css"]')) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/css/motion.css?v=2' }));
    if (!rows.length) rowsEl.innerHTML = '<div class="te-shimmer"></div>'.repeat(5);
    const [{ data: prebuilds, error }, { data: prices, error: priceErr }, own] = await Promise.all([
      supabaseClient.from('prebuilds').select('id, name, category, subcategory').order('subcategory').order('name'),
      supabaseClient.from('service_price_items').select('*'),
      isCard ? api('prebuild-prices').catch((err) => { showToast(`Prices from the prebuilds did not load. ${friendlyError(err)}`, { error: true }); return {}; }) : {},
    ]);
    if (error || priceErr) { fresh = false; rowsEl.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error || priceErr))}</div>`; return; }
    ownPrices = own.prices || {};
    const byId = new Map((prices || []).map((p) => [p.prebuild_id, p]));
    const isRow = (pb) => { const p = byId.get(pb.id); return p ? (p.list || 'reconnect') === list.key : pb.category === list.name; };
    const newRow = (pb, i) => ({
      prebuild_id: pb.id, shown: false, unit_price: 0, unit_label: 'each', min_quantity: null, disconnect_share: 0, fills_from: null,
      heading: null, label: null, follows_prebuild: false, crew_counts: true, sort_order: i + 1,
    });
    rows = (prebuilds || []).filter(isRow).map((pb, i) => {
      const r = { ...newRow(pb, i), ...(byId.get(pb.id) || {}), isNew: !byId.has(pb.id), away: pb.category !== list.name };
      return { ...r, name: r.label || pb.name, full: pb.name, group: r.heading || pb.subcategory || '' };
    });
    // a prebuild not priced yet goes last under its heading, not into the middle of the card
    if (isCard) rows.filter((r) => r.isNew).forEach((r) => { r.sort_order = lastUnder(r.group); });
    rows.sort((a, b) => a.sort_order - b.sort_order || a.isNew - b.isNew);
    others = (prebuilds || []).filter((pb) => !byId.has(pb.id) && !Object.values(SERVICE_LISTS).some((l) => l.name === pb.category));
    render();
    if (isCard) drawWords();
  }

  const lastUnder = (heading) => {
    const saved = rows.filter((r) => !r.isNew);
    const under = saved.filter((r) => r.group === heading);
    return Math.max(0, ...(under.length ? under : saved).map((r) => r.sort_order)) + (under.length ? 0 : 1);
  };

  async function save(r) {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const { error } = await supabaseClient.from('service_price_items').upsert({
      prebuild_id: r.prebuild_id, list: list.key, shown: r.shown, unit_price: r.unit_price, unit_label: r.unit_label, min_quantity: r.min_quantity,
      disconnect_share: r.disconnect_share, fills_from: r.fills_from, sort_order: r.sort_order, heading: r.heading, follows_prebuild: r.follows_prebuild, crew_counts: r.crew_counts,
      updated_at: new Date().toISOString(), updated_by: user ? user.id : null,
    }, { onConflict: 'prebuild_id' });
    if (error) { showToast(friendlyError(error), { error: true }); return false; }
    r.isNew = false;
    showToast(`${r.name}: saved`);
    return true;
  }

  // ----- the rows -----
  const tick = (r, k) => `<input type="checkbox" data-k="${k}" ${r[k] ? 'checked' : ''} style="width:auto;" />`;
  // locked to the prebuild's own price; a prebuild with no price of its own leaves the box open to type one
  const followed = (r) => (r.follows_prebuild && ownPrices[r.prebuild_id]) || 0;
  const price = (r) => `<input type="number" min="0" step="0.01" data-k="unit_price" value="${followed(r) || Number(r.unit_price) || 0}" ${followed(r) ? 'disabled' : ''} style="width:84px; padding:4px 6px;" />`;
  const per = (r) => `<input data-k="unit_label" value="${escapeHtml(r.unit_label || 'each')}" maxlength="20" style="width:70px; padding:4px 6px;" />`;
  const minimum = (r) => `<input type="number" min="0" step="1" data-k="min_quantity" value="${r.min_quantity == null ? '' : Number(r.min_quantity)}" style="width:64px; padding:4px 6px;" />`;
  const startsFrom = (r) => `<select data-k="fills_from" style="padding:4px 6px;"><option value="">Nothing</option>${list.starts.map((k) => `<option value="${k}" ${r.fills_from === k ? 'selected' : ''}>${escapeHtml(SERVICE_STARTS[k][0])}</option>`).join('')}</select>`;
  const headingPick = (r) => `<select data-k="heading" title="The heading it sits under" style="width:auto; max-width:86px; padding:2px 4px; font-size:12px;">${[...new Set([...headings, r.group])].map((h) => `<option ${h === r.group ? 'selected' : ''}>${escapeHtml(h)}</option>`).join('')}</select>`;

  function render() {
    const at = new Map(rows.map((r, i) => [r, i]));
    if (!rows.length) {
      rowsEl.innerHTML = `<p class="subtitle">No prebuilds in this category yet. Add one in the editor with the category "${escapeHtml(list.name)}".</p>`;
    } else if (!isCard) {
      rowsEl.innerHTML = `
      <div style="overflow-x:auto;"><table style="font-size:13px;">
        <thead><tr><th>Shown</th><th>Prebuild</th><th class="num">Price each</th><th>Per</th><th class="num" title="Charged at least this many">Minimum</th><th class="num" title="Share of the price that is the disconnect visit; the rest is the reconnect">Disconnect %</th><th title="Starts at one of the roofer's booking answers">Starts from</th></tr></thead>
        <tbody>${rows.map((r, i) => `
          <tr data-i="${i}">
            <td>${tick(r, 'shown')}</td>
            <td>${escapeHtml(r.name)}${r.group ? ` <span class="subtitle">${escapeHtml(r.group)}</span>` : ''}</td>
            <td class="num">${price(r)}</td>
            <td>${per(r)}</td>
            <td class="num">${minimum(r)}</td>
            <td class="num"><input type="number" min="0" max="100" step="1" data-k="disconnect_share" value="${Number(r.disconnect_share) || 0}" style="width:64px; padding:4px 6px;" /></td>
            <td>${startsFrom(r)}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>`;
    } else {
      rowsEl.innerHTML = [...new Set(rows.map((r) => r.group))].map((g) => {
        const under = rows.filter((r) => r.group === g);
        return `
        <details class="sp-group" data-group="${escapeHtml(g)}" ${openHeadings.has(g) ? 'open' : ''} style="border-top:1px solid var(--border); padding:6px 0;">
          <summary style="cursor:pointer; font-size:14px;"><strong>${escapeHtml(g || 'No heading')}</strong> <span class="subtitle sp-count">${countText(under)}</span></summary>
          <div style="overflow-x:auto;"><table class="sp-card-table">
            <thead><tr><th>Shown</th><th>Prebuild</th><th>Price each</th><th title="The price follows the prebuild's own price">From prebuild</th><th>Per</th><th title="Charged at least this many">Minimum</th><th title="Unticked, only the office sees it on the sheet">Crew count it</th><th title="Starts at one of the booking answers">Starts from</th></tr></thead>
            <tbody>${under.map((r) => `
              <tr data-i="${at.get(r)}">
                <td>${tick(r, 'shown')}</td>
                <td><div style="display:flex; gap:6px; align-items:center;"><span title="${escapeHtml(r.name === r.full ? r.name : `${r.name} (prebuild: ${r.full})`)}" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(r.name)}</span>${r.away ? headingPick(r) : ''}</div></td>
                <td>${price(r)}</td>
                <td>${tick(r, 'follows_prebuild')}</td>
                <td>${per(r)}</td>
                <td>${minimum(r)}</td>
                <td>${tick(r, 'crew_counts')}</td>
                <td>${startsFrom(r)}</td>
              </tr>`).join('')}
            </tbody>
          </table></div>
        </details>`;
      }).join('') + addHtml();
      rowsEl.querySelectorAll('.sp-group').forEach((d) => d.addEventListener('toggle', () => (d.open ? openHeadings.add(d.dataset.group) : openHeadings.delete(d.dataset.group))));
      wireAdd();
    }
    rowsEl.classList.add('te-reveal');
    rowsEl.querySelectorAll('tr[data-i] [data-k]').forEach((input) => input.addEventListener('change', () => changed(input)));
  }

  const countText = (under) => `${under.filter((r) => r.shown).length} of ${under.length} shown`;

  async function changed(input) {
    const tr = input.closest('tr');
    const r = rows[Number(tr.dataset.i)];
    const k = input.dataset.k;
    const num = (v, max) => Math.min(max, Math.max(0, parseFloat(v) || 0));
    if (k === 'shown' || k === 'crew_counts' || k === 'follows_prebuild') r[k] = input.checked;
    else if (k === 'unit_price') r.unit_price = num(input.value, 1000000);
    else if (k === 'unit_label') r.unit_label = input.value.trim() || 'each';
    else if (k === 'min_quantity') r.min_quantity = input.value === '' || num(input.value, 100000) === 0 ? null : num(input.value, 100000);
    else if (k === 'disconnect_share') r.disconnect_share = num(input.value, 100);
    else if (k === 'fills_from') r.fills_from = input.value || null;
    else if (k === 'heading') { r.heading = input.value; r.sort_order = lastUnder(r.heading); }
    if (k === 'follows_prebuild') {
      // unticked, the box opens at the price it was following
      r.unit_price = ownPrices[r.prebuild_id] || r.unit_price;
      const priceBox = tr.querySelector('[data-k="unit_price"]');
      priceBox.value = r.unit_price;
      priceBox.disabled = !!followed(r);
      if (r.follows_prebuild && !priceBox.disabled) showToast('That prebuild has no price of its own yet, so type one here or add its components.', { error: true });
    }
    if (k === 'shown' && isCard) tr.closest('.sp-group').querySelector('.sp-count').textContent = countText(rows.filter((x) => x.group === r.group));
    if (await save(r) && k === 'heading') { openHeadings.add(r.heading); load(); }
  }

  // ----- a prebuild from another category, on the card at its own price -----
  function addHtml() {
    const byCategory = [...new Set(others.map((pb) => pb.category || 'Other'))].sort();
    return `
      <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; border-top:1px solid var(--border); padding:10px 0;">
        <select class="sp-add" style="flex:2 1 220px; width:auto;"><option value="">Add a prebuild to this card...</option>${byCategory.map((c) => `<optgroup label="${escapeHtml(c)}">${others.filter((pb) => (pb.category || 'Other') === c).map((pb) => `<option value="${escapeHtml(pb.id)}">${escapeHtml(pb.name)}</option>`).join('')}</optgroup>`).join('')}</select>
        <select class="sp-add-under" title="The heading it goes under" style="flex:1 1 130px; width:auto;">${headings.map((h) => `<option>${escapeHtml(h)}</option>`).join('')}</select>
        <button type="button" class="secondary btn-sm sp-add-btn">Add</button>
      </div>`;
  }
  function wireAdd() {
    const pick = rowsEl.querySelector('.sp-add');
    rowsEl.querySelector('.sp-add-btn').addEventListener('click', async (e) => {
      const pb = others.find((x) => x.id === pick.value);
      if (!pb) { flagRequiredField(pick, 'Pick the prebuild to add.', rowsEl.querySelector('.sp-add-btn')); return; }
      e.target.disabled = true;
      const heading = rowsEl.querySelector('.sp-add-under').value;
      const saved = await save({
        prebuild_id: pb.id, name: pb.name, shown: true, unit_price: 0, unit_label: 'each', min_quantity: null, disconnect_share: 0, fills_from: null,
        heading, follows_prebuild: true, crew_counts: true, sort_order: lastUnder(heading),
      });
      if (saved) { openHeadings.add(heading); load(); } else e.target.disabled = false;
    });
  }

  // ----- the words on the card (company_settings.install_card) -----
  // Drawn once, so a price saved above never wipes words being typed.
  async function drawWords() {
    const wordsEl = el.querySelector('.sp-words');
    if (wordsEl.innerHTML) return;
    const { data, error } = await supabaseClient.from('company_settings').select('install_card').eq('id', 1).maybeSingle();
    if (error) { showToast(friendlyError(error), { error: true }); return; }
    const card = (data && data.install_card) || {};
    const notes = card.notes || {};
    const area = (label, value, attrs, rowCount = 3) => `<div><label style="margin-top:0;">${escapeHtml(label)}</label><textarea ${attrs} rows="${rowCount}" style="font-size:13px;">${escapeHtml(value || '')}</textarea></div>`;
    wordsEl.innerHTML = `
      <details style="border-top:1px solid var(--border); padding-top:8px;">
        <summary style="cursor:pointer; font-size:14px;"><strong>Words on the card</strong> <span class="subtitle">who supplies what, notes, terms</span></summary>
        <div style="display:grid; gap:10px; margin-top:8px;">
          ${area('Intro', card.intro, 'data-w="intro"', 2)}
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:10px;">
            ${area('They supply', card.they_supply, 'data-w="they_supply"', 4)}
            ${area('We supply, inside the rates', card.we_supply, 'data-w="we_supply"', 4)}
            ${[...new Set([...headings, ...Object.keys(notes)])].map((h) => area(`Note under ${h}`, notes[h], `data-note="${escapeHtml(h)}"`)).join('')}
          </div>
          ${area('Terms, one per line', (card.terms || []).join('\n'), 'data-w="terms"', 10)}
          <div><button type="button" class="sp-words-save">Save the words</button></div>
        </div>
      </details>`;
    const word = (k) => wordsEl.querySelector(`[data-w="${k}"]`).value.trim();
    wordsEl.querySelector('.sp-words-save').addEventListener('click', async (e) => {
      const btn = e.target;
      btn.disabled = true;
      btn.textContent = 'Saving...';
      const install_card = {
        ...card, intro: word('intro'), they_supply: word('they_supply'), we_supply: word('we_supply'),
        notes: Object.fromEntries([...wordsEl.querySelectorAll('[data-note]')].map((t) => [t.dataset.note, t.value.trim()]).filter(([, text]) => text)),
        terms: word('terms').split('\n').map((t) => t.trim()).filter(Boolean),
      };
      const { data: done, error: saveErr } = await supabaseClient.from('company_settings').update({ install_card }).eq('id', 1).select('id');
      if (saveErr || !done.length) showToast(saveErr ? friendlyError(saveErr) : 'The words were not saved. Try again.', { error: true });
      else showToast('Words on the card: saved');
      btn.disabled = false;
      btn.textContent = 'Save the words';
    });
  }

  return { refresh };
}
