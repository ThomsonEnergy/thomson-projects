// Shared motion moves (docs/MOTION.md), the JS half of public/css/motion.css. Any page that loads
// both can use them; first used by build-board.html. Plain functions, no state, nothing written.
//   movePill(pill, bar, el, was, now)  move 4, tab pill glide: slides the .te-pill in a tab bar
//     onto the chosen tab el. was and now are the old and new tab positions (0, 1, 2, ...), so the
//     leading edge moves first in whichever direction it goes. Call it with was = now to place it.
//   growFrom(el, x, y)  move 7, origin-aware: replays the .te-grow animation on el so it grows from
//     the point x, y (screen pixels, as clientX and clientY) that was tapped, or from its top right corner when none is given.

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
