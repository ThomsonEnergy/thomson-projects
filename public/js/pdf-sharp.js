// Keeps a PDF page sharp when it is zoomed in. The viewer (openPdfViewer in supabase-client.js) shows each page
// as a picture; past that picture's own size this draws the part on screen again from the PDF itself, at the
// screen's full resolution, and lays it over the picture. The picture shows until the sharp part is ready.
//   sharpenPdfPage(pdf, pageNumber, holder, pageEl, marked)   holder scrolls, pageEl is the page's picture in it
// `marked` is a page's markup not saved yet ({ width, paintMarks }), drawn again on top just as sharp. The
// markup editor uses this under its own drawing canvas. Follows zoom and scroll by itself, stops when the
// page is closed, and returns what stops it sooner. Reads and writes no tables.
function sharpenPdfPage(pdf, pageNumber, holder, pageEl, marked) {
  const MOST = 12e6; // pixels in one drawing: an iPhone gives up on a canvas over 16.7 million
  let sharp = null, task = null, timer = null, turn = 0;
  holder.style.position = 'relative';

  // Safari on an iPhone is slow to give a canvas's memory back, so it is emptied first.
  const drop = (c) => { if (c) { c.width = c.height = 0; c.remove(); } };
  function clear() {
    if (task) task.cancel();
    task = null;
    drop(sharp);
    sharp = null;
  }
  async function draw() {
    const mine = ++turn;
    if (task) { task.cancel(); task = null; }
    if (!pageEl.isConnected) return;
    const p = pageEl.getBoundingClientRect(), h = holder.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const left = Math.max(p.left, h.left), top = Math.max(p.top, h.top);
    const w = Math.min(p.right, h.right) - left, t = Math.min(p.bottom, h.bottom) - top;
    if (w < 1 || t < 1 || p.width * dpr <= pageEl.naturalWidth) { clear(); return; } // the picture is sharp enough
    const px = dpr * Math.min(1, Math.sqrt(MOST / (w * t * dpr * dpr)));
    const page = await pdf.getPage(pageNumber);
    if (mine !== turn || !pageEl.isConnected) return;
    const parent = pageEl.offsetParent, box = parent.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * px);
    canvas.height = Math.round(t * px);
    canvas.style.cssText = `position:absolute; pointer-events:none; width:${w}px; height:${t}px; left:${left - box.left - parent.clientLeft + parent.scrollLeft}px; top:${top - box.top - parent.clientTop + parent.scrollTop}px;`;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const viewport = page.getViewport({ scale: p.width * px / page.getViewport({ scale: 1 }).width, offsetX: (p.left - left) * px, offsetY: (p.top - top) * px });
    task = page.render({ canvasContext: ctx, viewport });
    try { await task.promise; } catch { drop(canvas); return; } // moved on before it was drawn: the next one is on its way
    if (mine !== turn || !pageEl.isConnected) { drop(canvas); return; }
    task = null;
    if (marked) marked.paintMarks(ctx, p.width * px / marked.width, (p.left - left) * px, (p.top - top) * px);
    drop(sharp);
    sharp = canvas;
    pageEl.after(canvas); // over the picture, under anything that comes after it
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(draw, 140); };
  holder.addEventListener('scroll', soon, { passive: true });
  const sizes = new ResizeObserver(() => {
    if (!pageEl.isConnected) { sizes.disconnect(); clear(); return; }
    turn++;
    clear(); // it was drawn for another zoom
    soon();
  });
  sizes.observe(pageEl);
  sizes.observe(holder);
  soon();
  return () => { turn++; clearTimeout(timer); sizes.disconnect(); holder.removeEventListener('scroll', soon); clear(); };
}
