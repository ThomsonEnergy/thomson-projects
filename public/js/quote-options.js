// Options on a proposal (backlog item 133): the strip at the top of a quote that shows the system
// we recommend and its alternatives, each a quote of its own on the one proposal.
//
// On the main quote: every option with its name (what the client reads on the proposal), its
// price after credits, which one carries the Recommended mark, Open and Remove for an alternative,
// and Add an alternative (a copy of this quote, made by js/quote-duplicate.js, that staff then
// swap the battery in). An alternative the client does not see yet says why: no price, still the
// same as the main quote, or (made on a quote the client already has) waiting for its "Put it on
// the proposal" button, so a half-changed one never shows.
// On an alternative: what it is, a link back to the main quote, its name, and Remove. It is never
// sent on its own, so its "Email quote to client" button is switched off with the reason.
// Once the client has accepted an option the strip only says which one.
// Under the options on the main quote sits the reasons panel (js/quote-option-advice.js, part 3):
// the AI's draft of which option suits the job and why, reviewed before the client sees it.
//
// Who calls it: project.html, render(), as mountQuoteOptions(box, { project, copyBillDocs }) for a
// quote (not a job) when a pricing role is looking. Reads projects (the quote's options with their
// stage totals) and clients (company or person, for how credits show). Writes projects
// (option_label, recommended_option_id, option_ready_at), makes an alternative through
// duplicateQuote (js/quote-duplicate.js, loaded when one is made) and removes one through
// deleteProject. Needs supabaseClient, escapeHtml, friendlyError, money, deleteProject, loadJsOnce
// and js/quote-option-pick.js (optionPrice, optionsShown, optionMarked; loaded here).

