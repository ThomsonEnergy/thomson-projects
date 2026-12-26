// The PDF viewer: one place quotes, invoices, documents and signed papers all open (openPdfViewer in
// supabase-client.js fetches it). The page fills the screen: a cross, the page and three dots at the top, Mark up
// at the bottom. Pinch, double tap or ctrl + wheel zooms, a swipe changes page. js/pdf-sharp.js keeps it sharp.
//
// Marking up (with opts.projectId) opens the same editor photos use (js/photo-markup.js). Done there saves: the
// first time as a new document "<name> - marked up", after that over that copy. The document that was opened is
// never changed, unless it is itself a marked-up copy. Untouched pages stay as they were and the drawings go on
// as vectors over the original page (flattened to a picture only if that fails). Pages marked while the viewer is
// open stay editable: each save is built again from the document as it was opened.
// Reads and writes project_documents and its files; the version before each save is kept by the database (js/pdf-versions.js). Without pdf.js (no signal) the browser's own viewer is shown.

async function showPdf(path, title, opts = {}) {
  ensureDarkOverlayStyles();
  const overlay = document.createElement('div');
  overlay.className = 'te-dark-overlay mu';
  overlay.style.zIndex = 300;
  overlay.innerHTML = '<p style="text-align:center; margin-top:40vh;">Loading...</p>';
  document.body.appendChild(overlay);
  const annotated = new Map();     // pageIndex -> { blob (flattened JPEG), shapes, width, height, paintMarks }
  const annotatedUrls = new Map(); // pageIndex -> object URL of that blob (for display only)
  const onTurn = () => turned();
  let turned = () => {};
  const close = () => {
    overlay.remove();
    window.removeEventListener('resize', onTurn);
    document.removeEventListener('keydown', onKey);
    annotatedUrls.forEach((u) => URL.revokeObjectURL(u));
  };
  let onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  let signedUrl, bytes, pdf;
  try {
    signedUrl = await getSignedDocUrl(path, opts.bucket);
    const [pdfjs, res] = await Promise.all([loadPdfJs(), fetch(signedUrl)]);
    if (!res.ok) throw new Error('Could not load the PDF');
    bytes = new Uint8Array(await res.arrayBuffer());
    pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  } catch (err) {
    // pdf.js did not load: the browser's own viewer still shows the document, without markup.
    overlay.innerHTML = signedUrl ? `
      <div class="mu-top"><button type="button" class="mu-icon" data-pv="close" aria-label="Close">&times;</button><span class="mu-name">${escapeHtml(title || 'Document')}</span></div>
      <iframe src="${signedUrl}" style="position:absolute; inset:calc(var(--st) + 64px) 0 0; width:100%; height:calc(100% - var(--st) - 64px); border:none; background:#fff;"></iframe>`
      : `<div style="display:grid; gap:12px; justify-items:center; padding:40vh 16px 0;"><div class="error-box">${escapeHtml(err.message)}</div><button type="button" data-pv="close">Close</button></div>`;
    overlay.querySelector('[data-pv="close"]').addEventListener('click', close);
    return;
  }
  if (!overlay.isConnected) return; // closed while it loaded

  const pageCount = pdf.numPages;
  const canMarkup = !!opts.projectId;
  // Page names (Lighting plan, Power plan...) live on the document's row in project_documents. A PDF with no row
  // there (a generated quote or invoice) has no names and cannot be renamed.
  let docRowId = null, pageNames = [], planSummary = null; // planSummary: what was marked up on it before (mergePlanSummary)
  try {
    const { data: docRow } = await supabaseClient.from('project_documents').select('id, page_names, plan_summary').eq('file_path', path).maybeSingle();
    if (docRow) { docRowId = docRow.id; pageNames = Array.isArray(docRow.page_names) ? docRow.page_names.slice() : []; planSummary = docRow.plan_summary || null; }
  } catch { /* names are a nicety: the viewer works without them */ }
  if (!overlay.isConnected) return;
  // The marked-up copy Done saves over: the one made since this was opened, or this document when it is one.
  let copy = docRowId && /-marked-up\.pdf$/i.test(path) ? { id: docRowId, path, name: title } : null;
  let index = Math.min(Math.max(0, parseInt(opts.startPage, 10) || 0), pageCount - 1);
  let zoom = 1; // 1 = the page fitted to the screen; kept while paging
  const rendered = {}; // pageIndex -> { dataUrl, width, height, toPdf }
  const pageLabel = () => (pageNames[index] ? `${pageNames[index]}, ${index + 1} of ${pageCount}` : pageCount > 1 ? `${index + 1} of ${pageCount}` : '');
  const draftKey = (i) => `${copy ? copy.id : docRowId || path}#${i}`;
  const unfinished = (i) => !!markupDraft.read(draftKey(i), annotated.has(i));
  const $ = (sel) => overlay.querySelector(sel);

  overlay.innerHTML = `
    <div class="mu-page" id="pv-holder"><div class="mu-mat"><div class="mu-sheet"><img id="pv-page" alt="" draggable="false" style="display:block; user-select:none; -webkit-user-select:none; -webkit-user-drag:none;" /></div></div></div>
    <div class="mu-top">
      <button type="button" class="mu-icon" data-pv="close" aria-label="Close"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <span class="mu-name"></span>
      <span class="mu-mouse"><button type="button" class="mu-icon" data-pv="out" aria-label="Zoom out">&minus;</button><button type="button" class="mu-fit" data-pv="fit" title="Fit to the screen">100%</button><button type="button" class="mu-icon" data-pv="in" aria-label="Zoom in">+</button></span>
      <button type="button" class="mu-icon" data-pv="menu" aria-label="More"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>
    </div>
    <div class="mu-menu" hidden></div>
    <div class="mu-msg"></div>
    ${pageCount > 1 ? '<button type="button" class="mu-icon mu-side prev" data-pv="prev" aria-label="Page before">&larr;</button><button type="button" class="mu-icon mu-side next" data-pv="next" aria-label="Next page">&rarr;</button>' : ''}
    <div class="mu-foot"><div class="mu-tabs"></div>${canMarkup ? '<button type="button" class="mu-main" data-pv="markup"></button>' : ''}</div>`;
  const holder = $('#pv-holder'), pageEl = $('#pv-page'), mat = $('.mu-mat');

  function drawBars() {
    $('.mu-name').textContent = [title || 'Document', pageLabel()].filter(Boolean).join(', ');
    $('.mu-tabs').innerHTML = pageNames.some(Boolean) && pageCount > 1 ? Array.from({ length: pageCount }, (_, i) => `<button type="button" data-page="${i}" class="${i === index ? 'on' : ''}">${escapeHtml(pageNames[i] || `Page ${i + 1}`)}</button>`).join('') : '';
    const go = $('[data-pv="markup"]');
    if (go) go.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1L20 7l-3-3L5 16z"/></svg>${unfinished(index) ? 'Finish your markup' : 'Mark up'}`;
  }
  const fitWidth = () => {
    const p = getComputedStyle(mat), iw = pageEl.naturalWidth || 1, ih = pageEl.naturalHeight || 1;
    const w = holder.clientWidth - parseFloat(p.paddingLeft) - parseFloat(p.paddingRight), h = holder.clientHeight - parseFloat(p.paddingTop) - parseFloat(p.paddingBottom);
    return Math.max(80, Math.min(w, h * iw / ih));
  };
  const applyZoom = () => {
    pageEl.style.width = `${Math.round(fitWidth() * zoom)}px`;
    $('[data-pv="fit"]').textContent = `${Math.round(zoom * 100)}%`;
  };
  let down = null, tapped = null; // the finger on the page, and the tap before it
  const zoomer = wirePinchZoom(holder, () => pageEl, { getZoom: () => zoom, setZoom: (z) => { zoom = z; applyZoom(); }, min: 1, max: 20, dragPans: true, onPinchStart: () => { down = tapped = null; } });
  turned = keepMiddle(holder, pageEl, applyZoom);
  window.addEventListener('resize', onTurn);

  let turn = 0;
  async function drawPage() {
    const mine = ++turn, i = index;
    say('');
    drawBars();
    try { if (!rendered[i]) rendered[i] = await renderPdfPageToDataUrl(pdf, i + 1, 1800); }
    catch (err) { if (mine === turn) say(`This page could not be shown: ${err.message}`); return; }
    if (mine !== turn || !overlay.isConnected) return;
    pageEl.src = annotatedUrls.get(i) || rendered[i].dataUrl;
    await pageEl.decode().catch(() => {});
    if (mine !== turn || !overlay.isConnected) return;
    applyZoom();
    if (stopSharp) stopSharp();
    stopSharp = sharpPdf(pdf, i + 1, holder, pageEl, annotated.get(i));
  }
  let stopSharp = null;
  const goTo = (i) => { index = (i + pageCount) % pageCount; drawPage(); };
  let sayTimer;
  const say = (text, good = false) => {
    clearTimeout(sayTimer);
    $('.mu-msg').textContent = text;
    $('.mu-msg').classList.toggle('plain', good);
    if (good) sayTimer = setTimeout(() => say(''), 3500);
  };

  // A swipe at fit changes page; two quick taps zoom in where they land, or back to fit.
  holder.addEventListener('pointerdown', (e) => { $('.mu-menu').hidden = true; down = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null; });
  holder.addEventListener('pointerup', (e) => {
    if (!down || !e.isPrimary) return;
    const dx = e.clientX - down[0], dy = e.clientY - down[1];
    down = null;
    if (Math.hypot(dx, dy) > 10) {
      if (zoom < 1.05 && pageCount > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) goTo(index + (dx < 0 ? 1 : -1));
      return;
    }
    const again = tapped && e.timeStamp - tapped.at < 320 && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 40;
    tapped = again ? null : { at: e.timeStamp, x: e.clientX, y: e.clientY };
    if (again) zoomer.zoomAt(zoom > 1.05 ? 1 : 3, e.clientX, e.clientY);
  });

  // Copies one page of this PDF into a NEW PDF, once per name given - the
  // builder's blank electrical page becomes a Lighting, a Power and a Cable
  // paths page, each ready to mark up. The original is untouched; the new
  // document lands in the job's Plans folder and opens straight away.
  function openPlanPagesDialog() {
    const baseName = String(title || 'Plan').replace(/\.pdf$/i, '');
    const dlg = document.createElement('div');
    dlg.className = 'pp-dialog';
    dlg.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:350; display:flex; align-items:center; justify-content:center; padding:16px;';
    const rowHtml = (name) => `<div class="pp-row" style="display:flex; gap:6px; margin-bottom:6px;"><input class="pp-name" value="${escapeHtml(name)}" style="flex:1; margin:0;" /><button type="button" class="secondary pp-remove" style="padding:6px 10px;">&times;</button></div>`;
    dlg.innerHTML = `
      <div class="card" style="max-width:460px; width:100%; max-height:90vh; overflow-y:auto;">
        <h2>Copy a page into plan pages</h2>
        <p class="subtitle" style="margin-bottom:10px;">Makes a new PDF with one copy of the chosen page for each name below - e.g. the blank electrical page, once each for lighting, power and cable paths. The original stays as it is.</p>
        <label style="margin-top:0;">Page to copy (1-${pageCount})</label>
        <input id="pp-page" type="number" min="1" max="${pageCount}" value="${index + 1}" />
        <label>One copy for each</label>
        <div id="pp-list">${['Lighting plan', 'Power plan', 'Cable paths'].map(rowHtml).join('')}</div>
        <button type="button" class="secondary" id="pp-add" style="font-size:12px; padding:6px 10px;">+ Add another page</button>
        <label style="display:flex; align-items:center; gap:8px; font-weight:400;"><input type="checkbox" id="pp-title" checked style="width:auto;" /> Print the name at the top of each page</label>
        <label>Save as</label>
        <input id="pp-save-name" value="${escapeHtml(baseName)} - Electrical plans" />
        <div id="pp-msg"></div>
        <div style="margin-top:12px; display:flex; gap:8px;">
          <button type="button" id="pp-go">Create plan pages</button>
          <button type="button" class="secondary" id="pp-cancel">Cancel</button>
        </div>
      </div>`;
    document.body.appendChild(dlg);
    const wireRemove = () => dlg.querySelectorAll('.pp-remove').forEach(b => { b.onclick = () => b.closest('.pp-row').remove(); });
    wireRemove();
    dlg.querySelector('#pp-add').addEventListener('click', () => {
      dlg.querySelector('#pp-list').insertAdjacentHTML('beforeend', rowHtml(''));
      wireRemove();
    });
    dlg.querySelector('#pp-cancel').addEventListener('click', () => dlg.remove());
    dlg.querySelector('#pp-go').addEventListener('click', async () => {
      const msgEl = dlg.querySelector('#pp-msg');
      const goBtn = dlg.querySelector('#pp-go');
      const pageNum = parseInt(dlg.querySelector('#pp-page').value, 10);
      const names = [...dlg.querySelectorAll('.pp-name')].map(i => i.value.trim()).filter(Boolean);
      const saveName = dlg.querySelector('#pp-save-name').value.trim();
      if (!(pageNum >= 1 && pageNum <= pageCount)) { msgEl.innerHTML = `<div class="error-box">Pick a page between 1 and ${pageCount}.</div>`; return; }
      if (!names.length) { msgEl.innerHTML = `<div class="error-box">Add at least one page name.</div>`; return; }
      if (!saveName) { msgEl.innerHTML = `<div class="error-box">Give the new PDF a name.</div>`; return; }
      goBtn.disabled = true; goBtn.textContent = 'Creating...'; msgEl.innerHTML = '';
      try {
        const PDFLib = await loadPdfLib();
        const src = await PDFLib.PDFDocument.load(annotated.size ? await buildMarkedUpPdf() : bytes);
        const out = await PDFLib.PDFDocument.create();
        const font = await out.embedFont(PDFLib.StandardFonts.HelveticaBold);
        const printTitle = dlg.querySelector('#pp-title').checked;
        for (const name of names) {
          const [copy] = await out.copyPages(src, [pageNum - 1]);
          const page = out.addPage(copy);
          if (printTitle) {
            const { height } = page.getSize();
            page.drawText(name.toUpperCase().replace(/[^\x20-\x7E\xA0-\xFF]/g, '?'), { x: 28, y: height - 40, size: 20, font, color: PDFLib.rgb(0, 0, 0) });
          }
        }
        const outBytes = await out.save();
        const { data: { user } } = await supabaseClient.auth.getUser();
        const outPath = `documents/${opts.projectId}/${Date.now()}-plan-pages.pdf`;
        const { error: upErr } = await supabaseClient.storage.from('project-documents').upload(outPath, new Blob([outBytes], { type: 'application/pdf' }), { contentType: 'application/pdf' });
        if (upErr) throw upErr;
        const fileName = `${saveName.replace(/\.pdf$/i, '')}.pdf`;
        const { error: insErr } = await supabaseClient.from('project_documents').insert({
          project_id: opts.projectId, folder: 'Plans', file_path: outPath, file_name: fileName, mime_type: 'application/pdf', uploaded_by: user.id,
          page_names: names,
        });
        if (insErr) throw insErr;
        dlg.remove();
        close();
        if (opts.onSaved) opts.onSaved();
        openPdfViewer(outPath, fileName, { ...opts, folder: 'Plans' });
      } catch (err) {
        msgEl.innerHTML = `<div class="error-box">${escapeHtml(err.message)}</div>`;
        goBtn.disabled = false; goBtn.textContent = 'Create plan pages';
      }
    });
  }

  async function nameThisPage() {
    const name = window.prompt('Name for this page (e.g. Lighting plan):', pageNames[index] || '');
    if (name === null) return;
    const next = Array.from({ length: pageCount }, (_, i) => pageNames[i] || '');
    next[index] = name.trim();
    const { error } = await supabaseClient.from('project_documents').update({ page_names: next.some(Boolean) ? next : null }).eq('id', docRowId);
    if (error) { say(`Could not save the name: ${error.message}`); return; }
    pageNames = next;
    drawBars();
  }

  // The marked-up PDF, built from the document as it was opened: untouched pages as they were, each marked page
  // with its drawings over the ORIGINAL page as vectors, placed with the renderer's own page transform.
  async function buildMarkedUpPdf() {
    const PDFLib = await loadPdfLib();
    const doc = await PDFLib.PDFDocument.load(bytes);
    const font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
    for (const [i, a] of annotated) {
      if (!rendered[i]) rendered[i] = await renderPdfPageToDataUrl(pdf, i + 1, 1800);
      const { width, height } = rendered[i];
      const page = doc.getPage(i);
      let drawn = false;
      try { drawShapesOnPdfPage(PDFLib, page, font, a.shapes, a.width, a.height, rendered[i]); drawn = true; }
      catch (shapeErr) { console.warn('Could not draw markup as vectors, flattening this page instead:', shapeErr.message); }
      if (!drawn) {
        const jpg = await doc.embedJpg(await a.blob.arrayBuffer());
        doc.insertPage(i, [width, height]).drawImage(jpg, { x: 0, y: 0, width, height });
        doc.removePage(i + 1);
      }
    }
    return doc.save();
  }
  // "Plan - marked up", or the next number when the job already has one.
  async function copyName() {
    const clean = String(title || 'Document').replace(/\.pdf$/i, '').replace(/(\s*\(marked up\)|\s*-\s*marked up(\s+\d+)?)+$/i, '').trim() || 'Document';
    const { data, error } = await supabaseClient.from('project_documents').select('file_name').eq('project_id', opts.projectId);
    if (error) throw error;
    const taken = new Set((data || []).map((d) => String(d.file_name).toLowerCase()));
    for (let n = 1; ; n++) {
      const name = `${clean} - marked up${n > 1 ? ` ${n}` : ''}.pdf`;
      if (!taken.has(name.toLowerCase())) return name;
    }
  }
  let unsure = null; // the file of a save whose reply never came
  async function settle() {
    if (!unsure) return false;
    const { data, error } = await supabaseClient.from('project_documents').select('id, file_name').eq('file_path', unsure).maybeSingle();
    if (error) return false; // still no signal: it is looked at again on the next Done
    if (data) copy = { id: data.id, path: unsure, name: data.file_name };
    unsure = null;
    return !!data;
  }
  async function save(marked) {
    const drafts = Array.from({ length: pageCount }, (_, i) => draftKey(i)); // other pages not finished yet follow the copy
    await settle();
    const outBytes = await buildMarkedUpPdf();
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) throw new Error('You are signed out. Sign in again and press Done.');
    const outPath = `documents/${opts.projectId}/${Date.now()}-marked-up.pdf`;
    const files = supabaseClient.storage.from('project-documents');
    const { error: upErr } = await files.upload(outPath, new Blob([outBytes], { type: 'application/pdf' }), { contentType: 'application/pdf' });
    if (upErr) throw upErr;
    // Counts of what is marked up, so the job or quote can export a schedule PDF later (carries on from what was already on the plan).
    const merged = typeof mergePlanSummary === 'function' ? mergePlanSummary(planSummary, annotated) : planSummary;
    const summary = typeof planSummaryIsEmpty === 'function' && planSummaryIsEmpty(merged) ? null : merged;
    const names = pageNames.some(Boolean) ? pageNames : null;
    try {
      if (copy) {
        const { data, error } = await supabaseClient.from('project_documents').update({ file_path: outPath, page_names: names, plan_summary: summary }).eq('id', copy.id).eq('file_path', copy.path).select('id, file_name');
        if (error) throw error;
        if (!data || !data.length) { copy = null; } // someone else saved over it or deleted it: never write over theirs, make a new one
        else {
          copy = { id: copy.id, path: outPath, name: data[0].file_name || copy.name };
        }
      }
      if (!copy) {
        const name = await copyName();
        // crew cannot file into Electricity bill, so a marked-up bill goes in Marked up
        const { data, error } = await supabaseClient.from('project_documents').insert({
          project_id: opts.projectId, folder: !opts.folder || opts.folder === 'Electricity bill' ? 'Marked up' : opts.folder, file_path: outPath, file_name: name,
          mime_type: 'application/pdf', uploaded_by: user.id, page_names: names, plan_summary: summary,
        }).select('id').single();
        if (error) throw error;
        copy = { id: data.id, path: outPath, name };
      }
    } catch (err) {
      // No reply does not mean it was not saved: look before calling it a failure.
      unsure = outPath;
      if (!await settle()) throw err;
    }
    docRowId = copy.id;
    title = copy.name;
    getSignedDocUrl(copy.path).then((u) => { signedUrl = u; }).catch(() => {});
    lookForVersions();
    if (opts.onSaved) opts.onSaved();
    drafts.forEach((from, i) => { if (i !== marked) markupDraft.move(from, draftKey(i)); });
  }

  async function markUp() {
    const i = index, go = $('[data-pv="markup"]');
    go.disabled = true;
    go.textContent = 'Opening...';
    const big = await renderPdfPageToDataUrl(pdf, i + 1, 2560).catch(() => rendered[i]);
    go.disabled = false;
    drawBars();
    if (!big || !overlay.isConnected || index !== i) return; // closed, or on another page, while it was drawn
    // Plan tools work across a document's pages: an "all pages" schedule adds up the other marked-up pages, and a
    // scale set on one page is offered to the rest.
    const others = [...annotated.entries()].filter(([n]) => n !== i).map(([, a]) => a);
    const was = annotated.get(i);
    openPhotoMarkup(big.dataUrl, async (blob, shapes, size) => {
      const wasUrl = annotatedUrls.get(i);
      if (shapes.length) annotated.set(i, { blob, shapes, width: size.width, height: size.height, paintMarks: size.paintMarks });
      else annotated.delete(i);
      try { await save(i); }
      catch (err) { if (was) annotated.set(i, was); else annotated.delete(i); throw err; }
      if (wasUrl) URL.revokeObjectURL(wasUrl);
      if (shapes.length) annotatedUrls.set(i, URL.createObjectURL(blob)); else annotatedUrls.delete(i);
      drawPage();
      say(`Saved as ${copy.name}`, true);
    }, was ? was.shapes : null, {
      title: pageCount > 1 ? `Page ${i + 1} of ${pageCount}` : '',
      page: { pdf, number: i + 1 },
      draftKey: draftKey(i),
      shapesWidth: was ? was.width : 0,
      onClose: drawBars,
      ...(typeof summariseMarkup === 'function' ? {
        otherSummaries: others.map((a) => summariseMarkup(a.shapes)),
        inheritedScale: others.map((a) => a.shapes.find((sh) => sh.type === 'scale')).find(Boolean) || null,
      } : {}),
    });
  }

  // Saved over before: the versions from then can be looked at or put back (js/pdf-versions.js).
  let hasVersions = false;
  const lookForVersions = () => {
    if (docRowId && canMarkup) loadJsOnce('/js/pdf-versions.js?v=2', () => typeof hasPdfVersions === 'function').then(() => hasPdfVersions(docRowId)).then((yes) => { hasVersions = yes; }).catch(() => {});
  };
  lookForVersions();
  const showVersions = () => openPdfVersions({ id: docRowId, path: copy ? copy.path : path, title }, (newPath, name) => {
    close();
    if (opts.onSaved) opts.onSaved();
    openPdfViewer(newPath, name, { ...opts, startPage: index });
  });

  const actions = {
    close, markup: markUp, name: nameThisPage, versions: showVersions, plan: () => openPlanPagesDialog(),
    prev: () => goTo(index - 1), next: () => goTo(index + 1),
    in: () => zoomer.zoomBy(1.5), out: () => zoomer.zoomBy(1 / 1.5), fit: () => { zoom = 1; applyZoom(); },
    menu: () => {
      const m = $('.mu-menu');
      m.innerHTML = `${docRowId ? '<button type="button" data-pv="name">Name this page</button>' : ''}${canMarkup ? '<button type="button" data-pv="plan">Copy into plan pages</button>' : ''}${hasVersions ? '<button type="button" data-pv="versions">Earlier versions</button>' : ''}<a href="${escapeHtml(signedUrl)}" target="_blank" rel="noopener">Download</a>`;
      m.hidden = !m.hidden;
    },
  };
  overlay.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-page]');
    if (tab) { goTo(Number(tab.dataset.page)); return; }
    const b = e.target.closest('[data-pv]');
    if (!(b && b.dataset.pv === 'menu') && e.target.closest('.mu-menu')) $('.mu-menu').hidden = true;
    if (b && actions[b.dataset.pv]) actions[b.dataset.pv]();
  });
  document.removeEventListener('keydown', onKey);
  onKey = (e) => {
    if (document.querySelector('.pp-dialog') || [...document.querySelectorAll('.te-dark-overlay, .pdf-versions')].pop() !== overlay) return; // something is open on top
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft' && pageCount > 1) goTo(index - 1);
    else if (e.key === 'ArrowRight' && pageCount > 1) goTo(index + 1);
  };
  document.addEventListener('keydown', onKey);
  drawPage();
  const waiting = canMarkup ? Array.from({ length: pageCount }, (_, i) => i).filter((i) => i !== index && unfinished(i)) : [];
  if (waiting.length) say(`You have a markup to finish on page ${waiting.map((i) => i + 1).join(', ')}.`, true);
}

