// Drag to reorder, the one row drag for every list (item 217): task lists and their subtasks, Edit Home and its
// shortcuts, the gear tiles editor, the Jobs list's columns. Finger, mouse or arrow keys, by the six dots on a row.
//   dragRows(list, { row, grip, name, onDrop })   once for each list, for as long as list is on the page: the rows
//     inside it can be drawn again at any time. Returns { busy() }: true while a row is held, when a page
//     should hold back drawing the list again.
//       list    the element whose own children are the rows. A child that is not a row, or is hidden, stays where it
//               is and nothing is moved past it. A row can hold another dragRows list (subtasks in a task)
//       row     what a row matches, '[data-key]' by default. Its data-key says which one it is
//       grip    the part of the row it is held by, '.drag-grip' by default
//       name    the part of the row that swings with the drag (docs/MOTION.md, move 9), if any
//       onDrop(keys, key)   the new order and the one that moved, only when the order has changed
//   dragGrip(label)   the HTML of the six dots, for the row called label
// The other rows move around the one held, which never leaves its place in the page, so the browser keeps following
// the same finger. Held near an edge the list scrolls by itself, then the page. Escape puts the row back.
// Who calls it: js/job-tasks.js, js/home-edit.js, js/gear-tiles.js, js/jobs-columns-panel.js. Writes nothing itself.
// Needs js/motion.js (dragTilt, edgeScroller) and escapeHtml from supabase-client.js.

(function addDragStyle() {
  if (document.getElementById('drag-rows-style')) return;
  const s = document.createElement('style');
  s.id = 'drag-rows-style';
  s.textContent = `
    button.drag-grip { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; min-height: 44px; margin: 0; padding: 0;
      background: none; border: 0; box-shadow: none; color: var(--muted); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none;
      -webkit-touch-callout: none; scroll-margin: 80px 0; }
    .drag-grip svg { width: 10px; height: 16px; fill: currentColor; pointer-events: none; }
    [data-drag-rows].dragging { overflow-anchor: none; }
    [data-drag-rows].dragging > * { animation: none; }
    [data-drag-rows].dragging .drag-grip { cursor: grabbing; }
    [data-drag-rows] > .held { background: var(--surface-2); }`;
  document.head.appendChild(s);
})();

function dragGrip(label) {
  const dots = [2, 8, 14].map((y) => `<circle cx="2" cy="${y}" r="1.6"/><circle cx="8" cy="${y}" r="1.6"/>`).join('');
  return `<button type="button" class="drag-grip" aria-label="Move ${escapeHtml(label)}, arrow keys work too"><svg viewBox="0 0 10 16" aria-hidden="true">${dots}</svg></button>`;
}

