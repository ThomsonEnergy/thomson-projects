// The Jobs list's Columns panel (backlog item 85): tick, untick and reorder the columns. Loaded by
// projects.html when the Columns button is pressed. Needs js/jobs-columns.js (JOBS_COLUMNS,
// jobsColumn, jobsColumnsDefault, saveJobsColumns), js/motion.js, js/task-drag.js (dragRows) and openModal, escapeHtml from supabase-client.js.

// The Columns panel. visible: the keys showing now. onChange(keys) runs on every tick, move and
// reset, so the list behind redraws straight away; the save follows by itself.
function openJobsColumnsPanel(visible, onChange) {
  let order = [...visible, ...JOBS_COLUMNS.map((c) => c.key).filter((k) => !visible.includes(k))];
  let on = new Set(visible);
  const overlay = openModal(`
    <h2>Columns</h2>
    <p class="subtitle" style="margin-bottom:8px;">Tick what to show. Drag the dots to change the order. Saved for you on every device.</p>
    <div id="jc-list"></div>
    <div id="jc-msg"></div>
    <div style="display:flex; gap:8px; margin-top:12px;">
      <button type="button" id="jc-done">Done</button>
      <button type="button" class="secondary" id="jc-reset">Reset to default</button>
    </div>`, { maxWidth: 400, closeOnBackdrop: true });
  const list = overlay.querySelector('#jc-list');
  const msg = overlay.querySelector('#jc-msg');
  function draw() {
    list.innerHTML = order.map((k) => {
      const { label } = jobsColumn(k);
      return `
      <div data-key="${k}" style="display:flex; align-items:center; gap:4px; border-bottom:1px solid var(--border);">
        ${dragGrip(label)}
        <label class="jc-name" style="flex:1; min-height:44px; display:flex; align-items:center; gap:8px; margin:0; font-weight:400; cursor:pointer;"><input type="checkbox" data-k="${k}" style="width:auto; margin:0;" ${on.has(k) ? 'checked' : ''} /> ${escapeHtml(label)}</label>
      </div>`;
    }).join('');
  }
  function apply() {
    const keys = order.filter((k) => on.has(k));
    onChange(keys);
    saveJobsColumns(keys, (error) => {
      if (!msg.isConnected) return;
      msg.innerHTML = error ? '<div class="error-box">Saved on this device. Your profile could not be reached, so other devices keep their own columns until this one opens Jobs again.</div>' : '';
    });
  }
  list.addEventListener('change', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    if (e.target.checked) on.add(k); else on.delete(k);
    apply();
  });
  dragRows(list, { name: '.jc-name', onDrop: (keys) => { order = keys; apply(); } });
  overlay.querySelector('#jc-reset').addEventListener('click', () => {
    const def = jobsColumnsDefault();
    order = [...def, ...JOBS_COLUMNS.map((c) => c.key).filter((k) => !def.includes(k))];
    on = new Set(def);
    draw();
    apply();
  });
  overlay.querySelector('#jc-done').addEventListener('click', () => overlay.remove());
  draw();
}
