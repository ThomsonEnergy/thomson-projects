// The option pick's review panel (backlog item 133 part 3): under the options strip on a quote
// with an alternative. "Ask the AI which suits this job" drafts which option to recommend and
// why (netlify/functions/suggest-quote-option.js: it reads the job's answers, the bill and the
// checked brand pros and cons, and saves nothing). A person then edits the reason, ticks the
// points the client should weigh up, answers anything the AI was not sure of (and asks again),
// and puts it on the proposal. Nothing here reaches the client until that button is pressed, and
// the reasons come off by themselves if the Recommended mark is moved to another option, or an
// option is renamed, swapped or has its parts changed after they were checked (the reasons are
// stored with optionsKey, the options as they were; get_quote_options checks all of it).
// "Write them yourself" does the same without the AI.
//
// Who calls it: js/quote-options.js, on the main quote, as
//   mountOptionAdvice(box, { project, options(), marked(), onMark(id) })
// options() are the options the client sees (the main quote and every alternative on the proposal,
// each with id, option_label, system_products), marked() the id that carries the Recommended mark,
// onMark(id) tells the strip the mark moved. Returns { refresh() } for the strip to call when a
// person moves the mark or renames an option there. Reads brand_points; writes projects.option_advice and
// projects.recommended_option_id. Needs js/quote-option-pick.js and js/product-sheets.js (loaded
// here), supabaseClient, escapeHtml, friendlyError, loadJsOnce.