async function mountQuoteOptions(box, ctx) {
  if (!box || !ctx || !ctx.project) return;
  const project = ctx.project;
  const mainId = project.alternative_of || project.id;
  const isMain = !project.alternative_of;
  const cols = 'id, option_label, option_ready_at, status, alternative_of, recommended_option_id, quote_number, stc_total, bstc_total, system_products, battery_kwh, client_id, created_at, cost_centres(quoted_amount, stc_total, variation_entry_id)';
  let rows = [], company = false, advice = null;

  async function load() {
    const [o, c] = await Promise.all([
      supabaseClient.from('projects').select(cols).or(`id.eq.${mainId},alternative_of.eq.${mainId}`).is('job_number', null).order('created_at'),
      project.client_id ? supabaseClient.from('clients').select('client_type').eq('id', project.client_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    if (o.error) return false; // the columns arrive with migration 20270103000000
    rows = (o.data || []).sort((a, b) => (b.id === mainId) - (a.id === mainId));
    company = !!c.data && c.data.client_type === 'company';
    return true;
  }
  // What the client pays for an option, as the proposal shows it (optionPrice, js/quote-option-pick.js).
  const price = (r) => { const net = optionPrice(r, company); return { priced: net != null, net: net || 0 }; };
  const main = () => rows.find(r => r.id === mainId) || null;
  const others = () => rows.filter(r => r.id !== mainId);
  // What the client sees: the main quote and every alternative on the proposal (optionsShown, the
  // database's own rule); and which carries the mark.
  const shown = () => optionsShown(rows, main());
  const marked = () => optionMarked(shown(), main()) || mainId;
  // An alternative made on a quote the client already has, changed and priced: it only waits for its button.
  const waits = (r) => !r.option_ready_at && optionOnProposal(r, main(), { ready: false });
  // Why the client does not see an alternative yet, in words; '' when they do.
  const notShown = (r) => (shown().some(x => x.id === r.id) ? '' : !price(r).priced ? 'Not priced yet: the client does not see it'
    : waits(r) ? 'Not on the proposal yet: the client already has this quote, so it shows once you put it there'
    : 'Still the same parts and price as the main quote: the client does not see it until you change it');
  const readyBtn = (r) => (waits(r) ? `<button type="button" class="qo-ready" data-id="${escapeHtml(r.id)}" style="font-size:12px; padding:4px 10px;">Put it on the proposal</button>` : '');
  const say = (text, bad) => { const el = box.querySelector('.qo-msg'); if (el) { el.textContent = text || ''; el.style.color = bad ? 'var(--danger, #dc2626)' : ''; } };
  async function save(id, fields) {
    const { error } = await supabaseClient.from('projects').update(fields).eq('id', id);
    if (error) { say(friendlyError(error), true); return false; }
    Object.assign(rows.find(r => r.id === id) || {}, fields);
    if (id === project.id) Object.assign(project, fields);
    say('Saved.');
    return true;
  }
  // A starting name for the main quote as an option: the battery picked on it, else "Option 1".
  function guessLabel() {
    const battery = (Array.isArray(project.system_products) ? project.system_products : []).find(p => p && p.kind === 'battery');
    const kwh = battery ? Math.round((Number(battery.usable_kwh) || 0) * (Number(battery.qty) || 1) * 10) / 10 : 0;
    return battery ? `${battery.brand}${kwh ? ` ${kwh} kWh` : ''}` : 'Option 1';
  }

  function draw() {
    const m = main();
    const alts = others();
    if (!m || (m.status === 'declined' && !alts.length)) { box.innerHTML = ''; return; }
    const q = m.quote_number ? `Q${m.quote_number}` : 'this quote';
    const wrap = (inner) => `<div style="margin:8px 0 4px; padding:8px 10px; border:1px solid var(--border); border-radius:8px; background:var(--surface); font-size:13px;">${inner}<div class="qo-msg subtitle" style="font-size:12px; min-height:16px;"></div></div>`;

    // Decided: say which option the client took, nothing to change.
    const took = rows.find(r => r.status === 'approved');
    if (took) {
      box.innerHTML = alts.length ? wrap(`<strong>Options on this proposal.</strong> The client chose ${took.option_label ? `"${escapeHtml(took.option_label)}"` : 'this option'}${took.id === project.id ? ' (this quote)' : ''}. ${rows.filter(r => r.id !== took.id).map(r => `${r.option_label ? `"${escapeHtml(r.option_label)}"` : 'The other option'} was not chosen${r.id === project.id ? ' (this quote)' : ` (<a class="link-quiet" href="/project.html?id=${encodeURIComponent(r.id)}&tab=quote">open</a>)`}.`).join(' ')}`) : '';
      return;
    }

    if (!isMain) {
      const me = rows.find(r => r.id === project.id) || project;
      const why = notShown(me);
      box.innerHTML = wrap(`
        <strong>An alternative on ${escapeHtml(q)}'s proposal.</strong> The client sees it beside the main quote and picks one when accepting. It goes out with the main quote, never on its own.
        ${why ? `<div style="color:var(--warning, #b45309); margin-top:4px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;"><span>${why}.</span>${readyBtn(me)}</div>` : ''}
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:6px;">
          <label style="margin:0; font-size:12px;">Name on the proposal</label>
          <input type="text" class="qo-label" data-id="${escapeHtml(project.id)}" maxlength="60" value="${escapeHtml(project.option_label || '')}" placeholder="Fox ESS 27 kWh" style="max-width:240px; padding:4px 8px;" />
          <a class="btn secondary" style="font-size:12px; padding:4px 10px;" href="/project.html?id=${encodeURIComponent(mainId)}&tab=quote">Open the main quote</a>
          <button type="button" class="secondary qo-remove" data-id="${escapeHtml(project.id)}" style="font-size:12px; padding:4px 10px;">Remove this alternative</button>
        </div>`);
      const send = document.getElementById('email-quote-btn');
      if (send) { send.disabled = true; send.title = 'An alternative goes out with the main quote: send that one.'; send.textContent = 'Sent with the main quote'; }
    } else if (!alts.length) {
      box.innerHTML = wrap(`
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button type="button" class="secondary qo-add" style="font-size:12px; padding:4px 10px;">Add an alternative</button>
          <span class="subtitle" style="font-size:12px;">Show a second system on this proposal (say Fox ESS beside Sigenergy). The client picks one when accepting.</span>
        </div>
        <div class="qo-new"></div>`);
    } else {
      const recommended = marked();
      box.innerHTML = wrap(`
        <strong>Options on this proposal.</strong> <span class="subtitle" style="font-size:12px;">The client sees each one with its price, saving and payback, and picks one when accepting.</span>
        ${rows.map(r => { const p = price(r); return `<div style="display:flex; gap:6px 12px; align-items:center; flex-wrap:wrap; padding:5px 0; border-bottom:1px solid var(--border);">
            <label style="margin:0; font-weight:400; display:flex; gap:6px; align-items:center; cursor:pointer; white-space:nowrap;"><input type="radio" name="qo-rec" class="qo-rec" value="${escapeHtml(r.id)}" ${r.id === recommended ? 'checked' : ''} style="width:auto; margin:0;" /> Recommended</label>
            <input type="text" class="qo-label" data-id="${escapeHtml(r.id)}" maxlength="60" value="${escapeHtml(r.option_label || '')}" placeholder="${r.id === mainId ? 'Sigenergy 27 kWh' : 'Fox ESS 27 kWh'}" aria-label="Name on the proposal" style="flex:1 1 180px; max-width:280px; padding:4px 8px;" />
            <span style="white-space:nowrap;">${r.id === project.id ? 'This quote' : `<a class="link-quiet" href="/project.html?id=${encodeURIComponent(r.id)}&tab=quote">Open</a> &middot; <button type="button" class="link-quiet qo-remove" data-id="${escapeHtml(r.id)}" style="background:none; border:0; padding:0; cursor:pointer; font-size:13px; font-weight:400; color:var(--link); min-height:0;">Remove</button>`}</span>
            <span style="margin-left:auto; text-align:right;">${p.priced ? `${money(p.net)} after credits` : ''}${notShown(r) ? `${p.priced ? '<br>' : ''}<span style="color:var(--warning, #b45309); font-size:12px;">${notShown(r)}</span>${readyBtn(r) ? `<br>${readyBtn(r)}` : ''}` : ''}</span>
          </div>`; }).join('')}
        <button type="button" class="secondary qo-add" style="font-size:12px; padding:4px 10px; margin-top:6px;">Add another alternative</button>
        <div class="qo-new"></div>
        <div class="qo-advice"></div>`);
      const slot = box.querySelector('.qo-advice');
      advice = null;
      loadJsOnce('/js/quote-option-advice.js?v=2', () => typeof mountOptionAdvice === 'function')
        .then(() => mountOptionAdvice(slot, { project, options: shown, marked, onMark: (id) => {
          m.recommended_option_id = id === mainId ? null : id;
          box.querySelectorAll('.qo-rec').forEach(el => { el.checked = el.value === id; });
        } }))
        .then((api) => { if (slot.isConnected) advice = api; }).catch(() => {});
    }
    wire();
  }

  function wire() {
    box.querySelectorAll('.qo-label').forEach(el => el.addEventListener('change', async () => {
      if (await save(el.dataset.id, { option_label: el.value.trim().slice(0, 60) || null }) && advice) advice.refresh();
    }));
    box.querySelectorAll('.qo-rec').forEach(el => el.addEventListener('change', async () => {
      if (el.checked && await save(mainId, { recommended_option_id: el.value === mainId ? null : el.value }) && advice) advice.refresh();
    }));
    box.querySelectorAll('.qo-remove').forEach(el => el.addEventListener('click', async () => {
      const row = rows.find(r => r.id === el.dataset.id);
      if (!row || !window.confirm(`Remove the alternative${row.option_label ? ` "${row.option_label}"` : ''}? Its stages and prices are deleted. The main quote is not touched.`)) return;
      el.disabled = true;
      try {
        await deleteProject(row.id);
        if (row.id === project.id) { window.location.href = `/project.html?id=${encodeURIComponent(mainId)}&tab=quote`; return; }
        if (main() && main().recommended_option_id === row.id) await save(mainId, { recommended_option_id: null });
        rows = rows.filter(r => r.id !== row.id);
        draw();
      } catch (err) { el.disabled = false; say(friendlyError(err), true); }
    }));
    box.querySelectorAll('.qo-ready').forEach(el => el.addEventListener('click', async () => {
      el.disabled = true;
      if (await save(el.dataset.id, { option_ready_at: new Date().toISOString() })) { draw(); say('On the proposal: the client sees it now.'); } else el.disabled = false;
    }));
    const add = box.querySelector('.qo-add');
    if (add) add.addEventListener('click', () => {
      const m = main();
      const slot = box.querySelector('.qo-new');
      add.style.display = 'none';
      slot.innerHTML = `
        <div style="display:flex; gap:8px; align-items:flex-end; flex-wrap:wrap; margin-top:8px;">
          <div><label style="margin:0; font-size:12px;">This quote's name on the proposal</label><input type="text" class="qo-new-main" maxlength="60" value="${escapeHtml(m.option_label || guessLabel())}" style="width:220px; padding:4px 8px;" /></div>
          <div><label style="margin:0; font-size:12px;">The alternative's name</label><input type="text" class="qo-new-alt" maxlength="60" placeholder="Fox ESS 27 kWh" style="width:220px; padding:4px 8px;" /></div>
          <button type="button" class="qo-create" style="font-size:12px; padding:6px 12px;">Make the alternative</button>
        </div>
        <p class="subtitle" style="font-size:12px; margin:4px 0 0;">It starts as a copy of this quote and opens straight away: swap the battery and the price there. This quote stays the recommended one unless you move the mark.</p>`;
      slot.querySelector('.qo-new-alt').focus();
      slot.querySelector('.qo-create').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const mainLabel = slot.querySelector('.qo-new-main').value.trim().slice(0, 60) || guessLabel();
        const altLabel = slot.querySelector('.qo-new-alt').value.trim().slice(0, 60) || `Option ${rows.length + 1}`;
        btn.disabled = true; btn.textContent = 'Copying the quote...';
        try {
          if (mainLabel !== (m.option_label || '') && !(await save(mainId, { option_label: mainLabel }))) throw new Error('Could not save this quote\'s name.');
          await loadJsOnce('/js/quote-duplicate.js?v=2', () => typeof duplicateQuote === 'function');
          const id = await duplicateQuote(mainId, { alternativeOf: mainId, label: altLabel, copyBillDocs: ctx.copyBillDocs });
          window.location.href = `/project.html?id=${encodeURIComponent(id)}&tab=quote`;
        } catch (err) { btn.disabled = false; btn.textContent = 'Make the alternative'; say(friendlyError(err), true); }
      });
    });
  }

  // the shared rules (js/quote-option-pick.js; the advice panel uses the same file) and the rows, together
  let ok;
  try { [, ok] = await Promise.all([loadJsOnce('/js/quote-option-pick.js?v=2', () => typeof optionsShown === 'function'), load()]); } catch (_) { return; }
  if (ok) draw();
}
