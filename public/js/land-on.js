// Landing on the thing a notification is about (items 209 and 210): a feed post or comment (js/feed.js),
// a reply on Updates and ideas (js/report-replies.js).
//   landOn(el)   puts el in the middle of the screen (at the top when it is taller than the screen) and
//                runs an amber spark once around its edge in 2 seconds, a trail behind it, the box lit.
//                Photos and cards above it that are still loading would push it away, so it is held there
//                for a few seconds, or until the person scrolls, taps or types.
// The sparks are the ones the wires behind the pages throw (js/circuit-background.js), off a moving dot.
// A steady ring for someone who has motion turned off. Loaded with loadJsOnce by the files above.
const LAND_RUN_S = 2;
const LAND_FADE_S = 0.35;
const LAND_HOLD_MS = 3000;
const LAND_TRAIL = 0.42;   // how far behind the dot the trail reaches, as a share of the way round
const LAND_SPARKS = 140;   // a second
let _landStop = () => {};

function landOn(el) {
  _landStop();
  if (!document.getElementById('land-styles')) {
    const st = document.createElement('style');
    st.id = 'land-styles';
    st.textContent = `
      .land-spark { position:fixed; inset:0; width:100%; height:100%; pointer-events:none; z-index:200; }
      @media (prefers-reduced-motion: reduce) {
        .land-ring { position:relative; }
        .land-ring::after { content:''; position:absolute; inset:-6px; z-index:2; pointer-events:none; border:6px solid #f59e0b; border-radius:16px; }
      }
    `;
    document.head.appendChild(st);
  }
  el.style.scrollMargin = '80px 0'; // clear of the bar that stays at the top
  const land = () => el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.7 ? 'start' : 'center', behavior: 'instant' });
  const hold = setInterval(land, 100);
  const hands = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const letGo = () => { clearInterval(hold); hands.forEach(h => removeEventListener(h, letGo, true)); };
  hands.forEach(h => addEventListener(h, letGo, { capture: true, passive: true }));
  setTimeout(letGo, LAND_HOLD_MS);
  el.classList.add('land-ring');
  land();
  const ringOff = setTimeout(() => el.classList.remove('land-ring'), LAND_RUN_S * 1000);
  const sparkOff = matchMedia('(prefers-reduced-motion: reduce)').matches ? () => {} : landSpark(el);
  _landStop = () => { letGo(); sparkOff(); clearTimeout(ringOff); el.classList.remove('land-ring'); };
}

// The edge of the box as points about 2px apart, clockwise from the top left, its corners as round as its own.
function landEdge(el) {
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el), gap = 3, pts = [];
  const x0 = r.left - gap, y0 = r.top - gap, x1 = r.right + gap, y1 = r.bottom + gap;
  const [tl, tr, br, bl] = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(k => (parseFloat(cs[`border${k}Radius`]) || 0) + gap);
  const line = (ax, ay, bx, by) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 2));
    for (let i = 0; i < n; i++) pts.push([ax + (bx - ax) * i / n, ay + (by - ay) * i / n]);
  };
  const corner = (cx, cy, q, from) => {
    const n = Math.max(1, Math.round(q * Math.PI / 4));
    for (let i = 0; i < n; i++) { const a = from + Math.PI / 2 * i / n; pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
  };
  line(x0 + tl, y0, x1 - tr, y0); corner(x1 - tr, y0 + tr, tr, -Math.PI / 2);
  line(x1, y0 + tr, x1, y1 - br); corner(x1 - br, y1 - br, br, 0);
  line(x1 - br, y1, x0 + bl, y1); corner(x0 + bl, y1 - bl, bl, Math.PI / 2);
  line(x0, y1 - bl, x0, y0 + tl); corner(x0 + tl, y0 + tl, tl, Math.PI);
  return pts;
}