function dragRows(list, { row = '[data-key]', grip = '.drag-grip', name = '', onDrop }) {
  let held = null; // { row, id, was, next, y, tilt, edge }
  list.dataset.dragRows = '';
  const order = () => [...list.children].filter((r) => r.matches(row)).map((r) => r.dataset.key);
  // the row of this list that target's grip moves; null for a grip of a list inside one of its rows
  function rowOf(target) {
    const g = target.closest(grip);
    return g && g.closest('[data-drag-rows]') === list ? [...list.children].find((r) => r.matches(row) && r.contains(g)) : null;
  }
  const canPass = (r) => r && r.matches(row) && r.offsetHeight > 0;
  const middle = (r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2; };

  // Everything around the list that scrolls up and down, innermost first, then the page. Over the page (a popup or
  // a side sheet) the page behind stays still and nothing covers it.
  function around() {
    const boxes = [];
    for (let el = list; el && el !== document.body; el = el.parentElement) {
      const css = getComputedStyle(el);
      if (/auto|scroll/.test(css.overflowY) && el.scrollHeight > el.clientHeight) boxes.push(el);
      if (css.position === 'fixed') return { boxes, view: null };
    }
    return { boxes: [...boxes, document.scrollingElement], view: inSight };
  }
  // What a person can see: under the top bar and the heading of the tile the list is in, which stay at the top
  // of the screen, and above the job page's bar on a phone (js/job-quick-bar.js)
  function inSight() {
    const over = [...document.querySelectorAll('.topbar, .ht-head')].filter((el) => el.parentElement.contains(list));
    const dock = document.getElementById('jqb-dock');
    return {
      top: Math.max(0, ...over.map((el) => el.getBoundingClientRect().bottom)),
      bottom: dock && dock.offsetHeight ? dock.getBoundingClientRect().top : window.innerHeight,
    };
  }

  // Passing the middle of a neighbour swaps the two. The middle it has to pass to come back is always further
  // away, whatever their heights, so a still finger never swaps them back and forth.
  function aim() {
    for (let r = held.row.nextElementSibling; canPass(r) && held.y > middle(r); r = held.row.nextElementSibling) list.insertBefore(r, held.row);
    for (let r = held.row.previousElementSibling; canPass(r) && held.y < middle(r); r = held.row.previousElementSibling) held.row.after(r);
  }
  function move(e) {
    if (e.pointerId !== held.id) return;
    if (held.row.parentElement !== list) { end(false); return; } // drawn again under the finger
    held.y = e.clientY;
    if (held.tilt) held.tilt(e.clientY / 3); // a wide row: a third of the lean a card gets
    aim();
    held.edge.at(e.clientX, e.clientY);
  }
  const up = (e) => { if (e.pointerId === held.id) end(true); };
  const cancel = (e) => { if (e.pointerId === held.id) end(false); };
  function key(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation(); // the popup it is in stays open
    window.addEventListener('pointerup', noClick, { capture: true, once: true });
    end(false);
  }
  const events = [['pointermove', move], ['pointerup', up], ['pointercancel', cancel], ['keydown', key]];

  // The click that follows a drag must not open the row under it
  function noClick() {
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, true), 80);
  }
  function end(keep) {
    const h = held;
    held = null;
    h.edge.stop();
    events.forEach(([type, fn]) => window.removeEventListener(type, fn, true));
    h.row.classList.remove('held');
    list.classList.remove('dragging');
    noClick();
    if (h.row.parentElement !== list) return;
    if (!keep) { if (!h.next || h.next.parentElement === list) list.insertBefore(h.row, h.next); return; }
    const now = order();
    if (now.some((k, i) => k !== h.was[i])) onDrop(now, h.row.dataset.key);
  }

  list.addEventListener('pointerdown', (e) => {
    const r = !held && !e.button && e.isPrimary && rowOf(e.target);
    if (!r) return;
    e.preventDefault();
    e.target.closest(grip).setPointerCapture(e.pointerId);
    const swing = name && r.querySelector(name), { boxes, view } = around();
    held = { row: r, id: e.pointerId, was: order(), next: r.nextElementSibling, y: e.clientY, tilt: swing && dragTilt(swing) };
    held.edge = edgeScroller(boxes, aim, { inOrder: true, view, within: list });
    held.edge.at(e.clientX, e.clientY);
    r.classList.add('held');
    list.classList.add('dragging');
    events.forEach(([type, fn]) => window.addEventListener(type, fn, true));
  });

  list.addEventListener('keydown', (e) => {
    const r = !held && rowOf(e.target);
    if (!r) return;
    if (e.key === 'Enter' || e.key === ' ') e.preventDefault(); // the dots do nothing when pressed
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const past = e.key === 'ArrowUp' ? r.previousElementSibling : r.nextElementSibling;
    if (!canPass(past)) return;
    if (e.key === 'ArrowUp') r.after(past); else list.insertBefore(past, r);
    const moved = r.dataset.key;
    // drawn again by onDrop, now or once it has saved: the dots of the same row, unless the person has gone elsewhere
    const back = () => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const again = [...(list.isConnected ? list : document).querySelectorAll(row)].find((x) => x.dataset.key === moved);
      const g = again && [...again.querySelectorAll(grip)].find((x) => x.closest(row) === again);
      if (g) g.focus({ preventScroll: true });
    };
    const saving = onDrop(order(), moved);
    back();
    if (document.activeElement) document.activeElement.scrollIntoView({ block: 'nearest' });
    Promise.resolve(saving).finally(back);
  });

  return { busy: () => !!held };
}
