// The amber line on My Day (item 223, spec A57): what this person gave a reason for at a sign-off that can still be
// added. One closed line, "1 job needs photos", that opens to each job with their own words and the button for it.
// Nothing outstanding: nothing on the page. The database says what is on it (my_signoff_gaps): it goes when the thing
// is added, the office is happy with the reason, or 2 working days are up. An Ask keeps it until they reply.
//   signoffGaps(el, rows, redraw)
// Photos still on the phone count as added: js/photo-outbox.js sends them by itself, and one that was refused brings
// the line back. Who calls it: signoffGapsLine (js/supabase-client.js), which reads the rows and fetches this.
// Uses js/job-wrapup.js (the CCEW upload), js/photo-outbox.js and js/site-report.js.
(function () {
  if (window.signoffGaps) return;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .gap { margin: 0 0 10px; padding: 0 14px; border: 1px solid var(--amber); border-left-width: 4px; }
    .gap-top { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 44px; margin: 0; padding: 0; background: none; border: 0; color: var(--amber); font-size: 15px; font-weight: 700; text-align: left; cursor: pointer; }
    .gap-top i { color: var(--muted); font-style: normal; font-size: 12px; transition: transform .2s; } .gap.open .gap-top i { transform: rotate(180deg); }
    .gap-list { display: none; padding-bottom: 2px; } .gap.open .gap-list { display: block; }
    .gap-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0 10px; border-top: 1px solid var(--border); font-size: 14px; }
    .gap-row > div:first-child { min-width: 0; overflow-wrap: anywhere; } .gap-row small { display: block; color: var(--muted); font-size: 13px; }
    .gap-btns { display: flex; flex-direction: column; gap: 6px; flex: none; } .gap-btns > * { width: auto; min-height: 44px; margin: 0; justify-content: center; white-space: nowrap; cursor: pointer; }
    @media (min-width: 901px) { .gap-btns { flex-direction: row; } .gap-btns > * { min-height: 34px; padding: 6px 12px; } .gap-row { padding: 6px 0; } }
    @media (prefers-reduced-motion: reduce) { .gap-top i { transition: none; } }
  </style>`);
  const NEEDS = { photos: 'photos', report: 'a site report', ccew: 'the CCEW', disconnect: 'the Disconnect sheet', reconnect: 'the Reconnect sheet' };
  let open = false; // stays open while one after the other is added
  let listening = null;

  function headline(rows) {
    const jobs = new Set(rows.map((r) => r.project_id)).size, kinds = [...new Set(rows.map((r) => r.kind))];
    return `${jobs} job${jobs === 1 ? ' needs' : 's need'} ${kinds.length === 1 ? NEEDS[kinds[0]].replace(/^a site report$/, rows.length > 1 ? 'site reports' : 'a site report') : jobs === 1 ? `${rows.length} things` : 'something'}`;
  }

  async function signoffGaps(el, all, redraw) {
    if (all.some((r) => r.kind === 'photos')) await loadPhotoOutbox().then(() => photoOutbox.ready).catch(() => {}); // still uploads from the job page without it
    const onPhone = (r) => r.kind === 'photos' && window.photoOutbox && photoOutbox.waiting(r.project_id).some((p) => !p.failed);
    const rows = all.filter((r) => !onPhone(r));
    // one that was refused brings the line back, one that landed is read again
    if (listening) window.removeEventListener('te-photo-outbox', listening);
    let was = rows.length;
    listening = (e) => { const now = all.filter((r) => !onPhone(r)).length; if (!el.isConnected) return; if (e.detail && e.detail.sent) redraw(); else if (now !== was) signoffGaps(el, all, redraw); was = now; };
    window.addEventListener('te-photo-outbox', listening);
    if (!rows.length) { el.innerHTML = ''; open = false; return; }

    const buttons = (r) => ({
      photos: `<label class="btn">Add photos<input type="file" data-gap-photos accept="image/*" multiple hidden></label>`,
      report: '<button type="button" data-gap-report>Write it now</button>',
      ccew: '<button type="button" data-gap-ccew>Completed</button><label class="btn secondary">Upload<input type="file" data-gap-ccew-file accept="image/*,.pdf,application/pdf" hidden></label>',
    }[r.kind] || `<a class="btn" href="/job-sheet.html?project=${escapeHtml(r.project_id)}&kind=${escapeHtml(r.kind)}">Open sheet</a>`);
    const said = headline(rows), one = new Set(rows.map((r) => r.kind)).size === 1;
    el.innerHTML = `<div class="card gap${open ? ' open' : ''}"><button type="button" class="gap-top" aria-expanded="${open}"><span>${said}</span><i>&#9662;</i></button>
      <div class="gap-list">${rows.map((r, i) => `<div class="gap-row" data-i="${i}"><div><a class="link-quiet" href="/project.html?id=${escapeHtml(r.project_id)}"><b>J${escapeHtml(r.job_number)}</b></a> ${escapeHtml(dayKeyLabel(r.day))}${one ? '' : `, ${NEEDS[r.kind].replace(/^(the|a) /, '')}`}
        <small>"${escapeHtml(r.reason)}"</small>${r.asked ? '<small><a href="/home.html#tags">The office asked about this. Reply</a></small>' : ''}</div><div class="gap-btns">${buttons(r)}</div></div>`).join('')}<div class="gap-msg"></div></div></div>`;
    const card = el.firstElementChild, msg = el.querySelector('.gap-msg');
    card.querySelector('.gap-top').addEventListener('click', (e) => { open = card.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', String(open)); });
    const bad = (err) => { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; };
    const on = (sel, event, fn) => el.querySelectorAll(sel).forEach((x) => x.addEventListener(event, async () => {
      const row = x.closest('.gap-row');
      if (row.classList.contains('busy')) return;
      row.classList.add('busy');
      try { await fn(rows[Number(row.dataset.i)], x); } catch (err) { bad(err); }
      row.classList.remove('busy');
    }));
    on('[data-gap-photos]', 'change', async (r, input) => {
      const files = [...input.files];
      if (!files.length) return;
      let lost = 0;
      await loadPhotoOutbox();
      await photoOutbox.add(r.project_id, files, (how) => { if (how === 'unreadable') lost++; });
      const kept = files.length - lost;
      if (kept) showToast(`${kept} photo${kept === 1 ? '' : 's'} added to J${r.job_number}`);
      if (lost) showToast(`${lost} photo${lost === 1 ? '' : 's'} could not be read. Try again.`, { error: true });
      await signoffGaps(el, all, redraw); // from what is on the phone: there may be no signal
    });
    on('[data-gap-report]', 'click', async (r) => {
      await loadSiteReport();
      await openSiteReportPanel({ projectId: r.project_id, jobLabel: `J${r.job_number} ${r.name || ''}`.trim(), reportDate: r.day, onDone: redraw });
    });
    const ccew = (r, words) => { showToast(`J${r.job_number} CCEW ${words}`); redraw(); };
    on('[data-gap-ccew]', 'click', async (r) => {
      const { error } = await supabaseClient.rpc('job_ccew_done', { p_project_id: r.project_id });
      if (error) throw error;
      ccew(r, 'done');
    });
    on('[data-gap-ccew-file]', 'change', async (r, input) => {
      if (!input.files[0]) return;
      msg.innerHTML = '<p class="subtitle">Uploading...</p>';
      await loadJobWrapup();
      await jobSignOff.uploadCcew(r.project_id, input.files[0]);
      ccew(r, 'uploaded');
    });
  }
  window.signoffGaps = signoffGaps;
})();