// Draws the spark on one canvas over the screen (taps go through it) and takes it away at the end.
// Gives back a function that ends it early.
function landSpark(el) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  canvas.className = 'land-spark';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const light = document.documentElement.getAttribute('data-theme') === 'navy';
  const amber = light ? '217,119,6' : '245,158,11', hot = light ? '245,158,11' : '255,214,107', gold = light ? '232,147,12' : '255,214,107';
  const between = (lo, hi) => lo + Math.random() * (hi - lo);
  const start = performance.now();
  let W = 0, H = 0, last = start, owed = 0, sparks = [], frame = 0;
  const stop = () => { cancelAnimationFrame(frame); canvas.remove(); };

  function draw() {
    const now = performance.now(), t = (now - start) / 1000, dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (t > LAND_RUN_S + LAND_FADE_S || !el.getClientRects().length) { stop(); return; } // done, or the box was folded away
    frame = requestAnimationFrame(draw);
    if (W !== canvas.clientWidth || H !== canvas.clientHeight) {
      W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const pts = landEdge(el), n = pts.length, running = t < LAND_RUN_S;
    const on = Math.min(1, t / 0.15) * (running ? 1 : 1 - (t - LAND_RUN_S) / LAND_FADE_S);
    const at = (i) => {
      const f = Math.floor(i), k = i - f, a = pts[((f % n) + n) % n], b = pts[(((f + 1) % n) + n) % n];
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    };
    const head = Math.min(1, t / LAND_RUN_S) * n, [hx, hy] = at(head);
    const box = new Path2D();
    pts.forEach(([x, y], i) => (i ? box.lineTo(x, y) : box.moveTo(x, y)));
    box.closePath();

    // the box lit: an even edge, and a pool of light inside that follows the dot
    g.save();
    g.clip(box);
    g.fillStyle = `rgba(${amber},${0.07 * on})`;
    g.fillRect(0, 0, W, H);
    const pool = g.createRadialGradient(hx, hy, 0, hx, hy, 190);
    pool.addColorStop(0, `rgba(${hot},${0.34 * on})`);
    pool.addColorStop(1, `rgba(${hot},0)`);
    g.fillStyle = pool;
    g.fillRect(0, 0, W, H);
    g.restore();
    [[14, 0.10], [7, 0.16], [2.5, 0.6]].forEach(([width, a]) => { g.lineWidth = width; g.strokeStyle = `rgba(${amber},${a * on})`; g.stroke(box); });

    // the trail: thicker and brighter toward the dot
    const len = Math.min(head, LAND_TRAIL * n), bits = 60;
    g.lineCap = 'butt'; g.lineJoin = 'round';
    for (const [grow, a, colour] of [[4.2, 0.10, amber], [2.2, 0.2, amber], [1, 0.95, hot]]) {
      for (let b = 0; b < bits; b++) {
        const k = (b + 1) / bits, end = head - len + len * k;
        g.beginPath();
        for (let i = head - len + len * b / bits; ; i += 2) { g.lineTo(...at(Math.min(i, end))); if (i >= end) break; }
        g.lineWidth = (1.5 + 4.5 * k) * grow;
        g.strokeStyle = `rgba(${colour},${a * k * k * on})`;
        g.stroke();
      }
    }

    // sparks thrown back off the dot, falling
    if (running) {
      const [bx, by] = at(head - 6), back = Math.atan2(by - hy, bx - hx);
      for (owed += dt * LAND_SPARKS; owed > 1; owed--) {
        const a = back + between(-1.25, 1.25), v = between(90, 380), life = between(0.2, 0.55);
        sparks.push({ x: hx, y: hy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70, life, max: life, width: between(1.1, 2.3) });
      }
    }
    g.lineCap = 'round';
    sparks = sparks.filter(s => (s.life -= dt) > 0);
    for (const s of sparks) {
      s.vy += 900 * dt; s.vx *= 1 - 1.5 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      g.lineWidth = s.width;
      g.strokeStyle = `rgba(${gold},${s.life / s.max})`;
      g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); g.stroke();
    }

    if (!running) return;
    const glow = g.createRadialGradient(hx, hy, 0, hx, hy, 24);
    glow.addColorStop(0, `rgba(${hot},0.95)`); glow.addColorStop(0.35, `rgba(${amber},0.55)`); glow.addColorStop(1, `rgba(${amber},0)`);
    g.fillStyle = glow;
    g.beginPath(); g.arc(hx, hy, 24, 0, Math.PI * 2); g.fill();
    g.fillStyle = light ? '#fff' : '#fffbe8';
    g.beginPath(); g.arc(hx, hy, 5, 0, Math.PI * 2); g.fill();
  }
  draw();
  return stop;
}
