// Shared motion moves (docs/MOTION.md), the JS half of public/css/motion.css. Any page that loads
// both can use them (dragTilt needs this file only). Plain functions, no state, nothing written.
//   movePill(pill, bar, el, was, now)  move 4, tab pill glide: slides the .te-pill in a tab bar
//     onto the chosen tab el. was and now are the old and new tab positions (0, 1, 2, ...), so the
//     leading edge moves first in whichever direction it goes. Call it with was = now to place it.
//   magnet(btn)  move 3, magnetic button: the button leans toward the cursor and its label leans
//     further. For the main button on a page; does nothing on a phone, which has no cursor.
//   growFrom(el, x, y)  move 7, origin-aware: replays the .te-grow animation on el so it grows from
//     the point x, y (screen pixels, as clientX and clientY) that was tapped, or from its top right corner when none is given.
//   dragTilt(el)  move 9, velocity tilt: returns tilt(x), to call with clientX on every move of a drag.
//     el leans the way it is going, further the faster it goes, and hangs straight when held still.

function movePill(pill, bar, el, was, now) {
  if (!el) return;
  pill.className = `te-pill ${now >= was ? 'fwd' : 'back'}`;
  const h = bar.getBoundingClientRect(), r = el.getBoundingClientRect();
  pill.style.top = `${r.top - h.top + bar.scrollTop}px`;
  pill.style.left = `${r.left - h.left + bar.scrollLeft}px`;
  pill.style.bottom = `${h.bottom - r.bottom - bar.scrollTop}px`;
  pill.style.right = `${h.right - r.right - bar.scrollLeft}px`;
}

function growFrom(el, x, y) {
  const r = el.getBoundingClientRect();
  const inside = (v, max) => Math.max(0, Math.min(max, v));
  el.style.transformOrigin = x == null ? 'top right' : `${inside(x - r.left, r.width)}px ${inside(y - r.top, r.height)}px`;
  el.classList.remove('in');
  void el.offsetWidth; // restart the animation
  el.classList.add('in');
}

function dragTilt(el) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  let lastX = null, lastT = 0, rest = 0;
  el.style.transition = 'transform .18s ease-out';
  return (x) => {
    const now = performance.now();
    if (lastX !== null) el.style.transform = `rotate(${Math.max(-7, Math.min(7, (x - lastX) / Math.max(8, now - lastT) * 5))}deg)`;
    lastX = x; lastT = now;
    clearTimeout(rest);
    rest = setTimeout(() => { el.style.transform = ''; }, 80);
  };
}

function magnet(btn) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const label = document.createElement('span');
  label.style.display = 'inline-block';
  label.append(...btn.childNodes);
  btn.append(label);
  btn.style.transition = label.style.transition = 'transform .18s ease-out';
  const lean = (x, y) => {
    btn.style.transform = `translate(${x * 6}px, ${y * 4}px)`;
    label.style.transform = `translate(${x * 4}px, ${y * 3}px)`;
  };
  btn.addEventListener('pointermove', (e) => {
    const r = btn.getBoundingClientRect();
    lean((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
  });
  btn.addEventListener('pointerleave', () => lean(0, 0));
}
