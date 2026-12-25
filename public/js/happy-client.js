// Happy client (item 223, spec A57): a client rang to say they are happy, logged against the job. The date and who
// logged it fill in by themselves, and it lands in the job's Feed as well (the database writes that). It tells nobody.
// window.happyClient:
//   add(project)         the box where the words are typed: "+ Happy client" at the top of the job, or the phone's "..."
//   show(project, el)    the green boxes at the top of the job's Site reports card, with Edit for whoever logged it
//                        and Admin. js/job-tiles.js reads them for the phone's closed line
// Who calls it: js/job-quick-bar.js (add) and js/site-reports-list.js (show), which fetch it on demand.
// Reads and writes job_happy_clients (the policies decide who), reads profiles and job_onsite_crew.
// Needs js/supabase-client.js.
(function () {
  if (window.happyClient) return;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .hc { margin: 0 0 8px; padding: 8px 12px; border-left: 4px solid var(--green); border-radius: 8px; background: var(--green-dim); font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
    .hc b { color: var(--green); }
    .hc button { width: auto; min-height: 0; margin: 0; padding: 4px 6px; background: none; border: 0; color: var(--link); font-size: 13px; font-weight: 600; cursor: pointer; }
    @media (max-width: 900px) { .hc button { min-height: 44px; padding: 4px 10px; } }
    .hc-btns { display: flex; gap: 8px; margin-top: 12px; } .hc-btns .danger { margin-left: auto; }
  </style>`);
  const names = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]);
  const TABLE = 'job_happy_clients';
  const redraw = (project) => { const el = document.getElementById('happy-clients'); if (el) show(project, el); };

  // was: the one being changed, or nothing for a new one
  function box(project, was) {
    const id = was ? was.id : crypto.randomUUID(); // kept for a second try, so it is there once
    const o = openModal(`
      <h2 style="margin-top:0;">Happy client, ${escapeHtml(`J${project.job_number}`)}</h2>
      <label for="hc-note">What did they say?</label>
      <textarea id="hc-note" rows="3" maxlength="500" placeholder="e.g. Rang to say how tidy the switchboard was"></textarea>
      ${was ? '' : '<p class="subtitle" id="hc-crew" style="margin:8px 0 0; min-height:20px;"></p>'}
      <div class="hc-btns"><button type="button" id="hc-save" disabled>Save</button><button type="button" class="secondary" id="hc-cancel">Cancel</button>${was ? '<button type="button" class="danger" id="hc-delete">Delete</button>' : ''}</div>
      <div id="hc-msg"></div>`);
    const note = o.querySelector('#hc-note'), save = o.querySelector('#hc-save');
    const ready = () => { save.disabled = note.value.trim().length < 3; };
    const done = (words) => { o.remove(); showToast(words); redraw(project); };
    const bad = (err) => { ready(); save.textContent = 'Save'; o.querySelector('#hc-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; };
    if (was) note.value = was.note;
    ready();
    note.addEventListener('input', ready);
    o.querySelector('#hc-cancel').addEventListener('click', () => o.remove());
    save.addEventListener('click', async () => {
      const words = note.value.trim();
      save.disabled = true;
      save.textContent = 'Saving...';
      const change = () => supabaseClient.from(TABLE).update({ note: words }).eq('id', id).select('id');
      let { data, error } = was ? await change() : await supabaseClient.from(TABLE).insert({ id, project_id: project.id, note: words }).select('id');
      if (!was && error && error.code === '23505') ({ data, error } = await change()); // the first try landed: these words win
      if (error) { bad(error); return; }
      if (!data.length) { bad(new Error('It was not saved: it has been deleted since.')); return; }
      done(was ? 'Saved.' : 'Logged. It is on the job.');
    });
    note.focus();
    if (!was) {
      supabaseClient.rpc('job_onsite_crew', { p_project_id: project.id }).then(({ data }) => {
        if (data && data.length) o.querySelector('#hc-crew').textContent = `${names(data.map((p) => p.full_name))} worked on this job.`;
      });
      return;
    }
    loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function').then(() => holdToConfirm(o.querySelector('#hc-delete'), async () => {
      const { error } = await supabaseClient.from(TABLE).delete().eq('id', id);
      if (error) bad(error); else done('Deleted.');
    }), () => {});
  }

  async function show(project, el) {
    const [{ data, error }, { data: { session } }, role] = await Promise.all([
      supabaseClient.from(TABLE).select('id, note, created_at, logged_by, by:profiles!job_happy_clients_logged_by_fkey(full_name)').eq('project_id', project.id).order('created_at', { ascending: false }),
      supabaseClient.auth.getSession(),
      getMyRole(),
    ]);
    if (error) { console.error('Happy client could not be read:', error.message); return; }
    el.innerHTML = data.map((h, i) => `<div class="hc"><b>Happy client</b> <span class="subtitle">${escapeHtml(dayKeyLabel(sydneyDateKey(new Date(h.created_at))))}, logged by ${escapeHtml(h.by ? h.by.full_name : 'someone')}</span>${role === 'admin' || (session && h.logged_by === session.user.id) ? `<button type="button" data-hc="${i}">Edit</button>` : ''}<div>"${escapeHtml(h.note)}"</div></div>`).join('');
    el.querySelectorAll('[data-hc]').forEach((b) => b.addEventListener('click', () => box(project, data[Number(b.dataset.hc)])));
  }

  window.happyClient = { add: (project) => box(project), show };
})();
