// The Mark up editor, fetched the first time a photo or a PDF page is marked up (openPhotoMarkup in
// supabase-client.js). Uses wirePinchZoom, sharpPdf and the dark styles from there. Writes no tables itself.
// Draw-on-a-photo editor: freehand pen, arrow, box and text in a few
// colours/sizes, with undo. Hands the finished picture to `onSave(blob, shapes,
// size)` as a JPEG plus the drawings as data - the caller decides where it goes
// (the original is never touched here). Output is capped at 2560px on the long
// edge, same as uploads.
//
// When electrical-symbols.js is also loaded it becomes a plan editor: a
// library of electrical symbols to place, a scale (draw a line across a known
// length), a measure tool, cable paths whose lengths come from that scale, and
// a live schedule of the symbols and cable lengths that can be stamped onto
// the page. `extra` (PDF viewer only): { otherSummaries, inheritedScale } -
// summaries of the document's other marked-up pages (for an "all pages"
// schedule) and a scale already set on one of them.
async function drawOnPhoto(url, onSave, initialShapes = null, extra = {}) {
  const overlay = document.createElement('div');
  ensureDarkOverlayStyles();
  overlay.className = 'photo-markup-overlay te-dark-overlay te-sideways';
  overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.96); z-index:400; display:flex; flex-direction:column; align-items:center; justify-content:center; justify-content:safe center; gap:8px; padding:12px; overflow:auto;';
  overlay.innerHTML = `<p style="color:#fff;">Loading photo...</p>`;
  document.body.appendChild(overlay);

  let bitmap;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not load the photo');
    bitmap = await createImageBitmap(await res.blob());
  } catch (err) {
    overlay.innerHTML = `<p style="color:#fca5a5;">${escapeHtml(err.message)}</p><button type="button" id="mk-err-close">Close</button>`;
    overlay.querySelector('#mk-err-close').addEventListener('click', () => overlay.remove());
    return;
  }

  const plan = typeof ELECTRICAL_SYMBOLS !== 'undefined';
  const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
  const W = Math.round(bitmap.width * scale);
  const H = Math.round(bitmap.height * scale);
  const COLOURS = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#ffffff', '#000000'];
  const SIZES = [1, 2, 3.5];
  const SYMBOL_SIZES = [1, 1.5, 2.2];
  let tool = 'pen', colour = COLOURS[0], sizeIdx = 1;
  let fillMode = 0; // boxes only: 0 outline, 1 solid fill, 2 see-through highlight
  const FILL_LABELS = ['Outline', 'Solid fill', 'Highlight'];
  // The PDF viewer hands the page back to itself to be saved from there, so its button says so.
  const saveLabel = extra.saveLabel || 'Save marked-up copy';
  // initialShapes lets a caller reopen earlier work (the PDF viewer does, so
  // a marked-up page can be edited again as shapes, not as a flattened picture).
  const shapes = initialShapes ? JSON.parse(JSON.stringify(initialShapes)) : [];
  let current = null;
  let dragging = null; // { shape, x, y } while the Move tool is dragging a shape
  let gridMode = 0; // 0 off, 1 fine, 2 medium, 3 coarse - symbols and points snap to it
  let exporting = false; // true while grabbing the picture, so the grid isn't baked into it
  let selected = null; // the shape the Move tool last picked (shows resize handles)
  let resizing = null; // { shape, orig, handle, anchor, handleOrig } while a handle is dragged
  let cableDraft = null; // a cable path being clicked out, point by point
  let currentSymbol = plan ? ELECTRICAL_SYMBOLS[0].id : null;
  let circuit = ''; // label given to each symbol as it's placed (e.g. "C1")
  let cableKind = plan ? CABLE_KINDS[0].kind : '';
  let cableSize = plan ? CABLE_KINDS[0].def : '';
  let customCable = ''; // a typed-in name, when "Other..." is the kind
  const cableName = () => (cableKind === '__custom' ? customCable : cableLabel(cableKind, cableSize));
  let allowance = 10;
  let scheduleScope = 'page';
  if (plan) {
    // A scale already set on another page of this document carries over (the
    // lighting / power / cable pages are copies of the same blank page).
    if (extra.inheritedScale && !shapes.some(s => s.type === 'scale')) shapes.push(JSON.parse(JSON.stringify(extra.inheritedScale)));
    const existing = shapes.find(s => s.type === 'schedule');
    if (existing) { allowance = existing.allowance ?? allowance; scheduleScope = existing.scope || 'page'; }
  }

  const toolBtn = (id, label, extraId = '') => `<button type="button" class="secondary mk-tool" data-tool="${id}" ${extraId ? `id="${extraId}"` : ''} style="padding:6px 12px; font-size:13px;">${label}</button>`;
  const smallInput = 'padding:5px 8px; font-size:12px; margin:0; width:auto;';
  overlay.innerHTML = `
    <div id="mk-side" class="te-side" style="display:contents;">
    <div id="mk-tools" style="display:flex; flex-direction:column; gap:8px; align-items:center; width:100%;">
    <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:center;">
      ${toolBtn('pen', 'Pen')}${toolBtn('arrow', 'Arrow')}${toolBtn('box', 'Box')}${toolBtn('text', 'Text')}${toolBtn('move', 'Move')}${toolBtn('erase', 'Delete')}
      <button type="button" class="secondary" id="mk-fill" style="padding:6px 12px; font-size:13px;">Outline</button>
      <span style="width:8px;"></span>
      ${COLOURS.map(c => `<button type="button" class="mk-colour" data-c="${c}" style="width:26px; height:26px; padding:0; border-radius:50%; background:${c}; border:2px solid #fff;"></button>`).join('')}
      <span style="width:8px;"></span>
      ${['S', 'M', 'L'].map((l, i) => `<button type="button" class="secondary mk-size" data-i="${i}" style="padding:6px 10px; font-size:12px;">${l}</button>`).join('')}
      <span style="width:8px;"></span>
      <button type="button" class="secondary" id="mk-undo" style="padding:6px 12px; font-size:13px;">Undo</button>
    </div>
    ${plan ? `
    <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:center;">
      ${toolBtn('symbol', 'Symbols', 'mk-symbols-btn')}
      ${toolBtn('label', 'Label')}
      ${toolBtn('scale', 'Set scale')}${toolBtn('measure', 'Measure')}${toolBtn('cable', 'Cable path')}
      <button type="button" class="secondary" id="mk-more-btn" style="padding:6px 12px; font-size:13px;">More &#9662;</button>
    </div>
    <div id="mk-ctx-symbol" style="display:none; flex-wrap:wrap; gap:8px; align-items:center; justify-content:center;">
      <span id="mk-symbol-chip" style="color:#fff; font-size:13px;"></span>
      <button type="button" class="secondary" id="mk-change-symbol" style="padding:6px 12px; font-size:13px;">Change symbol</button>
      <span style="color:#fff; font-size:12px;">Circuit</span><input id="mk-circuit" placeholder="e.g. C1" maxlength="20" style="${smallInput} width:70px;" />
    </div>
    <div id="mk-ctx-cable" style="display:none; flex-wrap:wrap; gap:8px; align-items:center; justify-content:center;">
      <select id="mk-cable-kind" style="${smallInput}">${CABLE_KINDS.map(c => `<option>${c.kind}</option>`).join('')}<option value="__custom">Other...</option></select>
      <select id="mk-cable-size" style="${smallInput}"></select>
      <button type="button" id="mk-finish-cable" style="padding:6px 12px; font-size:13px; display:none;">Finish cable</button>
    </div>
    <div id="mk-more" style="display:none; flex-wrap:wrap; gap:8px; align-items:center; justify-content:center;">
      <span style="color:#fff; font-size:12px;">Grid snap</span><select id="mk-grid" style="${smallInput}"><option value="0">Off</option><option value="1">Fine</option><option value="2">Medium</option><option value="3">Coarse</option></select>
      <span style="color:#fff; font-size:12px;">Allowance</span><input id="mk-allow" type="number" min="0" max="100" value="${allowance}" style="${smallInput} width:60px;" /><span style="color:#fff; font-size:12px;">%</span>
      <select id="mk-scope" style="${smallInput}"><option value="page">Schedule: this page</option><option value="all">Schedule: all pages</option></select>
      <button type="button" class="secondary" id="mk-schedule" style="padding:6px 12px; font-size:13px;">Add schedule</button>
    </div>
    <div id="mk-counts" style="color:#cbd5e1; font-size:12px; max-width:94vw; text-align:center;"></div>` : ''}
    </div>
    ${plan ? `
    <div id="mk-palette" style="display:none; position:fixed; left:0; right:0; bottom:0; max-height:62vh; overflow:auto; background:#fff; border-radius:16px 16px 0 0; padding:12px; z-index:420; box-shadow:0 -6px 24px rgba(0,0,0,0.5);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <strong style="color:#000; font-size:15px;">Pick a symbol</strong>
        <button type="button" id="mk-palette-close" style="padding:6px 14px; font-size:13px;">Done</button>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(104px, 1fr)); gap:8px;">
        ${ELECTRICAL_SYMBOLS.map(s => `<button type="button" class="mk-sym" data-id="${s.id}" title="${s.name}" style="padding:8px 4px; background:#fff; color:#000; border:1px solid #ccc; border-radius:8px; font-size:12px; line-height:1.2;"><canvas width="96" height="96" data-id="${s.id}" style="display:block; margin:0 auto 4px; width:56px; height:56px;"></canvas>${s.name}</button>`).join('')}
      </div>
    </div>` : ''}
    <div id="mk-bar" style="display:flex; gap:8px; align-items:center; justify-content:center; flex-wrap:wrap;">
      <button type="button" class="secondary" id="mk-toggle-tools" style="padding:6px 12px; font-size:13px;">Hide tools</button>
      <span id="mk-summary" style="color:#fff; font-size:13px; display:none;"></span>
      <button type="button" class="secondary" id="mk-undo2" style="padding:6px 12px; font-size:13px; display:none;">Undo</button>
      <span style="display:inline-flex; gap:4px; align-items:center;">
        <button type="button" class="secondary" id="mk-zoom-out" aria-label="Zoom out" style="padding:6px 12px; font-size:13px;">&minus;</button>
        <button type="button" class="secondary" id="mk-zoom-fit" style="padding:6px 10px; font-size:12px; min-width:52px;">100%</button>
        <button type="button" class="secondary" id="mk-zoom-in" aria-label="Zoom in" style="padding:6px 12px; font-size:13px;">+</button>
      </span>
      <span style="color:#94a3b8; font-size:11px;">Pinch (or ctrl + scroll) to zoom, two fingers to pan</span>
    </div>
    </div>
    <div id="mk-zoom" class="te-page" style="max-width:94vw; overflow:auto; flex-shrink:0; touch-action:none; overscroll-behavior:contain; border-radius:6px;">
      <div style="position:relative; width:max-content; overflow:hidden;">
        <img id="mk-under" src="${escapeHtml(url)}" alt="" draggable="false" style="position:absolute; inset:0; width:100%; height:100%; background:#fff;" />
        <canvas id="mk-canvas" width="${W}" height="${H}" style="display:block; position:relative; touch-action:none; cursor:crosshair;"></canvas>
        <canvas id="mk-view" style="position:absolute; pointer-events:none;"></canvas>
      </div>
    </div>
    <div id="mk-msg" style="color:#fca5a5; font-size:12px;"></div>
    <div class="te-foot" style="display:flex; gap:8px;">
      <button type="button" id="mk-save">${escapeHtml(saveLabel)}</button>
      <button type="button" class="secondary" id="mk-cancel">Cancel</button>
    </div>`;

  const canvas = overlay.querySelector('#mk-canvas');
  // #mk-canvas takes the taps and holds the saved picture. The drawings show on #mk-view, which covers only the
  // part on screen at the screen's own resolution, so a thin line is sharp however far in.
  const view = overlay.querySelector('#mk-view');
  let ctx = canvas.getContext('2d'); // only drawOn() points it elsewhere, for one drawing
  // Zoom: 100% is the page fitted to the space the canvas has; above that the
  // canvas is shown bigger and its holder scrolls. Drawing already maps the
  // pointer through the canvas's on-screen size, so nothing else changes.
  const zoomHolder = overlay.querySelector('#mk-zoom');
  let zoom = 1;
  let toolsHidden = false;
  // The space the page has: a phone on its side has the tools down the left (ensureDarkOverlayStyles), the page beside them.
  const room = () => {
    if (!window.matchMedia(PHONE_SIDEWAYS).matches) return [window.innerWidth * 0.94, window.innerHeight * (toolsHidden ? 0.74 : plan ? 0.52 : 0.62)];
    const all = overlay.getBoundingClientRect(), side = overlay.querySelector('#mk-side').getBoundingClientRect();
    return [all.right - side.right - 20, all.height - 16];
  };
  const fitScale = () => {
    const [w, h] = room().map((x) => Math.max(100, x));
    zoomHolder.style.maxHeight = `${h}px`;
    return Math.min(1, w / W, h / H);
  };
  const applyZoom = () => {
    canvas.style.width = `${Math.round(W * fitScale() * zoom)}px`;
    overlay.querySelector('#mk-zoom-fit').textContent = `${Math.round(zoom * 100)}%`;
  };
  applyZoom();
  // Turning the phone keeps what was in the middle in the middle.
  let middle = [0.5, 0.5];
  const onResize = () => {
    if (!document.body.contains(overlay)) { window.removeEventListener('resize', onResize); return; }
    applyZoom();
    zoomHolder.scrollLeft = middle[0] * canvas.offsetWidth - zoomHolder.clientWidth / 2;
    zoomHolder.scrollTop = middle[1] * canvas.offsetHeight - zoomHolder.clientHeight / 2;
  };
  window.addEventListener('resize', onResize);
  const zoomer = wirePinchZoom(zoomHolder, () => canvas, {
    getZoom: () => zoom, setZoom: (z) => { zoom = z; applyZoom(); }, min: 1, max: 20,
    // A second finger means zoom, not draw: drop whatever the first finger started.
    onPinchStart: () => { current = null; dragging = null; resizing = null; pendingTap = null; redraw(); },
  });
  // The picture sits under the drawings at its full size, and a PDF page is drawn again as it is zoomed.
  if (extra.page) sharpPdf(extra.page.pdf, extra.page.number, zoomHolder, overlay.querySelector('#mk-under'));
  overlay.querySelector('#mk-zoom-in').addEventListener('click', () => zoomer.zoomBy(1.5));
  overlay.querySelector('#mk-zoom-out').addEventListener('click', () => zoomer.zoomBy(1 / 1.5));
  overlay.querySelector('#mk-zoom-fit').addEventListener('click', () => { zoom = 1; applyZoom(); });
  let pendingTap = null; // { tool, x, y }: a tap that acts when the finger lifts, so a pinch never places anything
  const baseWidth = () => Math.max(3, W / 300) * SIZES[sizeIdx];
  // Zoomed in, the pen, arrow, box and text come out finer, so one small label can be circled. The plan tools
  // (cables, measuring, symbols) stay one size over the whole page. Handles and tap areas follow the same way.
  const finer = () => 1 / Math.sqrt(zoom);
  const symbolSide = () => Math.max(22, W / 45) * SYMBOL_SIZES[sizeIdx];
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

  if (plan) {
    overlay.querySelectorAll('#mk-palette canvas').forEach(cv => {
      drawSymbolCanvas(cv.getContext('2d'), cv.dataset.id, 8, 8, 80, '#000000', 4);
    });
  }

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
      const text = s.type === 'scale' ? `Scale: ${s.metres} m` : (ppm() ? fmtM(Math.hypot(s.x2 - s.x1, s.y2 - s.y1)) : '?');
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
  // four corners of the shape (TL, TR, BR, BL).
  function handlePoints(s) {
    if (isLineShape(s)) return [[s.x1, s.y1], [s.x2, s.y2]];
    const b = shapeBounds(s, false);
    return [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]];
  }
  // Dragging a corner scales the shape about the opposite corner (a box just
  // takes the new corner; lines move the end that was grabbed).
  function applyResize(p) {
    const { shape: sh, orig, handle, anchor, handleOrig } = resizing;
    if (isLineShape(sh)) {
      if (handle === 0) { sh.x1 = p[0]; sh.y1 = p[1]; } else { sh.x2 = p[0]; sh.y2 = p[1]; }
      return;
    }
    if (sh.type === 'box') { sh.x1 = anchor[0]; sh.y1 = anchor[1]; sh.x2 = p[0]; sh.y2 = p[1]; return; }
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

  function updateCounts() {
    if (!plan) return;
    const el = overlay.querySelector('#mk-counts');
    const sum = summariseMarkup(shapes);
    const parts = ELECTRICAL_SYMBOLS.filter(s => sum.symbols[s.id]).map(s => `${s.name} x${sum.symbols[s.id]}`);
    const circuitParts = Object.entries(sum.circuits).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([l, n]) => `${l} x${n}`);
    if (circuitParts.length) parts.push(`Circuits: ${circuitParts.join(', ')}`);
    Object.entries(sum.cables).forEach(([name, c]) => {
      parts.push(ppm() ? `${name}: ${c.runs} run${c.runs === 1 ? '' : 's'}, ${c.metres.toFixed(1)} m` : `${name}: ${c.runs} run${c.runs === 1 ? '' : 's'} (set the scale for lengths)`);
    });
    el.textContent = parts.length ? `On this page: ${parts.join('  |  ')}` : (ppm() ? `Scale set. Place symbols, measure, or trace cable paths.` : 'Start with "Set scale": draw a line across something you know the length of.');
    overlay.querySelector('#mk-schedule').textContent = shapes.some(s => s.type === 'schedule') ? 'Remove schedule' : 'Add schedule';
    const gridSel = overlay.querySelector('#mk-grid');
    ['Fine', 'Medium', 'Coarse'].forEach((name, i) => {
      gridSel.options[i + 1].textContent = ppm() ? `${name} (${['25 cm', '50 cm', '1 m'][i]})` : name;
    });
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
    updateCounts();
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
    if (selected && tool === 'move') {
      const b = shapeBounds(selected);
      const hs = Math.max(8, W / 110) * finer();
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
  function refreshControls() {
    canvas.style.cursor = tool === 'move' ? 'move' : 'crosshair';
    overlay.querySelector('#mk-fill').textContent = FILL_LABELS[fillMode];
    overlay.querySelectorAll('.mk-tool').forEach(b => { b.style.outline = b.dataset.tool === tool ? '2px solid #fff' : 'none'; });
    overlay.querySelectorAll('.mk-colour').forEach(b => { b.style.outline = b.dataset.c === colour ? '2px solid #38bdf8' : 'none'; b.style.outlineOffset = '2px'; });
    overlay.querySelectorAll('.mk-size').forEach(b => { b.style.outline = parseInt(b.dataset.i) === sizeIdx ? '2px solid #fff' : 'none'; });
    if (plan) {
      overlay.querySelectorAll('.mk-sym').forEach(b => { b.style.outline = b.dataset.id === currentSymbol ? '3px solid #38bdf8' : 'none'; });
      overlay.querySelector('#mk-finish-cable').style.display = cableDraft ? '' : 'none';
      // Only the options for the tool in hand are shown, so the bar stays short.
      overlay.querySelector('#mk-ctx-symbol').style.display = tool === 'symbol' ? 'flex' : 'none';
      overlay.querySelector('#mk-ctx-cable').style.display = tool === 'cable' ? 'flex' : 'none';
      const sym = ELECTRICAL_SYMBOLS.find(s => s.id === currentSymbol);
      overlay.querySelector('#mk-symbol-chip').textContent = sym ? `Placing: ${sym.name}` : 'No symbol picked';
    }
    refreshSummary();
  }
  // Collapse the toolbars while drawing so the picture gets the screen; a
  // one-line summary of the current tool/colour stays visible, plus Undo.
  const TOOL_LABELS = { pen: 'Pen', arrow: 'Arrow', box: 'Box', text: 'Text', move: 'Move', erase: 'Delete', symbol: 'Symbol', label: 'Label', scale: 'Set scale', measure: 'Measure', cable: 'Cable path' };
  function refreshSummary() {
    const s = overlay.querySelector('#mk-summary');
    if (!s) return;
    s.innerHTML = `${TOOL_LABELS[tool] || tool} <span style="display:inline-block; width:12px; height:12px; border-radius:50%; background:${colour}; border:1px solid #fff; vertical-align:middle;"></span> ${['S', 'M', 'L'][sizeIdx]}`;
  }
  overlay.querySelector('#mk-toggle-tools').addEventListener('click', () => {
    toolsHidden = !toolsHidden;
    overlay.querySelector('#mk-tools').style.display = toolsHidden ? 'none' : 'flex';
    overlay.querySelector('#mk-toggle-tools').textContent = toolsHidden ? 'Show tools' : 'Hide tools';
    overlay.querySelector('#mk-summary').style.display = toolsHidden ? '' : 'none';
    overlay.querySelector('#mk-undo2').style.display = toolsHidden ? '' : 'none';
    applyZoom();
  });
  overlay.querySelector('#mk-undo2').addEventListener('click', () => overlay.querySelector('#mk-undo').click());
  function setTool(t) {
    if (cableDraft && t !== 'cable') cableDraft = null;
    if (t !== 'move') selected = null;
    tool = t;
    refreshControls(); redraw();
  }
  // The symbol library is a bottom sheet over the picture rather than a strip
  // above it: big enough to read on a phone, and it closes on a pick so the
  // picture is clear again while placing.
  const openPalette = () => { overlay.querySelector('#mk-palette').style.display = 'block'; };
  const closePalette = () => { const p = overlay.querySelector('#mk-palette'); if (p) p.style.display = 'none'; };
  overlay.querySelectorAll('.mk-tool').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.tool === 'symbol') openPalette(); else closePalette();
    setTool(b.dataset.tool);
  }));
  overlay.querySelectorAll('.mk-colour').forEach(b => b.addEventListener('click', () => { colour = b.dataset.c; refreshControls(); }));
  overlay.querySelectorAll('.mk-size').forEach(b => b.addEventListener('click', () => { sizeIdx = parseInt(b.dataset.i); refreshControls(); }));
  overlay.querySelector('#mk-undo').addEventListener('click', () => {
    if (cableDraft) { cableDraft.points.pop(); if (!cableDraft.points.length) cableDraft = null; refreshControls(); redraw(); return; }
    shapes.pop(); selected = null; redraw();
  });
  // Gives the big pictures' memory back at once: an iPhone runs out over a long plan set. paintMarks still works.
  const shut = () => {
    overlay.remove();
    bitmap.close();
    for (const c of [canvas, view]) c.width = c.height = 0;
  };
  overlay.querySelector('#mk-cancel').addEventListener('click', shut);

  if (plan) {
    overlay.querySelectorAll('.mk-sym').forEach(b => b.addEventListener('click', () => { currentSymbol = b.dataset.id; setTool('symbol'); closePalette(); }));
    overlay.querySelector('#mk-palette-close').addEventListener('click', closePalette);
    overlay.querySelector('#mk-change-symbol').addEventListener('click', openPalette);
    overlay.querySelector('#mk-more-btn').addEventListener('click', () => {
      const more = overlay.querySelector('#mk-more');
      const show = more.style.display === 'none';
      more.style.display = show ? 'flex' : 'none';
      overlay.querySelector('#mk-more-btn').innerHTML = show ? 'More &#9652;' : 'More &#9662;';
    });
    // Cable: pick a kind, then one of that kind's sizes.
    const kindSel = overlay.querySelector('#mk-cable-kind');
    const sizeSel = overlay.querySelector('#mk-cable-size');
    const fillSizes = () => {
      const k = CABLE_KINDS.find(c => c.kind === cableKind);
      sizeSel.style.display = k ? '' : 'none';
      if (!k) return;
      sizeSel.innerHTML = k.sizes.map(sz => `<option value="${sz}">${sz}${k.unit}</option>`).join('');
      sizeSel.value = cableSize;
    };
    const cableChanged = () => { if (cableDraft) cableDraft.cable = cableName(); };
    kindSel.addEventListener('change', () => {
      if (kindSel.value === '__custom') {
        const name = (window.prompt('Cable name (e.g. 4 core 16mm2 SDI):') || '').trim();
        if (!name) { kindSel.value = cableKind === '__custom' ? '__custom' : cableKind; return; }
        customCable = name; cableKind = '__custom';
      } else {
        cableKind = kindSel.value;
        cableSize = CABLE_KINDS.find(c => c.kind === cableKind).def;
      }
      fillSizes(); cableChanged();
    });
    sizeSel.addEventListener('change', () => { cableSize = sizeSel.value; cableChanged(); });
    fillSizes();
    overlay.querySelector('#mk-circuit').addEventListener('input', (e) => { circuit = e.target.value.trim(); });
    overlay.querySelector('#mk-grid').addEventListener('change', (e) => { gridMode = parseInt(e.target.value, 10) || 0; redraw(); });
    overlay.querySelector('#mk-allow').addEventListener('input', (e) => {
      allowance = Math.max(0, parseFloat(e.target.value) || 0);
      shapes.filter(s => s.type === 'schedule').forEach(s => { s.allowance = allowance; });
      redraw();
    });
    overlay.querySelector('#mk-scope').value = scheduleScope;
    overlay.querySelector('#mk-scope').addEventListener('change', (e) => {
      scheduleScope = e.target.value;
      shapes.filter(s => s.type === 'schedule').forEach(s => { s.scope = scheduleScope; });
      redraw();
    });
    overlay.querySelector('#mk-schedule').addEventListener('click', () => {
      const idx = shapes.findIndex(s => s.type === 'schedule');
      if (idx >= 0) { shapes.splice(idx, 1); redraw(); return; }
      const side = symbolSide();
      shapes.push({
        type: 'schedule', colour: colour === '#ffffff' ? '#000000' : colour, side, width: Math.max(1.5, side * 0.06),
        x1: Math.max(10, W - side * 13.5 - 20), y1: 20, allowance, scope: scheduleScope,
      });
      setTool('move');
    });
    const finishCable = () => {
      if (!cableDraft) return;
      if (cableDraft.points.length >= 2) {
        delete cableDraft.hover;
        shapes.push(cableDraft);
      }
      cableDraft = null;
      refreshControls(); redraw();
    };
    overlay.querySelector('#mk-finish-cable').addEventListener('click', finishCable);
    document.addEventListener('keydown', function onKey(e) {
      if (!document.body.contains(overlay)) { document.removeEventListener('keydown', onKey); return; }
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'Enter') finishCable();
      else if (e.key === 'Escape' && cableDraft) { cableDraft = null; refreshControls(); redraw(); }
    });
    canvas.addEventListener('dblclick', () => {
      if (tool !== 'cable' || !cableDraft) return;
      // The two clicks of a double-click each added a point at the same spot.
      const p = cableDraft.points;
      if (p.length > 1 && Math.hypot(p[p.length - 1][0] - p[p.length - 2][0], p[p.length - 1][1] - p[p.length - 2][1]) < 6) p.pop();
      finishCable();
    });
    refreshControls();
  }

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)];
  };
  overlay.querySelector('#mk-fill').addEventListener('click', () => { fillMode = (fillMode + 1) % 3; setTool('box'); });
  canvas.addEventListener('pointerdown', (e) => {
    const [rx, ry] = pos(e);
    // Everything except freehand drawing and picking/dragging snaps to the grid.
    const [x, y] = (tool === 'pen' || tool === 'move' || tool === 'erase' || tool === 'label') ? [rx, ry] : snapPt(rx, ry);
    if (tool === 'label') {
      const hit = shapeAt(x, y);
      if (hit && hit.type === 'symbol') {
        const text = window.prompt('Circuit / label for this symbol (blank to remove):', hit.label || circuit);
        if (text !== null) { if (text.trim()) hit.label = text.trim(); else delete hit.label; redraw(); }
      }
      return;
    }
    if (tool === 'move') {
      // A corner/end handle of the selected shape resizes it...
      if (selected) {
        const hs = handlePoints(selected);
        const reach = Math.max(14, W / 70) * finer();
        const idx = hs.findIndex(([hx, hy]) => Math.hypot(x - hx, y - hy) <= reach);
        if (idx >= 0) {
          canvas.setPointerCapture(e.pointerId);
          resizing = {
            shape: selected, orig: JSON.parse(JSON.stringify(selected)), handle: idx,
            anchor: isLineShape(selected) ? null : hs[(idx + 2) % 4], handleOrig: hs[idx],
          };
          return;
        }
      }
      // ...anything else picks a shape (and drags it), or clears the selection.
      const hit = shapeAt(x, y);
      selected = hit;
      if (!hit) { redraw(); return; }
      canvas.setPointerCapture(e.pointerId);
      dragging = { shape: hit, x0: x, y0: y, orig: JSON.parse(JSON.stringify(hit)) };
      redraw();
      return;
    }
    // Taps (delete, place a symbol, add a cable point) act when the finger
    // lifts, so two fingers landing to zoom never delete or place anything.
    if (tool === 'erase' || tool === 'symbol' || tool === 'cable') {
      if (tool === 'cable' && !ppm()) { window.alert('Set the scale first (use "Set scale" on something you know the length of) so cable lengths can be measured.'); return; }
      pendingTap = { tool, x, y };
      return;
    }
    if (tool === 'text') {
      const text = window.prompt('Text to add:');
      if (text && text.trim()) {
        shapes.push({ type: 'text', colour, width: baseWidth() * finer(), x1: x, y1: y, text: text.trim() });
        // Straight into Move so the text can be dragged to the right spot.
        setTool('move');
      }
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    current = tool === 'pen'
      ? { type: 'pen', colour, width: baseWidth() * finer(), points: [[x, y]] }
      : { type: tool, colour: tool === 'scale' ? '#0ea5e9' : colour, width: baseWidth() * (tool === 'arrow' || tool === 'box' ? finer() : 1), x1: x, y1: y, x2: x, y2: y, ...(tool === 'box' ? { fill: fillMode } : {}) };
    redraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    const [rx, ry] = pos(e);
    if (resizing) { applyResize([rx, ry]); redraw(); return; }
    if (dragging) {
      // Always re-applied from where the shape started, so snapping to the
      // grid doesn't accumulate rounding as the pointer moves.
      const sh = dragging.shape;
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
    const [x, y] = (current && current.type === 'pen') ? [rx, ry] : snapPt(rx, ry);
    if (cableDraft) { cableDraft.hover = [x, y]; redraw(); return; }
    if (!current) return;
    if (current.type === 'pen') current.points.push([x, y]);
    else { current.x2 = x; current.y2 = y; }
    redraw();
  });
  // Double-click a piece of text (Move tool) to change what it says.
  canvas.addEventListener('dblclick', (e) => {
    if (tool !== 'move') return;
    const [x, y] = pos(e);
    const hit = shapeAt(x, y);
    if (hit && hit.type === 'text') {
      const text = window.prompt('Edit text:', hit.text);
      if (text && text.trim()) hit.text = text.trim();
      redraw();
    } else if (hit && hit.type === 'symbol') {
      const text = window.prompt('Circuit / label for this symbol (blank to remove):', hit.label || '');
      if (text !== null) { if (text.trim()) hit.label = text.trim(); else delete hit.label; redraw(); }
    }
  });
  const finish = () => {
    if (pendingTap) {
      const { tool: t, x, y } = pendingTap;
      pendingTap = null;
      if (t === 'erase') {
        const hit = shapeAt(x, y);
        if (hit) { shapes.splice(shapes.indexOf(hit), 1); redraw(); }
      } else if (t === 'symbol') {
        const side = symbolSide();
        shapes.push({ type: 'symbol', symbolId: currentSymbol, colour, side, width: Math.max(1.5, side * 0.06), x1: x - side / 2, y1: y - side / 2, ...(circuit ? { label: circuit } : {}) });
        redraw();
      } else if (t === 'cable') {
        if (!cableDraft) cableDraft = { type: 'cable', colour, width: baseWidth(), cable: cableName(), points: [[x, y]] };
        else cableDraft.points.push([x, y]);
        refreshControls(); redraw();
      }
      return;
    }
    if (resizing) { resizing = null; redraw(); return; }
    if (dragging) { dragging = null; redraw(); return; }
    if (!current) return;
    const s = current;
    current = null;
    if (s.type === 'scale' || s.type === 'measure') {
      if (Math.hypot(s.x2 - s.x1, s.y2 - s.y1) < 8 * finer()) { redraw(); return; }
      if (s.type === 'scale') {
        const metres = parseFloat(window.prompt('How long is that line in real life, in metres?'));
        if (!(metres > 0)) { redraw(); return; }
        s.metres = metres;
        for (let i = shapes.length - 1; i >= 0; i--) if (shapes[i].type === 'scale') shapes.splice(i, 1);
        shapes.push(s);
        setTool('measure');
        return;
      }
      if (!ppm()) { window.alert('Set the scale first.'); redraw(); return; }
    }
    shapes.push(s);
    redraw();
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', () => { pendingTap = null; finish(); });

  overlay.querySelector('#mk-save').addEventListener('click', async () => {
    const saveBtn = overlay.querySelector('#mk-save');
    const msgEl = overlay.querySelector('#mk-msg');
    saveBtn.disabled = true; saveBtn.textContent = 'Saving...'; msgEl.textContent = '';
    try {
      cableDraft = null; dragging = null; current = null; selected = null; resizing = null;
      exporting = true; redraw();
      const blobPromise = new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      exporting = false; ctx.clearRect(0, 0, W, H); redraw();
      const blob = await blobPromise;
      if (!blob) throw new Error('Could not export the picture');
      // Schedules carry the rows they showed when saved, so the PDF export
      // doesn't need the other pages' data to draw them.
      const out = JSON.parse(JSON.stringify(shapes));
      if (plan) out.forEach(s => { if (s.type === 'schedule') s.rows = scheduleRows(s); });
      // Second/third arguments are for callers that want the drawings as data
      // (shapes in image-pixel coordinates) as well as the flattened picture.
      await onSave(blob, out, { width: W, height: H, paintMarks });
      shut();
    } catch (err) {
      msgEl.textContent = err.message;
      saveBtn.disabled = false; saveBtn.textContent = saveLabel;
    }
  });

  refreshControls();
  redraw();
  // zoomed, moved or turned round: the part on screen is drawn again
  zoomHolder.addEventListener('scroll', () => {
    middle = [(zoomHolder.scrollLeft + zoomHolder.clientWidth / 2) / canvas.offsetWidth, (zoomHolder.scrollTop + zoomHolder.clientHeight / 2) / canvas.offsetHeight];
    redraw();
  }, { passive: true });
  const sizes = new ResizeObserver(() => { if (canvas.isConnected) redraw(); else sizes.disconnect(); });
  sizes.observe(canvas);
  sizes.observe(zoomHolder);
}
