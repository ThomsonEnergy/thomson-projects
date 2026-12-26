// Shared motion moves (docs/MOTION.md), the JS half of public/css/motion.css. Any page that loads
// both can use them (dragTilt needs this file only). Plain functions, no state, nothing written.
//   movePill(pill, bar, el, was, now)  move 4, tab pill glide: slides the .te-pill in a tab bar
//     onto the chosen tab el. was and now are the old and new tab positions (0, 1, 2, ...), so the
//     leading edge moves first in whichever direction it goes. Call it with was = now to place it.
//   btnProgress(btn)  move 6, button to progress: the button becomes the bar while its work runs and cannot be
//     pressed twice. Returns { step(text, fraction), done(text), fail() }: step on each part of the work
//     (fraction 0 to 1), done fills it, holds a moment and turns the button back (await it before closing the
//     panel), fail turns it back at once so it can be pressed again.
//   magnet(btn)  move 3, magnetic button: the button leans toward the cursor and its label leans
//     further. For the main button on a page; does nothing on a phone, which has no cursor.
//   growFrom(el, x, y)  move 7, origin-aware: replays the .te-grow animation on el so it grows from
//     the point x, y (screen pixels, as clientX and clientY) that was tapped, or from its top right corner when none is given.
//   dragTilt(el)  move 9, velocity tilt: returns tilt(x), to call with clientX on every move of a drag.
//     el leans the way it is going, further the faster it goes, and hangs straight when held still.
//   edgeScroller(boxes, onScrolled, opts)  the other half of move 9: a drag held near an edge scrolls by itself, finger
//     still or not, faster the closer to it. Returns { at(clientX, clientY), stop() }: at() on every move of the drag,
//     stop() at its end. onScrolled runs after each step, to redraw under a still pointer. boxes: what scrolls (the
//     page is document.scrollingElement), all of them and both ways (the Schedule), or with opts:
//       inOrder  up and down, one box at a time: the first (list them innermost first) that can still move
//       across   sideways only (the job plan)
//       view()   { top, bottom, left, right }, any of them: the part of the screen in sight, box edges are clipped to it
//       within   the element the drag stays inside: nothing scrolls once its end is there

function movePill(pill, bar, el, was, now) {
  if (!el) return;
  pill.className = `te-pill ${now >= was ? 'fwd' : 'back'}`;
  const h = bar.getBoundingClientRect(), r = el.getBoundingClientRect();
  pill.style.top = `${r.top - h.top + bar.scrollTop}px`;
  pill.style.left = `${r.left - h.left + bar.scrollLeft}px`;
  pill.style.bottom = `${h.bottom - r.bottom - bar.scrollTop}px`;
  pill.style.right = `${h.right - r.right - bar.scrollLeft}px`;
}

function btnProgress(btn) {
  const was = [...btn.childNodes], minWidth = btn.style.minWidth;
  const rest = document.createElement('span'), text = document.createElement('span');
  rest.className = 'te-progress-rest';
  text.className = 'te-progress-text';
  text.textContent = btn.textContent;
  btn.style.minWidth = `${btn.offsetWidth}px`; // shorter words do not shrink it
  btn.disabled = true;
  btn.classList.add('te-progress');
  btn.replaceChildren(rest, text);
  void rest.offsetWidth; // so the first step slides
  const back = () => {
    btn.replaceChildren(...was);
    btn.classList.remove('te-progress');
    btn.style.minWidth = minWidth;
    btn.disabled = false;
  };
  const step = (words, fraction) => {
    text.textContent = words;
    rest.style.transform = `translateX(${Math.max(0, Math.min(1, fraction)) * 100}%)`;
  };
  return {
    step,
    done(words = 'Done') { step(words, 1); return new Promise((ok) => setTimeout(() => { back(); ok(); }, 500)); },
    fail: back,
  };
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

function edgeScroller(boxes, onScrolled, { inOrder = false, across = false, view = null, within = null } = {}) {
  const ZONE = 56, MAX = across ? 8 : 22;
  const MEANT = 40; // the Schedule goes sideways only once the drag has: straight down to another person must not change the day
  const TURN = 8; // one way: only towards where it last moved, so a row picked up beside an edge can leave it
  let x = 0, y = 0, raf = null, fromX = null, low = 0, high = 0;
  const pull = (depth, zone = ZONE) => Math.ceil(Math.min(1, depth / zone) * MAX);
  const isPage = (el) => el === document.scrollingElement;
  function bothWays(el) {
    const r = isPage(el) ? { top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth } : el.getBoundingClientRect(), top = el.scrollTop, left = el.scrollLeft;
    if (y < r.top + ZONE) el.scrollTop = top - pull(r.top + ZONE - y);
    else if (y > r.bottom - ZONE) el.scrollTop = top + pull(y - (r.bottom - ZONE));
    if (x < r.left + ZONE && fromX - x > MEANT) el.scrollLeft = left - pull(r.left + ZONE - x);
    else if (x > r.right - ZONE && x - fromX > MEANT) el.scrollLeft = left + pull(x - (r.right - ZONE));
    return el.scrollTop !== top || el.scrollLeft !== left;
  }
  const [start, end, scroll, border, size] = across ? ['left', 'right', 'scrollLeft', 'clientLeft', 'clientWidth'] : ['top', 'bottom', 'scrollTop', 'clientTop', 'clientHeight'];
  function oneWay(el) {
    const at = across ? x : y, was = el[scroll], v = (view && view()) || {};
    // the part in sight, inside its border and scroll bar
    const edge = isPage(el) ? 0 : el.getBoundingClientRect()[start] + el[border];
    const from = Math.max(edge, v[start] ?? edge), to = Math.min(edge + el[size], v[end] ?? Infinity);
    const zone = Math.min(ZONE, (to - from) / 3); // a small box keeps a still middle
    if (zone < 8) return false; // out of sight
    let by = at < from + zone && high - at > TURN ? -pull(from + zone - at, zone) : at > to - zone && at - low > TURN ? pull(at - to + zone, zone) : 0;
    const w = by && within && within !== el && within.getBoundingClientRect();
    if (w) by = by < 0 ? Math.max(by, Math.min(0, w[start] - (across ? from : Math.max(at, from)))) : Math.min(by, Math.max(0, w[end] - (across ? to : Math.min(at, to))));
    el[scroll] = was + by;
    return el[scroll] !== was;
  }
  function step() {
    const here = boxes.filter((el) => el && el.isConnected);
    if (!here.length) { raf = null; return; } // closed or drawn again
    const moved = inOrder || across ? here.some(oneWay) : here.map(bothWays).some(Boolean);
    if (moved) onScrolled();
    raf = requestAnimationFrame(step);
  }
  return {
    at(px, py) {
      if (fromX === null) fromX = px;
      x = px; y = py;
      const at = across ? x : y;
      if (raf) { low = Math.min(low, at); high = Math.max(high, at); } else { low = high = at; raf = requestAnimationFrame(step); }
    },
    stop() { if (raf) cancelAnimationFrame(raf); raf = null; },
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
