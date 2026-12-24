// Before you leave (item 217): the gear the AI finds on a job's checklists, the parts the job page
// (js/job-tasks.js) and Home and My Day (js/job-today.js) share. Nobody adds to it or edits it: to change it,
// change the checklist. A tick means packed, never that the line it came from is done.
//   jobPack.watch({ ids, tasks, userId, changed })   what was found on these jobs. ids: job ids, tasks(): their
//       tasks as the page has them now, changed(): draw again. Returns
//         look()          reads job_pack_reads, and has the lines the AI has not seen yet (new, or their words
//                         changed) read by /.netlify/functions/job-pack. Call it again after a line changes.
//         view(id)        { rows, unread, busy } of one job, or of all of them: rows in the lists' order, unread
//                         when a line could not be read (never call that list empty or packed), busy while reading
//         tick(id, on)    packed or not, saved with who and when (job_pack_tick), put back if it fails
//   jobPack.rowHtml(row, { from, hold })   one thing to pack. from: with the line it came from under it
//   jobPack.packedHtml(row)                "Packed by Sam, 6:41 am"
//   jobPack.tag, jobPack.pill(n)           "AI suggestion", and the amber "7 to pack"
// Needs supabase-client.js, js/task-core.js and css/tasks.css.
(function () {
  if (window.jobPack) return;
  const T = window.teTasks;
  const tag = '<span class="tk-ai"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z"/></svg>AI suggestion</span>';
  const pill = (n) => `<span class="tk-pill amber">${n} to pack</span>`;
  const thing = (r) => escapeHtml(r.things.join(', '));

  function packedHtml(r) {
    const at = new Date(r.packed_at), day = sydneyDateKey(at);
    return `<b class="tk-green">&#10003; Packed</b> by ${escapeHtml(r.who || 'someone')}${day === T.today() ? '' : ` ${T.dayOf(day)}`}, ${T.timeOf(at)}`;
  }
  // The line it came from, when the words are not the whole of it, or the task a line of gear sits under
  function fromOf(r) {
    const from = r.whole ? r.parent && T.titleOf(r.parent) : T.titleOf(r.task);
    return from ? `From: ${escapeHtml(from)}` : '';
  }
  function rowHtml(r, { from = false, hold = false } = {}) {
    const meta = [r.packed_at && packedHtml(r), from && fromOf(r)].filter(Boolean);
    return `<div class="tk-item${r.packed_at ? ' done' : ''}">
      <div class="tk-row">
        <label class="tk-hit" title="${r.packed_at ? 'Mark as not packed' : 'Packed'}"><input type="checkbox" class="tk-box" data-pack="${r.task_id}" aria-label="Packed: ${thing(r)}" ${r.packed_at ? 'checked' : ''} /></label>
        <div class="tk-main"${hold ? ` data-hold="${r.task_id}" data-job="${r.project_id}" role="link" tabindex="0" title="Hold to see it on the job"` : ''}><div class="tk-title">${thing(r)}</div>${meta.length ? `<div class="tk-meta">${meta.join(' &middot; ')}</div>` : ''}</div>
      </div></div>`;
  }

  function watch({ ids, tasks, userId, changed }) {
    let reads = null, busy = false, newest = 0, me = '';
    const put = (rows) => { reads = rows.map((r) => ({ ...r, who: r.profiles && r.profiles.full_name })); };
    // Only the lines open now, in the words the AI read
    function view(id) {
      const all = tasks(), lines = T.gearLines(all).filter((t) => !id || t.project_id === id);
      const found = lines.map((t) => [t, (reads || []).find((r) => r.task_id === t.id && r.words === t.description)]);
      const rows = found.filter(([, r]) => r && r.things.length).map(([t, r]) => Object.assign(r, { task: t, parent: all.find((p) => p.id === t.parent_task_id) }));
      const missing = found.some(([, r]) => !r);
      return { rows, unread: missing && !busy, busy: missing && busy };
    }
    async function look() {
      const mine = ++newest;
      busy = true;
      try {
        const [{ data, error }, { data: my }] = await Promise.all([
          supabaseClient.from('job_pack_reads').select('task_id, project_id, words, things, whole, packed_by, packed_at, profiles(full_name)').in('project_id', ids),
          me ? { data: null } : supabaseClient.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
        ]);
        if (my) me = my.full_name;
        if (mine !== newest) return;
        if (error) throw error;
        put(data);
        if (view().busy) {
          changed();
          const { data: { session } } = await supabaseClient.auth.getSession();
          const res = await fetch('/.netlify/functions/job-pack', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ projectIds: ids }),
          });
          const got = await res.json();
          if (mine !== newest) return;
          if (!got.ok) throw new Error(got.error);
          const ticked = reads.filter((r) => r.saving); // a tick made meanwhile is newer than what was read
          put(got.rows);
          ticked.forEach((t) => { const r = reads.find((x) => x.task_id === t.task_id); if (r) Object.assign(r, { packed_at: t.packed_at, packed_by: t.packed_by, who: t.who }); });
        }
      } catch (err) { console.error('job-pack:', err.message); } // the page says the list could not be checked
      if (mine !== newest) return;
      busy = false;
      changed();
    }
    async function tick(id, on) {
      const now = () => reads.find((r) => r.task_id === id);
      const r = now(), was = { packed_at: r.packed_at, packed_by: r.packed_by, who: r.who };
      Object.assign(r, on ? { packed_at: new Date().toISOString(), packed_by: userId, who: me } : { packed_at: null, packed_by: null, who: null }, { saving: true });
      changed();
      let bad = null;
      try { bad = (await supabaseClient.rpc('job_pack_tick', { p_task: id, p_packed: on })).error; } catch (err) { bad = err; }
      r.saving = false;
      if (!bad) return;
      Object.assign(now() || r, was);
      changed();
      showToast(`Could not save that: ${friendlyError(bad)}`, { error: true });
    }
    return { look, view, tick };
  }

  window.jobPack = { watch, rowHtml, packedHtml, tag, pill };
})();
