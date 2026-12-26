// The "Hold to share" button on every photo and document of a job (backlog item 74). One is hidden from the
// client portal until its button is held for a second (js/hold-confirm.js), so a bump or a scroll never shares
// it; a shared one is green with a small eye, and is held the same way to hide it again.
// Called by project.html right after each tab renders: shareWithClientPhotos(projectId, listEl,
// photos) and shareWithClientDocuments(projectId, listEl, docs). Writes project_photos.client_visible
// and project_documents.client_visible (one row per hold) and the activity log. Needs
// supabase-client.js (supabaseClient, escapeHtml, showToast, friendlyError, logActivity).

(function () {
  const EYE = '&#128065;';
  const HOLD_MS = 1000;
  const holdReady = () => loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function');
  const KINDS = {
    // photos: every tile holds an <img> or <video> with data-photo-id
    photo: { table: 'project_photos', noun: 'photo', tiles: (listEl, rows) => {
      const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
      return [...listEl.querySelectorAll('img[data-photo-id], video[data-photo-id]')].map((media) => [media.parentElement, byId[media.dataset.photoId]]);
    } },
    // documents: every .doc-tile holds a .doc-view-link with the file path
    document: { table: 'project_documents', noun: 'document', tiles: (listEl, rows) => {
      const byPath = Object.fromEntries(rows.map((r) => [r.file_path, r]));
      return [...listEl.querySelectorAll('.doc-tile')].map((tile) => [tile, byPath[tile.querySelector('.doc-view-link')?.dataset.path]]);
    } },
  };

  function barText(rows, noun) {
    const n = rows.filter((r) => r.client_visible).length;
    return `${EYE} ${n ? `${n} ${noun}${n === 1 ? '' : 's'} shared with the client.` : `Nothing shared with the client yet. Hold the button under a ${noun} to show it in their portal.`}`;
  }

  function install(kindKey, projectId, listEl, rows) {
    const kind = KINDS[kindKey];
    rows = rows || [];
    listEl.insertAdjacentHTML('afterbegin', `<div class="swc-bar subtitle" style="margin:0 0 8px; font-size:12px;">${barText(rows, kind.noun)}</div>`);
    const bar = listEl.querySelector('.swc-bar');
    kind.tiles(listEl, rows).forEach(([tile, row]) => {
      if (!tile || !row || tile.querySelector('.swc-hold')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swc-hold';
      const draw = () => {
        btn.classList.toggle('on', !!row.client_visible);
        btn.innerHTML = row.client_visible ? `${EYE} Client can see` : 'Hold to share';
        btn.title = row.client_visible ? 'Hold to hide it from the client' : 'Hold to show it in the client portal';
      };
      draw();
      tile.append(btn);
      let held = false, back = null;
      btn.addEventListener('pointerdown', () => { held = false; });
      btn.addEventListener('click', () => { // a quick tap changes nothing and says what to do
        if (held || btn.disabled) return;
        btn.textContent = row.client_visible ? 'Hold to hide it' : 'Keep holding to share';
        clearTimeout(back);
        back = setTimeout(draw, 1600);
      });
      holdReady().then(() => holdToConfirm(btn, async () => {
        held = true;
        clearTimeout(back);
        const on = !row.client_visible;
        btn.disabled = true;
        btn.textContent = on ? 'Sharing...' : 'Hiding...';
        const { error } = await supabaseClient.from(kind.table).update({ client_visible: on }).eq('id', row.id);
        btn.disabled = false;
        if (error) showToast(friendlyError(error), { error: true }); else row.client_visible = on;
        draw();
        if (error) return;
        bar.innerHTML = barText(rows, kind.noun);
        logActivity('project', projectId, on ? 'client_share' : 'client_unshare', `${on ? 'Shared' : 'Hid'} a ${kind.noun} ${on ? 'with' : 'from'} the client`).catch(() => {});
      }, HOLD_MS)).catch(() => { btn.disabled = true; btn.textContent = 'Reload to share'; });
    });
  }

  window.shareWithClientPhotos = (projectId, listEl, photos) => install('photo', projectId, listEl, photos);
  window.shareWithClientDocuments = (projectId, listEl, docs) => install('document', projectId, listEl, docs);
})();
