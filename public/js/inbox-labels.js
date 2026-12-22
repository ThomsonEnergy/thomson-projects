// Labels in the Inbox: the New label and Edit label box, and a label's right-click (or hold) menu.
// Loaded by inbox.html (withLabels) when either is first used, which passes in the page's own functions.
//   renderLabelEditor(label, page)            name, what belongs here, finished, delete; label null: a new one
//   renderLabelMenu(label, x, y, src, page)   open, rename, merge, finished, delete
// Uses openModal and escapeHtml from supabase-client.js. Writes nothing itself: act() posts to
// email-actions.js, and afterChange() reloads the labels, side list and conversations.
function renderLabelEditor(label, { S, act, mb, afterChange }) {
  const overlay = openModal(`
      <h2 style="margin-top:0;">${label ? 'Edit label' : 'New label'}</h2>
      <p class="subtitle" style="font-size:12px; margin:0 0 8px;">For a matter that is not a job, so its emails stay together and nothing gets missed. ${S.box === 'mine' ? 'Only you see labels in My inbox.' : 'Labels in the Sales inbox are shared with the team.'} ${label ? 'Changing what belongs here makes' : 'Saving makes'} ${escapeHtml(S.assistant)} check the last 60 days of mail and file what fits (you get a notification when it is done).</p>
      <label style="margin-top:0">Name</label>
      <input id="lb-name" value="${escapeHtml(label ? label.name : '')}" placeholder="Supplier dispute: Middys" />
      <label>What belongs here (helps ${escapeHtml(S.assistant)} file new emails)</label>
      <textarea id="lb-desc" style="min-height:70px;" placeholder="Emails with Middys about the overcharged switchboard order in September">${escapeHtml(label?.description || '')}</textarea>
      <div style="margin-top:14px; display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" id="lb-save">Save</button>
        ${label ? `<button type="button" class="secondary" id="lb-status">${label.status === 'done' ? 'Reopen' : 'Matter finished'}</button><button type="button" class="secondary" id="lb-delete">Delete label</button>` : ''}
        <button type="button" class="secondary" id="lb-cancel">Cancel</button>
      </div>
      <div id="lb-msg" style="margin-top:8px;"></div>`, { maxWidth: 480, zIndex: 120 });
  const close = async (changed) => { overlay.remove(); if (changed) await afterChange(); };
  const run = async (fn) => { try { await fn(); close(true); } catch (err) { overlay.querySelector('#lb-msg').innerHTML = `<div class="error-box">${escapeHtml(err.message)}</div>`; } };
  overlay.querySelector('#lb-cancel').addEventListener('click', () => close(false));
  overlay.querySelector('#lb-save').addEventListener('click', () => run(async () => {
    const name = overlay.querySelector('#lb-name').value.trim(), description = overlay.querySelector('#lb-desc').value.trim();
    if (label) await act('update_label', { label_id: label.id, name, description });
    else { const r = await act('create_label', { mailbox_id: mb().id, name, description }); S.view = 'label:' + r.label.id; }
  }));
  if (label) {
    overlay.querySelector('#lb-status').addEventListener('click', () => run(() => act('update_label', { label_id: label.id, status: label.status === 'done' ? 'open' : 'done' })));
    overlay.querySelector('#lb-delete').addEventListener('click', () => {
      if (!confirm('Delete this label? The emails stay, only the label goes.')) return;
      run(async () => { await act('delete_label', { label_id: label.id }); S.view = 'priority'; });
    });
  }
}

function renderLabelMenu(label, x, y, src, { S, act, showMenu, pickLabel, afterChange, clearSearch, renderSide, loadList, openLabelEditor }) {
  const done = label.status === 'done';
  showMenu(x, y, [
    { head: label.name },
    { label: 'Open', run: () => { S.view = 'label:' + label.id; S.activeThreadId = null; clearSearch(); renderSide(); loadList(); } },
    { label: 'Rename', run: async () => { const name = prompt('New name', label.name); if (!name || !name.trim() || name.trim() === label.name) return; try { await act('update_label', { label_id: label.id, name: name.trim() }); } catch (err) { alert(err.message); } afterChange(); } },
    { label: 'What belongs here', run: () => openLabelEditor(label) },
    { label: 'Merge into...', run: () => pickLabel(x, y, { head: `Merge "${label.name}" into`, exclude: label.id, onPick: async (into) => {
      if (!confirm(`Move every conversation from "${label.name}" into "${into.name}" and remove "${label.name}"?`)) return;
      try { await act('merge_label', { label_id: label.id, into_label_id: into.id }); } catch (err) { alert(err.message); return; }
      if (S.view === 'label:' + label.id) S.view = 'label:' + into.id;
      afterChange();
    } }) },
    { label: done ? 'Reopen' : 'Finished', run: async () => { try { await act('update_label', { label_id: label.id, status: done ? 'open' : 'done' }); } catch (err) { alert(err.message); } afterChange(); } },
    '-',
    { label: 'Delete', danger: true, run: async () => {
      if (!confirm(`Delete "${label.name}"? The emails stay, only the label goes.${label.by_ai ? ' Postie will not label these senders again.' : ''}`)) return;
      try { await act('delete_label', { label_id: label.id }); } catch (err) { alert(err.message); return; }
      if (S.view === 'label:' + label.id) S.view = 'priority';
      afterChange();
    } },
  ], src);
}
