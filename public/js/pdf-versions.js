// Earlier versions of a PDF on a job (item 231): look at one, or put it back. The database keeps the version before
// each save by itself (project_document_versions), and putting one back keeps the version it replaces the same way,
// so nothing is ever lost. Fetched by the PDF viewer (openPdfViewer in supabase-client.js) for a job's document.
// Reads project_document_versions and project_documents; writes file_path, page_names and plan_summary on the document.

// The viewer's Earlier versions button, put in its bar once there is one to show.
async function pdfVersionsButton(overlay, doc, onPutBack) {
  const bar = overlay.querySelector('#pv-zoom-out').parentElement;
  const { data } = await supabaseClient.from('project_document_versions').select('id').eq('document_id', doc.id).limit(1);
  if (!data || !data.length || !bar.isConnected) return;
  const b = Object.assign(document.createElement('button'), { type: 'button', id: 'pv-versions', className: 'secondary', textContent: 'Earlier versions' });
  b.style.padding = '6px 12px';
  b.addEventListener('click', () => openPdfVersions(doc, onPutBack));
  bar.before(b);
}

// doc: { id, path (the file being shown), title }. onPutBack(path, title) runs once it is in place.
async function openPdfVersions(doc, onPutBack) {
  const dlg = document.createElement('div');
  dlg.className = 'pdf-versions';
  dlg.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:300; display:flex; align-items:center; justify-content:center; padding:16px;';
  dlg.innerHTML = `
    <div class="card" role="dialog" aria-label="Earlier versions" style="max-width:460px; width:100%; max-height:85vh; overflow-y:auto; margin:0;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;"><h2 style="margin:0;">Earlier versions</h2><button type="button" class="secondary" data-close>Close</button></div>
      <div class="pdf-versions-msg"></div>
      <div class="pdf-versions-list"><p class="subtitle">Loading...</p></div>
    </div>`;
  document.body.appendChild(dlg);
  const say = (text) => { dlg.querySelector('.pdf-versions-msg').innerHTML = text ? `<div class="error-box">${escapeHtml(text)}</div>` : ''; };
  const list = dlg.querySelector('.pdf-versions-list');
  const close = () => { dlg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape' && [...document.querySelectorAll('.te-dark-overlay, .pdf-versions')].pop() === dlg) close(); };
  document.addEventListener('keydown', onKey);
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) close(); });

  let versions = [];
  try {
    const [now, old] = await Promise.all([
      supabaseClient.from('project_documents').select('created_at, profiles(full_name)').eq('id', doc.id).single(),
      supabaseClient.from('project_document_versions').select('id, file_path, page_names, plan_summary, replaced_at, profiles(full_name)').eq('document_id', doc.id).order('replaced_at'),
    ]);
    if (now.error || old.error) throw now.error || old.error;
    // A row says when a version was saved over: that is when, and by whom, the next one was made.
    const seen = new Set([doc.path]); // the one on screen, and one put back before, are listed once
    let made = { at: now.data.created_at, by: now.data.profiles };
    old.data.forEach((v) => {
      if (!seen.has(v.file_path)) versions.push({ ...v, made });
      seen.add(v.file_path);
      made = { at: v.replaced_at, by: v.profiles };
    });
    versions.reverse();
  } catch (err) {
    list.innerHTML = '';
    say(`Could not load them: ${err.message}`);
    return;
  }
  const when = (at) => new Date(at).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const label = (v) => [v.made.by && v.made.by.full_name, when(v.made.at)].filter(Boolean).join(', ');
  list.innerHTML = versions.length ? versions.map((v, i) => `
    <div style="display:flex; align-items:center; gap:8px; padding:8px 0; border-top:1px solid var(--border);">
      <span style="flex:1; min-width:0;">${escapeHtml(label(v))}</span>
      <button type="button" class="secondary" data-look="${i}">Look</button>
      <button type="button" data-back="${i}">Put back</button>
    </div>`).join('') : '<p class="subtitle">No earlier versions.</p>';

  list.addEventListener('click', async (e) => {
    const look = e.target.closest('[data-look]'), back = e.target.closest('[data-back]');
    if (look) { const v = versions[look.dataset.look]; openPdfViewer(v.file_path, `${doc.title || 'Document'} (${label(v)})`); return; }
    if (!back) return;
    const v = versions[back.dataset.back], buttons = list.querySelectorAll('button');
    say('');
    buttons.forEach((b) => { b.disabled = true; });
    back.textContent = 'Putting back...';
    // Only over the version on screen: someone else's newer save is never covered up unseen.
    const { data, error } = await supabaseClient.from('project_documents')
      .update({ file_path: v.file_path, page_names: v.page_names, plan_summary: v.plan_summary }).eq('id', doc.id).eq('file_path', doc.path).select('id');
    if (!error && data.length) { close(); onPutBack(v.file_path, doc.title); showToast(`Put back the version from ${label(v)}`); return; }
    buttons.forEach((b) => { b.disabled = false; });
    back.textContent = 'Put back';
    say(error ? `Not put back: ${error.message}` : 'Someone has saved a newer version. Close the PDF, open it again, then try again.');
  });
}