async function mountOptionAdvice(box, ctx) {
  if (!box || !ctx || !ctx.project) return null;
  const project = ctx.project;
  const mainId = project.id;
  let allPoints;
  try {
    const [, , got] = await Promise.all([
      loadJsOnce('/js/quote-option-pick.js?v=2', () => typeof optionsKey === 'function'),
      loadJsOnce('/js/product-sheets.js?v=1', () => typeof bstcCount === 'function'),
      supabaseClient.from('brand_points').select('id, brand, side, point, applies_when, checked, sort_order').order('sort_order').order('created_at'),
    ]);
    if (got.error) return null; // the table arrives with migration 20270103000000
    allPoints = got.data;
  } catch (_) { return null; }

  let saved = project.option_advice && typeof project.option_advice === 'object' && project.option_advice.recommended_id ? project.option_advice : null;
  let draft = saved;                       // what the panel shows; another object than saved while a new draft waits
  let isOpen = null;                       // null: open unless the reasons are on the proposal
  let warning = '';

  const esc = escapeHtml;
  const points = () => pointsForOptions(allPoints || [], ctx.options());
  const label = (id) => { const list = ctx.options(); const i = list.findIndex(r => r.id === id); return i < 0 ? '' : (list[i].option_label || `Option ${i + 1}`); };
  // Reviewed reasons are on the proposal while the mark is where they put it and the options are
  // as they were then. Off it otherwise: the mark moved (stale), or an option changed (changed).
  const sameOptions = () => (saved.options_key || '') === optionsKey(ctx.options());
  const isLive = () => !!(saved && saved.reviewed_at && saved.recommended_id === ctx.marked() && sameOptions());
  const isStale = () => !!(saved && saved.reviewed_at && saved.recommended_id !== ctx.marked());
  const isChanged = () => !!(saved && saved.reviewed_at && saved.recommended_id === ctx.marked() && !sameOptions());
  const waiting = () => !!draft && draft !== saved && isLive(); // a new draft over reasons still on the proposal
  const dayOf = (iso) => new Date(iso).toLocaleDateString('en-AU', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'short' });
  const say = (text, bad) => { const el = box.querySelector('.qa-msg'); if (el) { el.textContent = text || ''; el.style.color = bad ? 'var(--danger, #dc2626)' : ''; } };
  const brandList = () => { const b = [...new Set(points().map(p => p.brand))]; return b.length > 1 ? `${b.slice(0, -1).join(', ')} and ${b[b.length - 1]}` : b[0] || ''; };

  async function store(next) {
    const fields = { option_advice: next };
    if (next.reviewed_at) fields.recommended_option_id = next.recommended_id === mainId ? null : next.recommended_id;
    const { error: err } = await supabaseClient.from('projects').update(fields).eq('id', mainId);
    if (err) { say(friendlyError(err), true); return false; }
    Object.assign(project, fields);
    saved = next;
    draft = next;
    if ('recommended_option_id' in fields) ctx.onMark(next.recommended_id);
    return true;
  }

  // The panel's boxes, read into a copy of the draft.
  function readForm() {
    const next = { ...draft };
    const why = box.querySelector('.qa-why');
    if (why) next.why = why.value.replace(/\s*\u2014\s*/g, ', ').trim().slice(0, 900);
    if (box.querySelector('.qa-points')) next.points_on = [...box.querySelectorAll('.qa-point:checked')].map(el => el.value);
    const fresh = [...box.querySelectorAll('.qa-answer')].map(el => ({ ask: el.dataset.ask, answer: el.value.trim().slice(0, 300) })).filter(a => a.answer);
    next.answers = [...(draft.answers || []).filter(a => !fresh.some(f => f.ask === a.ask)), ...fresh].slice(-12);
    return next;
  }

  async function ask(btn) {
    const was = btn.textContent;
    const answers = draft ? readForm().answers : [];
    btn.disabled = true; btn.textContent = 'Reading the job...';
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      const res = await fetch('/.netlify/functions/suggest-quote-option', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ projectId: mainId, answers }),
      });
      const data = await res.json().catch(() => ({}));
      if (!data.ok || !data.draft) throw new Error(data.error || 'Could not get a suggestion. Try again.');
      const next = { ...data.draft, answers, drafted_at: new Date().toISOString(), reviewed_at: null, reviewed_by: null };
      warning = data.warning || '';
      isOpen = true;
      // reasons already on the proposal stay there until this draft is put in their place
      // (a draft that would not save has said why: the button comes back so it can be asked again)
      if (isLive()) draft = next; else if (!(await store(next))) { btn.disabled = false; btn.textContent = was; return; }
      draw();
    } catch (err) {
      btn.disabled = false; btn.textContent = was;
      say(friendlyError(err), true);
    }
  }

  function draw() {
    if (ctx.options().length < 2) { box.innerHTML = ''; return; }
    const pts = points();
    const wrap = (inner) => `<div style="margin-top:8px; padding-top:8px; border-top:1px solid var(--border);">${inner}<div class="qa-msg subtitle" style="font-size:12px; min-height:16px;"></div></div>`;
    const btn = (cls, text, quiet) => `<button type="button" class="${quiet ? 'secondary ' : ''}${cls}" style="font-size:12px; padding:4px 10px;">${text}</button>`;

    if (!draft) {
      box.innerHTML = wrap(`
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <strong>Why this one?</strong>
          ${pts.length ? btn('qa-ask', 'Ask the AI which suits this job') : ''}
          ${btn('qa-hand', 'Write the reasons yourself', true)}
        </div>
        <p class="subtitle" style="font-size:12px; margin:4px 0 0;">${pts.length
          ? `The AI reads the answers on step 1, the bill and the ${pts.length} checked pros and cons for ${esc(brandList())}, then drafts the reasons for you to check. The client sees nothing until you put it on the proposal.`
          : 'The AI can only use pros and cons an Admin has ticked as checked, and none are ticked for the brands on these options yet (<a class="link-quiet" href="/settings.html#brand-points-card">Settings, Brand pros and cons</a>). Each option needs its battery picked, or the brand in its name.'}</p>`);
      wire();
      return;
    }

    const live = isLive() && !waiting();
    const stale = isStale() && draft === saved;
    const changed = isChanged() && draft === saved;
    const forLabel = label(draft.recommended_id) || 'an option that is no longer on this proposal';
    const moves = draft.recommended_id !== ctx.marked() && !!label(draft.recommended_id);
    const head = live ? `The reasons are on the proposal <span class="subtitle" style="font-size:12px; font-weight:400;">(since ${esc(dayOf(saved.reviewed_at))}: the client reads them under "${esc(forLabel)}")</span>`
      : stale ? `<span style="color:var(--warning, #b45309);">The reasons are off the proposal:</span> <span style="font-weight:400;">they were written for "${esc(forLabel)}" and the Recommended mark is now on "${esc(label(ctx.marked()))}".</span>`
      : changed ? '<span style="color:var(--warning, #b45309);">The reasons are off the proposal:</span> <span style="font-weight:400;">an option was renamed or had its parts changed after they were checked. Read them again, then put them back.</span>'
      : waiting() ? 'A new draft, not on the proposal yet <span class="subtitle" style="font-size:12px; font-weight:400;">(the client still sees the earlier reasons)</span>'
      : 'Reasons drafted, not on the proposal yet <span class="subtitle" style="font-size:12px; font-weight:400;">(the client sees nothing until you put them there)</span>';
    const on = new Set(draft.points_on || []);
    const tags = (p) => (p.applies_when || []).map(t => BRAND_POINT_TAGS[t] || t).join(', ');
    const brands = [...new Set(pts.map(p => p.brand))];
    const open = isOpen == null ? !live : isOpen;

    box.innerHTML = wrap(`
      <details class="qa-fold" ${open ? 'open' : ''}>
        <summary style="cursor:pointer; font-weight:600;">${head}</summary>
        <div style="display:flex; gap:16px; flex-wrap:wrap; margin-top:8px;">
          <div style="flex:1 1 320px; min-width:260px;">
            <label style="margin:0; font-size:12px;">Why we recommend "${esc(forLabel)}" (the client reads this)</label>
            <textarea class="qa-why" rows="5" maxlength="900" style="width:100%; font-size:13px;">${esc(draft.why || '')}</textarea>
            ${moves ? `<p class="subtitle" style="font-size:12px; margin:4px 0 0; color:var(--warning, #b45309);">${stale ? '' : `This recommends "${esc(forLabel)}", not the option marked now. `}Putting it on the proposal moves the Recommended mark to "${esc(forLabel)}".</p>` : ''}
            ${warning ? `<p class="subtitle" style="font-size:12px; margin:4px 0 0;">${esc(warning)}</p>` : ''}
            ${(draft.questions || []).length ? `
              <div style="margin-top:8px;"><strong style="font-size:12px;">The AI was not sure about:</strong>
                ${draft.questions.map(q => `<div style="margin-top:4px;"><label style="margin:0; font-size:12px; font-weight:400;">${esc(q.ask)}</label><input type="text" class="qa-answer" data-ask="${esc(q.ask)}" maxlength="300" placeholder="Answer in a few words" style="width:100%; padding:4px 8px;" /></div>`).join('')}
              </div>` : ''}
            ${(draft.answers || []).length ? `<p class="subtitle" style="font-size:12px; margin:6px 0 0;">You told the AI: ${draft.answers.map(a => `${esc(a.ask)} <em>${esc(a.answer)}</em>`).join(' &middot; ')}</p>` : ''}
          </div>
          <div class="qa-points" style="flex:1 1 320px; min-width:260px;">
            <label style="margin:0; font-size:12px;">What to weigh up (the client sees the ticked points)</label>
            ${pts.length ? brands.map(b => `<div style="margin-top:4px;"><strong style="font-size:12px;">${esc(b)}</strong>
              ${pts.filter(p => p.brand === b).map(p => `<label style="margin:2px 0 0; font-weight:400; font-size:13px; display:flex; gap:6px; align-items:flex-start; cursor:pointer;">
                <input type="checkbox" class="qa-point" value="${esc(p.id)}" ${on.has(p.id) ? 'checked' : ''} style="width:auto; margin:3px 0 0;" />
                <span>${p.side === 'pro' ? 'For' : 'Against'}: ${esc(p.point)}${tags(p) ? ` <span class="subtitle" style="font-size:11px;">(${esc(tags(p))})</span>` : ''}</span></label>`).join('')}</div>`).join('')
              : '<p class="subtitle" style="font-size:12px; margin:4px 0 0;">No checked pros and cons for the brands on these options, so the client sees the reason only.</p>'}
          </div>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:8px;">
          ${stale ? btn('qa-retarget', `Rewrite them for "${esc(label(ctx.marked()))}"`) : btn('qa-put', live ? 'Save changes' : changed ? 'Put it back on the proposal' : 'Put it on the proposal')}
          ${pts.length ? btn('qa-ask', (draft.questions || []).length ? 'Ask the AI again with these answers' : 'Ask the AI again', true) : ''}
          ${live ? btn('qa-off', 'Take it off the proposal', true) : ''}
        </div>
      </details>`);
    wire();
  }

  function wire() {
    const fold = box.querySelector('.qa-fold');
    if (fold) fold.addEventListener('toggle', () => { isOpen = fold.open; });
    const askBtn = box.querySelector('.qa-ask');
    if (askBtn) askBtn.addEventListener('click', () => ask(askBtn));
    const hand = box.querySelector('.qa-hand');
    if (hand) hand.addEventListener('click', () => {
      draft = { recommended_id: ctx.marked(), why: '', points_on: [], questions: [], answers: [], drafted_at: new Date().toISOString(), reviewed_at: null, reviewed_by: null };
      isOpen = true;
      draw();
      box.querySelector('.qa-why').focus();
    });
    const put = box.querySelector('.qa-put');
    if (put) put.addEventListener('click', async () => {
      const next = readForm();
      if (!next.why) { say('Write the reason first: the client reads it under the recommended option.', true); return; }
      if (!label(next.recommended_id)) { say('That option is no longer on this proposal. Ask the AI again.', true); return; }
      put.disabled = true;
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (await store({ ...next, reviewed_at: new Date().toISOString(), reviewed_by: session ? session.user.id : null, options_key: optionsKey(ctx.options()) })) { isOpen = false; draw(); say('On the proposal.'); } else put.disabled = false;
    });
    // reasons on the proposal, then edited: say the client still reads the saved words
    if (put && isLive() && !waiting()) {
      const unsaved = () => say('Changed, not saved yet: the client still reads the earlier words until you press Save changes.');
      box.querySelectorAll('.qa-why').forEach(el => el.addEventListener('input', unsaved));
      box.querySelectorAll('.qa-point').forEach(el => el.addEventListener('change', unsaved));
    }
    const off = box.querySelector('.qa-off');
    if (off) off.addEventListener('click', async () => {
      off.disabled = true;
      if (await store({ ...saved, reviewed_at: null, reviewed_by: null })) { isOpen = true; draw(); say('Off the proposal. The client still sees the options and the Recommended mark.'); } else off.disabled = false;
    });
    const retarget = box.querySelector('.qa-retarget');
    if (retarget) retarget.addEventListener('click', async () => {
      retarget.disabled = true;
      if (await store({ ...readForm(), recommended_id: ctx.marked(), reviewed_at: null, reviewed_by: null })) { isOpen = true; draw(); say('Now rewrite the reason for this option, then put it on the proposal.'); } else retarget.disabled = false;
    });
  }

  // The strip moved the Recommended mark or renamed an option: the panel redraws for it, keeping
  // whatever is typed in its boxes and not yet saved (as a draft of its own, so the saved reasons
  // are untouched).
  function refresh() {
    if (!draft) return;
    if (box.querySelector('.qa-why')) {
      const typed = readForm();
      const same = (k) => JSON.stringify(typed[k] || (k === 'why' ? '' : [])) === JSON.stringify(draft[k] || (k === 'why' ? '' : []));
      if (!same('why') || !same('points_on') || !same('answers')) draft = typed;
    }
    draw();
  }

  draw();
  return { refresh };
}
