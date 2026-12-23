// Landing on the thing a notification is about (item 209): a feed post or comment (js/feed.js), a reply
// on Updates and ideas (js/report-replies.js).
//   landOn(el)   puts el in the middle of the screen (at the top when it is taller than the screen) and
//                flashes a thick amber ring around it for 2 seconds. Photos and cards above it that are
//                still loading would push it away, so it is held there for a few seconds, or until the
//                person scrolls, taps or types.
// A steady ring for someone who has motion turned off. Loaded with loadJsOnce by the files above.
const LAND_RING_MS = 2000;
const LAND_HOLD_MS = 3000;
let _landStop = () => {};

function landOn(el) {
  _landStop();
  if (!document.getElementById('land-styles')) {
    const st = document.createElement('style');
    st.id = 'land-styles';
    st.textContent = `
      .land-ring { position:relative; }
      .land-ring::after { content:''; position:absolute; inset:-6px; z-index:2; pointer-events:none; border:6px solid #f59e0b; border-radius:16px; box-shadow:0 0 24px 8px rgba(245, 158, 11, 0.6); animation:land-ring 0.5s ease-in-out infinite; }
      @keyframes land-ring { 0%, 55% { opacity:1; } 80% { opacity:0.1; } 100% { opacity:1; } }
      @media (prefers-reduced-motion: reduce) { .land-ring::after { animation:none; } }
    `;
    document.head.appendChild(st);
  }
  el.style.scrollMargin = '80px 0'; // clear of the bar that stays at the top
  const land = () => el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.7 ? 'start' : 'center', behavior: 'instant' });
  const hold = setInterval(land, 100);
  const hands = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const stop = () => { clearInterval(hold); hands.forEach(h => removeEventListener(h, stop, true)); };
  hands.forEach(h => addEventListener(h, stop, { capture: true, passive: true }));
  setTimeout(stop, LAND_HOLD_MS);
  _landStop = stop;
  el.classList.add('land-ring');
  land();
  setTimeout(() => el.classList.remove('land-ring'), LAND_RING_MS);
}
