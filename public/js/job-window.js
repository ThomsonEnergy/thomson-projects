// The "When" card on a quote (backlog item 92), in step 3 of the quote steps on project.html.
// Works out the on-site days from the quote's labour hours, finds the first gap in the plan the
// job would fit, and shows the wait to tell the client. It saves by itself (no button): the
// quote's row in job_windows carries the days, crew, gear lead time and the wait text, which
// the Plan view (js/plan-chart.js), the proposal (quote.html, get_quote_wait) and the job made on
// approval (_shared/job-plan.js) all read. The maths is js/plan-calc.js.
// Item 122: "Likely to go ahead" holds a place on the plan for the quote (a dashed bar the job takes
// over on approval); the crew it is measured against comes from the Overheads calculator (plan_capacity).
// Pricing roles only (the card sits in the quote steps, which only they see).
// Reads company_settings, public_holidays, plan_capacity(), job_windows,
// cost_centres(cost_centre_line_items). Writes the quote's own job_windows row.

async function initJobWindow(project) {
  const host = document.getElementById('job-window-card');
  if (!host || project.job_number || ['approved', 'declined'].includes(project.status)) return;
  const esc = (s) => escapeHtml(s);
  try {
    await loadJsOnce('/js/plan-calc.js?v=2', () => typeof PlanCalc !== 'undefined');
    const P = PlanCalc;
    const today = sydneyDateKey(new Date());
    const q = (p) => p.then(({ data, error }) => { if (error) throw error; return data || []; });
    const [settingsRows, holidays, cap, windows, centres, { data: { user } }] = await Promise.all([
      q(supabaseClient.from('company_settings').select('plan_day_hours, plan_crew_size, plan_lead_weeks').eq('id', 1)),
      q(supabaseClient.from('public_holidays').select('holiday_date').gte('holiday_date', today)),
      q(supabaseClient.rpc('plan_capacity', { p_from: today, p_to: P.addDays(today, 420) })),
      // only jobs with site work ahead (what the load counts); this quote's own row is read below
      q(supabaseClient.from('job_windows').select('*, projects!inner(job_number, pipeline_stage)').not('projects.job_number', 'is', null).in('projects.pipeline_stage', PlanCalc.ACTIVE_STAGES)),
      q(supabaseClient.from('cost_centres').select('id, variation_entry_id, cost_centre_line_items(item_type, quantity)').eq('project_id', project.id)),
      supabaseClient.auth.getUser(),
    ]);
    const s = settingsRows[0] || {};
    const dayHours = Number(s.plan_day_hours) || 8;
    const ctx = P.crewContext(Array.isArray(cap) ? null : cap, new Set(holidays.map((h) => h.holiday_date)), dayHours);
    const load = P.buildLoad(windows.filter((w) => w.projects.job_number && P.ACTIVE_STAGES.includes(w.projects.pipeline_stage) && w.start_date), ctx.holidays);
    const hours = centres.filter((c) => !c.variation_entry_id).reduce((sum, c) => sum + (c.cost_centre_line_items || []).filter((li) => li.item_type === 'labour').reduce((h, li) => h + (Number(li.quantity) || 0), 0), 0);
    const { data: own } = await supabaseClient.from('job_windows').select('*').eq('project_id', project.id).is('cost_centre_id', null).maybeSingle();
    let row = own || null;
    const state = {
      typed: !!(row && row.onsite_days_typed),
      crew: row ? Number(row.crew_size) : Number(s.plan_crew_size) || 2,
      lead: row ? Number(row.lead_weeks) : (s.plan_lead_weeks == null ? 2 : Number(s.plan_lead_weeks)),
      days: row ? Number(row.onsite_days) : 1,
    };

    // the place a likely quote is holding on the plan
    const held = () => (row && row.likely && row.start_date ? { start: row.start_date, end: row.end_date } : null);
    // where the job would run: the place it is holding while that is still ahead (approval puts the job
    // there), otherwise the first gap. The wait the client is told follows the same dates.
    const work = () => {
      if (!state.typed) state.days = P.daysFromHours(hours, state.crew, dayHours);
      const first = P.firstGap({ days: state.days, crew: state.crew, earliest: P.addDays(today, state.lead * 7), load, ctx });
      const spot = held();
      const gap = spot && spot.start > today ? spot : first;
      return { gap, first, wait: P.waitRange(today, gap.start) };
    };
    const setLikely = async (patch) => {
      await saving;
      if (!row) throw new Error('The card has not saved yet. Try again in a moment.');
      const res = await supabaseClient.from('job_windows').update({ ...patch, updated_by: user && user.id, updated_at: new Date().toISOString() }).eq('id', row.id).select('*').single();
      if (res.error) throw res.error;
      row = res.data;
    };

    // saved by itself whenever what the card shows differs from what is stored
    let saving = Promise.resolve();
    const save = (wait) => {
      const want = { onsite_days: state.days, onsite_days_typed: state.typed, crew_size: state.crew, lead_weeks: state.lead, wait_text: wait.text };
      if (row && Object.keys(want).every((k) => String(row[k]) === String(want[k]))) return;
      saving = saving.then(async () => {
        const stamp = { ...want, updated_by: user && user.id, updated_at: new Date().toISOString() };
        // the days changed here: a place held on the plan grows or shrinks with them, from where the
        // bar is now (it may have been moved on the Plan since this page opened)
        if (row && row.likely && Number(row.onsite_days) !== Number(want.onsite_days)) {
          const { data: now } = await supabaseClient.from('job_windows').select('likely, start_date').eq('id', row.id).maybeSingle();
          if (now && now.likely && now.start_date) { stamp.start_date = now.start_date; stamp.end_date = P.endAfterWorkDays(now.start_date, state.days, ctx.holidays); }
        }
        const res = row
          ? await supabaseClient.from('job_windows').update(stamp).eq('id', row.id).select('*').single()
          : await supabaseClient.from('job_windows').insert({ ...stamp, project_id: project.id, quoter_id: project.created_by || (user && user.id) }).select('*').single();
        if (res.error) throw res.error;
        row = res.data;
      }).catch((err) => { const m = host.querySelector('#jw-msg'); if (m) m.innerHTML = `<div class="error-box">${esc(err.message)}</div>`; });
    };

    const draw = () => {
      const { gap, first, wait } = work();
      const load1 = ctx.crew.length ? '' : ' Nobody is ticked Billable on the Overheads page yet, so this is the gear lead time only.';
      const spot = held();
      host.innerHTML = `
        <div style="margin-top:16px; padding:12px; background:var(--surface-2); border-radius:8px;">
          <label style="margin-top:0; font-weight:600;">When</label>
          <p class="subtitle" style="margin:2px 0 8px;">Days on site come from the labour hours on this quote (${esc(Math.round(hours * 10) / 10)} hours, ${esc(dayHours)} hour days). Type over them if you know better.</p>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:10px; align-items:end;">
            <div><label style="margin-top:0;">Days on site</label><input type="number" id="jw-days" min="0.5" step="0.5" value="${state.days}" /></div>
            <div><label style="margin-top:0;">Crew</label><input type="number" id="jw-crew" min="1" max="20" step="1" value="${state.crew}" /></div>
            <div><label style="margin-top:0;">Gear lead (weeks)</label><input type="number" id="jw-lead" min="0" max="52" step="1" value="${state.lead}" /></div>
          </div>
          ${state.typed ? '<p class="subtitle" style="margin:6px 0 0;">Days typed by hand. <a href="#" id="jw-reset">Go back to the labour hours</a></p>' : ''}
          <p style="margin:10px 0 2px; font-size:15px;">Tell the client: <strong>${esc(wait.text)}</strong></p>
          <p class="subtitle" style="margin:0;">${spot && spot.start > today ? 'Approved, it takes the place it is holding:' : 'If approved today it would run'} ${esc(P.fmtRange(gap.start, gap.end))}.${gap.full ? ' The plan is full for the next year: check it.' : ''}${load1} The proposal says "Estimated start: ${esc(wait.text)} from acceptance". <a href="/schedule.html?view=plan&quote=${esc(project.id)}">See it on the Plan</a></p>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-top:10px;">
            ${spot
              ? `<span style="font-size:14px;">Likely to go ahead: holding <strong>${esc(P.fmtRange(spot.start, spot.end))}</strong> on the Plan.</span><button type="button" class="secondary btn-sm" id="jw-unlikely">Not likely any more</button>`
              : '<button type="button" class="secondary btn-sm" id="jw-likely">Likely to go ahead: hold a place on the Plan</button><span class="subtitle" style="margin:0;">Holds the first gap for this job, so the work ahead can be planned around it.</span>'}
          </div>
          <div id="jw-msg"></div>
        </div>`;
      const num = (id, lo, hi, fallback) => { const n = Number(host.querySelector(id).value); return Number.isFinite(n) && n > 0 ? Math.max(lo, Math.min(hi, n)) : fallback; };
      host.querySelector('#jw-days').addEventListener('change', () => { state.days = num('#jw-days', 0.5, 400, state.days); state.typed = true; draw(); });
      host.querySelector('#jw-crew').addEventListener('change', () => { state.crew = Math.round(num('#jw-crew', 1, 20, state.crew)); draw(); });
      host.querySelector('#jw-lead').addEventListener('change', () => { const n = Number(host.querySelector('#jw-lead').value); state.lead = Number.isFinite(n) ? Math.max(0, Math.min(52, Math.round(n))) : state.lead; draw(); });
      const reset = host.querySelector('#jw-reset');
      if (reset) reset.addEventListener('click', (e) => { e.preventDefault(); state.typed = false; draw(); });
      save(wait);
      const likelyBtn = host.querySelector('#jw-likely') || host.querySelector('#jw-unlikely');
      likelyBtn.addEventListener('click', async () => {
        likelyBtn.disabled = true;
        try {
          await setLikely(spot ? { likely: false, start_date: null, end_date: null } : { likely: true, start_date: first.start, end_date: first.end });
          showToast(spot ? 'Taken off the Plan.' : `Holding ${P.fmtRange(first.start, first.end)} on the Plan. Drag the bar there to change it.`);
          draw();
        } catch (err) { host.querySelector('#jw-msg').innerHTML = `<div class="error-box">${esc(friendlyError(err))}</div>`; likelyBtn.disabled = false; }
      });
    };
    draw();
  } catch (err) {
    host.innerHTML = `<div class="error-box" style="margin-top:12px;">The When card could not load: ${esc(err.message)}</div>`;
  }
}
