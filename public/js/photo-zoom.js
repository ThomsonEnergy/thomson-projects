// Zoom in the photo viewer (item 167). openPhotoLightbox in supabase-client.js loads this the first time a
// photo is opened, so every place that shows a photo gets it and no page is heavier for it. The client portal's own viewer
// (js/portal.js) uses it too.
//   Laptop: the wheel zooms where the pointer is, double click zooms in or back to fit, drag moves the
//   photo, and minus, plus and Fit sit in the top left corner.
//   Phone: pinch zooms the photo (not the page), double tap zooms in or back to fit, drag moves it.
// wirePhotoZoom(overlay) returns:
//   photo()      call after each redraw: picks up the photo now showing, starts it at fit, puts the buttons back
//   used()       true when the touch or drag just made moved or zoomed the photo: not a swipe, not a tap to close
// Transform only, never the layout. The PDF viewer and Mark up scroll a page instead and keep their own
// zoom (wirePinchZoom in supabase-client.js). Reads and writes no tables.
function wirePhotoZoom(overlay) {
  const MAX = 20, DOUBLE = 2.5, STEP = 1.5;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hasMouse = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const fingers = new Map(); // pointerId -> [x, y], the ones that started on the photo or the dark area
  let img = null, bar = null;
  let scale = 1, x = 0, y = 0;   // the photo's transform, from its own centre
  let last = null;               // { mid, spread } at the previous move
  let used = false;
  let tap = null, lastTap = null; // { at, x, y } for the double tap
  let byMouse = false, downs = 0; // presses on this photo, so a double clicked thumbnail does not zoom it

  // A page someone had already pinched bigger keeps the browser's own pinch, so they can get back out.
  const pageZoomed = () => !!window.visualViewport && visualViewport.scale > 1.01;
  function whoPinches() {
    if (!overlay.isConnected) window.visualViewport?.removeEventListener('resize', whoPinches);
    else overlay.style.touchAction = pageZoomed() ? 'pan-x pan-y pinch-zoom' : 'none';
  }
  window.visualViewport?.addEventListener('resize', whoPinches);

  // As far as the photo can move and still cover the space it had at fit: every corner can be reached
  // and it can never be lost off the side.
  function show(ease) {
    const mx = img.offsetWidth * (scale - 1) / 2, my = img.offsetHeight * (scale - 1) / 2;
    x = Math.min(mx, Math.max(-mx, x));
    y = Math.min(my, Math.max(-my, y));
    img.style.transition = ease && !calm.matches ? 'transform 0.18s ease-out' : 'none';
    img.style.transform = scale > 1 ? `translate(${x}px, ${y}px) scale(${scale})` : '';
    img.style.cursor = scale === 1 ? 'zoom-in' : fingers.size ? 'grabbing' : 'grab';
    if (!bar) return;
    bar.querySelector('[data-zoom="out"]').disabled = bar.querySelector('[data-zoom="fit"]').disabled = scale === 1;
    bar.querySelector('[data-zoom="in"]').disabled = scale === MAX;
  }

  // Zoom to `to`, taking what was under `from` to `at` (the same point unless two fingers moved).
  function zoomTo(to, from, ease = false, at = from) {
    to = Math.min(MAX, Math.max(1, Math.round(to * 1e4) / 1e4)); // rounded, so zooming back out lands on exactly 1
    const o = overlay.getBoundingClientRect();
    const cx = o.left + img.offsetLeft + img.offsetWidth / 2, cy = o.top + img.offsetTop + img.offsetHeight / 2;
    x = at[0] - cx - (from[0] - cx - x) * to / scale;
    y = at[1] - cy - (from[1] - cy - y) * to / scale;
    scale = to;
    show(ease);
  }
  const middle = () => { const o = overlay.getBoundingClientRect(); return [o.left + o.width / 2, o.top + o.height / 2]; };
  const inOrFit = (at) => zoomTo(scale > 1 ? 1 : DOUBLE, at, true);

  function measure() {
    const [a, b = a] = fingers.values(); // one finger: its own middle, spread always 1
    return a && { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], spread: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) };
  }

  // Capture phase: used() is right by the time the viewer's own swipe handler asks.
  overlay.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) { fingers.clear(); used = e.button > 0; tap = null; byMouse = e.pointerType === 'mouse'; }
    if (e.button || e.target.closest('button, input, textarea') || pageZoomed()) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (e.target === img) downs++;
    if (fingers.size > 1) { used = true; tap = null; }
    else if (e.target === img) tap = { at: e.timeStamp, x: e.clientX, y: e.clientY };
    last = measure();
  }, true);
  overlay.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    if (e.pointerType === 'mouse' && !e.buttons) { lift(e); return; } // let go outside the window
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) tap = null;
    const now = measure();
    if (fingers.size > 1 || scale > 1) {
      if (!tap) used = true;
      zoomTo(scale * now.spread / last.spread, last.mid, false, now.mid);
    }
    last = now;
  }, true);
  function lift(e) {
    if (!fingers.delete(e.pointerId)) return;
    last = measure();
    if (!last && scale < 1.03) scale = 1; // as good as fit: the next drag is a swipe again
    show(false);
  }
  overlay.addEventListener('pointercancel', (e) => { tap = null; lift(e); }, true);
  overlay.addEventListener('pointerup', (e) => {
    lift(e);
    if (byMouse) return; // a mouse has dblclick, with the person's own double click speed
    const second = tap && lastTap && tap.at - lastTap.at < 350 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 40;
    if (second) { used = true; inOrFit([tap.x, tap.y]); }
    lastTap = second ? null : tap;
    tap = null;
  }, true);
  overlay.addEventListener('dblclick', (e) => {
    if (e.target === img && byMouse && downs > 1) inOrFit([e.clientX, e.clientY]);
  });
  overlay.addEventListener('wheel', (e) => {
    if (pageZoomed()) return;
    e.preventDefault(); // also a laptop trackpad's pinch, which would zoom the whole page
    const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    // a trackpad pinch comes as ctrl + many small steps; a ctrl + wheel notch is capped to a normal step
    const turn = e.ctrlKey ? Math.max(-20, Math.min(20, px)) * 0.01 : Math.max(-150, Math.min(150, px)) * 0.002;
    zoomTo(scale * Math.exp(-turn), [e.clientX, e.clientY]);
  }, { passive: false });

  if (hasMouse.matches) {
    bar = document.createElement('div');
    bar.style.cssText = 'position:absolute; top:calc(env(safe-area-inset-top, 0px) + 12px); left:12px; display:flex; gap:6px;';
    const btn = 'type="button" class="secondary" style="justify-content:center; height:36px; min-width:36px; padding:0 10px;"';
    bar.innerHTML = `<button ${btn} data-zoom="out" aria-label="Zoom out" title="Zoom out">&minus;</button>
      <button ${btn} data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button>
      <button ${btn} data-zoom="fit" title="Back to the whole photo">Fit</button>`;
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-zoom]');
      if (b) zoomTo({ in: scale * STEP, out: scale / STEP, fit: 1 }[b.dataset.zoom], middle(), true);
    });
  }

  // The photo's box changes when it loads and when the phone turns: keep it in reach.
  // It also fires when the viewer closes: let go of the page then.
  const resized = new ResizeObserver(() => {
    if (overlay.isConnected) { show(false); return; }
    resized.disconnect();
    whoPinches();
  });

  return {
    used: () => used,
    photo() {
      resized.disconnect();
      img = overlay.querySelector('img');
      scale = 1; x = y = 0; downs = 0;
      fingers.clear(); lastTap = tap = null;
      if (bar) overlay.appendChild(bar);
      whoPinches();
      resized.observe(img);
      show(false);
    },
  };
}
