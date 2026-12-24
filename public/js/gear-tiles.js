// The gear tiles (item 202): tap a part, pick only what matters for it, and it is added. The same buttons ask
// for what is missing from a part that was said or typed, so there is one list of sizes.
//   gearTiles.ready()              reads this person's own tiles; resolves when they can be drawn
//   gearTiles.list(el, opts)       the tiles, Edit tiles and the recent parts, inside el
//   gearTiles.card(el, ask, opts)  one part that is not clear yet: { words, type, picks, qty, unit, place }
//   gearTiles.settled(ask, opts)   the Stock item or new name a clear part goes on as, null when it has to be asked
// card and list never close or lose a part unless opts.add worked: it returns false when the person backed out.
// opts: { stock(): Stock items, or null where nothing is matched (a task), places(), place(), counts(place),
//         onReport(): Stock ids already on it, recent(), add({ materialId, newName, qty, unit, place, text }), drop() }
// Adds nothing itself: opts.add does, the same as a part tapped in the list. Used by js/site-report.js and
// js/task-panel.js. What fits and what it is called is js/gear-words.js; the look is css/gear-tiles.css.
// Reads and writes profiles.ui_prefs.gear_tiles (the person's own row). Needs supabase-client.js.
(function () {
  if (window.gearTiles) return;
  const HERE = 'te-gear-tiles'; // this phone's copy, so the tiles are there with no signal
  const OWN_SIZES = ['size', 'amps'];
  let W = null, me = null, mine = null, saving = Promise.resolve(), turn = 0;
  const draws = new Set(); // every list on the page, drawn again when the tiles change

  const PATHS = {
    conduit: '<path d="M4 17 17 4l3 3L7 20z"/><path d="m4 17 3 3"/>', saddles: '<path d="M3 18h4a5 5 0 0 1 10 0h4"/><path d="M7 18a5 5 0 0 1 10 0"/>', cable: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M20 12v8"/>',
    rcbo: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M12 7v4M10 16h4"/>', breaker: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M12 8v6"/>', isolator: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="12" cy="12" r="4"/><path d="M12 8v4"/>',
    gpo: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="m8 10 1 2M16 10l-1 2M12 14v1"/>', switch: '<rect x="6" y="3" width="12" height="18" rx="2"/><rect x="10" y="8" width="4" height="8" rx="1"/>', light: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3 11v1h6v-1a6 6 0 0 0-3-11z"/>',
    jbox: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M2 12h4M18 12h4M12 2v4M12 18v4"/>', own: '<path d="M12 3 4 7v10l8 4 8-4V7z"/><path d="m4 7 8 4 8-4M12 11v10"/>',
  };
  const icon = (key) => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[key] || PATHS.own}</svg>`;
  const css = (href) => new Promise((ok, fail) => {
    if (document.querySelector(`link[href="${href}"]`)) { ok(); return; }
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: ok });
    link.onerror = () => { link.remove(); fail(new TypeError('Failed to fetch')); };
    document.head.append(link);
  });

  // ---------- whose tiles ----------
  // A tile is { t: 'conduit', s: [20, 25] } (s: their own sizes) or { own: 'Cable ties' }
  const clean = (list) => (Array.isArray(list) ? list.filter((x) => x && (W.TYPES[x.t] || x.own)) : null);
  const standard = () => W.STANDARD.map((t) => ({ t }));
  const tiles = () => mine || standard();
  async function readPrefs() {
    const { data, error } = await supabaseClient.from('profiles').select('ui_prefs').eq('id', me).maybeSingle();
    if (error) throw error;
    return (data && data.ui_prefs) || {};
  }
  let getting = null;
  function ready() {
    getting = getting || (async () => {
      await Promise.all([css('/css/gear-tiles.css?v=1'), loadJsOnce('/js/gear-words.js?v=1', () => !!window.gearWords)]);
      W = window.gearWords;
      const { data: { session } } = await supabaseClient.auth.getSession();
      me = session.user.id;
      const here = lsGet(HERE, null);
      if (here && here.u === me) mine = clean(here.k);
      readPrefs().then((prefs) => { if (!turn) { mine = clean(prefs.gear_tiles); keep(); } }).catch(() => {}); // no signal: this phone's copy stays
    })().catch((err) => { getting = null; throw err; });
    return getting;
  }
  function keep() { lsSet(HERE, { u: me, k: mine }); draws.forEach((d) => (d.el.isConnected ? d.draw() : draws.delete(d))); }
  // Saves go one after the other and keep the rest of ui_prefs. A failed one goes back to what is saved.
  function save(list) {
    const now = ++turn, was = mine;
    mine = list;
    keep();
    const done = saving.then(async () => {
      const { gear_tiles: old, ...rest } = await readPrefs();
      const { error } = await supabaseClient.from('profiles').update({ ui_prefs: list ? { ...rest, gear_tiles: list } : rest }).eq('id', me);
      if (error) throw error;
    });
    saving = done.catch(() => { if (now === turn) { mine = was; keep(); } });
    return done;
  }

  // ---------- one part: its choices, how many, from where, what it is in Stock ----------
  const labelOf = (tile) => tile.own || W.TYPES[tile.t].label;
  function groups(type, picks, tile) {
    return W.TYPES[type].ask(picks).map((g) => (tile && tile.s && OWN_SIZES.includes(g.key) ? { ...g, options: tile.s.map((v) => [v, String(v)]) } : g));
  }
  // What fits in Stock, the ones there are most of at this place first
  async function fits(p, opts, place) {
    const mats = opts.stock && opts.stock();
    if (!mats) return null;
    const found = p.own ? { exact: mats.filter((m) => matchesAllWords(m.name, p.own)), maybe: [] } : W.find(p.type, p.picks, mats);
    // the counts only set the order, so bad signal never holds the choices up
    const have = await Promise.race([Promise.resolve(opts.counts(place)).catch(() => ({})), new Promise((ok) => setTimeout(ok, 1200, {}))]);
    const most = (a, b) => (have[b.id] || 0) - (have[a.id] || 0);
    const on = found.exact.filter((m) => opts.onReport().includes(m.id)); // listed first; "two more" means it
    const all = [...on, ...found.exact.filter((m) => !on.includes(m)).sort(most), ...found.maybe.sort(most)];
    return { all, one: p.which ? null : found.exact.length === 1 ? found.exact[0] : p.again && on.length === 1 ? on[0] : null };
  }
  const nameOf = (p) => p.own || W.TYPES[p.type].name(p.picks);
  const saidAs = (p, qty) => (p.own ? `${qty} x ${p.own}` : W.sayQty(p.type, qty, nameOf(p)));

  async function settled(ask, opts) {
    if (!ask.qty) return null;
    if (ask.materialId || !ask.type) return { materialId: ask.materialId || null, newName: ask.materialId ? null : ask.name };
    if (W.missing(ask.type, ask.picks).length) return null;
    const f = await fits(ask, opts, ask.place);
    if (f.one) return { materialId: f.one.id, newName: null };
    if (f.all.length || (ask.type === 'cable' && !ask.picks.kind)) return null;
    return { materialId: null, newName: ask.which ? ask.name : nameOf(ask) };
  }

  // host: where it is drawn. asking: only what is missing is shown, and it adds itself once it is all there.
  function form(host, { tile = null, own = null, type = null, picks = {}, qty, unit = '', place, fixedId = null, which = false, name = '', asking = false }, opts, done) {
    const p = { type, own, which, picks: { ...picks } };
    // byHand: it waits for its Add button (a size being typed, a drum question backed out of)
    const s = { byHand: false, qty: qty || (asking || type === 'cable' ? '' : 1), place, mat: fixedId, more: false, custom: {}, busy: false };
    const needQty = !qty || !asking;
    const usual = type && !asking ? W.TYPES[type].usual || {} : {};
    Object.entries(usual).forEach(([k, v]) => { if (p.picks[k] === undefined) p.picks[k] = v; });
    const shown = asking && type && !fixedId ? new Set(W.missing(type, p.picks).map((g) => g.key)) : null;
    const clear = () => p.own || fixedId || !p.type || !W.missing(p.type, p.picks).length;
    let f = null, drawing = 0;

    const opt = (attrs, on, text) => `<button type="button" class="${on ? '' : 'secondary'}" ${attrs} aria-pressed="${!!on}">${escapeHtml(text)}</button>`;
    function group(g) {
      const v = p.picks[g.key], known = g.options.some(([o]) => String(o) === String(v));
      const custom = g.custom && (s.custom[g.key] || (v !== undefined && !known));
      return `<div class="gear-ask"><b>${escapeHtml(g.label)}</b><div class="gear-opts">${g.options.map(([o, l], i) => opt(`data-key="${g.key}" data-i="${i}"`, !custom && String(o) === String(v), l)).join('')}
        ${g.custom ? opt(`data-custom="${g.key}"`, custom, 'Custom') : ''}${custom ? `<input data-own="${g.key}" ${g.custom === 'number' ? 'type="number" inputmode="decimal" min="0" step="any"' : 'placeholder="e.g. 7C+E"'} aria-label="${escapeHtml(g.label)}" value="${escapeHtml(v === undefined ? '' : v)}" />` : ''}</div></div>`;
    }
    function draw() {
      const list = p.type && !fixedId ? groups(p.type, p.picks, tile).filter((g) => !shown || shown.has(g.key)) : [];
      const places = !asking && opts.places ? opts.places() : null;
      host.innerHTML = `${list.map(group).join('')}
        ${needQty ? `<div class="gear-ask"><b>${escapeHtml(p.type ? W.askQty(p.type) : unit === 'm' ? 'How many metres' : 'How many')}</b><div class="gear-qty"><button type="button" class="secondary" data-step="-1" aria-label="One less">&minus;</button><input data-qty type="number" inputmode="decimal" min="0" step="any" value="${escapeHtml(s.qty)}" aria-label="How many" /><button type="button" class="secondary" data-step="1" aria-label="One more">+</button></div></div>` : ''}
        ${places ? `<div class="gear-ask"><b>From</b><div class="gear-opts gear-from">${places.map((x) => opt(`data-place="${escapeHtml(x.key)}"`, x.key === s.place, x.label)).join('')}</div></div>` : ''}
        <div class="gear-found"></div>${asking && !needQty && !s.byHand ? '' : '<button type="button" class="gear-add" data-add></button>'}`;
      follow();
    }
    // The Stock item and the button, kept up with every tap and key
    async function follow() {
      const now = ++drawing;
      const kindToo = asking && p.type === 'cable' && !p.picks.kind;
      const btn = host.querySelector('[data-add]');
      if (btn && !btn.textContent) { btn.disabled = true; btn.textContent = 'Add'; }
      f = clear() && !fixedId && (p.own || p.type) ? await fits(p, opts, s.place) : null;
      if (now !== drawing || !host.isConnected) return;
      // no such cable in Stock and nobody said flat or orange: that is what is missing
      if (kindToo && f && !f.all.length && shown && !shown.has('kind')) { shown.add('kind'); draw(); return; }
      const box = host.querySelector('.gear-found');
      if (!f || (kindToo && !f.all.length)) box.innerHTML = '';
      else {
        if (s.mat && s.mat !== 'new' && !f.all.some((m) => m.id === s.mat)) s.mat = null;
        const on = s.mat === 'new' ? null : f.all.find((m) => m.id === s.mat) || f.one;
        if (on && !s.more) box.innerHTML = `<div class="hit"><b>Found in Stock</b>${escapeHtml(on.name)}<br><button type="button" class="gear-link" data-more>Not this one? Pick another</button></div>`;
        else if (s.mat === 'new' || !f.all.length) box.innerHTML = `<p class="subtitle">Not in Stock yet, that is fine: it goes on as &ldquo;${escapeHtml(newName())}&rdquo; and the office will price it.</p>${f.all.length ? '<button type="button" class="gear-link" data-more>Pick one from Stock</button>' : ''}`;
        else box.innerHTML = `<p>Which one?</p><div class="pick">${f.all.slice(0, 12).map((m) => `<button type="button" class="secondary" data-mat="${m.id}">${escapeHtml(m.name)}</button>`).join('')}<button type="button" class="secondary" data-mat="new">None of these, add it as new</button></div>`;
      }
      if (btn) {
        const lack = !fixedId && p.type ? W.missing(p.type, p.picks)[0] : null;
        btn.disabled = s.busy || !ok();
        btn.textContent = lack ? `Pick ${lack.key === 'gangs' && p.type === 'gpo' ? 'single, double or quad' : `the ${lack.label.split(',')[0].toLowerCase()}`}` : !(s.qty > 0) ? W.askQty(p.type) + '?' : !target() && opts.stock && opts.stock() ? 'Pick which one' : `Add ${fixedId || !(p.own || p.type) ? s.qty : saidAs(p, s.qty)}`;
      }
      if (asking && !needQty && !s.byHand && ok()) add();
    }
    // What it goes on as, null while that is still being asked
    function target() {
      if (fixedId) return { materialId: fixedId, newName: null };
      if (!p.own && !p.type) return { materialId: null, newName: opts.name };
      if (!clear()) return null;
      if (!opts.stock || !opts.stock()) return { materialId: null, newName: nameOf(p) };
      if (!f || s.more) return null;
      const on = s.mat === 'new' ? null : f.all.find((m) => m.id === s.mat) || f.one;
      if (on) return { materialId: on.id, newName: null };
      return s.mat === 'new' || (!f.all.length && !(asking && p.type === 'cable' && !p.picks.kind)) ? { materialId: null, newName: newName() } : null;
    }
    const newName = () => (which && name ? name : nameOf(p)); // what was said that the choices do not cover stays in its name
    const ok = () => s.qty > 0 && !!target();
    async function add() {
      if (s.busy || !ok()) return;
      s.busy = true;
      const text = p.own || p.type ? saidAs(p, s.qty) : `${s.qty} x ${opts.name}`;
      // asked again in lengths: the metres it was said in no longer go with the number
      const counted = p.type === 'cable' ? 'm' : p.type && needQty ? '' : unit;
      let on = false;
      try { on = (await opts.add({ ...target(), qty: Number(s.qty), unit: counted, place: s.place, text })) !== false; } catch (err) { showToast(friendlyError(err), { error: true }); }
      if (on) { done(); return; }
      s.busy = false; s.byHand = true;
      if (host.isConnected) draw();
    }
    function pick(key, value) {
      if (value === undefined || value === '') delete p.picks[key]; else p.picks[key] = value;
      s.mat = null; s.more = false;
      if (key !== 'kind' || p.type !== 'cable') return;
      // another kind of cable has its own cores and colours
      const asks = groups(p.type, p.picks, tile);
      for (const k of ['cores', 'colour', 'cat', 'size']) {
        const g = asks.find((x) => x.key === k);
        const v = p.picks[k], other = k === 'cores' && g && !g.options.some(([o]) => o === v) && (!g.custom || /^([234]C\+E|Twin|Single)$/.test(v));
        if (!g || other) { delete p.picks[k]; delete s.custom[k]; }
      }
      if (shown) W.missing(p.type, p.picks).forEach((g) => shown.add(g.key));
    }
    host.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const d = b.dataset;
      if (d.key) {
        const g = groups(p.type, p.picks, tile).find((x) => x.key === d.key), v = g.options[d.i][0];
        s.custom[d.key] = false;
        // a second tap takes a choice that does not have to be made back off
        pick(d.key, !g.need && String(p.picks[d.key]) === String(v) ? undefined : v);
        draw();
      } else if (d.custom) { s.custom[d.custom] = true; s.byHand = true; pick(d.custom, undefined); draw(); host.querySelector(`[data-own="${d.custom}"]`).focus(); }
      else if (d.step) { s.qty = Math.max(1, (Number(s.qty) || 0) + Number(d.step)); host.querySelector('[data-qty]').value = s.qty; follow(); }
      else if (d.place) { s.place = d.place; draw(); }
      else if ('more' in d) { s.more = true; s.mat = null; follow(); }
      else if (d.mat) { s.mat = d.mat; s.more = false; follow(); }
      else if ('add' in d) add();
    });
    host.addEventListener('input', (e) => {
      const d = e.target.dataset;
      if ('qty' in d) s.qty = e.target.value === '' ? '' : Math.max(0, Number(e.target.value) || 0);
      else if (d.own) {
        const v = e.target.value.trim(), g = groups(p.type, p.picks, tile).find((x) => x.key === d.own);
        s.custom[d.own] = true;
        const cores = v.toUpperCase().replace(/\s+/g, '').replace(/^(\d+)(?:C(?:ORES?)?)?(?:(?:\+|&|AND)?E(?:ARTH)?)$/, '$1C+E').replace(/^(\d+)(?:C(?:ORES?)?)?$/, '$1C');
        pick(d.own, g.custom === 'number' ? (Number(v) > 0 ? Number(v) : undefined) : v ? cores : undefined);
      } else return;
      follow();
    });
    draw();
  }

  // Escape shuts this window and not the one behind it
  function escapes(overlay) {
    const keys = (e) => {
      if (!overlay.isConnected) { document.removeEventListener('keydown', keys, true); return; }
      if (e.key === 'Escape' && overlay.style.visibility !== 'hidden') { e.stopImmediatePropagation(); overlay.remove(); }
    };
    document.addEventListener('keydown', keys, true);
  }

  function card(el, ask, opts) {
    el.className = 'gear-card';
    el.innerHTML = `<header><b>${escapeHtml(ask.words)}</b><button type="button" class="secondary" data-drop aria-label="Take ${escapeHtml(ask.words)} off">&times;</button></header><div></div>`;
    el.querySelector('[data-drop]').addEventListener('click', () => opts.drop());
    form(el.lastElementChild, { ...ask, fixedId: ask.materialId || null, asking: true }, { ...opts, name: ask.name }, () => {});
  }

  function open(tile, opts) {
    const overlay = openModal(`<div class="gear-head">${icon(tile.t || 'own')}<h2>${escapeHtml(labelOf(tile))}</h2><button type="button" class="secondary" data-back>Back</button></div><div></div>`, { maxWidth: 480, zIndex: 300 });
    overlay.querySelector('[data-back]').addEventListener('click', () => overlay.remove());
    escapes(overlay);
    // out of the way while the part goes on: which drum is asked underneath it
    const add = async (part) => { overlay.style.visibility = 'hidden'; try { return await opts.add(part); } finally { overlay.style.visibility = ''; } };
    form(overlay.querySelector('.card').lastElementChild, { tile, own: tile.own || null, type: tile.t || null, place: opts.place ? opts.place() : null }, { ...opts, add }, () => overlay.remove());
  }

  // ---------- the tiles ----------
  function list(el, opts) {
    const d = { el, draw() {
      const recent = opts.recent ? opts.recent() : [];
      el.innerHTML = `<div class="gear-grid">${tiles().map((x, i) => `<button type="button" class="secondary" data-tile-i="${i}">${icon(x.t || 'own')}<span>${escapeHtml(labelOf(x))}</span></button>`).join('')}</div>
        <button type="button" class="gear-link" data-edit>Edit tiles</button>
        ${recent.length ? `<div class="gear-found"><p class="subtitle">Recent</p><div class="pick">${recent.map((m) => `<button type="button" class="secondary" data-recent="${m.id}">${escapeHtml(m.name)}</button>`).join('')}</div></div>` : ''}`;
    } };
    draws.add(d);
    d.draw();
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tileI) open(tiles()[b.dataset.tileI], opts);
      else if (b.dataset.recent) opts.add({ materialId: b.dataset.recent, newName: null, qty: 1, unit: '', place: opts.place() });
      else if ('edit' in b.dataset) edit();
    });
    return d.draw;
  }

  // ---------- Edit tiles: drag, remove, add, their own sizes ----------
  async function edit() {
    try { await Promise.all([loadJsOnce('/js/home-edit.js?v=2', () => typeof homeDragRows === 'function'), loadJsOnce('/js/motion.js?v=3', () => typeof dragTilt === 'function')]); } catch (err) { showToast(friendlyError(err), { error: true }); return; }
    const overlay = openModal(`
      <div class="gear-head"><h2>Edit tiles</h2><button type="button" class="secondary btn-sm" data-standard>Back to standard</button></div>
      <p class="subtitle" style="margin:4px 0 0;">Yours only, on every phone and laptop you use. It saves by itself.</p>
      <div class="gear-new"><input placeholder="Add your own, e.g. Cable ties" aria-label="Add your own tile" maxlength="40" /><button type="button" data-new>+ Add</button></div>
      <div class="gear-opts" data-rest></div>
      <div data-rows></div>
      <div data-msg></div>
      <button type="button" class="gear-add" data-done>Done</button>`, { maxWidth: 480, zIndex: 320 });
    escapes(overlay);
    const $ = (sel) => overlay.querySelector(sel);
    let sizing = null; // the tile whose sizes are open
    const keyOf = (x) => x.t || `own:${encodeURIComponent(x.own)}`; // homeDragRows joins them with commas
    const sizesOf = (x) => { const g = x.t && W.TYPES[x.t].ask({}).find((k) => OWN_SIZES.includes(k.key)); return g ? x.s || g.options.map(([v]) => v) : null; };
    function draw() {
      const now = tiles();
      $('[data-rows]').innerHTML = now.map((x) => `<div class="gear-row he-row" data-key="${escapeHtml(keyOf(x))}"><span class="he-grip" aria-hidden="true">&#9776;</span><span class="he-name">${escapeHtml(labelOf(x))}</span>
        ${sizesOf(x) ? `<button type="button" class="secondary btn-sm" data-sizes>Sizes</button>` : ''}<button type="button" class="secondary btn-sm" data-remove>Remove</button>
        ${sizing === keyOf(x) ? `<input data-list value="${sizesOf(x).join(', ')}" inputmode="text" aria-label="Sizes, with a comma between" />` : ''}</div>`).join('');
      $('[data-rest]').innerHTML = W.STANDARD.filter((t) => !now.some((x) => x.t === t)).map((t) => `<button type="button" class="secondary" data-put="${t}">+ ${escapeHtml(W.TYPES[t].label)}</button>`).join('');
    }
    async function change(next) {
      const saved = save(next);
      draw();
      let failed = null;
      try { await saved; } catch (err) { failed = err; }
      if (!overlay.isConnected) { if (failed) showToast(`Tiles not saved. ${friendlyError(failed)}`, { error: true }); return; }
      $('[data-msg]').innerHTML = failed ? `<div class="error-box">Not saved. ${escapeHtml(friendlyError(failed))}</div>` : '';
      if (failed) draw();
    }
    function addOwn() {
      const input = $('.gear-new input'), own = input.value.trim().replace(/\s+/g, ' ');
      if (!own) { input.focus(); return; }
      input.value = '';
      if (!tiles().some((x) => labelOf(x).toLowerCase() === own.toLowerCase())) change([{ own }, ...tiles()]);
    }
    draw();
    homeDragRows($('[data-rows]'), (keys) => change(keys.map((k) => tiles().find((x) => keyOf(x) === k)).filter(Boolean)));
    $('.gear-new input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addOwn(); } });
    overlay.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const row = b.closest('.gear-row'), key = row && row.dataset.key;
      if ('done' in b.dataset) overlay.remove();
      else if ('standard' in b.dataset) { sizing = null; change(null); }
      else if ('new' in b.dataset) addOwn();
      else if (b.dataset.put) change([...tiles(), { t: b.dataset.put }]);
      else if ('remove' in b.dataset) change(tiles().filter((x) => keyOf(x) !== key));
      else if ('sizes' in b.dataset) { sizing = sizing === key ? null : key; draw(); }
    });
    overlay.addEventListener('change', (e) => {
      if (!('list' in e.target.dataset)) return;
      const key = e.target.closest('.gear-row').dataset.key;
      const s = [...new Set(e.target.value.split(/[\s,]+/).map(Number).filter((n) => n > 0))].slice(0, 16);
      sizing = null;
      change(tiles().map((x) => { if (keyOf(x) !== key) return x; const { s: old, ...rest } = x; return s.length ? { ...rest, s } : rest; }));
    });
  }

  window.gearTiles = { ready, list, card, settled };
})();
