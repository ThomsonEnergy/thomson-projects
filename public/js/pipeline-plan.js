// The Plan under the Pipeline (backlog item 122): the same chart as the Schedule's Plan view
// (js/plan-chart.js), drawn under the board on dashboard.html, which calls init() once the board is
// up and cardMoved() when a tile changes stage. A tile dragged down onto a week puts that job or
// quote on the plan (a quote becomes "likely to go ahead"); the tile stays in its column. Every job
// with site work ahead shows where it stands on the plan as a chip on its tile, and on a phone an
// Add to plan button stands in for the drag. Admin, Finance and Sales can change the plan; staff see it.
// Writes nothing itself: every change goes through PlanChart.

const PipelinePlan = (() => {
  const KEY = 'te-pipeline-plan-open'; // true or false, as the person left it
  const rows = new Map(); // project id -> the tile's row
  let board = null, canEdit = false, ready = false;
  const $ = (id) => document.getElementById(id);
  const isOpen = () => !!lsGet(KEY, window.innerWidth >= 900);

  // What can go on the plan: a job with site work ahead, or a quote still open.
  const fits = (p) => !!p && (p.job_number ? PlanCalc.ACTIVE_STAGES.includes(p.pipeline_stage) : PlanCalc.QUOTE_STAGES.includes(p.pipeline_stage) && !p.expired && !['approved', 'declined'].includes(p.status));

  // The plan line on every tile: where the job stands, and Add to plan for one not on the chart.
  function chips() {
    board.querySelectorAll('.pipeline-card').forEach((card) => {
      const p = rows.get(card.dataset.id);
      const old = card.querySelector('.pipeline-plan-line');
      if (old) old.remove();
      const ok = fits(p);
      card.classList.toggle('plan-can-drag', ok && canEdit);
      if (!ok) return;
      const st = PlanChart.stateOf(p.id);
      const onChart = !!st && (st.kind === 'dated' || st.kind === 'likely');
      const chip = st ? `<span class="plan-chip ${escapeHtml(st.tone)}" role="button" tabindex="0" data-plan-show title="Show on the Plan">${escapeHtml(st.text)}</span>` : '';
      const add = canEdit && !onChart ? '<button type="button" class="secondary btn-sm pipeline-plan-add" data-plan-add>Add to plan</button>' : '';
      if (chip || add) card.insertAdjacentHTML('beforeend', `<div class="pipeline-plan-line">${chip}${add}</div>`);
    });
  }

  function setOpen(open) {
    lsSet(KEY, open);
    $('pipeline-plan').classList.toggle('shut', !open);
    $('pp-toggle').textContent = open ? 'Hide the Plan' : 'Show the Plan';
    $('pp-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && ready) PlanChart.redraw(); // it was drawn while folded, at no width
  }

  // opts: board (the Pipeline board element), projects (the rows its tiles were drawn from)
  async function init(opts) {
    board = opts.board;
    (opts.projects || []).forEach((p) => rows.set(p.id, p));
    const profile = await getMyProfile();
    const role = (profile && profile.role) || 'staff';
    canEdit = isPricingRole(role);
    await loadJsOnce('/js/plan-calc.js?v=3', () => typeof PlanCalc !== 'undefined');
    await loadJsOnce('/js/plan-chart.js?v=10', () => typeof PlanChart !== 'undefined');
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
      if (!p || !ready) return;
      const add = e.target.closest('[data-plan-add]');
      if (add) {
        add.disabled = true;
        if (!(await PlanChart.addToPlan(p.id, p))) add.disabled = false;
      } else if (e.target.closest('[data-plan-show]')) {
        if (!isOpen()) setOpen(true);
        PlanChart.showJob(p.id);
        $('pipeline-plan').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
    setOpen(isOpen());
    // folded, the plan still loads once so the tiles can show their plan chips
    await PlanChart.show({
      el: $('pipeline-plan-body'), canEdit, role, myId: profile && profile.id,
      onLabel: (text) => { $('pp-label').textContent = text; },
      onChange: chips,
    });
    ready = true;
  }

  // A tile changed stage (or got its J number): the plan gains or loses it only when it could go on
  // the plan before or after the move.
  function cardMoved(row) {
    const was = rows.get(row.id);
    const now = { ...(was || {}), ...row };
    rows.set(row.id, now);
    if (ready && (fits(was) || fits(now))) PlanChart.refresh();
  }

  return { init, cardMoved };
})();
