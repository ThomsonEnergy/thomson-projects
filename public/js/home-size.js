// Home on a computer (item 225): a small grip between two tiles in a column. Dragged up or down, one tile gets
// taller and the other gives up the room. Height only: the columns keep their widths (css/home.css has the
// standard heights, the smallest a tile goes and the look of the grip). Not on a phone (up to 900 px).
//   Arrow keys move it, Home and End go as far as it goes. Double click, or Enter, is back to standard.
//   A tile never goes under its heading and about two lines (min-height in the css), and Waiting on us and
//   My link never get more than what is in them, so no drag leaves an empty box.
//   A tile that hides takes its grip with it (css), and the other one has the room.
// Kept as the upper tile's share of the room the two have (inside their own padding, as flex shares it), in profiles.ui_prefs.home_sizes ({ schedule: 0.4,
// waiting: 0.2 }), so it fits a laptop and a big monitor; a gap at standard has no entry. Saved through
// homeTiles.pref (js/home-tiles.js), which also keeps this device's copy: that one is used at once, so nothing jumps.
// Who calls it: home.html loads it right after js/home-tiles.js. Nothing calls into it.
(function () {
  const STEP = 16;
  const tile = (key) => document.querySelector(`.home [data-tile="${key}"]`);
  const pairs = [
    { key: 'schedule', top: tile('schedule'), bottom: tile('link'), names: 'My schedule and My link' },
    { key: 'waiting', top: document.getElementById('waiting-card'), bottom: tile('attention'), names: 'Waiting on us and Needs attention' },
  ];
  let sizes = {};
  const high = (el) => el.getBoundingClientRect().height;
  const roomOf = (p) => high(p.top) + high(p.bottom);
  const frame = (el) => { const c = getComputedStyle(el); return ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((n, k) => n + parseFloat(c[k]), 0); };
  const smallest = (el) => parseFloat(getComputedStyle(el).minHeight) || 0;

  // How tall all of it is, for the two that stop there; any height for the others
  function whole(el) {
    const box = el.matches('#waiting-card') ? el.querySelector('.wou-rows') : el.matches('[data-tile="link"]') ? el.querySelector('.ht-body') : null;
    return box ? high(el) + box.scrollHeight - box.clientHeight : Infinity;
  }
  // The least and the most the upper tile can be, in pixels
  function ends(p) {
    const room = roomOf(p), least = Math.max(smallest(p.top), room - whole(p.bottom));
    return { room, least, most: Math.max(least, Math.min(room - smallest(p.bottom), whole(p.top))) };
  }
  function show(p, share) {
    [[p.top, share], [p.bottom, 1 - share]].forEach(([el, part]) => {
      el.classList.toggle('sized', !!share);
      if (share) el.style.setProperty('--h', (part * 100).toFixed(2)); else el.style.removeProperty('--h');
    });
    tell(p);
  }
  function tell(p) {
    if (!p.grip.offsetParent) return;
    const { room, least, most } = ends(p), part = (px) => Math.round(px / room * 100);
    p.grip.setAttribute('aria-valuemin', part(least));
    p.grip.setAttribute('aria-valuemax', part(most));
    p.grip.setAttribute('aria-valuenow', part(high(p.top)));
  }
  function apply(saved) {
    sizes = {};
    pairs.forEach((p) => {
      const share = Number((saved || {})[p.key]);
      if (share > 0 && share < 1) sizes[p.key] = share;
      show(p, sizes[p.key]);
    });
  }
  const set = homeTiles.pref('home_sizes', apply);
  function save(p, share) {
    const { [p.key]: old, ...rest } = sizes;
    const next = share ? { ...rest, [p.key]: Number(share.toFixed(4)) } : rest;
    if (!share && !old) { show(p); return; }
    set(Object.keys(next).length ? next : null).catch((err) => showToast(`That height did not save. ${friendlyError(err)}`, { error: true }));
  }
  function shareAt(p, { room, least, most }, px) {
    const top = frame(p.top);
    return Math.min(.98, Math.max(.02, (Math.min(most, Math.max(least, px)) - top) / (room - top - frame(p.bottom))));
  }

  pairs.forEach((p) => {
    const grip = p.grip = document.createElement('div');
    grip.className = 'home-grip';
    grip.tabIndex = 0;
    grip.title = 'Drag to change the heights. Double click for the standard size';
    Object.entries({ role: 'separator', 'aria-orientation': 'horizontal', 'aria-label': `Heights of ${p.names}` }).forEach(([k, v]) => grip.setAttribute(k, v));
    p.top.after(grip);

    let from = null; // the drag that is on: where it started, how far it can go, and the share it is at
    grip.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary) return;
      e.preventDefault(); // no text is picked up on the way
      grip.focus({ preventScroll: true });
      grip.setPointerCapture(e.pointerId);
      from = { y: e.clientY, top: high(p.top), ends: ends(p), share: 0 };
      grip.classList.add('on');
    });
    grip.addEventListener('pointermove', (e) => {
      if (!from || (!from.share && Math.abs(e.clientY - from.y) < 3)) return;
      from.share = shareAt(p, from.ends, from.top + e.clientY - from.y);
      show(p, from.share);
    });
    const letGo = (e) => {
      if (!from) return;
      const { share } = from;
      from = null;
      grip.classList.remove('on');
      if (!share) return;
      if (e.type === 'pointerup') save(p, share); else show(p, sizes[p.key]);
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => grip.addEventListener(ev, letGo));
    grip.addEventListener('dblclick', () => save(p, 0));

    let pause = null; // keys: saved once they stop
    grip.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); clearTimeout(pause); save(p, 0); return; }
      const now = high(p.top), to = { ArrowUp: now - STEP, ArrowDown: now + STEP, Home: 0, End: Infinity }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const share = shareAt(p, ends(p), to);
      show(p, share);
      clearTimeout(pause);
      pause = setTimeout(() => save(p, share), 500);
    });
    new ResizeObserver(() => { if (!from) tell(p); }).observe(p.bottom); // it filled, hid or the window changed
  });

  // This device's copy straight away; homeTiles.loadPrefs checks whose it is once it is known who is logged in
  let copy = null;
  try { copy = JSON.parse(localStorage.getItem('te-home-sizes')); } catch { /* private mode */ }
  apply(copy && copy.k);
})();
