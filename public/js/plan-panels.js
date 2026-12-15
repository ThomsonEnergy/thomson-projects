// The job plan's popups (backlog items 92 and 122), opened from the chart in js/plan-chart.js, which
// loads this file: one job or quote (dates, on hold, likely to go ahead, the move history), the email
// that tells the client the dates, how a week's crew load is worked out, and the plan's settings.
// Every change goes through PlanChart.core.act, so it can be undone.
// Reads job_window_moves. Writes job_windows, projects.pipeline_stage and company_settings; the
// client email and "told by phone" go through the plan-email function.

const PlanPanels = (() => {
  const P = PlanCalc;
  const C = PlanChart.core;
  const S = C.S;
  const esc = (s) => escapeHtml(s);
  const errBox = (err) => `<div class="error-box">${esc(friendlyError(err))}</div>`;
  const stampDay = (iso) => P.fmtDay(sydneyDateKey(new Date(iso)));
  const varName = (v) => (v.cost_centres && v.cost_centres.name) || 'Variation';

  async function call(body) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch('/.netlify/functions/plan-email', {
      method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `Failed (${res.status})`);
    return data;
  }

  // After a change: a job that slipped past what the client was told opens again so they can be told.
  const reopenIfSlipped = (ok, projectId) => { const now = ok && C.find(projectId); if (now && now.slip) openDetail(projectId); };

  // ---------- one job or quote ----------
  async function openDetail(projectId) {
    const g = C.find(projectId);
    if (!g) return;
    // a job with no plan row yet gets one before it can be edited
    if (g.main.virtual && S.canEdit) {
      try { await C.ensureWindow(g); } catch (err) { showToast(friendlyError(err), { error: true }); return; }
    }
    const p = g.project;
    const d = S.data;
    const ref = C.ref(p);
    const edit = S.canEdit && g.isJob && !g.held;
    const editQuote = S.canEdit && !g.isJob;
    const told = g.main.promised_start ? `${g.main.client_confirmed_how === 'phone' ? 'Told by phone' : 'Emailed'} ${esc(stampDay(g.main.client_confirmed_at))}: ${esc(P.fmtRange(g.main.promised_start, g.main.promised_end))}` : '';
    let statusHtml;
    if (g.held) statusHtml = `<div class="plan-note warn">On hold since ${esc(stampDay(g.main.held_at || g.main.updated_at))}${g.main.held_by && d.names.get(g.main.held_by) ? ` (${esc(d.names.get(g.main.held_by))})` : ''}: <strong>${esc(P.HOLD_REASONS[g.main.hold_reason] || 'On hold')}</strong>${g.main.hold_note ? `. ${esc(g.main.hold_note)}` : ''}. ${g.main.hold_check_on ? `Check back on ${esc(P.fmtDay(g.main.hold_check_on))}.` : 'A reminder goes to the quoter every 2 weeks.'} It is off the chart and out of the crew load.</div>`;
    else if (g.likely) statusHtml = `<div class="plan-note likely">Likely to go ahead. Holding <strong>${esc(P.fmtRange(g.span.start, g.span.end))}</strong> on the plan: when the quote is approved the job takes this place. It shows as a striped extra on the crew load, never as booked work.</div>`;
    else if (!g.isJob) statusHtml = `<div class="plan-note">If the client approved today this would run <strong>${esc(P.fmtRange(g.span.start, g.span.end))}</strong>. Tell the client: <strong>${esc(g.wait.text)}</strong>.</div>`;
    else if (!g.span) statusHtml = '<div class="plan-note">No dates yet. Pick a start below, or use First gap.</div>';
    else if (g.slip) statusHtml = `<div class="error-box">The job has moved since the client was told. ${told}. Now ${esc(P.fmtRange(g.span.start, g.span.end))}.</div>`;
    else if (g.main.promised_start) statusHtml = `<div class="plan-note ok">Client confirmed. ${told}.</div>`;
    else statusHtml = `<div class="plan-note">Planned for ${esc(P.fmtRange(g.span.start, g.span.end))}. The client has not been told these dates yet.</div>`;

    // datesOnly: a likely quote, whose days, crew and lead time are set on the quote itself
    const rowInputs = (w, label, datesOnly) => `
      <div class="plan-form" data-win="${esc(w.id)}">
        <div class="plan-form-title ${w.cost_centre_id ? 'var' : ''}">${esc(label)}</div>
        <label>Start<input type="date" data-f="start_date" value="${esc(w.start_date || '')}" /></label>
        <label>Finish<input type="date" data-f="end_date" value="${esc(w.end_date || '')}" /></label>
        ${datesOnly ? '' : `<label>Days on site<input type="number" min="0.5" step="0.5" data-f="onsite_days" value="${Number(w.onsite_days)}" /></label>
        <label>Crew<input type="number" min="1" max="20" step="1" data-f="crew_size" value="${Number(w.crew_size)}" /></label>
        ${w.cost_centre_id ? '' : `<label>Gear lead (weeks)<input type="number" min="0" max="52" step="1" data-f="lead_weeks" value="${Number(w.lead_weeks)}" /></label>`}`}
      </div>`;
    const readOnly = (w, label) => `<p class="subtitle" style="margin:6px 0 0;"><strong>${esc(label)}:</strong> ${w.start_date ? esc(P.fmtRange(w.start_date, w.end_date)) : 'no dates'}, ${esc(C.daysText(w.onsite_days))} on site, crew of ${Number(w.crew_size)}</p>`;
    let datesHtml;
    if (g.isJob && edit) datesHtml = rowInputs(g.main, 'The job') + g.variations.map((v) => rowInputs(v, varName(v))).join('');
    else if (g.isJob) datesHtml = readOnly(g.main, 'The job') + g.variations.map((v) => readOnly(v, varName(v))).join('');
    else datesHtml = `${editQuote && g.likely ? rowInputs(g.main, 'The place it is holding', true) : ''}<p class="subtitle">${esc(C.daysText(g.main.onsite_days))} on site, crew of ${Number(g.main.crew_size)}, ${Number(g.main.lead_weeks)} week gear lead. Change these on the quote, step 3.</p>`;

    const holdForm = S.canEdit && g.isJob ? `
      <div class="plan-hold" id="plan-hold" ${g.held ? '' : 'style="display:none;"'}>
        <div class="plan-form-title">${g.held ? 'Change the hold' : 'Put on hold: why?'}</div>
        <div class="plan-reasons">${Object.entries(P.HOLD_REASONS).map(([key, label]) => `<label><input type="radio" name="plan-hold-reason" value="${esc(key)}" ${g.main.hold_reason === key ? 'checked' : ''} /> ${esc(label)}</label>`).join('')}</div>
        <div class="plan-form" style="margin-top:6px;">
          <label style="grid-column:span 2;">Note<input id="plan-hold-note" maxlength="200" value="${esc(g.main.hold_note || '')}" placeholder="Needed for Other" /></label>
          <label>Check back on<input type="date" id="plan-hold-check" min="${esc(d.today)}" value="${esc(g.main.hold_check_on || '')}" /></label>
        </div>
        <p class="plan-muted" style="margin:4px 0 0;">With no date, the quoter is reminded every 2 weeks. The job leaves the chart and the crew load until it is put back.</p>
        <div style="display:flex; gap:8px; margin-top:8px;"><button type="button" id="plan-hold-save">${g.held ? 'Save the hold' : 'Put on hold'}</button>${g.held ? '' : '<button type="button" class="secondary" id="plan-hold-cancel">Cancel</button>'}</div>
      </div>` : '';

    const buttons = [];
    if (edit) buttons.push('<button type="button" id="plan-save">Save dates</button>', '<button type="button" class="secondary" id="plan-gap">First gap</button>');
    if (edit && g.span) buttons.push(`<button type="button" class="${g.slip || !g.main.promised_start ? '' : 'secondary'}" id="plan-email">${g.main.promised_start ? 'Email client the new dates' : 'Email client the dates'}</button>`, '<button type="button" class="secondary" id="plan-told">Told by phone</button>');
    if (edit) buttons.push('<button type="button" class="secondary" id="plan-hold-open">Put on hold</button>');
    if (S.canEdit && g.held) buttons.push('<button type="button" id="plan-unhold">Back on the plan (first gap)</button>');
    if (editQuote && g.likely) buttons.push('<button type="button" id="plan-save">Save dates</button>', '<button type="button" class="secondary" id="plan-unlikely">Not likely any more</button>');
    if (editQuote && !g.likely) buttons.push('<button type="button" id="plan-likely">Likely to go ahead: hold a place</button>');
    buttons.push(`<a class="btn secondary" href="/project.html?id=${esc(p.id)}${g.isJob ? '&tab=schedule' : '&tab=quote'}">${g.isJob ? 'Book people' : 'Open quote'}</a>`);
    if (g.isJob) buttons.push(`<a class="btn secondary" href="/project.html?id=${esc(p.id)}&tab=pos">Purchase orders</a>`);

    const overlay = openModal(`
      <div style="display:flex; justify-content:space-between; gap:10px; align-items:flex-start;">
        <div><h2 style="margin:0;">${esc(ref)} ${esc(p.name)}</h2><p class="subtitle" style="margin:2px 0 8px;">${esc(p.client_name || '')}</p></div>
        <button type="button" class="secondary btn-sm" data-close>Close</button>
      </div>
      ${g.isJob ? `<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <label style="margin:0; font-size:13px;">Pipeline stage</label>
        <select id="plan-stage" style="width:auto;" ${S.canEdit ? '' : 'disabled'}>${PIPELINE_STAGES.filter((st) => !P.QUOTE_STAGES.includes(st.key)).map((st) => `<option value="${esc(st.key)}" ${st.key === p.pipeline_stage ? 'selected' : ''}>${esc(st.label)}</option>`).join('')}</select>
        <span class="plan-muted">From Client handover on, the job leaves the plan.</span>
      </div>` : ''}
      ${statusHtml}
      ${g.isJob && !g.held ? `<div class="plan-flags" style="margin:8px 0;">${g.span ? C.poChip(g) : ''}${g.notBooked ? '<span class="plan-chip bad">Nobody booked</span>' : ''}${g.bookedDays.length ? `<span class="plan-chip">${g.bookedDays.length} day${g.bookedDays.length === 1 ? '' : 's'} booked</span>` : ''}</div>` : ''}
      ${g.held ? '' : datesHtml}
      ${holdForm}
      <div id="plan-detail-msg"></div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">${buttons.join('')}</div>
      <div id="plan-history" class="plan-history"></div>`, { maxWidth: 640, closeOnBackdrop: true });
    const $ = (sel) => overlay.querySelector(sel);
    const msg = $('#plan-detail-msg');
    const fail = (err) => { msg.innerHTML = errBox(err); };
    const on = (sel, fn) => { const n = $(sel); if (n) n.addEventListener('click', (e) => fn(e.currentTarget)); };
    // one change: the popup closes, the chart redraws with Undo, and a job that slipped opens again
    // so the client can be told
    const change = async (btn, fn, opts) => {
      btn.disabled = true;
      overlay.remove();
      reopenIfSlipped(await C.act(g, fn, opts), projectId);
    };
    on('[data-close]', () => overlay.remove());
    history(overlay, g);

    // the same move as the Job Pipeline board: a plain stage change, the database rules still refuse
    // one that is not allowed (the booked-job gate and the rest) and the reason shows here
    const stageSel = $('#plan-stage');
    if (stageSel && S.canEdit) stageSel.addEventListener('change', async () => {
      const was = p.pipeline_stage;
      stageSel.disabled = true;
      const { data: row, error } = await supabaseClient.from('projects').update({ pipeline_stage: stageSel.value }).eq('id', p.id).select('pipeline_stage').single();
      stageSel.disabled = false;
      if (error || !row) {
        stageSel.value = was;
        msg.innerHTML = `<div class="error-box">Could not move: ${esc(friendlyError(error || new Error('no row returned')))}</div>`;
        return;
      }
      showToast(`${ref} moved to ${pipelineStageLabel(row.pipeline_stage)}.`);
      p.pipeline_stage = row.pipeline_stage;
      if (!P.ACTIVE_STAGES.includes(row.pipeline_stage)) overlay.remove();
      C.refresh();
    });
    if (!S.canEdit) return;

    // a new start keeps the length; days on site typed with no finish work the finish out
    overlay.querySelectorAll('.plan-form[data-win]').forEach((form) => {
      const w = g.rows.find((r) => r.id === form.dataset.win);
      const f = (name) => form.querySelector(`[data-f="${name}"]`);
      const days = () => (f('onsite_days') ? Number(f('onsite_days').value) : Number(w.onsite_days)) || 1;
      f('start_date').addEventListener('change', () => {
        if (!f('start_date').value) return;
        const start = P.nextWorkDay(f('start_date').value, d.ctx.holidays);
        f('start_date').value = start;
        f('end_date').value = w.start_date && w.end_date ? P.keepLength(w, start, d.ctx.holidays) : P.endAfterWorkDays(start, days(), d.ctx.holidays);
      });
      if (f('onsite_days')) f('onsite_days').addEventListener('change', () => {
        if (f('start_date').value) f('end_date').value = P.endAfterWorkDays(f('start_date').value, days(), d.ctx.holidays);
      });
    });
    on('#plan-save', (btn) => {
      // read and check every row before anything is saved
      const patches = [];
      try {
        for (const form of overlay.querySelectorAll('.plan-form[data-win]')) {
          const w = g.rows.find((r) => r.id === form.dataset.win);
          const v = (name) => { const n = form.querySelector(`[data-f="${name}"]`); return n ? n.value : null; };
          const start = v('start_date') || null, end = v('end_date') || null;
          if (!!start !== !!end) throw new Error('Give both a start and a finish, or neither.');
          if (start && end < start) throw new Error('The finish is before the start.');
          if (!g.isJob && !start) throw new Error('A likely quote holds a place, so it needs dates. Use Not likely any more to take it off.');
          const patch = { start_date: start, end_date: end };
          if (!g.isJob) patch.wait_text = C.waitFor(start); // the proposal's Estimated start follows the place held
          if (v('onsite_days') != null) {
            patch.onsite_days = Math.max(0.5, Number(v('onsite_days')) || 1);
            patch.crew_size = Math.max(1, Math.min(20, parseInt(v('crew_size'), 10) || 1));
            if (Number(patch.onsite_days) !== Number(w.onsite_days)) patch.onsite_days_typed = true;
          }
          if (v('lead_weeks') != null) patch.lead_weeks = Math.max(0, Math.min(52, parseInt(v('lead_weeks'), 10) || 0));
          patches.push({ id: w.id, patch });
        }
      } catch (err) { fail(err); return; }
      change(btn, async () => {
        await Promise.all(patches.map(({ id, patch }) => C.saveWindow(id, patch)));
        const main = patches[0].patch;
        return main.start_date ? C.moveLabel(g, g.main.start_date === main.start_date ? null : g.main.start_date, main.start_date, main.end_date) : `${ref} dates taken off`;
      }, { show: true });
    });
    const firstGap = async () => {
      overlay.remove();
      reopenIfSlipped(await C.placeInFirstGap(g), projectId);
    };
    on('#plan-gap', firstGap);
    on('#plan-unhold', firstGap);
    on('#plan-likely', firstGap);
    on('#plan-unlikely', (btn) => change(btn, async () => {
      // back to the first gap for the wait the proposal shows
      await C.saveWindow(g.main.id, { likely: false, start_date: null, end_date: null, wait_text: C.waitFor(C.firstGapFor(g).start) });
      return `${ref} is no longer holding a place`;
    }));
    on('#plan-email', () => { overlay.remove(); openEmail(projectId); });
    on('#plan-told', async (btn) => {
      btn.disabled = true;
      try { await call({ action: 'told', projectId }); showToast('Saved: the client knows these dates.'); overlay.remove(); await C.refresh(); } catch (err) { fail(err); btn.disabled = false; }
    });
    on('#plan-hold-open', (btn) => { $('#plan-hold').style.display = ''; btn.style.display = 'none'; $('#plan-hold').scrollIntoView({ block: 'nearest' }); });
    on('#plan-hold-cancel', () => { $('#plan-hold').style.display = 'none'; $('#plan-hold-open').style.display = ''; });
    on('#plan-hold-save', (btn) => {
      const picked = overlay.querySelector('[name="plan-hold-reason"]:checked');
      const note = $('#plan-hold-note').value.trim();
      const check = $('#plan-hold-check').value || null;
      if (!picked) { fail(new Error('Tick why the job is on hold.')); return; }
      if (picked.value === 'other' && !note) { fail(new Error('Say why in the note.')); return; }
      if (check && check < d.today) { fail(new Error('The check back date is in the past.')); return; }
      change(btn, async () => {
        // the variations come off the chart with the job; Undo puts every date back
        await Promise.all([
          ...g.variations.filter((v) => v.start_date).map((v) => C.saveWindow(v.id, { start_date: null, end_date: null })),
          C.saveWindow(g.main.id, {
            start_date: null, end_date: null, hold_reason: picked.value, hold_note: note || null, hold_check_on: check,
            held_at: g.held ? g.main.held_at : new Date().toISOString(), held_by: g.held ? g.main.held_by : S.myId,
          }),
        ]);
        return `${ref} on hold: ${picked.value === 'other' ? note : P.HOLD_REASONS[picked.value]}`;
      });
    });
  }

  // Who moved this job, from when to when: the last few, newest first.
  async function history(overlay, g) {
    const host = overlay.querySelector('#plan-history');
    const ids = g.rows.filter((w) => w.id).map((w) => w.id);
    if (!host || !ids.length) return;
    const { data, error } = await supabaseClient.from('job_window_moves').select('window_id, from_start, from_end, to_start, to_end, note, moved_by, moved_at').in('window_id', ids).order('moved_at', { ascending: false }).limit(8);
    if (error || !data || !data.length || !host.isConnected) return;
    const line = (m) => {
      const variation = g.variations.find((v) => v.id === m.window_id);
      const what = m.to_start
        ? (m.from_start ? `moved from ${P.fmtRange(m.from_start, m.from_end)} to ${P.fmtRange(m.to_start, m.to_end)}` : `planned for ${P.fmtRange(m.to_start, m.to_end)}`)
        : (m.from_start ? `dates taken off (was ${P.fmtRange(m.from_start, m.from_end)})` : '');
      const who = (m.moved_by && S.data.names.get(m.moved_by)) || 'TEops';
      return `<li><span class="plan-muted">${esc(stampDay(m.moved_at))}, ${esc(who)}:</span> ${variation ? `${esc(varName(variation))} ` : ''}${esc([m.note, what].filter(Boolean).join(', '))}</li>`;
    };
    host.innerHTML = `<div class="plan-form-title">Moves</div><ul>${data.map(line).join('')}</ul>`;
  }

  // ---------- the email that tells the client the dates ----------
  async function openEmail(projectId) {
    const overlay = openModal('<p class="subtitle">Writing the email...</p>', { maxWidth: 620 });
    const card = overlay.querySelector('.card');
    try {
      const { draft } = await call({ action: 'draft', projectId });
      card.innerHTML = `
        <h2 style="margin-top:0;">${draft.kind === 'change' ? 'Email the client the new dates' : 'Email the client the dates'}</h2>
        <label>To${draft.source && draft.source !== 'none' ? ` (the ${esc(draft.source)})` : ''}</label><input type="email" id="pe-to" value="${esc(draft.to)}" />
        <label>Subject</label><input id="pe-subject" value="${esc(draft.subject)}" />
        <label>Message</label><textarea id="pe-body" rows="10" spellcheck="true">${esc(draft.body)}</textarea>
        <p class="subtitle" style="margin:6px 0 0;">Sent from sales@ in your name with your signature, and kept on the job's Emails tab.</p>
        <div id="pe-msg"></div>
        <div style="display:flex; gap:8px; margin-top:12px;"><button type="button" id="pe-send">Send</button><button type="button" class="secondary" id="pe-cancel">Cancel</button></div>`;
      card.querySelector('#pe-cancel').addEventListener('click', () => overlay.remove());
      card.querySelector('#pe-send').addEventListener('click', async (e) => {
        e.target.disabled = true;
        try {
          await call({ action: 'send', projectId, to: card.querySelector('#pe-to').value, subject: card.querySelector('#pe-subject').value, body: card.querySelector('#pe-body').value });
          overlay.remove();
          showToast('Sent. The client has these dates.');
          await C.refresh();
        } catch (err) { card.querySelector('#pe-msg').innerHTML = errBox(err); e.target.disabled = false; }
      });
    } catch (err) {
      card.innerHTML = `${errBox(err)}<button type="button" class="secondary" id="pe-cancel" style="margin-top:10px;">Close</button>`;
      card.querySelector('#pe-cancel').addEventListener('click', () => overlay.remove());
    }
  }

  // ---------- how one week's crew load is worked out (read only) ----------
  function openCrew(mon) {
    const w = C.weekSum(mon);
    const seesOverheads = ['admin', 'finance'].includes(S.role);
    const n = (x) => (x ? String(x) : '');
    const rows = w.people.map((p) => `<tr><td>${esc(p.name || '')}</td><td>${p.daysPerWeek}</td><td>${n(p.leave)}</td><td>${n(p.off)}</td><td><strong>${p.days}</strong></td></tr>`).join('');
    const pct = Math.round(w.pct * 100);
    const overlay = openModal(`
      <div style="display:flex; justify-content:space-between; gap:10px; align-items:flex-start;">
        <h2 style="margin:0;">Crew load, week of ${esc(P.fmtDay(mon))}</h2>
        <button type="button" class="secondary btn-sm" data-close>Close</button>
      </div>
      <p class="subtitle" style="margin:4px 0 8px;">Who counts and their days a week come from the Overheads calculator (everyone ticked Billable). Leave, public holidays, TAFE, training and any other time booked off the tools come off by themselves.${w.workDays < 5 ? ` This week has ${w.workDays} working day${w.workDays === 1 ? '' : 's'}.` : ''}</p>
      ${w.people.length ? `<div class="plan-crew-scroll"><table class="plan-crew">
        <thead><tr><th>Person</th><th>Days a week</th><th>Days on leave</th><th>Days off the tools (TAFE, training, office)</th><th>Days for jobs</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td colspan="4">The crew has</td><td><strong>${w.free}</strong></td></tr></tfoot>
      </table></div>` : '<div class="plan-note warn">Nobody is ticked Billable on the Overheads page, so there is no crew to measure against.</div>'}
      <div class="plan-note ${w.tone}"><strong>${w.planned}</strong> person days of jobs planned against <strong>${w.free}</strong> the crew has: <strong>${w.free ? `${pct}%` : 'no crew'}</strong> (${w.tone === 'bad' ? 'over full' : w.tone === 'warn' ? 'filling' : 'room'}).${w.likely ? ` The likely quotes would add <strong>${w.likely}</strong> more (${w.free ? `${Math.round(((w.planned + w.likely) / w.free) * 100)}%` : 'no crew'}).` : ''}</div>
      <p class="plan-muted" style="margin:6px 0 0;">Green under 70%, amber from 70%, red over 100%. A person day is one person on site for one day: a 3 day job with a crew of 2 is 6.</p>
      ${seesOverheads ? '<p style="margin:10px 0 0;"><a class="btn secondary" href="/overheads.html">Change who counts on the Overheads page</a></p>' : ''}`, { maxWidth: 680, closeOnBackdrop: true });
    overlay.querySelector('[data-close]').addEventListener('click', () => overlay.remove());
  }

  // ---------- Admin: the numbers the plan runs on ----------
  function openSettings() {
    const d = S.data;
    const overlay = openModal(`
      <h2 style="margin-top:0;">Plan settings</h2>
      <div class="plan-form">
        <label>Hours in a site day<input type="number" id="ps-hours" min="1" max="24" step="0.5" value="${d.settings.dayHours}" /></label>
        <label>Usual crew<input type="number" id="ps-crew" min="1" max="20" step="1" value="${d.settings.crew}" /></label>
        <label>Usual gear lead (weeks)<input type="number" id="ps-lead" min="0" max="52" step="1" value="${d.settings.leadWeeks}" /></label>
        <label>Days late before the client is told<input type="number" id="ps-slip" min="0" max="30" step="1" value="${d.settings.slipDays}" /></label>
      </div>
      <p class="subtitle" style="margin:10px 0 0;">Who counts in the crew load, and for how many days a week, is on the <a href="/overheads.html">Overheads page</a> (the Billable tick and Days a week). Tap a week on the Crew load row to see the sum.</p>
      <div id="ps-msg"></div>
      <div style="display:flex; gap:8px; margin-top:12px;"><button type="button" id="ps-save">Save</button><button type="button" class="secondary" id="ps-cancel">Cancel</button></div>`, { maxWidth: 560 });
    overlay.querySelector('#ps-cancel').addEventListener('click', () => overlay.remove());
    overlay.querySelector('#ps-save').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try {
        const num = (id, lo, hi, fallback) => { const n = Number(overlay.querySelector(id).value); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback; };
        const { error } = await supabaseClient.from('company_settings').update({
          plan_day_hours: num('#ps-hours', 1, 24, 8), plan_crew_size: Math.round(num('#ps-crew', 1, 20, 2)),
          plan_lead_weeks: Math.round(num('#ps-lead', 0, 52, 2)), plan_slip_days: Math.round(num('#ps-slip', 0, 30, 2)),
        }).eq('id', 1);
        if (error) throw error;
        overlay.remove();
        await C.refresh(null, { full: true });
      } catch (err) { overlay.querySelector('#ps-msg').innerHTML = errBox(err); e.target.disabled = false; }
    });
  }

  return { openDetail, openCrew, openSettings };
})();
