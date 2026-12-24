// Zoom in the photo viewer (item 167). openPhotoLightbox in supabase-client.js loads this the first time a
// photo is opened, so every place that shows a photo gets it and no page is heavier for it.
//   Laptop: the wheel zooms where the pointer is, double click zooms in or back to fit, drag moves the
//   photo, and minus, plus and Fit sit in the top left corner.
//   Phone: pinch zooms the photo (not the page), double tap zooms in or back to fit, drag moves it.
// wirePhotoZoom(overlay) returns:
//   photo(img)   the photo now showing: starts at fit, and puts the buttons back after a redraw
//   used()       true when the touch or drag just made moved or zoomed the photo: not a swipe, not a tap to close
// Transform only, never the layout. The PDF viewer and Mark up scroll a page instead and keep their own
// zoom (wirePinchZoom in supabase-client.js). Reads and writes no tables.
function wirePhotoZoom(overlay) {
  const MAX = 5, DOUBLE = 2.5, STEP = 1.5;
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
  function zoomTo(to, from, at = from, ease = false) {
    to = Math.min(MAX, Math.max(1, Math.round(to * 1e4) / 1e4)); // rounded, so zooming back out lands on exactly 1
    const o = overlay.getBoundingClientRect();
    const cx = o.left + img.offsetLeft + img.offsetWidth / 2, cy = o.top + img.offsetTop + img.offsetHeight / 2;
    x = at[0] - cx - (from[0] - cx - x) * to / scale;
    y = at[1] - cy - (from[1] - cy - y) * to / scale;
    scale = to;
    show(ease);
  }
  const middle = () => { const o = overlay.getBoundingClientRect(); return [o.left + o.width / 2, o.top + o.height / 2]; };
  const inOrFit = (at) => zoomTo(scale > 1 ? 1 : DOUBLE, at, at, true);

  function measure() {
    const p = [...fingers.values()];
    if (!p.length) return null;
    if (p.length === 1) return { mid: p[0], spread: 0 };
    return { mid: [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], spread: Math.max(1, Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])) };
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
      zoomTo(fingers.size > 1 ? scale * now.spread / last.spread : scale, last.mid, now.mid);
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

  // The photo's box changes when it loads and when the phone turns: keep it in reach.
  const resized = new ResizeObserver(() => show(false));

  return {
    used: () => used,
    photo(el) {
      resized.disconnect();
      img = el;
      scale = 1; x = y = 0; downs = 0;
      fingers.clear(); lastTap = tap = null;
      bar = null;
      if (hasMouse.matches) {
        bar = document.createElement('div');
        bar.style.cssText = 'position:absolute; top:calc(env(safe-area-inset-top, 0px) + 12px); left:12px; display:flex; gap:6px;';
        const btn = 'justify-content:center; background:rgba(51,65,85,0.8); color:#fff; border:none; height:36px; min-width:36px; padding:0 10px; border-radius:8px; font-size:16px; cursor:pointer;';
        bar.innerHTML = `<button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out" style="${btn}">&minus;</button>
          <button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in" style="${btn}">+</button>
          <button type="button" data-zoom="fit" title="Back to the whole photo" style="${btn} font-size:13px;">Fit</button>`;
        bar.addEventListener('click', (e) => {
          const b = e.target.closest('[data-zoom]');
          if (!b) return;
          zoomTo({ in: scale * STEP, out: scale / STEP, fit: 1 }[b.dataset.zoom], middle(), middle(), true);
        });
        overlay.appendChild(bar);
      }
      whoPinches();
      resized.observe(img);
      show(false);
    },
  };
}