// Keeps a page sharp however far in (js/pdf-sharp.js). Without it (no signal) the picture is still there.
// Returns what stops it (another page is shown in the same picture).
function sharpPdf(pdf, pageNumber, holder, pageEl, marked) {
  let stop = null, stopped = false;
  loadJsOnce('/js/pdf-sharp.js?v=3', () => typeof sharpenPdfPage === 'function')
    .then(() => { if (!stopped && pageEl.isConnected) stop = sharpenPdfPage(pdf, pageNumber, holder, pageEl, marked); }).catch(() => {});
  return () => { stopped = true; if (stop) stop(); };
}

// Draws markup-editor shapes (pen, arrow, box, text, plus the plan tools:
// symbols, schedule, scale, measure, cable - coordinates in the editor's own
// image pixels, y down) onto a PDF page as real vector graphics. Throws if
// anything can't be drawn (e.g. text pdf-lib can't encode) so the caller can
// fall back to flattening that page.
// `shown` is what renderPdfPageToDataUrl returned for the page ({ width,
// height, toPdf }): the shapes are placed on the page as it was shown and the
// whole lot is wrapped in that one transform, so they land where they were
// drawn even when the page's box does not start at 0,0, is cropped, or is
// rotated. Without it the page's own media box is used as is.
function drawShapesOnPdfPage(PDFLib, page, font, shapes, W, H, shown = null) {
  const { rgb, LineCapStyle } = PDFLib;
  const { width: pw, height: ph } = shown || page.getSize();
  const k = pw / W;
  if (shown && shown.toPdf) {
    if (!PDFLib.concatTransformationMatrix || !PDFLib.pushGraphicsState) throw new Error('PDF editor cannot place the markup');
    page.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(...shown.toPdf));
  }
  try { drawShapesInPageSpace(); } finally { if (shown && shown.toPdf) page.pushOperators(PDFLib.popGraphicsState()); }
  function drawShapesInPageSpace() {
  const X = (x) => x * k;
  const Y = (y) => ph - y * k;
  const map = { X, Y, k, ph };
  const col = (hex) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
  const planLoaded = typeof scalePxPerMetre === 'function';
  const ppm = planLoaded ? scalePxPerMetre(shapes) : null;

  // One piece of text drawn "fill and outline" (a PDF text render mode),
  // not several offset copies - so searching/selecting the PDF finds the
  // words once. `size` is in PDF points; (x, baseline y) in PDF points.
  const outlinedText = (text, x, y, size, hex) => {
    const c = col(hex);
    const outline = hex === '#000000' ? rgb(1, 1, 1) : rgb(0, 0, 0);
    const safe = String(text).replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
    if (PDFLib.TextRenderingMode && PDFLib.setTextRenderingMode && PDFLib.setStrokingColor && PDFLib.setLineWidth) {
      page.pushOperators(
        PDFLib.pushGraphicsState(),
        PDFLib.setTextRenderingMode(PDFLib.TextRenderingMode.FillAndOutline),
        PDFLib.setLineWidth(size * 0.07),
        PDFLib.setStrokingColor(outline),
      );
      page.drawText(safe, { x, y, size, font, color: c });
      page.pushOperators(PDFLib.popGraphicsState());
    } else {
      page.drawText(safe, { x, y, size, font, color: c });
    }
  };
  // A centred label at an editor-pixel position.
  const centredLabel = (text, cx, cy, sizePx, hex) => {
    const size = sizePx * k;
    const w = font.widthOfTextAtSize(String(text), size);
    outlinedText(text, X(cx) - w / 2, Y(cy) - size * 0.35, size, hex);
  };
  const midpointOf = (points) => {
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
  };
  const endTicks = (s, c, lw) => {
    const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1) + Math.PI / 2;
    const t = s.width * 2.5;
    [[s.x1, s.y1], [s.x2, s.y2]].forEach(([x, y]) => {
      page.drawLine({
        start: { x: X(x - Math.cos(a) * t), y: Y(y - Math.sin(a) * t) }, end: { x: X(x + Math.cos(a) * t), y: Y(y + Math.sin(a) * t) },
        thickness: lw, color: c, lineCap: LineCapStyle.Round,
      });
    });
  };
  const metresText = (px) => {
    const m = px / ppm;
    return `${m.toFixed(m < 10 ? 2 : 1)} m`;
  };

  for (const s of shapes) {
    const c = col(s.colour);
    const lw = (s.width || 4) * k;
    if (s.type === 'pen') {
      const pts = s.points.length === 1 ? [s.points[0], [s.points[0][0] + 0.01, s.points[0][1]]] : s.points;
      for (let i = 1; i < pts.length; i++) {
        page.drawLine({
          start: { x: X(pts[i - 1][0]), y: Y(pts[i - 1][1]) }, end: { x: X(pts[i][0]), y: Y(pts[i][1]) },
          thickness: lw, color: c, lineCap: LineCapStyle.Round,
        });
      }
    } else if (s.type === 'box') {
      const rect = {
        x: X(Math.min(s.x1, s.x2)), y: Y(Math.max(s.y1, s.y2)),
        width: Math.abs(s.x2 - s.x1) * k, height: Math.abs(s.y2 - s.y1) * k,
      };
      if (s.fill === 1) page.drawRectangle({ ...rect, color: c });
      else if (s.fill === 2) page.drawRectangle({ ...rect, color: c, opacity: 0.35, borderColor: c, borderWidth: lw, borderOpacity: 1 });
      else page.drawRectangle({ ...rect, borderColor: c, borderWidth: lw });
    } else if (s.type === 'arrow') {
      const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const head = s.width * 5;
      page.drawLine({ start: { x: X(s.x1), y: Y(s.y1) }, end: { x: X(s.x2), y: Y(s.y2) }, thickness: lw, color: c, lineCap: LineCapStyle.Round });
      const ax = s.x2 - head * Math.cos(angle - 0.45), ay = s.y2 - head * Math.sin(angle - 0.45);
      const bx = s.x2 - head * Math.cos(angle + 0.45), by = s.y2 - head * Math.sin(angle + 0.45);
      // SVG paths are drawn from the top-left and y-down, same as the editor.
      page.drawSvgPath(`M ${s.x2} ${s.y2} L ${ax} ${ay} L ${bx} ${by} Z`, { x: 0, y: ph, scale: k, color: c, borderWidth: 0 });
    } else if (s.type === 'text') {
      const size = Math.round(s.width * 6) * k;
      outlinedText(s.text, X(s.x1), Y(s.y1) - size * 0.82, size, s.colour);
    } else if (s.type === 'symbol' && planLoaded) {
      drawSymbolPdf(PDFLib, page, font, s.symbolId, s.x1, s.y1, s.side, s.colour, Math.max(1.5, s.side * 0.06), map);
      if (s.label) { const fs = Math.max(11, s.side * 0.42); centredLabel(s.label, s.x1 + s.side / 2, s.y1 + s.side + fs * 0.7, fs, s.colour); }
    } else if (s.type === 'schedule' && planLoaded && s.rows) {
      drawSchedulePdf(PDFLib, page, font, s, s.rows, map);
    } else if ((s.type === 'scale' || s.type === 'measure') && planLoaded) {
      page.drawLine({ start: { x: X(s.x1), y: Y(s.y1) }, end: { x: X(s.x2), y: Y(s.y2) }, thickness: lw, color: c, lineCap: LineCapStyle.Round });
      endTicks(s, c, lw);
      const label = s.type === 'scale' ? `Scale: ${s.metres} m` : (ppm ? metresText(Math.hypot(s.x2 - s.x1, s.y2 - s.y1)) : '?');
      centredLabel(label, (s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2 - Math.max(14, s.width * 4), Math.max(14, s.width * 4.5), s.colour);
    } else if (s.type === 'cable' && planLoaded) {
      for (let i = 1; i < s.points.length; i++) {
        page.drawLine({
          start: { x: X(s.points[i - 1][0]), y: Y(s.points[i - 1][1]) }, end: { x: X(s.points[i][0]), y: Y(s.points[i][1]) },
          thickness: lw, color: c, lineCap: LineCapStyle.Round, dashArray: [lw * 3, lw * 2],
        });
      }
      s.points.forEach(([x, y]) => page.drawCircle({ x: X(x), y: Y(y), size: lw * 0.9, color: c }));
      if (ppm && s.points.length > 1) {
        const [mx, my] = midpointOf(s.points);
        centredLabel(metresText(polylineLength(s.points)), mx, my - Math.max(12, s.width * 3.5), Math.max(13, s.width * 4), s.colour);
      }
    }
  }
  }
}
