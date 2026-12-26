// The Mark up editor, for a photo or a PDF page. Fetched the first time something is marked up (openPhotoMarkup in
// supabase-client.js). The page fills the screen: cross, Undo and Done at the top, the tools in one row at the
// bottom, colour, size and fill behind one button (css/mark-up.css has the look, and a phone on its side). The size is
// a slider, with a sample on the page at the size it will come out; with a mark picked, that mark changes instead.
//
// A drag draws. A tap on a mark picks it: drag it, pull a corner, or bin it. Text is typed at the top and shows on
// the page as it is typed. A round magnifier shows what is under the finger. Two fingers zoom and move the page.
// Every change is kept on the phone (markupDraft) until Done has saved it, and comes back if it never did.
//
// Hands the finished picture to `onSave(blob, shapes, size)` as a JPEG (2560 px at most) plus the drawings as data;
// the caller decides where it goes and the original is never touched here. When electrical-symbols.js is loaded
// Plan adds symbols, cable paths with lengths, measuring, a scale and a schedule that can be put on the page.
// `extra`: { title, draftKey, onClose, shapesWidth (the picture's width initialShapes were drawn on) } and from the
// PDF viewer { page, otherSummaries, inheritedScale } (the other marked-up pages, and a scale set on one of them).
// Uses wirePinchZoom, keepMiddle, sharpPdf and markupDraft. Writes no tables itself.
async function drawOnPhoto(url, onSave, initialShapes = null, extra = {}) {
  const overlay = document.createElement('div');
  ensureDarkOverlayStyles();
  overlay.className = 'photo-markup-overlay te-dark-overlay mu';
  overlay.style.zIndex = 400;
  overlay.innerHTML = '<p style="text-align:center; margin-top:40vh;">Loading...</p>';
  document.body.appendChild(overlay);

  let bitmap;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not load the photo');
    bitmap = await createImageBitmap(await res.blob());
  } catch (err) {
    overlay.innerHTML = `<div style="display:grid; gap:12px; justify-items:center; padding:40vh 16px 0;"><p>${escapeHtml(err.message)}</p><button type="button">Close</button></div>`;
    overlay.querySelector('button').addEventListener('click', () => overlay.remove());
    return;
  }

  const plan = typeof ELECTRICAL_SYMBOLS !== 'undefined';
  const fitted = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
  const W = Math.round(bitmap.width * fitted);
  const H = Math.round(bitmap.height * fitted);
  const COLOURS = { '#ef4444': 'Red', '#facc15': 'Yellow', '#22c55e': 'Green', '#3b82f6': 'Blue', '#ffffff': 'White', '#000000': 'Black' };
  // How thick, as a share of the thinnest there used to be. Each step of the slider is the same step to the eye.
  const [THIN, THICK] = [0.6, 8];
  let range = [THIN, THICK]; // what the ends of the slider mean now: wider for a picked mark (syncSlider)
  const thickAt = (v) => range[0] * (range[1] / range[0]) ** (v / 100);
  const slideAt = (thick) => 100 * Math.log(thick / range[0]) / Math.log(range[1] / range[0]);
  const FILLS = ['Outline', 'Solid', 'See through'];
  const WORDS = ['Move here', 'Not in scope', 'Confirm with client', 'Existing', 'New'];
  const $ = (sel) => overlay.querySelector(sel);

  // The last colour, size and fill are remembered on this phone. `size` is the old small, medium or large.
  const usual = { colour: '#ef4444', thick: 2, fill: 0 };
  let pen = usual;
  try { const was = JSON.parse(localStorage.getItem('teops-markup-pen') || '{}'); pen = { colour: was.colour, thick: was.thick || [1, 2, 3.5][was.size], fill: was.fill }; } catch { /* the usual one */ }
  if (!COLOURS[pen.colour] || !(pen.thick >= THIN && pen.thick <= THICK) || !FILLS[pen.fill]) pen = usual;
  const DRAWS = ['pen', 'arrow', 'box', 'scale', 'measure']; // tools drawn with a drag
  let tool = 'pen';

  // Drawings from before: an unsaved one kept on this phone comes first, then what the caller has.
  const draftKey = extra.draftKey || String(url).split('?')[0];
  const canKeep = !/^(data|blob):/.test(draftKey);
  const draft = canKeep ? markupDraft.read(draftKey, !!initialShapes) : null;
  // The file was opened again since: marks an earlier Done put on the page are part of it now and are not drawn a
  // second time. The scale stays, because the lengths need it.
  const before = draft && !initialShapes ? draft.shapes.filter((sh) => !sh.saved || sh.type === 'scale') : draft ? draft.shapes : initialShapes || [];
  const shapes = JSON.parse(JSON.stringify(before));
  const drawnOn = draft ? draft.width : extra.shapesWidth;
  if (drawnOn && drawnOn !== W) { // drawn on a bigger or smaller picture of the same page
    const f = W / drawnOn;
    shapes.forEach((sh) => {
      for (const k of ['x1', 'y1', 'x2', 'y2', 'width', 'side']) if (typeof sh[k] === 'number') sh[k] *= f;
      if (sh.points) sh.points = sh.points.map(([x, y]) => [x * f, y * f]);
    });
  }

  let current = null;     // the mark being drawn
  let still = null;       // where a finger closed the colour and size box: nothing moves until it has gone 6 px
  let press = null;       // a finger down that is not yet a drag: { x, y, cx, cy, moved }
  let dragging = null;    // { shape, x0, y0, orig, before } while a mark is moved
  let resizing = null;    // { shape, orig, handle, anchor, handleOrig, before } while a corner is pulled
  let selected = null;    // the picked mark
  let sizing = null;      // the drawings as they were, while the slider changes the picked mark
  let asking = null;      // the question at the top: { onDone, onCancel, onInput }
  let cableDraft = null;  // a cable path being tapped out, point by point
  let gridMode = 0;       // 0 off, 1 fine, 2 medium, 3 coarse: symbols and points snap to it
  let exporting = false;  // true while the picture is taken, so the grid is not baked into it
  let currentSymbol = plan ? ELECTRICAL_SYMBOLS[0].id : null;
  let circuit = '';       // label given to each symbol as it is placed (e.g. "C1")
  let cableKind = plan ? CABLE_KINDS[0].kind : '';
  let cableSize = plan ? CABLE_KINDS[0].def : '';
  let customCable = '';   // a typed-in name, when "Other..." is the kind
  let afterScale = 'measure'; // the tool to go to once the scale is set
  const cableName = () => (cableKind === '__custom' ? customCable : cableLabel(cableKind, cableSize));
  let allowance = 10;
  let scheduleScope = 'page';
  if (plan) {
    // A scale already set on another page of this document carries over (the
    // lighting, power and cable pages are copies of the same blank page).
    if (extra.inheritedScale && !shapes.some((sh) => sh.type === 'scale')) shapes.push({ ...JSON.parse(JSON.stringify(extra.inheritedScale)), saved: false });
    const existing = shapes.find((sh) => sh.type === 'schedule');
    if (existing) { allowance = existing.allowance ?? allowance; scheduleScope = existing.scope || 'page'; }
  }

  const icon = (d, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const toolBtn = (id, label, d) => `<button type="button" class="mu-tool" data-tool="${id}">${icon(d)}<span>${label}</span></button>`;
  const PENCIL = '<path d="M4 20l4-1L20 7l-3-3L5 16z"/>';
  overlay.innerHTML = `
    <div class="mu-page" id="mk-zoom"><div class="mu-mat"><div class="mu-sheet">
      <img id="mk-under" src="${escapeHtml(url)}" alt="" draggable="false" style="position:absolute; inset:0; width:100%; height:100%; background:#fff;" />
      <canvas id="mk-canvas" width="${W}" height="${H}" style="display:block; position:relative; touch-action:none; cursor:crosshair;"></canvas>
      <canvas id="mk-view" style="position:absolute; pointer-events:none;"></canvas>
    </div></div></div>
    <div class="mu-top">
      <button type="button" class="mu-icon" data-do="close" aria-label="Close">${icon('<path d="M6 6l12 12M18 6L6 18"/>', 22)}</button>
      <span class="mu-name">${escapeHtml(extra.title || '')}</span>
      <span class="mu-mouse"><button type="button" class="mu-icon" data-do="out" aria-label="Zoom out">&minus;</button><button type="button" class="mu-fit" id="mk-zoom-fit" data-do="fit" title="Fit to the screen">100%</button><button type="button" class="mu-icon" data-do="in" aria-label="Zoom in">+</button></span>
      <button type="button" class="mu-icon" id="mk-undo" data-do="undo" aria-label="Undo">${icon('<path d="M9 7L4 12l5 5M4 12h11a5 5 0 010 10"/>', 22)}</button>
      <button type="button" class="mu-main" id="mk-save" data-do="save">Done</button>
    </div>
    <div class="mu-dock">
      ${toolBtn('pen', 'Pen', PENCIL)}${toolBtn('arrow', 'Arrow', '<path d="M5 19L19 5M10 5h9v9"/>')}${toolBtn('box', 'Box', '<rect x="4" y="6" width="16" height="12" rx="1"/>')}${toolBtn('text', 'Text', '<path d="M5 6h14M12 6v13"/>')}
      <button type="button" class="mu-tool" data-do="look" aria-label="Colour, size and fill"><b class="mu-dot"></b><span id="mk-look"></span></button>
      ${plan ? `<button type="button" class="mu-tool" id="mk-plan-btn" data-do="plan">${icon('<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>')}<span>Plan</span></button>` : ''}
    </div>
    <div class="mu-tray" id="mk-look-tray" hidden>
      <div class="mu-row">${Object.entries(COLOURS).map(([c, name]) => `<button type="button" class="mu-colour" data-colour="${c}" aria-label="${name}" style="background:${c};"></button>`).join('')}</div>
      <div class="mu-row mu-size"><b style="width:4px; height:4px;"></b><span><i></i><input type="range" id="mk-size" min="0" max="100" step="1" aria-label="Size" /></span><b style="width:18px; height:18px;"></b></div>
      <div class="mu-row">${FILLS.map((f, i) => `<button type="button" class="mu-pick wide fill" data-fill="${i}">${f}</button>`).join('')}</div>
    </div>
    ${plan ? `
    <div class="mu-tray" id="mk-plan-tray" hidden>
      <div class="mu-row">${[['symbol', 'Symbols'], ['cable', 'Cable path'], ['measure', 'Measure'], ['scale', 'Set scale']].map(([id, label]) => `<button type="button" class="mu-pick wide" data-tool="${id}">${label}</button>`).join('')}</div>
      <div class="mu-row"><span>Snap to a grid</span><select id="mk-grid"><option value="0">Off</option><option value="1">Fine</option><option value="2">Medium</option><option value="3">Coarse</option></select></div>
      <div class="mu-row"><button type="button" class="mu-pick wide" id="mk-schedule" data-do="schedule"></button><select id="mk-scope"><option value="page">This page</option><option value="all">All pages</option></select>
        <span>Extra <input id="mk-allow" type="number" inputmode="decimal" min="0" max="100" value="${allowance}" style="width:64px;" /> %</span></div>
      <p class="mu-small" id="mk-counts" style="margin:12px 0 0;"></p>
    </div>
    <div class="mu-strip" id="mk-symbol-strip" hidden><strong id="mk-symbol-chip"></strong><button type="button" class="secondary" data-do="symbols">Change</button><label style="margin:0; display:flex; align-items:center; gap:6px;">Circuit <input id="mk-circuit" placeholder="C1" maxlength="20" style="width:76px;" /></label></div>
    <div class="mu-strip" id="mk-cable-strip" hidden><select id="mk-cable-kind">${CABLE_KINDS.map((c) => `<option>${c.kind}</option>`).join('')}<option value="__custom">Other...</option></select><select id="mk-cable-size"></select><button type="button" id="mk-finish-cable" data-do="cable">Finish</button></div>
    <div class="mu-symbols" hidden>
      <div class="mu-row"><strong>Pick a symbol</strong><button type="button" data-do="symbols" style="height:40px; padding:0 16px;">Close</button></div>
      <div class="mu-symbols-grid">${ELECTRICAL_SYMBOLS.map((sy) => `<button type="button" data-symbol="${sy.id}" title="${sy.name}"><canvas width="96" height="96" data-id="${sy.id}"></canvas>${sy.name}</button>`).join('')}</div>
    </div>` : ''}
    <div class="mu-pop" hidden><button type="button" class="mu-icon mu-bin" data-do="bin" aria-label="Delete this mark">${icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', 20)}</button><button type="button" class="mu-icon" data-do="edit" aria-label="Change the words">${icon(PENCIL, 20)}</button><button type="button" class="mu-icon" data-do="look" aria-label="Colour and size"><b class="mu-dot"></b></button></div>
    <form class="mu-ask" hidden><label for="mk-ask"></label><div class="mu-ask-line"><input id="mk-ask" autocomplete="off" enterkeyhint="done" /><button class="mu-main">OK</button></div><div class="mu-chips"></div></form>
    <div class="mu-ask" id="mk-leave" hidden><label>Keep this drawing?</label><div class="mu-row"><button type="button" class="mu-pick wide" data-do="throw" style="color:#fca5a5;">Throw it away</button>${canKeep ? '<button type="button" class="mu-pick wide" data-do="later">Finish later</button>' : ''}<button type="button" class="mu-main" data-do="save" style="flex:1 1 100%; justify-content:center;">Done, save it</button></div></div>
    <canvas class="mu-lens" hidden></canvas>
    <div class="mu-sample" hidden><canvas></canvas><small>Actual size</small></div>
    <div class="mu-msg" role="status"></div>`;

  const canvas = $('#mk-canvas');
  // #mk-canvas takes the taps and holds the saved picture. The drawings show on #mk-view, which covers only the
  // part on screen at the screen's own resolution, so a thin line is sharp however far in.
  const view = $('#mk-view'), under = $('#mk-under'), lens = $('.mu-lens'), pop = $('.mu-pop');
  let ctx = canvas.getContext('2d'); // only drawOn() points it elsewhere, for one drawing
  // 100% is the page fitted between the bars; above that the canvas is shown bigger and its holder scrolls.
  const zoomHolder = $('#mk-zoom'), mat = $('.mu-mat');
  let zoom = 1;
  const applyZoom = () => {
    const p = getComputedStyle(mat);
    const w = zoomHolder.clientWidth - parseFloat(p.paddingLeft) - parseFloat(p.paddingRight), h = zoomHolder.clientHeight - parseFloat(p.paddingTop) - parseFloat(p.paddingBottom);
    canvas.style.width = `${Math.round(W * Math.min(Math.max(80, w) / W, Math.max(80, h) / H) * zoom)}px`;
    $('#mk-zoom-fit').textContent = `${Math.round(zoom * 100)}%`;
  };
  applyZoom();
  const onResize = keepMiddle(zoomHolder, canvas, applyZoom);
  window.addEventListener('resize', onResize);
  const zoomer = wirePinchZoom(zoomHolder, () => canvas, {
    getZoom: () => zoom, setZoom: (z) => { zoom = z; applyZoom(); }, min: 1, max: 20,
    onPinchStart: () => letGo(), // a second finger means zoom, not draw
  });
  // The picture sits under the drawings at its full size, and a PDF page is drawn again as it is zoomed.
  if (extra.page) sharpPdf(extra.page.pdf, extra.page.number, zoomHolder, under);

  const baseWidth = () => Math.max(3, W / 300) * pen.thick;
  // Zoomed in, the pen, arrow, box and text come out finer, so one small label can be circled. The plan tools
  // (cables, measuring, symbols) stay one size over the whole page. Handles and tap areas follow the same way.
  const finer = () => 1 / Math.sqrt(zoom);
  const sideAt = (thick) => Math.max(22, W / 45) * thick ** 0.6;
  const symbolSide = () => sideAt(pen.thick);
  const symbolThick = (side) => (side / Math.max(22, W / 45)) ** (1 / 0.6);
  const PLAN_LINES = ['cable', 'measure', 'scale'];
  const fine = (type) => (PLAN_LINES.includes(type) ? 1 : finer());
  const ppm = () => (plan ? scalePxPerMetre(shapes) : null);
  // Grid spacing in canvas pixels: real-world steps once a scale is set
  // (25 cm / 50 cm / 1 m), otherwise fixed fractions of the page width.
  const gridPx = () => {
    if (!gridMode) return 0;
    const m = plan ? ppm() : null;
    return m ? [0, 0.25, 0.5, 1][gridMode] * m : [0, W / 80, W / 40, W / 20][gridMode];
  };
  const snapPt = (x, y) => { const g = gridPx(); return g ? [Math.round(x / g) * g, Math.round(y / g) * g] : [x, y]; };
  const fmtM = (px) => `${(px / ppm()).toFixed(px / ppm() < 10 ? 2 : 1)} m`;
  const scheduleRows = (s) => buildSchedule(shapes, (s.scope || scheduleScope) === 'all' ? extra.otherSummaries : [], s.allowance ?? allowance);

  function outlinedLabel(text, x, y, size, fillColour) {
    ctx.save();
    ctx.font = `bold ${size}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.28;
    ctx.strokeStyle = fillColour === '#000000' ? '#ffffff' : '#000000';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fillColour; ctx.fillText(text, x, y);
    ctx.restore();
  }
  // Point half-way along a path, for putting a length label there.
  function midpointOf(points) {
    const half = polylineLength(points) / 2;
    let acc = 0;
    for (let i = 1; i < points.length; i++) {
      const seg = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      if (acc + seg >= half && seg > 0) {
        const t = (half - acc) / seg;
        return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t];
      }
      acc += seg;
    }
    return points[0];
  }
  function endTicks(s, size) {
    const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1) + Math.PI / 2;
    [[s.x1, s.y1], [s.x2, s.y2]].forEach(([x, y]) => {
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(a) * size, y - Math.sin(a) * size);
      ctx.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
      ctx.stroke();
    });
  }

  const labelSize = (s) => Math.max(11, s.side * 0.42);
  function drawShape(s) {
    ctx.save();
    ctx.strokeStyle = s.colour; ctx.fillStyle = s.colour; ctx.lineWidth = s.width;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (s.type === 'pen') {
      ctx.beginPath();
      s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (s.points.length === 1) ctx.lineTo(s.points[0][0] + 0.01, s.points[0][1]);
      ctx.stroke();
    } else if (s.type === 'box') {
      if (s.fill) {
        ctx.save();
        ctx.globalAlpha = s.fill === 2 ? 0.35 : 1;
        ctx.fillRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1);
        ctx.restore();
      }
      if (s.fill !== 1) ctx.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1);
    } else if (s.type === 'arrow') {
      const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const head = s.width * 5;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.x2, s.y2);
      ctx.lineTo(s.x2 - head * Math.cos(angle - 0.45), s.y2 - head * Math.sin(angle - 0.45));
      ctx.lineTo(s.x2 - head * Math.cos(angle + 0.45), s.y2 - head * Math.sin(angle + 0.45));
      ctx.closePath(); ctx.fill();
    } else if (s.type === 'text') {
      ctx.font = `bold ${Math.round(s.width * 6)}px sans-serif`;
      ctx.textBaseline = 'top';
      // Outline in the opposite tone so text stays readable on any photo.
      ctx.lineWidth = s.width * 0.8;
      ctx.strokeStyle = s.colour === '#000000' ? '#ffffff' : '#000000';
      ctx.strokeText(s.text, s.x1, s.y1);
      ctx.fillText(s.text, s.x1, s.y1);
    } else if (s.type === 'symbol') {
      drawSymbolCanvas(ctx, s.symbolId, s.x1, s.y1, s.side, s.colour, Math.max(1.5, s.side * 0.06));
      if (s.label) outlinedLabel(s.label, s.x1 + s.side / 2, s.y1 + s.side + labelSize(s) * 0.7, labelSize(s), s.colour);
    } else if (s.type === 'schedule') {
      drawScheduleCanvas(ctx, s, scheduleRows(s));
    } else if (s.type === 'scale' || s.type === 'measure') {
      const tick = s.width * 2.5;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
      endTicks(s, tick);
      const text = s.type === 'scale' ? `Scale: ${s.metres || '?'} m` : (ppm() ? fmtM(Math.hypot(s.x2 - s.x1, s.y2 - s.y1)) : '?');
      outlinedLabel(text, (s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2 - Math.max(14, s.width * 4), Math.max(14, s.width * 4.5), s.colour);
    } else if (s.type === 'cable') {
      const pts = cableDraft === s && s.hover ? [...s.points, s.hover] : s.points;
      ctx.setLineDash([s.width * 3, s.width * 2]);
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.setLineDash([]);
      s.points.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, s.width * 0.9, 0, Math.PI * 2); ctx.fill(); });
      if (pts.length > 1 && ppm()) {
        const [mx, my] = midpointOf(pts);
        outlinedLabel(fmtM(polylineLength(pts)), mx, my - Math.max(12, s.width * 3.5), Math.max(13, s.width * 4), s.colour);
      }
    }
    ctx.restore();
  }

  function distToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2)) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function shapeBounds(s, padded = true) {
    let x1, y1, x2, y2;
    if (s.points) {
      const xs = s.points.map(p => p[0]), ys = s.points.map(p => p[1]);
      x1 = Math.min(...xs); x2 = Math.max(...xs); y1 = Math.min(...ys); y2 = Math.max(...ys);
    } else if (s.type === 'text') {
      ctx.font = `bold ${Math.round(s.width * 6)}px sans-serif`;
      x1 = s.x1; y1 = s.y1; x2 = s.x1 + ctx.measureText(s.text).width; y2 = s.y1 + s.width * 6;
    } else if (s.type === 'symbol') {
      x1 = s.x1; y1 = s.y1; x2 = s.x1 + s.side; y2 = s.y1 + s.side + (s.label ? labelSize(s) * 1.4 : 0);
    } else if (s.type === 'schedule') {
      const { width, height } = scheduleItems(s, scheduleRows(s));
      x1 = s.x1; y1 = s.y1; x2 = s.x1 + width; y2 = s.y1 + height;
    } else {
      x1 = Math.min(s.x1, s.x2); x2 = Math.max(s.x1, s.x2); y1 = Math.min(s.y1, s.y2); y2 = Math.max(s.y1, s.y2);
    }
    const pad = padded ? Math.max((s.width || 4) * 2, 14 * finer()) : 0;
    return { x1: x1 - pad, y1: y1 - pad, x2: x2 + pad, y2: y2 + pad };
  }
  const isLineShape = (s) => s.type === 'arrow' || s.type === 'measure' || s.type === 'scale';
  // Resize handles: both ends of a line/arrow/measure/scale, otherwise the
  // four corners of its frame (TL, TR, BR, BL).
  const corners = (b) => [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]];
  // The frame round a picked mark: far enough out that its handles never cover a small one, and never off the page.
  function frameOf(s) {
    const b = shapeBounds(s, false), u = W / canvas.offsetWidth, out = (s.width || 4) * 0.8 + 9 * u, on = (v, most) => Math.min(most - 6 * u, Math.max(6 * u, v));
    return { x1: on(b.x1 - out, W), y1: on(b.y1 - out, H), x2: on(b.x2 + out, W), y2: on(b.y2 + out, H) };
  }
  const handlePoints = (s) => (isLineShape(s) ? [[s.x1, s.y1], [s.x2, s.y2]] : corners(frameOf(s)));
  // Dragging a corner scales the shape about the opposite corner (a box just
  // takes the new corner; lines move the end that was grabbed).
  function applyResize(p) {
    const { shape: sh, orig, handle, anchor, corner, handleOrig } = resizing;
    if (isLineShape(sh)) {
      if (handle === 0) { sh.x1 = p[0]; sh.y1 = p[1]; } else { sh.x2 = p[0]; sh.y2 = p[1]; }
      return;
    }
    if (sh.type === 'box') { sh.x1 = anchor[0]; sh.y1 = anchor[1]; sh.x2 = p[0] - handleOrig[0] + corner[0]; sh.y2 = p[1] - handleOrig[1] + corner[1]; return; }
    const d0 = Math.hypot(handleOrig[0] - anchor[0], handleOrig[1] - anchor[1]) || 1;
    const f = Math.max(0.1, Math.hypot(p[0] - anchor[0], p[1] - anchor[1]) / d0);
    const sc = (v, a) => a + (v - a) * f;
    if (orig.points) sh.points = orig.points.map(([x, y]) => [sc(x, anchor[0]), sc(y, anchor[1])]);
    else { sh.x1 = sc(orig.x1, anchor[0]); sh.y1 = sc(orig.y1, anchor[1]); }
    if (sh.type === 'symbol' || sh.type === 'schedule') { sh.side = Math.max(8, orig.side * f); sh.width = Math.max(1.5, sh.side * 0.06); }
    else if (sh.type === 'text') sh.width = Math.max(1, orig.width * f);
  }
  function moveShape(s, dx, dy) {
    if (s.points) s.points = s.points.map(([x, y]) => [x + dx, y + dy]);
    else {
      s.x1 += dx; s.y1 += dy;
      if (s.x2 !== undefined) { s.x2 += dx; s.y2 += dy; }
    }
  }
  // Lines and paths are picked by how close the click is to the line itself,
  // not by their (often huge) bounding box, so a long cable run doesn't
  // swallow clicks meant for what's underneath it.
  function shapeHit(s, x, y) {
    const tol = Math.max((s.width || 4) * 2, 12 * finer());
    if (s.points) {
      if (s.points.length === 1) return Math.hypot(x - s.points[0][0], y - s.points[0][1]) <= tol;
      for (let i = 1; i < s.points.length; i++) {
        if (distToSeg(x, y, s.points[i - 1][0], s.points[i - 1][1], s.points[i][0], s.points[i][1]) <= tol) return true;
      }
      return false;
    }
    if (s.type === 'arrow' || s.type === 'measure' || s.type === 'scale') return distToSeg(x, y, s.x1, s.y1, s.x2, s.y2) <= tol;
    const b = shapeBounds(s);
    return x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2;
  }
  function shapeAt(x, y) {
    for (let i = shapes.length - 1; i >= 0; i--) if (shapeHit(shapes[i], x, y)) return shapes[i];
    return null;
  }

  // Draws on another canvas, `k` times the size and moved by x, y.
  function drawOn(to, k, x, y, draw) {
    const own = ctx;
    ctx = to;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    try { draw(); } finally { ctx.restore(); ctx = own; }
  }
  // The drawings alone: the PDF viewer shows a page marked up but not saved yet as sharp as the page itself.
  const paintMarks = (to, k, x, y) => drawOn(to, k, x, y, () => shapes.forEach(drawShape));
  function redraw() {
    if (exporting) { ctx.drawImage(bitmap, 0, 0, W, H); drawAll(); return; }
    const c = canvas.getBoundingClientRect(), h = zoomHolder.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const left = Math.max(c.left, h.left), top = Math.max(c.top, h.top);
    const w = Math.max(1, Math.min(c.right, h.right) - left), t = Math.max(1, Math.min(c.bottom, h.bottom) - top);
    const [vw, vh] = [Math.ceil(w * dpr), Math.ceil(t * dpr)];
    if (view.width !== vw || view.height !== vh) { view.width = vw; view.height = vh; }
    view.style.cssText = `position:absolute; pointer-events:none; left:${left - c.left}px; top:${top - c.top}px; width:${vw / dpr}px; height:${vh / dpr}px;`;
    const to = view.getContext('2d');
    to.clearRect(0, 0, vw, vh);
    drawOn(to, c.width * dpr / W, (c.left - left) * dpr, (c.top - top) * dpr, drawAll);
    drawSample();
    placePop();
  }
  // Whether the box with the slider hides the middle of this mark, or part of it.
  function underTray(s, tray) {
    const c = canvas.getBoundingClientRect(), k = c.width / W, b = shapeBounds(s, false);
    return c.top + b.y2 * k > tray.offsetTop && c.left + b.x2 * k > tray.offsetLeft && c.left + b.x1 * k < tray.offsetLeft + tray.offsetWidth;
  }
  // While the size slider is open: a short sample of what will be drawn next, at the size it will come out, over the
  // page and never on it. A picked mark shows its own size, so it gets a sample only when that box covers it.
  function drawSample() {
    const el = $('.mu-sample'), tray = $('#mk-look-tray'), bar = $('.mu-top'), k = canvas.offsetWidth / W;
    el.hidden = tray.hidden || (selected && (selected.type === 'schedule' || !underTray(selected, tray)));
    view.style.opacity = el.hidden ? '' : 0.25; // so it is not mixed up with the marks already there
    if (el.hidden) return;
    const top = bar.offsetHeight > bar.offsetWidth ? 8 : bar.offsetTop + bar.offsetHeight + 8; // on its side the bar is at the edge
    const wide = tray.offsetWidth, tall = Math.max(40, tray.offsetTop - top - 34);
    el.style.cssText = `left:${tray.offsetLeft}px; top:${top}px; width:${wide}px; height:${tray.offsetTop - top - 8}px;`;
    const like = selected || { type: tool, colour: tool === 'scale' ? '#0ea5e9' : pen.colour, width: baseWidth() * fine(tool), fill: pen.fill, text: WORDS[0], symbolId: currentSymbol, side: symbolSide() };
    const u = 1 / k, type = like.type === 'measure' ? 'scale' : like.type; // the same length on the screen at any zoom
    const s = { type, colour: like.colour, width: like.width, x1: 0, y1: 0, x2: 130 * u, y2: type === 'box' ? 70 * u : 0 };
    if (type === 'pen') s.points = Array.from({ length: 41 }, (_, i) => [i * 4 * u, Math.sin(i / 5) * 18 * u]);
    if (type === 'cable') s.points = [[0, 0], [65 * u, 24 * u], [130 * u, 0]];
    if (type === 'box') s.fill = like.fill;
    if (type === 'scale') s.metres = 5;
    if (type === 'symbol') Object.assign(s, { symbolId: like.symbolId, side: like.side });
    if (type === 'text') { s.text = like.text; if (shapeBounds(s, false).x2 * k > wide - 16) s.text = 'Aa'; }
    const b = shapeBounds(s, false), out = s.width * ({ arrow: 2.4, scale: 7, cable: 7 }[s.type] || 0.7) + 1;
    const w = Math.min(wide, (b.x2 - b.x1 + out * 2) * k), h = Math.min(tall, (b.y2 - b.y1 + out * 2) * k), dpr = window.devicePixelRatio || 1;
    const to = el.firstChild;
    to.width = Math.ceil(w * dpr); to.height = Math.ceil(h * dpr);
    to.style.cssText = `width:${w}px; height:${h}px;`;
    drawOn(to.getContext('2d'), k * dpr, w * dpr / 2 - (b.x1 + b.x2) / 2 * k * dpr, h * dpr / 2 - (b.y1 + b.y2) / 2 * k * dpr, () => drawShape(s));
  }
  function drawAll() {
    const g = gridPx();
    if (g >= 5 && !exporting) {
      ctx.save();
      ctx.strokeStyle = 'rgba(14,165,233,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 0; gx <= W; gx += g) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
      for (let gy = 0; gy <= H; gy += g) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
      ctx.stroke();
      ctx.restore();
    }
    shapes.forEach(drawShape);
    if (current) drawShape(current);
    if (cableDraft) drawShape(cableDraft);
    if (selected && !sizing) { // nothing over it while its size is being judged
      const b = frameOf(selected);
      const hs = 11 * W / canvas.offsetWidth; // 11 px on the screen, however far in
      ctx.save();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = Math.max(2, W / 600) * finer(); ctx.setLineDash([8 * finer(), 6 * finer()]);
      if (!isLineShape(selected)) ctx.strokeRect(b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1);
      ctx.setLineDash([]);
      handlePoints(selected).forEach(([hx, hy]) => {
        ctx.fillStyle = '#ffffff'; ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
        ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
      });
      ctx.restore();
    }
  }

  // What can be done from here is what shows: the picked mark's buttons, the tool's own strip, one tray at a time.
  function refresh() {
    overlay.querySelectorAll('.mu-dock [data-tool], #mk-plan-tray [data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
    const look = selected || { colour: pen.colour };
    overlay.querySelectorAll('.mu-dot').forEach((d) => { d.style.background = d.closest('.mu-pop') ? look.colour : pen.colour; });
    $('#mk-look').textContent = COLOURS[pen.colour];
    overlay.querySelectorAll('[data-colour]').forEach((b) => b.classList.toggle('on', b.dataset.colour === look.colour));
    $('.mu-size').hidden = !!selected && selected.type === 'schedule'; // the schedule is sized by its corners
    if (!sizing) syncSlider();
    overlay.querySelectorAll('[data-fill]').forEach((b) => { b.hidden = (selected ? selected.type : tool) !== 'box'; b.classList.toggle('on', Number(b.dataset.fill) === (selected && selected.type === 'box' ? selected.fill || 0 : pen.fill)); });
    $('#mk-undo').disabled = !history.length && !cableDraft;
    if (!plan) return;
    const planTool = ['symbol', 'cable', 'measure', 'scale'].includes(tool);
    $('#mk-plan-btn').classList.toggle('on', planTool);
    $('#mk-plan-btn span').textContent = { symbol: 'Symbols', cable: 'Cable', measure: 'Measure', scale: 'Scale' }[tool] || 'Plan';
    const quiet = !!overlay.querySelector('.mu-tray:not([hidden]), .mu-symbols:not([hidden])') || !!asking;
    $('#mk-symbol-strip').hidden = quiet || tool !== 'symbol';
    $('#mk-cable-strip').hidden = quiet || tool !== 'cable';
    $('#mk-finish-cable').hidden = !cableDraft || cableDraft.points.length < 2;
    $('#mk-symbol-chip').textContent = (ELECTRICAL_SYMBOLS.find((sy) => sy.id === currentSymbol) || {}).name || '';
    overlay.querySelectorAll('[data-symbol]').forEach((b) => b.classList.toggle('on', b.dataset.symbol === currentSymbol));
    if (!$('#mk-plan-tray').hidden) updateCounts();
  }
  // Sits the slider at the picked mark's own size, or the pen's. A mark is measured by itself, not by the zoom now, and
  // the slider reaches as far as the mark does, so touching it never makes the mark jump.
  function syncSlider() {
    const s = selected, own = !s ? pen.thick : s.type === 'symbol' ? symbolThick(s.side) : s.width / Math.max(3, W / 300);
    range = s ? [Math.min(THIN / 5, own), Math.max(THICK, own)] : [THIN, THICK];
    showSize(slideAt(own));
  }
  function showSize(v) { $('#mk-size').value = v; $('#mk-size').parentElement.style.setProperty('--at', `${v}%`); }
  function updateCounts() {
    const sum = summariseMarkup(shapes);
    const parts = ELECTRICAL_SYMBOLS.filter((sy) => sum.symbols[sy.id]).map((sy) => `${sy.name} x${sum.symbols[sy.id]}`);
    const circuits = Object.entries(sum.circuits).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([l, n]) => `${l} x${n}`);
    if (circuits.length) parts.push(`Circuits: ${circuits.join(', ')}`);
    Object.entries(sum.cables).forEach(([name, c]) => parts.push(`${name}: ${c.runs} run${c.runs === 1 ? '' : 's'}${ppm() ? `, ${c.metres.toFixed(1)} m` : ''}`));
    $('#mk-counts').textContent = parts.length ? `On this page: ${parts.join(', ')}` : '';
    $('#mk-schedule').textContent = shapes.some((sh) => sh.type === 'schedule') ? 'Remove schedule' : 'Add schedule';
    ['Fine', 'Medium', 'Coarse'].forEach((name, i) => { $('#mk-grid').options[i + 1].textContent = ppm() ? `${name} (${['25 cm', '50 cm', '1 m'][i]})` : name; });
  }
  let sayTimer;
  function say(text, bad = false) {
    clearTimeout(sayTimer);
    $('.mu-msg').textContent = text;
    $('.mu-msg').classList.toggle('plain', !bad);
    if (!bad) sayTimer = setTimeout(() => { $('.mu-msg').textContent = ''; }, 3500);
  }
  // The picked mark's bin, words and colour, just above it (or under it at the top of the screen).
  function placePop() {
    pop.hidden = !selected || !!dragging || !!resizing || !!sizing || !!asking || !$('.mu-sample').hidden;
    if (pop.hidden) return;
    pop.querySelector('[data-do="edit"]').hidden = !['text', 'symbol', 'scale'].includes(selected.type);
    pop.querySelector('[data-do="look"]').hidden = selected.type === 'scale';
    const c = canvas.getBoundingClientRect(), b = frameOf(selected), k = c.width / W;
    const top = c.top + b.y1 * k - 54, w = pop.offsetWidth;
    const side = overlay.querySelector('.mu-dock').offsetHeight > 100 ? 78 : 8; // on its side the bars are at the edges
    pop.style.left = `${Math.min(innerWidth - w - side, Math.max(side, c.left + (b.x1 + b.x2) / 2 * k - w / 2))}px`;
    pop.style.top = `${Math.min(innerHeight - 140, Math.max(8, top < 66 ? Math.max(66, c.top + b.y2 * k + 10) : top))}px`;
  }

  // Undo puts the drawings back as they were before each change.
  const history = [];
  const snapshot = () => JSON.stringify(shapes);
  const start = draft ? JSON.stringify(initialShapes || []) : snapshot(); // back to this: nothing to keep
  const keep = () => { if (canKeep) { if (snapshot() === start) markupDraft.clear(draftKey); else markupDraft.write(draftKey, shapes, W); } };
  function changed(before) {
    if (before === snapshot()) return;
    history.push(before);
    if (history.length > 200) history.shift();
    keep();
    refresh();
  }
  function undo() {
    if (asking) { answer(false); return; }
    if (sizing) endSlide();
    if (cableDraft) { cableDraft.points.pop(); if (!cableDraft.points.length) cableDraft = null; }
    else if (history.length) { shapes.splice(0, shapes.length, ...JSON.parse(history.pop())); selected = null; keep(); }
    refresh(); redraw();
  }
  const change = (fn) => { const before = snapshot(); fn(); changed(before); redraw(); };

  // One question at a time, typed at the top so the keyboard never covers it.
  function ask({ label, value = '', chips = [], number = false, needed = false, onInput, onDone, onCancel }) {
    shutTrays();
    asking = { needed, onInput, onDone, onCancel };
    say('');
    const form = $('form.mu-ask'), input = $('#mk-ask');
    form.querySelector('label').textContent = label;
    input.value = value;
    input.inputMode = number ? 'decimal' : 'text';
    $('.mu-chips').hidden = !chips.length;
    $('.mu-chips').innerHTML = chips.map((c) => `<button type="button" data-word="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('');
    form.hidden = false;
    refresh(); redraw();
    input.focus();
  }
  function answer(ok) {
    if (!asking) return;
    const a = asking, value = $('#mk-ask').value.trim();
    asking = null;
    $('form.mu-ask').hidden = true;
    $('#mk-ask').blur();
    if (ok) a.onDone(value); else if (a.onCancel) a.onCancel();
    refresh(); redraw();
  }
  $('form.mu-ask').addEventListener('submit', (e) => { e.preventDefault(); answer(true); });
  $('#mk-ask').addEventListener('input', (e) => { if (asking && asking.onInput) { asking.onInput(e.target.value); redraw(); } });

  // Words go on the page as they are typed.
  function typeText(shape, before) {
    const was = shape.text;
    ask({
      label: 'Type your note', value: was, chips: WORDS,
      onInput: (v) => { shape.text = v; },
      onDone: (v) => {
        shape.text = v;
        if (!v) shapes.splice(shapes.indexOf(shape), 1);
        selected = v ? shape : null;
        changed(before);
      },
      onCancel: () => { if (was) shape.text = was; else shapes.splice(shapes.indexOf(shape), 1); selected = null; },
    });
    // high enough up the page that the keyboard does not cover it
    const c = canvas.getBoundingClientRect(), y = c.top + shape.y1 * c.height / H;
    if (y > innerHeight * 0.4) zoomHolder.scrollTop += y - innerHeight * 0.4;
  }
  function editSelected() {
    const sh = selected, before = snapshot();
    if (sh.type === 'text') typeText(sh, before);
    else if (sh.type === 'symbol') ask({ label: 'Circuit or label (empty takes it off)', value: sh.label || '', onDone: (v) => { if (v) sh.label = v; else delete sh.label; changed(before); } });
    else askScale(sh, before);
  }
  function askScale(sh, before) {
    ask({
      label: 'How long is that line in real life, in metres?', value: sh.metres || '', number: true, needed: true,
      onDone: (v) => {
        const metres = parseFloat(v.replace(',', '.'));
        const isNew = !shapes.includes(sh);
        current = null;
        if (!(metres > 0)) { if (isNew) say('No length typed, so the scale is not set.'); return; }
        sh.metres = metres;
        if (isNew) {
          for (let i = shapes.length - 1; i >= 0; i--) if (shapes[i].type === 'scale') shapes.splice(i, 1);
          shapes.push(sh);
          tool = afterScale;
          afterScale = 'measure';
          say('Scale set.');
        }
        changed(before);
      },
      onCancel: () => { current = null; },
    });
  }

  // Also when the box is closed mid slide (Escape), so a new size is always kept and undone on its own.
  function endSlide() {
    const before = sizing;
    sizing = null;
    rememberPen();
    if (before) changed(before);
  }
  function shutTrays(but = null) { if (sizing) endSlide(); overlay.querySelectorAll('.mu-tray, .mu-symbols, #mk-leave').forEach((t) => { if (t !== but) t.hidden = true; }); }
  function toggle(tray) { const show = tray.hidden; answer(true); shutTrays(); tray.hidden = !show; refresh(); redraw(); }
  function finishCable() {
    if (!cableDraft) return;
    const done = cableDraft;
    cableDraft = null;
    delete done.hover;
    if (done.points.length >= 2) change(() => shapes.push(done)); else { refresh(); redraw(); }
  }
  function setTool(t) {
    answer(true);
    if (t !== 'cable') finishCable();
    selected = null;
    shutTrays();
    tool = t;
    if ((t === 'cable' || t === 'measure') && !ppm()) { // lengths need a scale: straight to it, and back after
      afterScale = t;
      tool = 'scale';
      say('First the scale: draw along something you know the length of.');
    } else if (t === 'scale') { afterScale = 'measure'; say('Draw along something you know the length of.'); }
    if (t === 'symbol') $('.mu-symbols').hidden = false;
    refresh(); redraw();
  }
  // Colour, size and fill: for the picked mark when there is one, and for what is drawn next.
  const rememberPen = () => { try { localStorage.setItem('teops-markup-pen', JSON.stringify(pen)); } catch { /* not remembered */ } };
  function setLook(next) {
    pen = { ...pen, ...next };
    rememberPen();
    const sh = selected;
    if (sh) change(() => {
      if ('colour' in next) sh.colour = next.colour;
      if ('fill' in next && sh.type === 'box') sh.fill = next.fill;
    });
    shutTrays();
    refresh(); redraw();
  }
  // The slider. A picked mark grows from its middle, and the whole slide is one Undo. What is drawn next follows it.
  $('#mk-size').addEventListener('input', (e) => {
    const v = Number(e.target.value), sh = selected, thick = thickAt(v);
    showSize(v);
    pen = { ...pen, thick: Math.min(THICK, Math.max(THIN, sh && sh.type !== 'symbol' ? thick / fine(sh.type) : thick)) };
    if (sh) {
      if (!sizing) sizing = snapshot();
      if (sh.type === 'symbol') { const side = sideAt(thick), d = (sh.side - side) / 2; sh.x1 += d; sh.y1 += d; sh.side = side; sh.width = Math.max(1.5, side * 0.06); }
      else {
        const a = shapeBounds(sh, false);
        sh.width = Math.max(3, W / 300) * thick;
        const b = shapeBounds(sh, false);
        if (sh.type === 'text') moveShape(sh, (a.x1 + a.x2 - b.x1 - b.x2) / 2, (a.y1 + a.y2 - b.y1 - b.y2) / 2);
      }
    }
    redraw();
  });
  $('#mk-size').addEventListener('change', () => { endSlide(); redraw(); });

  if (plan) {
    overlay.querySelectorAll('.mu-symbols canvas').forEach((cv) => drawSymbolCanvas(cv.getContext('2d'), cv.dataset.id, 8, 8, 80, '#000000', 4));
    // Cable: pick a kind, then one of that kind's sizes.
    const kindSel = $('#mk-cable-kind'), sizeSel = $('#mk-cable-size');
    const cableChanged = () => {
      const k = CABLE_KINDS.find((c) => c.kind === cableKind);
      sizeSel.hidden = !k;
      if (k) { sizeSel.innerHTML = k.sizes.map((sz) => `<option value="${sz}">${sz}${k.unit}</option>`).join(''); sizeSel.value = cableSize; }
      if (cableDraft) cableDraft.cable = cableName();
    };
    kindSel.addEventListener('change', () => {
      if (kindSel.value !== '__custom') { cableKind = kindSel.value; cableSize = CABLE_KINDS.find((c) => c.kind === cableKind).def; cableChanged(); return; }
      const back = () => { kindSel.value = cableKind; };
      ask({ label: 'Cable name', value: customCable, onDone: (v) => { if (!v) { back(); return; } customCable = v; cableKind = '__custom'; cableChanged(); }, onCancel: back });
    });
    sizeSel.addEventListener('change', () => { cableSize = sizeSel.value; if (cableDraft) cableDraft.cable = cableName(); });
    cableChanged();
    $('#mk-circuit').addEventListener('input', (e) => { circuit = e.target.value.trim(); });
    $('#mk-grid').addEventListener('change', (e) => { gridMode = parseInt(e.target.value, 10) || 0; redraw(); });
    const schedules = (fn) => change(() => shapes.filter((sh) => sh.type === 'schedule').forEach(fn));
    $('#mk-allow').addEventListener('input', (e) => { allowance = Math.max(0, parseFloat(e.target.value) || 0); schedules((sh) => { sh.allowance = allowance; }); });
    $('#mk-scope').value = scheduleScope;
    $('#mk-scope').addEventListener('change', (e) => { scheduleScope = e.target.value; schedules((sh) => { sh.scope = scheduleScope; }); });
  }
  function toggleSchedule() {
    shutTrays();
    change(() => {
      const idx = shapes.findIndex((sh) => sh.type === 'schedule');
      if (idx >= 0) { shapes.splice(idx, 1); selected = null; return; }
      const side = Math.min(symbolSide(), W / 16); // the table is 13.5 of these wide and has to fit the page
      shapes.push({
        type: 'schedule', colour: pen.colour === '#ffffff' ? '#000000' : pen.colour, side, width: Math.max(1.5, side * 0.06),
        x1: Math.max(10, W - side * 13.5 - 20), y1: 20, allowance, scope: scheduleScope,
      });
      selected = shapes[shapes.length - 1];
    });
  }

  // The magnifier: twice the size of the screen, above the finger (or beside it at the top), for a touch only.
  function showLens(e) {
    if (!e || e.pointerType === 'mouse') { lens.hidden = true; return; }
    const D = 124, dpr = window.devicePixelRatio || 1, seen = D / 2; // seen: how much of the screen it shows
    if (lens.width !== D * dpr) lens.width = lens.height = D * dpr;
    lens.hidden = false;
    lens.style.left = `${Math.min(innerWidth - D - 4, Math.max(4, e.clientY < D + 40 ? (e.clientX > innerWidth / 2 ? e.clientX - D - 50 : e.clientX + 50) : e.clientX - D / 2))}px`;
    lens.style.top = `${Math.max(4, e.clientY - D - 34)}px`;
    const to = lens.getContext('2d'), k = D * dpr / seen, x0 = e.clientX - seen / 2, y0 = e.clientY - seen / 2;
    to.fillStyle = '#000';
    to.fillRect(0, 0, lens.width, lens.height);
    const sheet = canvas.parentElement;
    [under, ...sheet.querySelectorAll('canvas')].forEach((el) => {
      const r = el.getBoundingClientRect();
      if (el === canvas || !r.width) return;
      to.drawImage(el, (r.left - x0) * k, (r.top - y0) * k, r.width * k, r.height * k);
    });
    to.strokeStyle = '#38bdf8';
    to.lineWidth = dpr;
    to.beginPath();
    to.moveTo(lens.width / 2, lens.height / 2 - 9 * dpr); to.lineTo(lens.width / 2, lens.height / 2 + 9 * dpr);
    to.moveTo(lens.width / 2 - 9 * dpr, lens.height / 2); to.lineTo(lens.width / 2 + 9 * dpr, lens.height / 2);
    to.stroke();
  }

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)];
  };
  // A finger that turned out to be a pinch, or a call coming in: whatever it started is put back.
  function letGo() {
    const held = dragging || resizing;
    if (held) { Object.keys(held.shape).forEach((k) => delete held.shape[k]); Object.assign(held.shape, held.orig); }
    dragging = resizing = press = null;
    if (!asking) current = null;
    lens.hidden = true;
    overlay.classList.remove('mu-busy');
    redraw();
  }
  function startMark() {
    const [x, y] = tool === 'pen' ? [press.x, press.y] : snapPt(press.x, press.y);
    current = tool === 'pen'
      ? { type: 'pen', colour: pen.colour, width: baseWidth() * finer(), points: [[x, y]] }
      : { type: tool, colour: tool === 'scale' ? '#0ea5e9' : pen.colour, width: baseWidth() * (tool === 'arrow' || tool === 'box' ? finer() : 1), x1: x, y1: y, x2: x, y2: y, ...(tool === 'box' ? { fill: pen.fill } : {}) };
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button) return;
    e.preventDefault(); // the box being typed in keeps the keyboard until answer() lets it go
    if (asking) { if (!asking.needed || $('#mk-ask').value.trim()) answer(true); return; } // the length of the scale is needed: the line waits for it
    const open = overlay.querySelector('.mu-tray:not([hidden]), .mu-symbols:not([hidden]), #mk-leave:not([hidden])');
    const looking = open && open.id === 'mk-look-tray'; // after choosing a size a drag draws straight away, a tap only closes the box
    if (open) { shutTrays(); refresh(); redraw(); if (!looking) return; }
    still = looking ? [e.clientX, e.clientY] : null;
    const [x, y] = pos(e);
    canvas.setPointerCapture(e.pointerId);
    if (selected) {
      const hs = handlePoints(selected), reach = Math.max(Math.max(14, W / 70) * finer(), 18 * W / canvas.offsetWidth);
      const orig = JSON.parse(JSON.stringify(selected)), before = snapshot();
      const near = hs.map(([hx, hy]) => Math.hypot(x - hx, y - hy)), idx = near.indexOf(Math.min(...near));
      const mid = shapeBounds(selected), centre = Math.hypot(x - (mid.x1 + mid.x2) / 2, y - (mid.y1 + mid.y2) / 2); // the middle of a small mark moves it
      if (near[idx] <= reach && near[idx] < centre) { const own = corners(shapeBounds(selected, false)); resizing = { shape: selected, orig, before, handle: idx, anchor: own[(idx + 2) % 4], corner: own[idx], handleOrig: hs[idx] }; return; }
      if (shapeHit(selected, x, y)) { dragging = { shape: selected, x0: x, y0: y, orig, before }; return; }
    }
    press = { x, y, cx: e.clientX, cy: e.clientY, moved: false, looking };
    if (tool === 'symbol' || tool === 'cable') showLens(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (still && Math.hypot(e.clientX - still[0], e.clientY - still[1]) <= 6) return;
    still = null;
    const [rx, ry] = pos(e);
    if (resizing) { overlay.classList.add('mu-busy'); applyResize([rx, ry]); redraw(); showLens(e); return; }
    if (dragging) {
      // Always from where the mark started, so snapping to the grid does not add up rounding as it moves.
      const sh = dragging.shape;
      overlay.classList.add('mu-busy');
      Object.assign(sh, JSON.parse(JSON.stringify(dragging.orig)));
      moveShape(sh, rx - dragging.x0, ry - dragging.y0);
      if (gridPx()) {
        const anchor = sh.type === 'symbol' ? [sh.x1 + sh.side / 2, sh.y1 + sh.side / 2] : (sh.points ? sh.points[0] : [sh.x1, sh.y1]);
        const [ax, ay] = snapPt(anchor[0], anchor[1]);
        moveShape(sh, ax - anchor[0], ay - anchor[1]);
      }
      redraw();
      return;
    }
    if (cableDraft && !asking) { cableDraft.hover = snapPt(rx, ry); redraw(); }
    if (!press) return;
    if (!press.moved && Math.hypot(e.clientX - press.cx, e.clientY - press.cy) > 6) {
      press.moved = true;
      if (DRAWS.includes(tool)) { selected = null; startMark(); overlay.classList.add('mu-busy'); }
    }
    if (tool === 'symbol' || tool === 'cable') { if (press.moved) { press.x = rx; press.y = ry; } showLens(e); return; }
    if (!current) return;
    if (current.type === 'pen') current.points.push([rx, ry]);
    else [current.x2, current.y2] = snapPt(rx, ry);
    redraw();
    if (current.type !== 'pen') showLens(e);
  });
  function tap(x, y) {
    if (tool === 'cable') {
      const at = snapPt(x, y);
      if (!cableDraft) cableDraft = { type: 'cable', colour: pen.colour, width: baseWidth(), cable: cableName(), points: [at] };
      else cableDraft.points.push(at);
      return;
    }
    const hit = shapeAt(x, y);
    const picks = hit && (tool === 'symbol' ? hit.type === 'symbol' : tool !== 'text' || hit.type === 'text');
    if (picks) { selected = hit; return; }
    if (tool === 'symbol') { placeSymbol(x, y); return; }
    selected = null;
    if (tool !== 'text') return;
    const before = snapshot();
    const shape = { type: 'text', colour: pen.colour, width: baseWidth() * finer(), x1: x, y1: Math.min(y, H - baseWidth() * finer() * 6), text: '' };
    shapes.push(shape);
    typeText(shape, before);
  }
  function placeSymbol(px, py) {
    const side = symbolSide(), [x, y] = snapPt(px, py);
    selected = null;
    change(() => shapes.push({ type: 'symbol', symbolId: currentSymbol, colour: pen.colour, side, width: Math.max(1.5, side * 0.06), x1: x - side / 2, y1: y - side / 2, ...(circuit ? { label: circuit } : {}) }));
  }
  canvas.addEventListener('pointerup', () => {
    lens.hidden = true;
    overlay.classList.remove('mu-busy');
    const held = dragging || resizing, was = press, mark = current;
    dragging = resizing = press = null;
    if (held) { changed(held.before); refresh(); redraw(); return; }
    if (!was) return;
    if (!mark) {
      if (was.looking && !was.moved) return;
      if (was.moved && tool === 'symbol') placeSymbol(was.x, was.y);
      else if (!was.moved || tool === 'cable') tap(was.x, was.y);
      refresh(); redraw();
      return;
    }
    const long = mark.points || Math.hypot(mark.x2 - mark.x1, mark.y2 - mark.y1) >= 8 * finer();
    if (long && mark.type === 'scale') { askScale(mark, snapshot()); return; } // it stays on the page while it is asked
    current = null;
    if (long) change(() => shapes.push(mark)); else redraw();
  });
  canvas.addEventListener('pointercancel', letGo);
  canvas.addEventListener('click', () => { if (asking) { $('#mk-ask').blur(); $('#mk-ask').focus(); } }); // an iPhone opens the keyboard on a click only
  canvas.addEventListener('dblclick', () => {
    if (tool === 'cable' && cableDraft) {
      // The two clicks of a double click each added a point at the same spot.
      const p = cableDraft.points;
      if (p.length > 1 && Math.hypot(p[p.length - 1][0] - p[p.length - 2][0], p[p.length - 1][1] - p[p.length - 2][1]) < 6) p.pop();
      finishCable();
    } else if (selected && ['text', 'symbol', 'scale'].includes(selected.type) && !asking) editSelected();
  });

  // Gives the big pictures' memory back at once: an iPhone runs out over a long plan set. paintMarks still works.
  function shut() {
    overlay.remove();
    window.removeEventListener('resize', onResize);
    document.removeEventListener('keydown', onKey);
    bitmap.close();
    for (const c of [canvas, view, lens]) c.width = c.height = 0;
    if (extra.onClose) extra.onClose();
  }
  let saving = false;
  async function save() {
    if (saving) return;
    answer(true);
    finishCable();
    shutTrays();
    selected = null;
    if (!history.length && !draft) { shut(); return; } // nothing drawn: nothing to save
    if (!shapes.length && !(initialShapes || []).length) { markupDraft.clear(draftKey); shut(); return; }
    const btn = $('#mk-save');
    saving = true;
    btn.disabled = true;
    btn.textContent = 'Saving...';
    overlay.classList.add('mu-saving'); // takes every tap, so none lands on the screen behind
    try {
      refresh();
      exporting = true; redraw();
      const picture = new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      exporting = false; ctx.clearRect(0, 0, W, H); redraw();
      const blob = await picture;
      if (!blob) throw new Error('Could not make the picture.');
      // Schedules carry the rows they showed when saved, so the PDF does not need the other pages' data to draw them.
      const out = JSON.parse(snapshot());
      out.forEach((sh) => { sh.saved = true; if (plan && sh.type === 'schedule') sh.rows = scheduleRows(sh); });
      await onSave(blob, out, { width: W, height: H, paintMarks });
      markupDraft.clear(draftKey);
      shut();
    } catch (err) {
      say(`Not saved: ${err.message}${canKeep ? ' Your drawing is kept on this phone, press Done to try again.' : ' Press Done to try again.'}`, true);
      saving = false;
      btn.disabled = false;
      btn.textContent = 'Done';
      overlay.classList.remove('mu-saving');
    }
  }
  function leave() {
    answer(true);
    finishCable();
    if (!history.length && !draft) { shut(); return; }
    if (!$('#mk-leave').hidden) { shutTrays(); return; }
    shutTrays();
    selected = null;
    $('#mk-leave').hidden = false;
    refresh(); redraw();
  }

  const actions = {
    close: leave, save, undo, bin: () => { const sh = selected; selected = null; change(() => shapes.splice(shapes.indexOf(sh), 1)); },
    edit: editSelected, look: () => toggle($('#mk-look-tray')), plan: () => toggle($('#mk-plan-tray')), symbols: () => toggle($('.mu-symbols')),
    cable: finishCable, schedule: toggleSchedule, throw: () => { markupDraft.clear(draftKey); shut(); }, later: shut,
    in: () => zoomer.zoomBy(1.5), out: () => zoomer.zoomBy(1 / 1.5), fit: () => { zoom = 1; applyZoom(); },
  };
  overlay.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || saving) return;
    const d = b.dataset;
    if (d.do) actions[d.do]();
    else if (d.tool) setTool(d.tool);
    else if (d.colour) setLook({ colour: d.colour });
    else if (d.fill) setLook({ fill: Number(d.fill) });
    else if (d.symbol) { currentSymbol = d.symbol; shutTrays(); refresh(); }
    else if (d.word) { $('#mk-ask').value = d.word; answer(true); }
  });
  function onKey(e) {
    if (saving) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (asking) answer(false);
      else if (overlay.querySelector('.mu-tray:not([hidden]), .mu-symbols:not([hidden]), #mk-leave:not([hidden])')) { shutTrays(); refresh(); redraw(); }
      else if (cableDraft || selected) { cableDraft = selected = null; refresh(); redraw(); }
      else leave();
      return;
    }
    if (e.target && e.target.type !== 'range' && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'Enter' && cableDraft) finishCable();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { e.preventDefault(); actions.bin(); }
    else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); }
  }
  document.addEventListener('keydown', onKey);

  refresh();
  redraw();
  if (draft) say('Your drawing from before is back.');
  // zoomed, moved or turned round: the part on screen is drawn again
  zoomHolder.addEventListener('scroll', redraw, { passive: true });
  const sizes = new ResizeObserver(() => { if (canvas.isConnected) redraw(); else sizes.disconnect(); });
  sizes.observe(canvas);
  sizes.observe(zoomHolder);
}
