// The Edit Home panel (item 180), opened by the pencil on Home: the order of the sections (on a phone
// only: a laptop shows them all side by side) and the person's shortcuts (drag, Remove, Add). Every
// change saves by itself and Home behind follows; Done closes it. Sections move, they cannot be hidden.
//   openHomeEdit({ items, shortcuts, onShortcuts })   items: the pages this role may have as a tile
//     (MAIN_NAV_ITEMS rows), shortcuts: the keys showing now, onShortcuts(): redraw the tiles
// Who calls it: home.html, which fetches it when the pencil is pressed. Needs supabase-client.js
// (openModal, escapeHtml, friendlyError, setMyHomeShortcuts), js/home-tiles.js and js/motion.js (dragTilt).
// Writes profiles.home_shortcuts and, through homeTiles.setOrder, profiles.ui_prefs.home_tiles.

// Drag a row by its handle, with a finger or a mouse. The other rows move around the one held, so it
// never leaves the page and the browser keeps following the same finger. onDrop runs if the order changed.
function homeDragRows(list, onDrop) {
  const order = () => [...list.children].map((r) => r.dataset.key).join();
  let row = null, was = '', tilt = null;
  list.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('.he-grip');
    if (!grip || e.button) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    row = grip.closest('.he-row');
    was = order();
    row.classList.add('held');
    tilt = dragTilt(row.querySelector('.he-name'));
  });
  list.addEventListener('pointermove', (e) => {
    if (!row) return;
    tilt(e.clientY / 3); // a wide row: a third of the lean a card gets
    const past = (r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2; };
    const next = row.nextElementSibling, prev = row.previousElementSibling;
    if (next && e.clientY > past(next)) list.insertBefore(next, row);
    else if (prev && e.clientY < past(prev)) row.after(prev);
    // near the top or bottom of the panel: it scrolls, so a row can go all the way
    const panel = list.closest('.card'), box = panel.getBoundingClientRect();
    if (e.clientY > box.bottom - 40) panel.scrollBy(0, 8); else if (e.clientY < box.top + 40) panel.scrollBy(0, -8);
  });
  const drop = () => {
    if (!row) return;
    row.classList.remove('held');
    row = null;
    if (order() !== was) onDrop(order().split(','));
  };
  list.addEventListener('pointerup', drop);
  list.addEventListener('pointercancel', drop);
}

function openHomeEdit({ items, shortcuts, onShortcuts }) {
  const byKey = Object.fromEntries(items.map((i) => [i.key, i]));
  let mine = shortcuts.filter((k) => byKey[k]);
  let saved = mine, turn = 0, saving = Promise.resolve();
  const sections = homeTiles.isPhone();
  const overlay = openModal(`
    <style>
      .he-row { display:flex; align-items:center; gap:8px; min-height:44px; border-bottom:1px solid var(--border); background:var(--surface); }
      .he-row.held { background:var(--surface-2); }
      .he-grip { cursor:grab; touch-action:none; color:var(--muted); font-size:18px; padding:8px 12px 8px 4px; user-select:none; -webkit-user-select:none; }
      .he-name { flex:1; min-width:0; }
      .he-h { display:flex; justify-content:space-between; align-items:center; margin:14px 0 2px; }
      .he-h h3 { margin:0; font-size:14px; }
    </style>
    <h2>${sections ? 'Edit Home' : 'Edit shortcuts'}</h2>
    <p class="subtitle" style="margin:0;">Drag the handle to change the order. It saves by itself.</p>
    ${sections ? `
      <div class="he-h"><h3>Sections</h3><button type="button" class="secondary btn-sm" id="he-standard">Back to standard</button></div>
      <div id="he-sections"></div>` : ''}
    ${sections ? '<div class="he-h"><h3>Shortcuts</h3></div>' : ''}
    <div id="he-shorts"></div>
    <div id="he-msg"></div>
    <div id="he-add"></div>
    <button type="button" id="he-done" style="margin-top:14px; width:100%; justify-content:center;">Done</button>`, { maxWidth: 480, zIndex: 200, closeOnBackdrop: true });
  const $ = (sel) => overlay.querySelector(sel);
  const row = (key, name, side = '') => `
    <div class="he-row" data-key="${key}"><span class="he-grip" aria-hidden="true">&#9776;</span><span class="he-name">${name}</span>${side}</div>`;
  const label = (i) => `${i.icon ? i.icon + ' ' : ''}${i.label}`;
  const say = (err) => { $('#he-msg').innerHTML = err ? `<div class="error-box">Not saved. ${escapeHtml(friendlyError(err))}</div>` : ''; };

  function drawSections() {
    if (!sections) return;
    $('#he-sections').innerHTML = homeTiles.order().map((k) => row(k, escapeHtml(document.querySelector(`.home-tile[data-tile="${k}"]`).dataset.title))).join('');
  }
  async function saveSections(keys) {
    let failed = null;
    try { await homeTiles.setOrder(keys); } catch (err) { failed = err; }
    say(failed);
    if (failed || !keys) drawSections();
  }

  function drawShorts() {
    $('#he-shorts').innerHTML = mine.length
      ? mine.map((k) => row(k, label(byKey[k]), `<button type="button" class="secondary btn-sm" data-remove="${k}">Remove</button>`)).join('')
      : '<p class="subtitle">Nothing shown yet.</p>';
    const rest = items.filter((i) => !mine.includes(i.key));
    $('#he-add').innerHTML = rest.length ? `<div class="he-h"><h3>Add</h3></div>${rest.map((i) => `
      <div class="he-row"><span class="he-name">${label(i)}</span><button type="button" class="secondary btn-sm" data-add="${i.key}">+ Add</button></div>`).join('')}` : '';
  }
  // Saves go one after the other. A failed one puts back what is really saved and says why, unless
  // there has been another change since. The tiles on Home only ever show what was saved.
  function saveShorts(keys) {
    const now = ++turn;
    mine = keys;
    drawShorts();
    saving = saving.then(() => setMyHomeShortcuts(keys)).then(() => { saved = keys; }, (err) => err).then((failed) => {
      if (now !== turn) return;
      if (failed) { mine = saved; drawShorts(); }
      say(failed);
      onShortcuts();
    });
  }

  drawSections();
  drawShorts();
  if (sections) {
    homeDragRows($('#he-sections'), saveSections);
    $('#he-standard').addEventListener('click', () => saveSections(null));
  }
  homeDragRows($('#he-shorts'), saveShorts);
  overlay.addEventListener('click', (e) => {
    const { add, remove } = e.target.dataset;
    if (add) saveShorts([...mine, add]);
    if (remove) saveShorts(mine.filter((k) => k !== remove));
  });
  $('#he-done').addEventListener('click', () => overlay.remove());
}
