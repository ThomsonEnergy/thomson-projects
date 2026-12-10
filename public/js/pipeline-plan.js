// The Plan under the Pipeline (backlog item 122): the same chart as the Schedule's Plan view
// (js/plan-chart.js), drawn under the board on dashboard.html, which calls init() once the board is
// up and cardMoved() when a tile changes stage. A tile dragged down onto a week puts that job or
// quote on the plan (a quote becomes "likely to go ahead"); the tile stays in its column. Every job
// with site work ahead shows where it stands on the plan as a chip on its tile, and on a phone an
// Add to plan button stands in for the drag. Admin, Finance and Sales can change the plan; staff see it.
// Writes nothing itself: every change goes through PlanChart.

const PipelinePlan = (() => {
  const KEY = 'te-pipeline-plan'; // 'open' or 'shut', as the person left it
  const QUOTE_STAGES = ['lead', 'draft_quote', 'quote_sent'];
  const rows = new Map(); // project id -> the tile's row
  let board = null, canEdit = false, ready = false;
  const $ = (id) => document.getElementById(id);
  const isOpen = () => (localStorage.getItem(KEY) || (window.innerWidth < 900 ? 'shut' : 'open')) === 'open';

  // What can go on the plan: a job with site work ahead, or a quote still open.
  const fits = (p) => !!p && (p.job_number ? PlanCalc.ACTIVE_STAGES.includes(p.pipeline_stage) : QUOTE_STAGES.includes(p.pipeline_stage) && !p.expired && !['approved', 'declined'].includes(p.status));

  // The plan line on every tile: where the job stands, and Add to plan for one not on the chart.
  function chips() {
    if (!ready) return;
    board.querySelectorAll('.pipeline-card').forEach((card) => {
      const p = rows.get(card.dataset.id);
      const old = card.querySelector('.pipeline-plan-line');
      if (old) old.remove();
      const ok = fits(p);
      card.classList.toggle('plan-can-drag', ok && canEdit);
      if (!ok) return;
      const st = PlanChart.stateOf(p.id);
      const onChart = !!st && (st.kind === 'dated' || st.kind === 'likely');
      const chip = st && st.kind !== 'quote' ? `<span class="plan-chip ${escapeHtml(st.tone)}" role="button" tabindex="0" data-plan-show title="Show on the Plan">${escapeHtml(st.text)}</span>` : '';
      const add = canEdit && !onChart ? '<button type="button" class="secondary btn-sm pipeline-plan-add" data-plan-add>Add to plan</button>' : '';
      if (chip || add) card.insertAdjacentHTML('beforeend', `<div class="pipeline-plan-line">${chip}${add}</div>`);
    });
  }

  function setOpen(open) {
    localStorage.setItem(KEY, open ? 'open' : 'shut');
    $('pipeline-plan').classList.toggle('shut', !open);
    $('pp-toggle').textContent = open ? 'Hide the Plan' : 'Show the Plan';
    $('pp-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open || !drawn) draw(); // folded, it still loads once so the tiles can show their plan chips
  }

  let drawn = false;
  async function draw() {
    if (drawn) { PlanChart.refresh(); return; }
    drawn = true;
    const profile = await getMyProfile();
    await PlanChart.show({
      el: $('pipeline-plan-body'), canEdit, isAdmin: profile && profile.role === 'admin', role: (profile && profile.role) || 'staff', myId: profile && profile.id,
      onLabel: (text) => { $('pp-label').textContent = text; },
      onChange: chips,
    });
  }

  // opts: board (the Pipeline board element), projects (the rows its tiles were drawn from)
  async function init(opts) {
    board = opts.board;
    (opts.projects || []).forEach((p) => rows.set(p.id, p));
    canEdit = isPricingRole(await getMyRole());
    await loadJsOnce('/js/plan-calc.js?v=2', () => typeof PlanCalc !== 'undefined');
    await loadJsOnce('/js/plan-chart.js?v=9', () => typeof PlanChart !== 'undefined');
    ready = true;
    $('pipeline-plan').style.display = '';
    $('pp-hint').textContent = canEdit ? 'Drag a tile down onto a week to plan it. The tile stays in its column.' : '';
    $('pp-toggle').addEventListener('click', () => setOpen($('pipeline-plan').classList.contains('shut')));
    $('pp-prev').addEventListener('click', () => PlanChart.shift(-4));
    $('pp-next').addEventListener('click', () => PlanChart.shift(4));
    $('pp-today').addEventListener('click', () => PlanChart.goTo(sydneyDateKey(new Date())));

    // a tile dragged down onto the chart (a mouse; a phone uses Add to plan)
    PlanChart.dragFrom(board, (e) => {
      const card = e.target.closest('.pipeline-card');
      const p = card && rows.get(card.dataset.id);
      if (!fits(p) || $('pipeline-plan').classList.contains('shut')) return null;
      return { projectId: p.id, label: projectRef(p), days: 1, project: p };
    });
    board.addEventListener('click', async (e) => {
      const card = e.target.closest('.pipeline-card');
      const p = card && rows.get(card.dataset.id);
      if (!p) return;
      if (e.target.closest('[data-plan-add]')) {
        e.target.disabled = true;
        if (!drawn) await draw();
        await PlanChart.addToPlan(p.id, p);
      } else if (e.target.closest('[data-plan-show]')) {
        if (!isOpen()) setOpen(true);
        if (!drawn) await draw();
        PlanChart.showJob(p.id);
        $('pipeline-plan').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
    setOpen(isOpen());
  }

  // A tile changed stage (or got its J number): the plan may gain or lose the job.
  function cardMoved(row) {
    rows.set(row.id, { ...(rows.get(row.id) || {}), ...row });
    if (!ready) return;
    if (drawn) PlanChart.refresh(); else chips();
  }

  return { init, cardMoved };
})();
