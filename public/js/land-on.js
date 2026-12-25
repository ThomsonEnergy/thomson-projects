// Landing on the thing a notification is about (items 209, 210 and 211).
//   landOn(el)   puts el in the middle of the screen (at the top when it is taller than the screen) and
//                runs an amber spark once around its edge in 2 seconds, a trail behind it, the box lit.
//                Photos and cards above it that are still loading would push it away, so it is held there
//                for a few seconds, or until the person scrolls, taps or types.
//   landWhen(find, gone) landOn once the page has drawn it: find() gives the element, null while it is still
//                loading, or false when it is not there any more (then the words in gone show). Drawn
//                again or moved in the next few seconds, it lands on the new one.
//   landOnLink() a notification's link: ?task=, ?booking=, ?variation=, ?callback=, ?licence= or ?leave= (Home) <id>. The id is
//                put there by notification_link() in the database (migration 20270222000000), and the rows
//                are told apart by the data-id their page gives them (LAND_LINKS).
// Used by js/feed.js, js/report-replies.js, js/chat.js and leads.html; js/notifications.js runs landOnLink
// on every page with the top bar.
// The sparks are the ones the wires behind the pages throw (js/circuit-background.js), off a moving dot.
// A steady ring for someone who has motion turned off. Loaded with loadLandOn() of js/supabase-client.js.
const LAND_RUN_S = 2;
const LAND_FADE_S = 0.35;
const LAND_HOLD_MS = 3000;
const LAND_WAIT_MS = 20000; // how long a slow page has to draw the thing
const LAND_HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown']; // the person has taken over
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
  const land = () => {
    el.style.scrollMargin = `${Math.max(80, landBars(el) + 12)}px 0 80px`;
    el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.6 ? 'start' : 'center', behavior: 'instant' });
  };
  const hold = setInterval(land, 100);
  const letGo = () => { clearInterval(hold); LAND_HANDS.forEach(h => removeEventListener(h, letGo, true)); };
  LAND_HANDS.forEach(h => addEventListener(h, letGo, { capture: true, passive: true }));
  setTimeout(letGo, LAND_HOLD_MS);
  el.classList.add('land-ring');
  land();
  const ringOff = setTimeout(() => el.classList.remove('land-ring'), LAND_RUN_S * 1000);
  const sparkOff = matchMedia('(prefers-reduced-motion: reduce)').matches ? () => {} : landSpark(el);
  _landStop = () => { letGo(); sparkOff(); clearTimeout(ringOff); el.classList.remove('land-ring'); };
}

// How far down the bars that stay at the top of the screen reach (the top bar, a red notice, the job's quick buttons)
function landBars(el) {
  let y = 0;
  for (let i = 0; i < 6; i++) {
    let bar = document.elementFromPoint(innerWidth / 2, y + 2);
    while (bar && !(/sticky|fixed/.test(getComputedStyle(bar).position) && !bar.contains(el))) bar = bar.parentElement;
    const bottom = bar ? bar.getBoundingClientRect().bottom : 0;
    if (bottom <= y || bottom > innerHeight / 2) break;
    y = bottom;
  }
  return y;
}

const landSeen = (el) => !!(el && el.isConnected && el.getClientRects().length);

function landWhen(find, gone) {
  const start = Date.now();
  let on = null, was = null, until = 0, touched = false;
  const touch = () => { touched = true; };
  LAND_HANDS.forEach(h => addEventListener(h, touch, { capture: true, passive: true }));
  const stop = () => { clearInterval(timer); LAND_HANDS.forEach(h => removeEventListener(h, touch, true)); };
  const look = () => {
    if (on) {
      if (touched || Date.now() > until) { stop(); return; }
      if (landSeen(on)) return;
    } else if (Date.now() - start > LAND_WAIT_MS) { stop(); return; }
    const el = find();
    if (el === false && !on) { stop(); if (gone) showToast(gone); return; }
    // the same one twice running: the page has finished drawing it
    if (landSeen(el) && el === was) {
      if (!on) until = Date.now() + LAND_HOLD_MS;
      on = el;
      landOn(el);
    }
    was = el;
  };
  const timer = setInterval(look, 120);
}

// Where each kind of link lands. list: what the rows are drawn into, whichever of them this page has.
// row(id): the row in it. open(id, list): unfolds what hides the row.
const LAND_LINKS = {
  task: {
    list: '#job-tasks-list, #md-actions, .page-cols',
    row: (id) => `.jt-item[data-id="${id}"], .tk-item[data-id="${id}"], .mt-row[data-id="${id}"], .task-line[data-id="${id}"]`,
    open: (id, list) => { if (list.id === 'job-tasks-list' && list._jt && typeof showJobTask === 'function') showJobTask(id); },
    gone: 'That task is done, or not on this list any more',
  },
  booking: { list: '#my-schedule-view', row: (id) => `[data-booking="${id}"], [data-repeat="${id}"]`, gone: 'That booking is not on your schedule any more' },
  variation: { list: '#variations-list', row: (id) => `.var-card[data-id="${id}"]`, gone: 'That variation is not on this job any more' },
  callback: {
    list: '#callback-requests-list, #waiting-card',
    row: (id) => `.callback-row[data-id="${id}"], .action-item:has(.wou-called[data-ids*="${id}"])`,
    open: (id, list) => { const all = list.querySelector('.wou-all'); if (all && !list.classList.contains('all')) all.click(); },
    gone: 'That call request is done, or someone else has it',
  },
  licence: { list: '#my-licence-rows', row: (id) => `.my-licence-row[data-id="${id}"]`, gone: 'That licence is not on your list any more' },
  leave: {
    list: '#approvals-list',
    row: (id) => `tr[data-id="${id}"]`,
    open: (id, list) => { // on a phone the card is in a closed tile
      const tile = list.closest('.te-tile:not(.open)'), head = tile && tile.querySelector('.ht-toggle');
      if (head && head.getClientRects().length) head.click();
    },
    gone: 'That leave request is not on the list any more',
  },
};

function landOnLink() {
  const params = new URLSearchParams(location.search);
  const kind = Object.keys(LAND_LINKS).find(k => params.has(k));
  if (!kind) return;
  const id = params.get(kind), { list, row, open, gone } = LAND_LINKS[kind];
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  landWhen(() => {
    const box = document.querySelector(list);
    if (!box || (!box.childElementCount && !box.dataset.read) || box.querySelector('.te-shimmer') || [...box.querySelectorAll('p')].some(p => /^Loading/.test(p.textContent))) return null;
    if (open) open(id, box);
    const el = box.querySelector(row(id));
    if (!el && box.querySelector('.error-box')) return null; // could not be read: the page says so
    if (el && window.jobTiles) jobTiles.reveal(el); // on a phone the card is in a closed tile
    // once: a refresh or Back does not jump there again
    const url = new URL(location.href);
    if (url.searchParams.has(kind)) { url.searchParams.delete(kind); history.replaceState(history.state, '', url); }
    return el || false;
  }, gone);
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
