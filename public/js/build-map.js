// Build board map (backlog item 164). Draws every build item, every report with no plan yet and
// every page, script, function and table on one canvas, joined by strings: item to the files it
// touches, report to the page it is about, file to the files and tables it uses. Left to right is
// how far along: a track with seven stops runs across the top, each item sits under its stop.
// Called by build-board.html: startBuildMap({ load(key), loadPlan(file, ref) }). The list, the
// cards, search and the phone switch live in build-map-list.js (buildMapPanels). Reads only; the
// one thing it writes is the settled file layout, cached in localStorage (te-build-map-layout-v1).
// Lays out with d3-force (public/js/vendor/d3-force.js): the files from the wiring alone, in slices
// across frames so the page stays alive; the items each load with a small, quick simulation.
// It draws only while something moves: for 15 s after any activity (a read, a tap, a drag, a
// flight), then it rests until the next one.
function startBuildMap(opts) {
  'use strict';
  const LAYOUT_KEY = 'te-build-map-layout-v1';
  const REFRESH_MS = 60000, LIVE_MS = 15000;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const phone = matchMedia('(max-width: 860px)');

  const STAGES = {
    reported: { label: 'Reported', css: '--s-reported' },
    planned: { label: 'Planned', css: '--s-planned' },
    others: { label: 'Waiting on others', css: '--s-planned', hollow: true },
    idea: { label: 'Idea', css: '--s-planned', hollow: true },
    you: { label: 'Needs your yes', short: 'Your yes', css: '--s-you' },
    ready: { label: 'Ready to build', short: 'Ready', css: '--s-ready' },
    building: { label: 'Building', css: '--s-building' },
    staging: { label: 'On staging', short: 'Staging', css: '--s-staging' },
    live: { label: 'Live', css: '--s-live' },
  };
  // The track, left to right, in the order a build moves along it. The list's groups come from it too.
  const STOPS = [['reported', ['reported']], ['planned', ['planned', 'others', 'idea']], ['you', ['you']], ['ready', ['ready']], ['building', ['building']], ['staging', ['staging']], ['live', ['live']]]
    .map(([key, stages]) => ({ key, stages, title: STAGES[key].label, short: STAGES[key].short || STAGES[key].label }));
  const RADIUS = { page: 5.5, script: 3.4, fn: 3.6, shared: 3.1, table: 3.8, style: 3.6, new: 4.4 };
  // Every force number, for the file layout, the item placement and the drag. hub: strings to the
  // four big shared files pull less, so the stops hold.
  const G = {
    fileX: 0.008, fileY: 0.05, fileLink: 46, fileLinkK: 0.32, coLink: 40, coLinkK: 0.15, fileCharge: -34, chargeMax: 520, fileCollide: 6.5,
    itemX: 0.42, itemY: 0.34, itemLink: 90, link: 0.3, hub: 0.3, mate: 30, mateK: 0.55, charge: -90, liveCharge: -30, itemChargeMax: 240,
    collide: 17, liveCollide: 10.5, toFilesX: 0.02, toFilesY: 0.003,
  };
  const KMIN = 0.16, KMAX = 5;
  const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  const LABEL = [`11px ${FONT}`, `600 11px ${FONT}`];

  const canvas = $('bm-map'), ctx = canvas.getContext('2d'), stage = $('bm-stage'), card = $('bm-card');
  const BIG = new Set(); // the four big shared files, as the server names them
  // Shared with build-map-list.js. The arrays are filled in place, so both files keep one reference.
  const M = {
    dots: [], out: [], inn: [], fileItems: [], fileReports: [], links: [], mates: [], numAt: new Map(),
    D: null, F: 0, R0: 0, sel: null, group: 'you', groupStages: new Set(['you']),
    STAGES, STOPS, BIG, phone, loadPlan: opts.loadPlan, $, clamp, cut, ease,
  };
  const { dots, out, inn, fileItems, fileReports } = M;
  let flowsAlways = [], landmarks = new Set(), hover = -1, byStage = {}, itemOrder = [], fileBuckets = [];
  const view = { x: 0, y: 0, k: 1 };
  let W = 0, H = 0, dpr = 1, fitted = false, flight = null, sim = null, frameNo = 0, dirty = true, font = '';
  let fileSim = null, settle = null, glide = null, moved = false, raf = 0, drawn = false, layoutKey = null;
  let liveUntil = 0, clock = 0, lastNow = 0;
  let lastMap = null, lastSig = '', lastPanel = '', lastRead = 0, reading = false;
  const col = {};
  let P = null; // the panels (build-map-list.js)

  // Draw on the next frame; wake also lets the dots drift and the lights run for a while.
  function kick() { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }
  function touch() { dirty = true; kick(); }
  function wake() { liveUntil = performance.now() + LIVE_MS; touch(); }
  function setFont(f) { if (font !== f) { ctx.font = f; font = f; } }

  function readColours() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    for (const key of Object.keys(STAGES)) col[key] = v(STAGES[key].css);
    Object.assign(col, { ink: v('--dot-ink'), file: v('--file'), fileHot: v('--file-hot'), wire: v('--wire'), text: v('--text'), muted: v('--muted'), bg: v('--map-bg'), accent: v('--accent'), amber: v('--amber') });
    touch();
  }

  // ---- Data in, dots out ----
  const keyOf = (d) => (d.kind === 'file' ? `f:${d.id}` : d.kind === 'item' ? `i:${d.it.n}` : `r:${d.rp.id}`);
  const stageOf = (d) => (d.kind === 'item' ? d.it.s : d.kind === 'report' ? 'reported' : null);
  function inStages(stages) {
    const list = [];
    for (let i = M.F; i < dots.length; i++) if (stages.includes(stageOf(dots[i]))) list.push(i);
    return list;
  }
  // A steady wobble per dot, the same each visit (from its name, not its place in the list).
  function wobble(key, base, spread) {
    let h = 2166136261;
    for (let n = 0; n < key.length; n++) { h ^= key.charCodeAt(n); h = Math.imul(h, 16777619); }
    const r = (salt) => { const s = Math.sin((h >>> 0) / 4294967 + salt * 78.233) * 43758.5453; return s - Math.floor(s); };
    return { w1: base + r(1) * spread, w2: base + r(2) * spread, p1: r(3) * 6.28, p2: r(4) * 6.28 };
  }
  // Each dot's name and its width, plain and bold, measured once.
  function labelOf(d, text, withNum) {
    const w = (t) => LABEL.map((f) => { setFont(f); return ctx.measureText(t).width; });
    d.lab = text; d.lw = w(text);
    if (withNum) { d.labN = withNum; d.lwN = w(withNum); }
  }

  function build(data, map) {
    const prev = new Map(dots.map((d) => [keyOf(d), d]));
    for (const a of [dots, out, inn, fileItems, fileReports, M.links, M.mates]) a.length = 0;
    M.numAt.clear();
    BIG.clear();
    for (const id of data.big || []) BIG.add(id);
    const items = data.items || [];
    const touched = new Set(items.flatMap((it) => it.files || []));
    // 1. Files: the map's nodes and the files plans will add, less any nothing joins to.
    let nodes = (map.nodes || []).slice();
    const known = new Set(nodes.map((n) => n[0]));
    const wires = (map.links || []).filter(([a, b]) => known.has(a) && known.has(b));
    for (const f of touched) if (!known.has(f) && f.startsWith('new:')) { nodes.push([f, 'new', f.slice(4), '']); known.add(f); }
    const joined = new Set(touched);
    for (const [a, b] of wires) { joined.add(a); joined.add(b); }
    nodes = nodes.filter((n) => joined.has(n[0]));
    const at = new Map(nodes.map((n, i) => [n[0], i]));
    M.F = nodes.length;
    nodes.forEach(([id, k, name, about]) => {
      const old = prev.get(`f:${id}`);
      const d = { kind: 'file', k, id, name, d: about, x: old ? old.x : NaN, y: old ? old.y : NaN, r: (RADIUS[k] || 3.6) + (BIG.has(id) ? 3 : 0), rmin: 1.5, amp: 2.2, ...wobble(id, 0.5, 0.6), sx: 0, sy: 0, rs: 0, open: 0 };
      labelOf(d, name);
      dots.push(d);
      out.push([]); inn.push([]); fileItems.push([]); fileReports.push([]);
    });
    for (const [a, b, t] of wires) { const i = at.get(a), j = at.get(b); if (i == null || j == null) continue; M.links.push([i, j, t]); out[i].push({ o: j, t }); inn[j].push({ o: i, t }); }
    // 2. Items, in the board's order: one dot each, a string to every file its plan names.
    byStage = {};
    for (const raw of items) {
      const i = dots.length, s = STAGES[raw.stage] ? raw.stage : 'planned', live = s === 'live', old = prev.get(`i:${raw.num}`);
      const it = { n: String(raw.num), t: raw.title || '', s, by: raw.by || '', st: raw.status || '', f: [...new Set((raw.files || []).map((f) => at.get(f)).filter((f) => f != null))], ref: raw.ref, file: raw.file, from: raw.from || [], set: null, batch: null };
      const d = { kind: 'item', it, x: old ? old.x : NaN, y: old ? old.y : NaN, was: old ? old.it.s : null, r: live ? 8 : 13, rmin: live ? 3.4 : 6, amp: 3, ...wobble(`i${it.n}`, 0.4, 0.5), sx: 0, sy: 0, rs: 0 };
      d.own = it.f.filter((f) => !BIG.has(dots[f].id)); d.hub = it.f.filter((f) => BIG.has(dots[f].id));
      labelOf(d, cut(it.t, 34), `${it.n} ${cut(it.t, 34)}`);
      dots.push(d);
      M.numAt.set(it.n, i);
      (byStage[s] = byStage[s] || []).push(d);
      for (const f of it.f) { fileItems[f].push(i); if (!live) dots[f].open++; }
    }
    M.R0 = dots.length;
    // 3. Reports with no plan yet: small dots under the Reported stop, each group tied to the page its words name.
    // apart: reports that name no page, each planned on its own (the group has no line, each report has one).
    const rgroups = (data.rgroups || []).map((g) => ({ name: g.name, f: g.file && at.has(g.file) ? at.get(g.file) : null, line: g.line, apart: !g.line, dots: [] }));
    for (const rp of data.reports || []) {
      const g = rgroups[rp.group];
      if (!g) continue;
      const i = dots.length, old = prev.get(`r:${rp.id}`);
      const d = { kind: 'report', rp: { id: rp.id, t: rp.title || '', kind: rp.kind, page: rp.page || '', when: rp.when || '', text: rp.text || '', line: rp.line || '', g: rp.group }, name: rp.title || '', x: old ? old.x : NaN, y: old ? old.y : NaN, r: 6.5, rmin: 3, amp: 1.4, ...wobble(`r${rp.id}`, 0.4, 0.5), sx: 0, sy: 0, rs: 0 };
      labelOf(d, cut(d.name, 34));
      dots.push(d);
      g.dots.push(i);
      if (g.f != null) fileReports[g.f].push(i);
    }
    const toDots = (list) => (list || []).map((n) => M.numAt.get(String(n))).filter((i) => i != null);
    const pairUp = (list) => list.forEach((a, x) => list.slice(x + 1).forEach((b) => M.mates.push([a, b])));
    // 4. Sets: plans waiting on a yes that are best built together. Batches: plans with a yes, one chat each.
    const sets = (data.sets || []).map((s) => ({ f: at.has(s.file) ? at.get(s.file) : null, name: at.has(s.file) ? dots[at.get(s.file)].name : s.file, hours: s.hours, line: s.line, dots: toDots(s.items) }));
    sets.forEach((s, n) => { pairUp(s.dots); for (const i of s.dots) dots[i].it.set = n; });
    const batches = (data.batches || []).map((b) => ({
      id: String(b.id), items: b.items || [], hours: b.hours || '', model: b.model || '', line: b.line || '', hold: b.hold || [], join: b.join || [],
      dots: toDots(b.items), joinDots: toDots(b.join), holds: (b.hold || []).map((h) => ({ i: M.numAt.get(String(h.num)), by: h.by || '' })).filter((h) => h.i != null),
    }));
    batches.forEach((b, n) => { pairUp(b.dots); for (const i of b.dots) dots[i].it.batch = n; });
    M.D = {
      live: data.live !== false, key: data.key || '', sets, rgroups, batches, todos: data.todos || [], pulls: data.pulls || [],
      stops: STOPS.map((s) => ({ ...s, count: inStages(s.stages).length, x: 0, r: 0 })),
      trackY: 0, itemY: 0, centres: {},
    };
    flowsAlways = [];
    for (const s of ['building', 'staging']) for (const d of byStage[s] || []) for (const f of d.it.f) flowsAlways.push({ a: dots.indexOf(d), b: f, c: s });
    const busiest = dots.slice(0, M.F).map((d, i) => i).filter((i) => dots[i].open > 0).sort((a, b) => dots[b].open - dots[a].open).slice(0, 10);
    landmarks = new Set(busiest);
    dots.forEach((d, i) => { if (i < M.F && BIG.has(d.id)) landmarks.add(i); });
    if (sim) sim.stop();
    hover = -1; sim = null; down = null; M.sel = null;
    bucketFiles(); orderItems();
  }

  // ---- What each frame draws, worked out when it changes rather than every frame ----
  function alphaOf(i, d) {
    const sel = M.sel;
    if (sel) return sel.hi.has(i) ? 1 : sel.soft.has(i) ? 0.6 : 0.1;
    if (d.kind === 'item') return M.groupStages.has(d.it.s) ? 1 : 0.62;
    if (d.kind === 'report') return M.groupStages.has('reported') ? 1 : 0.7;
    return d.open ? 0.9 : 0.5;
  }
  // The file dots in buckets by how bright, how dark and what shape, so a frame is a few paths.
  function bucketFiles() {
    const sel = M.sel, map = new Map();
    for (let i = 0; i < M.F; i++) {
      const d = dots[i], a = alphaOf(i, d), hot = sel ? sel.hi.has(i) || sel.soft.has(i) : d.open > 0;
      const type = d.k === 'table' ? 1 : d.k === 'new' ? 2 : 0, key = `${a}|${hot}|${type}`;
      if (!map.has(key)) map.set(key, { a, hot: hot ? 1 : 0, type, list: [] });
      map.get(key).list.push(d);
    }
    fileBuckets = [...map.values()].sort((x, y) => x.a - y.a || x.hot - y.hot || x.type - y.type);
  }
  // The items, live underneath, the brightest on top.
  function orderItems() {
    itemOrder = [];
    for (let i = M.F; i < M.R0; i++) itemOrder.push({ d: dots[i], i, a: alphaOf(i, dots[i]) });
    itemOrder.sort((x, y) => (x.d.it.s === 'live' ? 0 : 1) - (y.d.it.s === 'live' ? 0 : 1) || x.a - y.a);
  }

  // ---- Layout: the files from the wiring alone, cached; the items on every load ----
  function readCache() {
    try { const c = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null'); return c && c.pos && typeof c.pos === 'object' ? c : null; } catch (e) { return null; }
  }
  function writeCache() {
    const pos = {};
    for (let i = 0; i < M.F; i++) pos[dots[i].id] = [Math.round(dots[i].x), Math.round(dots[i].y)];
    layoutKey = M.D.key;
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ key: M.D.key, pos })); } catch (e) { /* storage full or blocked: lay out again next time */ }
  }
  // A file no wiring joins (a new file a plan will add) sits with the other files of the plans that name it.
  function coFiles(i) {
    const set = new Set();
    for (const j of fileItems[i]) for (const f of dots[j].own) if (f !== i) set.add(f);
    return [...set];
  }
  function startFileLayout() {
    const F = M.F;
    if (dots.slice(0, F).every((d) => !isNaN(d.x))) { if (layoutKey !== M.D.key) writeCache(); return; }
    const cache = readCache();
    for (let i = 0; i < F; i++) { const d = dots[i], p = cache && cache.pos[d.id]; if (isNaN(d.x) && p) { d.x = p[0]; d.y = p[1]; } }
    const have = dots.slice(0, F).filter((d) => !isNaN(d.x)).length;
    if (have === F) { layoutKey = cache.key; if (cache.key !== M.D.key) writeCache(); return; }
    const full = have < F * 0.5;
    if (full) {
      dots.slice(0, F).forEach((d, i) => { const a = i * 2.399963, r = 40 + 17 * Math.sqrt(i); d.x = Math.cos(a) * r * 1.5; d.y = Math.sin(a) * r * 0.55; });
    } else {
      // New files start beside the files they join, the rest of the map holds still while they settle.
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < F; i++) {
          const d = dots[i];
          if (!isNaN(d.x)) continue;
          const near = [...out[i].map((e) => e.o), ...inn[i].map((e) => e.o), ...coFiles(i)].filter((j) => !isNaN(dots[j].x) && (pass > 0 || !dots[j].fresh));
          if (!near.length && pass < 2) continue;
          const w = wobble(d.id, 0, 1);
          const mx = near.length ? near.reduce((t, j) => t + dots[j].x, 0) / near.length : 0, my = near.length ? near.reduce((t, j) => t + dots[j].y, 0) / near.length : 0;
          d.x = mx + (w.w1 - 0.5) * (near.length ? 30 : 400); d.y = my + (w.w2 - 0.5) * (near.length ? 30 : 200); d.fresh = true;
        }
      }
      for (let i = 0; i < F; i++) { const d = dots[i]; if (!d.fresh) { d.fx = d.x; d.fy = d.y; } delete d.fresh; }
    }
    const L = M.links.map(([a, b]) => ({ source: a, target: b }));
    for (let i = 0; i < F; i++) if (!out[i].length && !inn[i].length) for (const j of coFiles(i)) L.push({ source: i, target: j, co: true });
    const degree = new Array(F).fill(0);
    for (const l of L) { degree[l.source]++; degree[l.target]++; }
    fileSim = d3.forceSimulation(dots.slice(0, F))
      .force('link', d3.forceLink(L).distance((l) => (l.co ? G.coLink : G.fileLink)).strength((l) => (l.co ? G.coLinkK : G.fileLinkK / Math.min(degree[l.source.index], degree[l.target.index]))))
      .force('charge', d3.forceManyBody().strength(G.fileCharge).distanceMax(G.chargeMax).theta(0.9))
      .force('collide', d3.forceCollide(G.fileCollide).strength(0.9))
      .force('x', d3.forceX(0).strength(G.fileX))
      .force('y', d3.forceY(0).strength(G.fileY))
      .stop();
    if (!full) fileSim.alpha(0.3);
    settle = { full, ticks: 0, max: full ? 300 : 90 };
    skeleton(reduce.matches ? 'Drawing the map' : null);
    wake();
  }
  // A few ticks a frame, about 9 ms, so the map is seen settling rather than the page freezing.
  // A refresh that lands mid-settle (the tab was hidden) finishes it first, all at once.
  function stepLayout(budget) {
    const t0 = performance.now();
    do { fileSim.tick(); settle.ticks++; } while (performance.now() - t0 < budget && settle.ticks < settle.max && fileSim.alpha() >= 0.002);
    if (settle.ticks % 30 < 2 && settle.full && !reduce.matches) placeItems(false, 25); // a quick preview while the files move
    if (settle.ticks >= settle.max || fileSim.alpha() < 0.002) {
      for (let i = 0; i < M.F; i++) { dots[i].fx = null; dots[i].fy = null; }
      const full = settle.full;
      fileSim = null; settle = null;
      writeCache();
      if (full) placeItems(true);
      if (!moved) { if (M.sel) flyToSel(); else fitAll(true); }
      skeleton(null);
    }
    dirty = true;
  }

  // Each stop is as wide as its cluster, left to right with a gap, centred over the files.
  // Items are pulled to their stop, apart from each other, to their set or batch mates, and a
  // little toward their own files (so a plan on the left of the files sits on the left of its stop).
  function placeItems(animate, ticks) {
    const D = M.D, F = M.F, R0 = M.R0;
    let cx = 0;
    const ys = [];
    for (let i = 0; i < F; i++) { cx += dots[i].x; ys.push(dots[i].y); }
    cx = F ? cx / F : 0;
    ys.sort((a, b) => a - b);
    const top = ys.length ? ys[Math.floor(ys.length * 0.03)] : 0;
    for (const st of D.stops) st.r = st.key === 'reported' ? (st.count ? 128 : 80) : Math.max(80, Math.sqrt(st.count) * (st.key === 'live' ? G.liveCollide : G.collide) * 1.15 + 20);
    let x = 0;
    for (const st of D.stops) { x += st.r; st.x = x; x += st.r + 46; }
    const shift = cx - (x - 46) / 2;
    for (const st of D.stops) st.x += shift;
    const maxR = Math.max(...D.stops.filter((s) => s.key !== 'reported').map((s) => s.r));
    const itemY = Math.min(top - maxR - 60, -260);
    D.itemY = itemY;
    D.centres = {};
    for (const st of D.stops) for (const s of st.stages) D.centres[s] = [st.x, itemY];
    const nodes = [], rank = {};
    for (let i = F; i < R0; i++) {
      const d = dots[i], s = d.it.s, [sx, sy] = D.centres[s];
      const n = (rank[s] = (rank[s] || 0) + 1), a = n * 2.399963, r = 18 * Math.sqrt(n);
      const warm = !isNaN(d.x) && (d.was == null || d.was === s);
      const mean = (key) => d.own.reduce((t, f) => t + dots[f][key], 0) / d.own.length;
      nodes.push({ i, s, x: warm ? d.x : sx + Math.cos(a) * r, y: warm ? d.y : sy + Math.sin(a) * r, mx: d.own.length ? mean('x') : null, my: d.own.length ? mean('y') : null });
    }
    const at = new Map(nodes.map((n, j) => [n.i, j]));
    const mates = M.mates.map(([a, b]) => ({ source: at.get(a), target: at.get(b) }));
    const toFiles = (alpha) => { for (const n of nodes) if (n.mx != null) { n.vx += (n.mx - n.x) * G.toFilesX * alpha; n.vy += (n.my - n.y) * G.toFilesY * alpha; } };
    const s2 = d3.forceSimulation(nodes)
      .force('x', d3.forceX((n) => D.centres[n.s][0]).strength(G.itemX))
      .force('y', d3.forceY(itemY).strength(G.itemY))
      .force('collide', d3.forceCollide((n) => (n.s === 'live' ? G.liveCollide : G.collide)).strength(0.9))
      .force('charge', d3.forceManyBody().strength((n) => (n.s === 'live' ? G.liveCharge : G.charge)).distanceMax(G.itemChargeMax))
      .force('mate', d3.forceLink(mates).distance(G.mate).strength(G.mateK))
      .force('files', toFiles)
      .stop();
    for (let t = 0; t < (ticks || 220); t++) s2.tick();
    const moves = [];
    const put = (d, x1, y1) => {
      if (animate && !isNaN(d.x) && !reduce.matches && Math.hypot(d.x - x1, d.y - y1) > 0.5) moves.push({ d, x0: d.x, y0: d.y, x1, y1 });
      else { d.x = x1; d.y = y1; }
    };
    for (const n of nodes) { put(dots[n.i], n.x, n.y); dots[n.i].was = n.s; }
    // Report groups sit in a fixed grid under the Reported stop, a small ring per group.
    const COLS = [-96, 0, 96], rx = D.stops[0].x;
    let low = Infinity;
    D.rgroups.forEach((g, n) => {
      const gx = rx + COLS[n % 3], gy = itemY - 84 + Math.floor(n / 3) * 76;
      g.dots.forEach((i, m) => {
        const ring = g.dots.length === 1 ? 0 : g.dots.length === 2 ? 9 : 14, a = (m / g.dots.length) * Math.PI * 2 - Math.PI / 2;
        put(dots[i], gx + Math.cos(a) * ring, gy + Math.sin(a) * ring);
        low = Math.min(low, gy + Math.sin(a) * ring - 20);
      });
    });
    D.trackY = Math.min(itemY - 60, low, ...nodes.map((n) => n.y - (n.s === 'live' ? 8 : 13))) - 44;
    glide = moves.length ? { t0: performance.now(), ms: 600, moves } : null;
    if (glide) wake(); else touch();
  }

  // ---- The view: fit, fly, zoom ----
  function resize() {
    const r = stage.getBoundingClientRect();
    W = r.width; H = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    font = ''; // a resized canvas forgets its font
    touch();
    if (W && H && M.D && !fitted) { fitted = true; if (M.sel) flyToSel(false); else fitAll(false); }
  }
  function boundsOf(list) {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const i of list) { const d = dots[i], g = glide && glide.moves.find((m) => m.d === d), x = g ? g.x1 : d.x, y = g ? g.y1 : d.y; b.x0 = Math.min(b.x0, x - d.r); b.x1 = Math.max(b.x1, x + d.r); b.y0 = Math.min(b.y0, y - d.r); b.y1 = Math.max(b.y1, y + d.r); }
    return b;
  }
  function target(b, pad, kmax) {
    const w = Math.max(b.x1 - b.x0, 40), h = Math.max(b.y1 - b.y0, 40);
    const k = clamp(Math.min((W - pad.l - pad.r) / w, (H - pad.t - pad.b) / h), KMIN, kmax);
    // Centred; when it is taller than the room even fully zoomed out, its top (the track) stays in sight.
    return { k, x: pad.l + (W - pad.l - pad.r) / 2 - ((b.x0 + b.x1) / 2) * k, y: pad.t + Math.max(0, (H - pad.t - pad.b - h * k) / 2) - b.y0 * k };
  }
  function fly(to, animate) {
    if (animate === false || reduce.matches) { Object.assign(view, to); flight = null; touch(); return; }
    flight = { from: { x: view.x, y: view.y, k: view.k }, to, t0: performance.now(), ms: 560 };
    wake();
  }
  function fitAll(animate) {
    if (!W || !M.D) return;
    const b = boundsOf(dots.map((d, i) => i));
    b.y0 = Math.min(b.y0, M.D.trackY - 20);
    for (const s of M.D.stops) { b.x0 = Math.min(b.x0, s.x - 60); b.x1 = Math.max(b.x1, s.x + 60); }
    fly(target(b, { l: 30, t: 58, r: 30, b: phone.matches ? 84 : 44 }, 2), animate); // the top clears the Whole map button
  }
  function flyToSel(animate) {
    if (!M.sel || !W) return;
    const pad = phone.matches ? { l: 24, t: 56, r: 120, b: H * 0.5 + 84 } : { l: 48, t: 58, r: 490, b: 56 }; // room for the card and for names to the right of the dots
    const b = boundsOf([...M.sel.hi]);
    const st = stageOf(dots[M.sel.i]);
    if (st) { // keep the track and the dot's own stop in sight, so the lit stop says where it is at
      const stop = M.D.stops.find((s) => s.stages.includes(st));
      b.y0 = Math.min(b.y0, M.D.trackY - 26); b.x0 = Math.min(b.x0, stop.x - 70); b.x1 = Math.max(b.x1, stop.x + 70);
    }
    fly(target(b, pad, 1.9), animate);
  }
  function flyToStop(stop) {
    const list = inStages(stop.stages);
    const b = list.length ? boundsOf(list) : { x0: stop.x - stop.r, x1: stop.x + stop.r, y0: M.D.itemY - stop.r, y1: M.D.itemY + stop.r };
    b.y0 = Math.min(b.y0, M.D.trackY - 30);
    fly(target(b, { l: 60, t: 58, r: 60, b: phone.matches ? 100 : 60 }, 1.6));
  }
  function zoomAt(px, py, k2) {
    k2 = clamp(k2, KMIN, KMAX);
    view.x = px - (px - view.x) * (k2 / view.k);
    view.y = py - (py - view.y) * (k2 / view.k);
    view.k = k2; wake();
  }

  // ---- Choosing a dot ----
  function select(i, o) {
    o = o || {};
    if (i == null || i < 0) { M.sel = null; card.hidden = true; bucketFiles(); orderItems(); P.markRows(); wake(); return; }
    const d = dots[i], hi = new Set([i]), soft = new Set(), links = [];
    if (d.kind === 'item') {
      for (const f of d.it.f) {
        hi.add(f); links.push({ a: i, b: f, c: d.it.s, w: 1.7 });
        if (BIG.has(dots[f].id)) continue;
        for (const j of fileItems[f]) if (j !== i && dots[j].it.s !== 'live') soft.add(j);
        for (const e of out[f]) if (dots[e.o].k === 'table' && !hi.has(e.o)) { soft.add(e.o); links.push({ a: f, b: e.o, c: 'wire', w: 0.8, faint: true }); }
      }
      if (d.it.set != null) for (const j of M.D.sets[d.it.set].dots) if (j !== i) soft.add(j);
      if (d.it.batch != null) for (const j of M.D.batches[d.it.batch].dots) if (j !== i) soft.add(j);
    } else if (d.kind === 'report') {
      const g = M.D.rgroups[d.rp.g]; // the whole group lights up: these are planned together
      for (const j of g.apart ? [i] : g.dots) { hi.add(j); if (g.f != null) links.push({ a: j, b: g.f, c: 'reported', w: j === i ? 1.8 : 1.1 }); }
      if (g.f != null) { hi.add(g.f); if (!BIG.has(dots[g.f].id)) for (const j of fileItems[g.f]) if (dots[j].it.s !== 'live') soft.add(j); }
    } else {
      for (const j of fileItems[i]) { hi.add(j); links.push({ a: j, b: i, c: dots[j].it.s, w: 1.5 }); }
      for (const j of fileReports[i]) { hi.add(j); links.push({ a: j, b: i, c: 'reported', w: 1.1 }); }
      for (const e of out[i]) { hi.add(e.o); links.push({ a: i, b: e.o, c: 'wire', w: e.t === 'w' ? 1.6 : 1 }); }
      for (const e of inn[i]) { hi.add(e.o); links.push({ a: e.o, b: i, c: 'wire', w: e.t === 'w' ? 1.6 : 1 }); }
    }
    // The names shown with it: plans first, then pages, then the rest, at most 70.
    const rank = (j) => (dots[j].kind === 'item' ? 0 : dots[j].k === 'page' ? 1 : 2);
    const rest = [...hi].filter((j) => j !== i).sort((a, b) => rank(a) - rank(b)).slice(0, 70);
    M.sel = { i, hi, soft, links, rest };
    bucketFiles(); orderItems();
    $('bm-hint').classList.add('gone');
    if (stageOf(d) && !o.quiet) { const g = P.groupOf(stageOf(d)); if (g && g !== M.group) P.setGroup(g); }
    P.renderCard(o.from, o.quiet);
    if (o.fly !== false) { moved = true; flyToSel(); }
    P.markRows();
    wake();
  }

  // ---- Drawing ----
  function shape(d, r) {
    const x = d.sx, y = d.sy;
    if (d.k === 'page') ctx.rect(x - r, y - r, r * 2, r * 2);
    else if (d.k === 'fn' || d.k === 'shared') { const q = r * 1.25; ctx.moveTo(x, y - q); ctx.lineTo(x + q, y); ctx.lineTo(x, y + q); ctx.lineTo(x - q, y); ctx.closePath(); }
    else { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); }
  }
  const placed = [];
  // A name on the map, unless it would sit on top of one already placed. w: its width, when known.
  function label(text, x, y, colour, bold, align, w) {
    setFont(LABEL[bold ? 1 : 0]);
    if (w == null) w = ctx.measureText(text).width;
    const x0 = align === 'center' ? x - w / 2 : x;
    const box = { x0: x0 - 2, y0: y - 9, x1: x0 + w + 2, y1: y + 4 };
    if (box.x1 < 0 || box.x0 > W || box.y1 < 0 || box.y0 > H) return;
    for (const p of placed) if (box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0) return;
    placed.push(box);
    ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = col.bg; ctx.strokeText(text, x0, y);
    ctx.fillStyle = colour; ctx.fillText(text, x0, y);
  }
  function name(i, colour, bold) {
    const d = dots[i];
    if (d.sx > W || d.sx < -300 || d.sy < -10 || d.sy > H + 10) return; // off screen: nothing to measure
    const num = d.kind === 'item' && d.rs < 8.5;
    label(num ? d.labN : d.lab, d.sx + d.rs + 4, d.sy + 3.5, colour, bold, 'left', (num ? d.lwN : d.lw)[bold ? 1 : 0]);
  }

  function draw() {
    const t = clock / 1000, k = view.k, still = reduce.matches, sel = M.sel, D = M.D, F = M.F, R0 = M.R0, gs = M.groupStages;
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      const bx = still ? 0 : Math.sin(t * d.w1 + d.p1) * d.amp, by = still ? 0 : Math.cos(t * d.w2 + d.p2) * d.amp;
      d.sx = (d.x + bx) * k + view.x; d.sy = (d.y + by) * k + view.y;
      let rs = Math.max(d.r * k, d.rmin);
      if (d.kind === 'item') { rs = Math.min(rs, 20); if (sel && (sel.hi.has(i) || sel.soft.has(i))) rs = Math.max(rs, 10); }
      else if (d.kind === 'report') { rs = Math.min(rs, 11); if (sel && sel.hi.has(i)) rs = Math.max(rs, 6); }
      else { rs = Math.min(rs, d.r * 2.4); if (sel && sel.hi.has(i)) rs = Math.max(rs, 3.4); }
      d.rs = rs;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const seen = (a, b) => !((a.sx < 0 && b.sx < 0) || (a.sx > W && b.sx > W) || (a.sy < 0 && b.sy < 0) || (a.sy > H && b.sy > H));

    // 1. The wiring between files and tables, faint.
    ctx.lineWidth = 1; ctx.strokeStyle = col.wire; ctx.globalAlpha = sel ? 0.4 : 1;
    ctx.beginPath();
    for (const l of M.links) { const a = dots[l[0]], b = dots[l[1]]; if (seen(a, b)) { ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); } }
    ctx.stroke();

    // 2. Item to file strings, in the item's stage colour. Strings to the four big shared files are lighter.
    for (const s of Object.keys(byStage)) {
      const base = sel ? 0.05 : gs.has(s) ? (s === 'live' ? 0.26 : 0.42) : (s === 'live' ? 0.07 : 0.13);
      ctx.strokeStyle = col[s];
      for (const hub of ['own', 'hub']) {
        ctx.globalAlpha = hub === 'hub' ? base * 0.45 : base;
        ctx.beginPath();
        for (const d of byStage[s]) for (const f of d[hub]) { const b = dots[f]; if (seen(d, b)) { ctx.moveTo(d.sx, d.sy); ctx.lineTo(b.sx, b.sy); } }
        ctx.stroke();
      }
    }
    ctx.strokeStyle = col.reported; ctx.globalAlpha = sel ? 0.05 : gs.has('reported') ? 0.4 : 0.15;
    ctx.beginPath();
    for (let i = R0; i < dots.length; i++) { const d = dots[i], f = D.rgroups[d.rp.g].f; if (f != null && seen(d, dots[f])) { ctx.moveTo(d.sx, d.sy); ctx.lineTo(dots[f].sx, dots[f].sy); } }
    ctx.stroke();

    // 3. The chosen dot's strings, bright, and the lights that run along them.
    const flows = sel ? sel.links : flowsAlways;
    if (sel) for (const l of sel.links) {
      const a = dots[l.a], b = dots[l.b];
      ctx.globalAlpha = l.faint ? 0.3 : 0.9; ctx.lineWidth = l.w; ctx.strokeStyle = l.c === 'wire' ? col.fileHot : col[l.c];
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    }
    if (!still) for (let n = 0; n < flows.length; n++) {
      const l = flows[n];
      if (l.faint) continue;
      const a = dots[l.a], b = dots[l.b], p = (t * 0.42 + n * 0.37) % 1;
      const x = a.sx + (b.sx - a.sx) * p, y = a.sy + (b.sy - a.sy) * p;
      ctx.fillStyle = l.c === 'wire' ? col.accent : col[l.c];
      ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.arc(x, y, 4.4, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, 1.9, 0, 6.2832); ctx.fill();
    }

    // 4. A Ready to build batch: a ring round its plans. The same ring, thinner, round each set of
    // waiting plans and each group of reports. A Hold is an amber string to the item being built.
    const ringOf = (o, pad) => {
      let cx = 0, cy = 0, R = 0;
      for (const i of o.dots) { cx += dots[i].sx; cy += dots[i].sy; }
      cx /= o.dots.length; cy /= o.dots.length;
      for (const i of o.dots) R = Math.max(R, Math.hypot(dots[i].sx - cx, dots[i].sy - cy) + dots[i].rs);
      o.cx = cx; o.cy = cy; o.R = R + pad;
      o.mine = !!sel && o.dots.includes(sel.i);
    };
    const thin = (list, colour, on) => {
      ctx.strokeStyle = colour; ctx.lineWidth = 1.2;
      for (const o of list) {
        if (!o.dots.length) continue;
        ringOf(o, 6);
        if (o.dots.length < 2) continue;
        ctx.globalAlpha = o.mine ? 0.95 : sel ? 0.12 : on ? 0.6 : 0.28;
        ctx.beginPath(); ctx.arc(o.cx, o.cy, o.R, 0, 6.2832); ctx.stroke();
      }
    };
    thin(D.sets, col.you, gs.has('you'));
    thin(D.rgroups, col.reported, gs.has('reported'));
    for (const b of D.batches) {
      if (!b.dots.length) continue;
      ringOf(b, 8);
      b.lit = !sel || b.dots.some((i) => sel.hi.has(i));
      ctx.globalAlpha = b.lit ? 0.9 : 0.2; ctx.strokeStyle = col.ready; ctx.lineWidth = 1.6;
      if (b.dots.length > 1) { ctx.beginPath(); ctx.arc(b.cx, b.cy, b.R, 0, 6.2832); ctx.stroke(); }
      ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4;
      for (const i of b.joinDots) { const d = dots[i]; ctx.beginPath(); ctx.arc(d.sx, d.sy, d.rs + 5, 0, 6.2832); ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.strokeStyle = col.amber; ctx.lineWidth = 1.6;
      for (const h of b.holds) { const d = dots[h.i]; ctx.beginPath(); ctx.moveTo(b.cx, b.cy); ctx.lineTo(d.sx, d.sy); ctx.stroke(); }
    }

    // 5. The file dots: square page, round script, diamond function, ring table, dashed new file.
    for (const b of fileBuckets) {
      ctx.globalAlpha = b.a;
      ctx.fillStyle = ctx.strokeStyle = b.hot ? col.fileHot : col.file;
      ctx.beginPath();
      for (const d of b.list) shape(d, d.rs);
      if (b.type === 0) ctx.fill();
      else { ctx.lineWidth = b.type === 1 ? 1.5 : 1.2; if (b.type === 2) ctx.setLineDash([2.5, 2]); ctx.stroke(); ctx.setLineDash([]); }
    }
    if (sel && sel.i < F) { const d = dots[sel.i]; ctx.globalAlpha = 1; ctx.strokeStyle = col.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(d.sx, d.sy, d.rs + 5, 0, 6.2832); ctx.stroke(); }

    // 6. The items: a dot in its stage colour, its number inside once there is room.
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const { d, i, a } of itemOrder) {
      const s = d.it.s, hollow = STAGES[s].hollow;
      if (d.sx < -30 || d.sx > W + 30 || d.sy < -30 || d.sy > H + 30) continue;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(d.sx, d.sy, d.rs, 0, 6.2832);
      ctx.fillStyle = hollow ? col.bg : col[s]; ctx.fill();
      ctx.lineWidth = hollow ? 2 : 1.5; ctx.strokeStyle = hollow ? col[s] : col.bg; ctx.stroke();
      if (sel && sel.i === i) { ctx.lineWidth = 2; ctx.strokeStyle = col.text; ctx.beginPath(); ctx.arc(d.sx, d.sy, d.rs + 3.5, 0, 6.2832); ctx.stroke(); }
      if (d.rs >= 8.5) {
        setFont(`650 ${Math.round(Math.min(d.rs * (d.it.n.length > 2 ? 0.86 : 1), 12))}px ${FONT}`);
        ctx.fillStyle = hollow ? col[s] : col.ink;
        ctx.fillText(d.it.n, d.sx, d.sy + 0.5);
      }
    }
    // A report: smaller than a plan. A bug is filled, an idea is a ring.
    for (let i = R0; i < dots.length; i++) {
      const d = dots[i];
      if (d.sx < -20 || d.sx > W + 20 || d.sy < -20 || d.sy > H + 20) continue;
      const bug = d.rp.kind === 'bug';
      ctx.globalAlpha = alphaOf(i, d);
      ctx.beginPath(); ctx.arc(d.sx, d.sy, d.rs, 0, 6.2832);
      ctx.fillStyle = bug ? col.reported : col.bg; ctx.fill();
      ctx.lineWidth = bug ? 1.2 : 1.8; ctx.strokeStyle = bug ? col.bg : col.reported; ctx.stroke();
      if (sel && sel.i === i) { ctx.lineWidth = 2; ctx.strokeStyle = col.text; ctx.beginPath(); ctx.arc(d.sx, d.sy, d.rs + 3.5, 0, 6.2832); ctx.stroke(); }
    }

    // 7. Names: the track first, then the chosen dot and its strings, then landmarks, then what the zoom has room for.
    ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    placed.length = 0;
    drawTrack();
    // What each ring is: the page a set shares, the page a group of reports names, the batch.
    for (const o of D.sets) if (o.dots.length > 1 && (o.mine || (!sel && gs.has('you') && k >= 0.8))) label(`${o.name}  ${o.dots.length} plans`, o.cx, o.cy - o.R - 4, col.you, true, 'center');
    for (const o of D.rgroups) if (o.dots.length && (o.mine || (!sel && (gs.has('reported') ? k >= 0.45 : k >= 1.2)))) label(`${o.name}  ${o.dots.length}`, o.cx, o.cy - o.R - 4, col.reported, true, 'center');
    for (const b of D.batches) {
      if (!b.dots.length) continue;
      ctx.globalAlpha = b.lit ? 1 : 0.3;
      if (b.dots.length > 1) label(`Batch ${b.id}`, b.cx, b.cy - b.R - 5, col.ready, true, 'center');
      for (const h of b.holds) { const d = dots[h.i]; label(`Hold${h.by ? `: ${h.by}` : ''}`, (b.cx + d.sx) / 2, (b.cy + d.sy) / 2 - 4, col.amber, true, 'center'); }
      ctx.globalAlpha = 1;
    }
    if (sel) {
      name(sel.i, col.text, true);
      for (const i of sel.rest) name(i, col.text, false);
    }
    if (hover >= 0 && hover < dots.length) name(hover, col.text, true);
    if (!sel) {
      for (const i of landmarks) name(i, col.muted, false);
      if (k >= 1.25) for (let i = 0; i < F; i++) if (dots[i].k === 'page') name(i, col.muted, false);
      if (k >= 1.7) for (let i = F; i < R0; i++) if (dots[i].it.s !== 'live') name(i, col.text, false);
      if (k >= 2.3) for (let i = 0; i < dots.length; i++) name(i, col.muted, false);
    }
  }

  // Where a build is at, read left to right. The stop of the chosen dot is lit; tapping a stop flies to it.
  let stopBoxes = [];
  function drawTrack() {
    const k = view.k, y = M.D.trackY * k + view.y, stops = M.D.stops;
    const at = M.sel ? stageOf(dots[M.sel.i]) : null;
    const xs = stops.map((s) => s.x * k + view.x);
    ctx.globalAlpha = 0.55; ctx.strokeStyle = col.muted; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(xs[0], y); ctx.lineTo(xs[xs.length - 1], y); ctx.stroke();
    ctx.beginPath();
    for (let n = 0; n < xs.length - 1; n++) { const m = (xs[n] + xs[n + 1]) / 2; ctx.moveTo(m - 4, y - 4); ctx.lineTo(m + 1, y); ctx.lineTo(m - 4, y + 4); }
    ctx.stroke();
    stopBoxes = [];
    stops.forEach((s, n) => {
      // The stop's name when there is room between its neighbours, then its short name, else just its count.
      const room = Math.min(n ? xs[n] - xs[n - 1] : Infinity, n < xs.length - 1 ? xs[n + 1] - xs[n] : Infinity);
      setFont(`700 12.5px ${FONT}`);
      const fits = (t) => ctx.measureText(`${t}  ${s.count}`).width <= room - 14;
      const name = fits(s.title) ? s.title : fits(s.short) ? s.short : '';
      const narrow = !name;
      const lit = at ? s.stages.includes(at) : M.groupStages.has(s.stages[0]);
      const colour = col[s.stages[0]];
      ctx.globalAlpha = 1; ctx.fillStyle = col.bg; ctx.beginPath(); ctx.arc(xs[n], y, 7.5, 0, 6.2832); ctx.fill();
      ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(xs[n], y, lit ? 6.5 : 5, 0, 6.2832); ctx.fill();
      if (lit && at) { ctx.strokeStyle = colour; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(xs[n], y, 10.5, 0, 6.2832); ctx.stroke(); }
      const text = narrow ? String(s.count) : `${name}  ${s.count}`;
      setFont(`${lit ? '700' : '600'} ${narrow ? 11 : 12.5}px ${FONT}`);
      const w = ctx.measureText(text).width, x0 = xs[n] - w / 2, ty = y - 14;
      ctx.lineWidth = 3.5; ctx.lineJoin = 'round'; ctx.strokeStyle = col.bg; ctx.strokeText(text, x0, ty);
      ctx.fillStyle = lit ? colour : col.muted; ctx.fillText(text, x0, ty);
      const box = { x0: x0 - 6, y0: ty - 14, x1: x0 + w + 6, y1: y + 10, stop: s };
      stopBoxes.push(box); placed.push(box);
    });
    ctx.globalAlpha = 1;
  }

  function skeleton(text) {
    const el = $('bm-skel');
    if (text) { el.textContent = text; el.classList.remove('gone'); } else el.classList.add('gone');
  }
  // One frame. It asks for the next only while something moves or is waiting to be drawn, so an
  // idle map costs nothing; kick() starts it again.
  function frame(now) {
    raf = 0;
    if (document.hidden) return; // visibilitychange starts it again
    frameNo++;
    if (fileSim) stepLayout(9); // goes on while the phone shows the list, so the map is ready when opened
    const drifting = !reduce.matches && now < liveUntil;
    if (drifting && lastNow) clock += Math.min(now - lastNow, 50); // the drift's own clock, so it picks up where it stopped
    lastNow = now;
    if (flight) {
      const p = clamp((now - flight.t0) / flight.ms, 0, 1), e = ease(p);
      for (const key of ['x', 'y', 'k']) view[key] = flight.from[key] + (flight.to[key] - flight.from[key]) * e;
      if (p >= 1) flight = null;
      dirty = true;
    }
    if (glide) { // a dot that changed stage glides to its new stop
      const p = clamp((now - glide.t0) / glide.ms, 0, 1), e = ease(p);
      for (const g of glide.moves) { g.d.x = g.x0 + (g.x1 - g.x0) * e; g.d.y = g.y0 + (g.y1 - g.y0) * e; }
      if (p >= 1) glide = null;
      dirty = true;
    }
    const busy = !!(fileSim || drifting || (sim && sim.alpha() > 0.002));
    const ready = M.D && W && !(fileSim && reduce.matches); // still: the skeleton shows until the layout is done, then it draws once
    if (ready && (dirty || busy) && !(coarse && !flight && !glide && frameNo % 2)) { // a phone draws at half rate unless something is flying
      dirty = false;
      if (!drawn) { drawn = true; if (!fileSim) skeleton(null); }
      draw();
    }
    if (!raf && (busy || (dirty && ready))) raf = requestAnimationFrame(frame); // a kick() during this frame has already asked
  }

  // ---- Pointer: tap, drag a dot (mouse), pan, pinch, wheel ----
  function pick(px, py) {
    let best = -1, score = Infinity;
    const slop = coarse ? 14 : 6;
    for (let i = dots.length - 1; i >= 0; i--) {
      const d = dots[i], dx = d.sx - px, dy = d.sy - py, rr = d.rs + slop, dist = dx * dx + dy * dy;
      if (dist > rr * rr) continue;
      const dim = M.sel && !M.sel.hi.has(i) && !M.sel.soft.has(i) ? 400 : 0;
      const sc = dist + dim - (d.kind === 'item' ? 80 : 0);
      if (sc < score) { score = sc; best = i; }
    }
    return best;
  }
  // Dragging a dot swings its strings (velocity tilt, docs/MOTION.md move 9): the whole map follows for a moment.
  function makeSim() {
    const F = M.F, R0 = M.R0, C = M.D.centres, links = [];
    for (const [a, b] of M.links) links.push({ source: a, target: b, wiring: true });
    for (let i = F; i < R0; i++) for (const f of dots[i].it.f) links.push({ source: i, target: f, wiring: false, hub: BIG.has(dots[f].id) });
    const degree = new Array(R0).fill(0);
    for (const l of links) { degree[l.source]++; degree[l.target]++; }
    for (const [a, b] of M.mates) links.push({ source: a, target: b, mate: true });
    const item = (d) => d.kind === 'item', live = (d) => d.it.s === 'live';
    return d3.forceSimulation(dots.slice(0, R0))
      .force('link', d3.forceLink(links).distance((l) => (l.mate ? G.mate : l.wiring ? G.fileLink : G.itemLink)).strength((l) => (l.mate ? G.mateK : (l.wiring ? G.fileLinkK : l.hub ? G.link * G.hub : G.link) / Math.max(1, Math.min(degree[l.source.index], degree[l.target.index])))))
      .force('charge', d3.forceManyBody().strength((d) => (item(d) ? (live(d) ? G.liveCharge : G.charge) : G.fileCharge)).distanceMax(G.chargeMax).theta(0.9))
      .force('collide', d3.forceCollide().radius((d) => (item(d) ? (live(d) ? G.liveCollide : G.collide) : G.fileCollide)).strength(0.9))
      .force('x', d3.forceX((d) => (item(d) ? C[d.it.s][0] : 0)).strength((d) => (item(d) ? G.itemX : G.fileX)))
      .force('y', d3.forceY((d) => (item(d) ? C[d.it.s][1] : 0)).strength((d) => (item(d) ? G.itemY : G.fileY)))
      .alpha(0).stop();
  }
  const ptrs = new Map();
  let down = null, pinch = null;
  const at = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = at(e);
    ptrs.set(e.pointerId, p);
    flight = null;
    $('bm-hint').classList.add('gone');
    if (ptrs.size === 1) down = { x: p.x, y: p.y, vx: view.x, vy: view.y, dot: pick(p.x, p.y), moved: false, dragging: false };
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: view.k }; down = null; moved = true; }
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = at(e);
    if (!ptrs.has(e.pointerId)) {
      if (!coarse) { const h = pick(p.x, p.y); if (h !== hover) { hover = h; canvas.classList.toggle('point', h >= 0); wake(); } }
      return;
    }
    ptrs.set(e.pointerId, p);
    if (pinch && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.k * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
      return;
    }
    if (!down) return;
    if (!down.moved && Math.hypot(p.x - down.x, p.y - down.y) > 5) {
      down.moved = true; moved = true;
      if (down.dot >= 0 && down.dot < M.R0 && !coarse && e.pointerType === 'mouse' && !fileSim) { down.dragging = true; glide = null; sim = sim || makeSim(); sim.alpha(0.12).alphaTarget(0.14).restart(); }
      canvas.classList.add('grabbing');
    }
    if (!down.moved) return;
    if (down.dragging) { const d = dots[down.dot]; d.fx = (p.x - view.x) / view.k; d.fy = (p.y - view.y) / view.k; }
    else { view.x = down.vx + p.x - down.x; view.y = down.vy + p.y - down.y; }
    wake();
  });
  function release(e) {
    const p = ptrs.get(e.pointerId);
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (!down || !p) { down = null; return; }
    canvas.classList.remove('grabbing');
    if (down.dragging) { const d = dots[down.dot]; d.fx = null; d.fy = null; if (sim) sim.alphaTarget(0); }
    else if (!down.moved && e.type === 'pointerup') {
      const hit = down.dot < 0 && stopBoxes.find((b) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1);
      if (hit) { select(null); P.setGroup(P.groupOf(hit.stop.stages[0])); moved = true; flyToStop(hit.stop); }
      else select(down.dot, { from: { x: e.clientX, y: e.clientY } });
    }
    down = null;
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { if (hover >= 0) { hover = -1; canvas.classList.remove('point'); touch(); } });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    flight = null; moved = true;
    const p = at(e);
    zoomAt(p.x, p.y, view.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)));
  }, { passive: false });

  // ---- Reading: the first load, then again every minute while the page is in view ----
  function apply(data) {
    const map = data.map || lastMap;
    if (!map) throw new Error('The board came back without its map. Reload the page.');
    const sig = JSON.stringify([data.big, data.items, data.sets, data.reports, data.rgroups, data.batches]);
    const panel = JSON.stringify([data.live, data.todos, data.pulls]);
    if (map === lastMap && sig === lastSig) { // the map is as it was: only the list and the card may need a redraw
      if (panel === lastPanel) return;
      lastPanel = panel;
      Object.assign(M.D, { live: data.live !== false, todos: data.todos || [], pulls: data.pulls || [] });
      $('bm-site-note').hidden = M.D.live;
      P.renderList(true);
      if (M.sel) P.renderCard(null, true);
      return;
    }
    if (fileSim) stepLayout(Infinity);
    const first = !M.D, selKey = M.sel ? keyOf(dots[M.sel.i]) : null;
    lastMap = map; lastSig = sig; lastPanel = panel;
    build(data, map);
    $('bm-site-note').hidden = M.D.live;
    startFileLayout();
    placeItems(!first, fileSim && settle.full ? 25 : 220);
    P.renderGroups();
    P.renderList(!first);
    if (selKey) { const i = dots.findIndex((d) => keyOf(d) === selKey); if (i >= 0) select(i, { fly: false, quiet: true }); else select(null); }
    if (first) { resize(); P.start(); }
    wake();
  }
  async function read() {
    if (reading) return;
    reading = true;
    try { apply(await opts.load(lastMap && M.D ? M.D.key : '')); lastRead = Date.now(); }
    catch (err) { if (!lastRead) P.failed(err); } // a failed refresh keeps the map as it is; the next one tries again
    finally { reading = false; }
  }

  // ---- Start ----
  Object.assign(M, { select, fitAll, flyToStop, inStages, stageOf, resize, redraw: touch, regroup: () => { orderItems(); touch(); } });
  P = buildMapPanels(M);
  readColours();
  new MutationObserver(readColours).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  reduce.addEventListener('change', touch);
  new ResizeObserver(resize).observe(stage);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    touch();
    if (M.D && Date.now() - lastRead >= REFRESH_MS) read();
  });
  // Every minute while in view; a read just made by coming back to the tab counts.
  setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - lastRead >= REFRESH_MS - 2000) read(); }, REFRESH_MS);
  skeleton('Loading the map');
  read();
}
