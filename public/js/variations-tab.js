// The Variations tab of a job (backlog item 192, docs/spec "Variations"): work outside the scope, the whole
// window in two panes. Left, + New variation and one entry per variation; right, the open one as a worksheet
// that saves as you type. On a phone the list, and the worksheet in its place once one is tapped.
//  - Schedule of rates (do and charge): logged by anyone. It has its own stage, so the team clocks time to it
//    on My Day; time by hand, Stock and prebuilds go on here. Pricing roles add it to an invoice (the
//    Invoice project panel, bill-variations.js) or mark it No charge. The client can sign it (item 147).
//  - Quoted price (fixed): pricing roles price it, the client signs it, and it becomes a stage on the job
//    (accept-variation.js). A draft saves as you type; a sent one is locked until Change it takes it back to
//    a draft; an approved one has a Save changes button, because saving changes its stage's price.
// Staff never see a dollar figure here, and price-variations.js answers pricing roles only.
// Loaded by project.html the first time the tab is opened (mountVariationsTab). The worksheet's time,
// materials, priced lines and totals bar are js/variations-worksheet.js, the signing is js/variation-sign.js.
// Calls create-variation (makes and saves one), price-variations, delete-variation and approval-actions
// (the approved on date). Writes job_variation_entries (status, sent, back to draft, notes) and activity_log.
// Needs supabase-client.js (escapeHtml, money, friendlyError, showToast, logActivity, shareOrigin, projectRef,
// openPdfViewer, loadJsOnce, loadInvoiceClaim), js/rate-cards.js, and from project.html markupOr45,
// overheadRates, sendFixedVariationEmail, makeVariationPdf, openApprovalPanel, openExtendPanel, validUntilHtml,
// wireValidUntil, reopenDeclined and approvalProofHtml.
(function () {
  const esc = (v) => escapeHtml(v);
  const hoursText = (n) => `${Math.round((Number(n) || 0) * 100) / 100} hrs`;
  const dayText = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? new Date(d + 'T00:00:00') : new Date(d)).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  const sydneyDay = (d) => (d ? new Date(d) : new Date()).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const STATUS = { to_bill: ['To bill', 'draft'], billed: ['Billed', 'accepted'], no_charge: ['No charge', 'sent'] };
  const APPROVAL = { draft: ['Draft', 'draft'], sent: ['Sent to client', 'sent'], approved: ['Approved', 'accepted'], declined: ['Declined', 'declined'] };
  const isFixed = (r) => r.variation_type === 'fixed';
  const approvalOf = (r) => r.approval_status || 'draft';
  const badgeOf = (r) => (isFixed(r) && r.status === 'to_bill' ? APPROVAL[approvalOf(r)] : STATUS[r.status]);
  const badgeHtml = (r) => { const [text, cls] = badgeOf(r); return `<span class="badge ${cls}">${text}</span>`; };
  const linesTotal = (r) => (r.fixed_lines || []).reduce((t, l) => t + (Number(l.amount) || 0), 0);
  const phone = () => matchMedia('(max-width: 900px)').matches;

  async function api(path, body) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.ok) throw Object.assign(new Error(d.error || 'Could not save it'), { status: res.status });
    return d;
  }

  // Button to progress (docs/MOTION.md): the button is the bar while the work runs, then turns back.
  async function whileBar(btn, work) {
    btn.disabled = true;
    btn.classList.add('var-bar');
    try { return await work(); } finally { btn.disabled = false; btn.classList.remove('var-bar'); }
  }

  let tab = null; // the tab on screen: its data, its elements and the open worksheet (tab.sheet)

  async function mountVariationsTab({ el, project, pricingVisible }) {
    tab = {
      el, project, pricing: pricingVisible, sheet: null, openId: null, me: null, today: () => sydneyDay(),
      rows: [], hours: [], materials: [], clocks: [], staff: [], stages: {}, tiers: [], priced: {}, pricesRead: false, priceError: '', defaultMarkup: 45,
      clockedBy, hoursOf,
    };
    el.className = 'var-panes';
    el.innerHTML = `
      <div class="var-left">
        <form class="var-new" autocomplete="off">
          <label for="var-new-title">+ New variation</label>
          ${pricingVisible ? '<select id="var-new-kind" aria-label="Kind"><option value="do_and_charge">Schedule of rates</option><option value="fixed">Quoted price</option></select>' : ''}
          <div><input id="var-new-title" maxlength="300" enterkeyhint="done" placeholder="What is the extra work?" />
          <button type="submit" aria-label="Add the variation">+</button></div>
        </form>
        <div id="variations-list">${'<div class="te-shimmer"></div>'.repeat(5)}</div>
      </div>
      <div class="var-right"></div>`;
    el.querySelector('.var-new').addEventListener('submit', createNew);
    el.querySelector('#variations-list').addEventListener('click', (e) => { const b = e.target.closest('.var-card'); if (b) openOne(b.dataset.id); });
    const mounted = tab, url = new URL(location.href);
    const linked = url.searchParams.get('variation'); // a notification's link (js/land-on.js lands on its row)
    const extend = pricingVisible && url.searchParams.get('extend') !== 'quote' ? url.searchParams.get('extend') : null;
    if (extend) { url.searchParams.delete('extend'); history.replaceState(history.state, '', url); } // once: not again when the page draws again
    try {
      await Promise.all([
        loadJsOnce('/js/variations-worksheet.js?v=3', () => window.variationWorksheet),
        loadJsOnce('/js/motion.js?v=4', () => typeof growFrom === 'function'),
        loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function'),
        load(),
      ]);
    } catch (err) {
      el.querySelector('#variations-list').innerHTML = `<div class="error-box">${esc(friendlyError(err))}</div>`;
      return;
    }
    if (tab !== mounted) return; // the job was drawn again meanwhile
    const has = (id) => !!id && tab.rows.some(r => r.id === id);
    const tapped = [linked, extend, remembered()].find(has);
    if (tapped) { tab.openId = tapped; remember(tapped); el.classList.add('is-open'); } else if (!phone() && tab.rows.length) tab.openId = tab.rows[0].id;
    drawList();
    el.querySelector('#variations-list').classList.add('te-reveal');
    drawSheet();
    if (has(extend)) {
      const row = rowById(extend);
      if (approvalOf(row) === 'sent' || (approvalOf(row) === 'declined' && row.expired)) openExtendPanel('variation', project, row, reload);
    }
  }

  // ---------- the data ----------
  const rowById = (id) => tab.rows.find(r => r.id === id);
  async function load() {
    const t = tab, read = async (q) => { const { data, error } = await q; if (error) throw error; return data || []; };
    const { data: { user } } = await supabaseClient.auth.getUser();
    const rows = await read(supabaseClient.from('job_variation_entries').select('*, profiles:created_by(full_name)')
      .eq('project_id', t.project.id).order('work_date', { ascending: false }).order('created_at', { ascending: false }));
    const ids = rows.map(r => r.id), stageIds = rows.map(r => r.cost_centre_id).filter(Boolean);
    const clockIds = rows.filter(r => !isFixed(r)).map(r => r.cost_centre_id).filter(Boolean);
    const [hours, materials, staff, clocks, stages, tiers, settings] = await Promise.all([
      ids.length ? read(supabaseClient.from('job_variation_hours').select('*, profiles:staff_id(full_name)').in('variation_id', ids).order('work_date').order('created_at')) : [],
      ids.length ? read(supabaseClient.from('job_variation_materials').select('*').in('variation_id', ids).order('created_at')) : [],
      // who a pricing role can log time for; anyone else only for themselves
      read(t.pricing ? supabaseClient.from('profiles').select('id, full_name').eq('active', true).order('full_name') : supabaseClient.from('profiles').select('id, full_name').eq('id', user.id)),
      // Clocked to the variation's stage itself, or to it as one stage of a split entry (cost_centre_id
      // null, the stages in selected_cost_centre_ids): the same two shapes variation-lines.js prices.
      clockIds.length ? read(supabaseClient.from('time_entries').select('cost_centre_id, selected_cost_centre_ids, staff_id, clock_in, clock_out, break_minutes, profiles(full_name)')
        .or(`cost_centre_id.in.(${clockIds.join(',')}),selected_cost_centre_ids.ov.{${clockIds.join(',')}}`).not('clock_out', 'is', null)) : [],
      t.pricing && stageIds.length ? read(supabaseClient.from('cost_centres').select('id, quoted_amount, estimated_labour_cost, estimated_material_cost, markup_percent').in('id', stageIds)) : [],
      t.pricing ? loadRateTiersForProject(t.project) : [], // at the job's charge rate level (item 46)
      t.pricing ? read(supabaseClient.from('company_settings').select('default_markup_percent').eq('id', 1)) : [],
    ]);
    Object.assign(t, { rows, hours, materials, staff, clocks, tiers, stages: Object.fromEntries(stages.map(c => [c.id, c])), defaultMarkup: markupOr45(settings[0]?.default_markup_percent) });
    t.me = { id: user.id, name: staff.find(p => p.id === user.id)?.full_name || 'Me' };
    if (t.pricing) readPrices();
  }

  // What the open schedule of rates variations are worth, line by line (one, or all of them). Not waited
  // for: the rows are on screen first and the figures follow.
  let asked = 0, askedAll = 0;
  const askedOne = {}; // variation id: the last time it was asked for alone
  async function readPrices(variationId) {
    const t = tab, turn = ++asked;
    if (variationId) askedOne[variationId] = turn; else askedAll = turn;
    // an answer is dropped when a later question covers it
    const old = (id) => t !== tab || askedAll > turn || (askedOne[id] || 0) > turn;
    try {
      const d = await api('/.netlify/functions/price-variations', { projectId: t.project.id, ...(variationId ? { variationId } : {}) });
      const answer = Object.fromEntries((d.variations || []).map(v => [v.id, v]));
      (variationId ? [variationId] : t.rows.map(r => r.id)).filter(id => !old(id)).forEach((id) => { if (answer[id]) t.priced[id] = answer[id]; else delete t.priced[id]; });
      t.defaultMarkup = d.defaultMarkup ?? t.defaultMarkup;
      t.priceError = '';
    } catch (err) { t.priceError = friendlyError(err); }
    if (t !== tab) return;
    t.pricesRead = true;
    t.sheet?.refresh();
    t.rows.forEach(drawRow);
  }

  // Paid hours clocked on a variation's stage, per person: the unpaid break taken off, and a split entry
  // gives each of its stages an even share, as billing does.
  function clockedBy(row) {
    const stagesOf = (e) => (e.selected_cost_centre_ids && e.selected_cost_centre_ids.length ? e.selected_cost_centre_ids : [e.cost_centre_id].filter(Boolean));
    const people = {};
    tab.clocks.filter(e => row.cost_centre_id && stagesOf(e).includes(row.cost_centre_id)).forEach((e) => {
      const paid = Math.max(0, (new Date(e.clock_out) - new Date(e.clock_in)) / 3600000 - (Number(e.break_minutes) || 0) / 60);
      (people[e.staff_id] ||= { staff_id: e.staff_id, name: (e.profiles && e.profiles.full_name) || 'Someone', hours: 0 }).hours += paid / stagesOf(e).length;
    });
    return Object.values(people);
  }
  function hoursOf(row) {
    if (isFixed(row)) return 0;
    const sum = (list) => list.reduce((t, h) => t + (Number(h.hours) || 0), 0);
    return sum(clockedBy(row)) + sum(tab.hours.filter(h => h.variation_id === row.id)) || Number(row.hours) || 0;
  }

  // the open variation is remembered, so a reload (or Back from signing) opens it again
  const memory = () => `te-variation-${tab.project.id}`;
  function remembered() { try { return sessionStorage.getItem(memory()); } catch (e) { return null; } }
  function remember(id) { try { if (id) sessionStorage.setItem(memory(), id); else sessionStorage.removeItem(memory()); } catch (e) { /* private mode: it opens the first one */ } }

  async function reload() {
    if (tab.sheet) await tab.sheet.flush();
    const scroll = tab.el.querySelector('.var-scroll')?.scrollTop || 0;
    try { await load(); } catch (err) { showToast(friendlyError(err), { error: true }); return; }
    if (!rowById(tab.openId)) {
      tab.openId = !phone() && tab.rows.length ? tab.rows[0].id : null;
      tab.el.classList.remove('is-open');
      remember(null);
    }
    drawList();
    drawSheet();
    const box = tab.el.querySelector('.var-scroll');
    if (box) box.scrollTop = scroll;
  }

  // ---------- the list ----------
  function totalText(r) {
    const stage = tab.stages[r.cost_centre_id], price = tab.priced[r.id];
    const total = isFixed(r) ? linesTotal(r) : price ? price.totals.total : Number(stage?.quoted_amount) || null;
    return total == null ? '' : `<span${total < 0 ? ' class="vs-red"' : ''}>${money(total)}</span>`;
  }
  function rowHtml(r) {
    const h = hoursOf(r);
    return `<b>V${esc(r.variation_number || '')}</b><span class="vl-title">${esc(r.description)}</span>
      <span class="vl-total">${tab.pricing ? totalText(r) : ''}</span>
      <span class="vl-under">${badgeHtml(r)}${h ? `<span>${hoursText(h)}</span>` : ''}</span>`;
  }
  function drawRow(r) {
    const el = tab.el.querySelector(`.var-card[data-id="${r.id}"]`);
    if (el) el.innerHTML = rowHtml(r);
  }
  function drawList() {
    const list = tab.el.querySelector('#variations-list');
    list.classList.add('still');
    list.innerHTML = tab.rows.length ? tab.rows.map(r => `<button type="button" class="var-card${r.id === tab.openId ? ' active' : ''}" data-id="${r.id}">${rowHtml(r)}</button>`).join('')
      : '<p class="subtitle">No variations on this job yet.</p>';
    const toBill = tab.rows.filter(r => r.status === 'to_bill' && !(isFixed(r) && approvalOf(r) !== 'approved')).length;
    const strip = document.querySelector('#job-tabs .settings-tab[data-panel="variations"]');
    if (strip) strip.textContent = toBill ? `Variations (${toBill})` : 'Variations';
  }

  let creating = false; // Enter twice, or Enter then the +, makes one variation
  async function createNew(e) {
    e.preventDefault();
    const input = tab.el.querySelector('#var-new-title'), btn = e.target.querySelector('button'), description = input.value.trim();
    if (!description) { input.focus(); return; }
    if (creating) return;
    creating = true;
    btn.disabled = true;
    try {
      if (!(await leave())) return;
      const type = tab.el.querySelector('#var-new-kind')?.value || 'do_and_charge';
      const d = await api('/.netlify/functions/create-variation', { projectId: tab.project.id, type, description });
      input.value = '';
      await logActivity('project', tab.project.id, 'variation_logged', type === 'fixed' ? `Quoted price variation ${d.number} drafted: ${description}` : `Variation ${d.number} logged: ${description}`);
      tab.sheet = null;
      tab.openId = d.id;
      tab.el.classList.add('is-open');
      await reload();
      remember(d.id);
      if (phone()) toTop();
    } catch (err) { showToast(friendlyError(err), { error: true }); } finally {
      creating = false;
      btn.disabled = false;
    }
  }

  const toTop = () => tab.el.scrollIntoView({ block: 'start', behavior: 'instant' });
  async function openOne(id) {
    if (id !== tab.openId && !(await leave())) return;
    const again = id === tab.openId && tab.sheet;
    tab.openId = id;
    remember(id);
    tab.el.classList.add('is-open');
    tab.el.querySelectorAll('.var-card').forEach(b => b.classList.toggle('active', b.dataset.id === id));
    if (!again) drawSheet();
    if (phone()) toTop();
  }
  // Before the open worksheet goes: everything typed is saved, or the person says to leave it.
  async function leave() {
    const s = tab.sheet;
    if (!s) return true;
    const kept = await s.flush();
    if (!kept && !confirm(`The last change is not saved (${s.errorText()}). Leave it anyway?`)) return false;
    const why = kept ? s.waiting() : '';
    if (why && !confirm(`${why}. Leave without it?`)) return false;
    s.fireLogs();
    return true;
  }
  addEventListener('beforeunload', (e) => { if (tab?.sheet?.unsaved()) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && tab?.sheet) { tab.sheet.flush(); tab.sheet.fireLogs(); } });

  // ---------- the worksheet ----------
  function drawSheet() {
    const pane = tab.el.querySelector('.var-right'), row = rowById(tab.openId);
    tab.sheet = null;
    if (!row) { pane.innerHTML = `<p class="subtitle vs-empty">${tab.rows.length ? 'Pick a variation on the left.' : 'Type what the extra work is, press Enter, and it opens here.'}</p>`; return; }
    tab.sheet = makeSheet(row, pane);
  }

  function makeSheet(row, pane) {
    const { pricing, project, me } = tab;
    const fixed = isFixed(row), draft = fixed && approvalOf(row) === 'draft', approved = fixed && approvalOf(row) === 'approved';
    const mine = row.created_by === me.id && row.status === 'to_bill';
    // who may change the words, and when: the server says the same (create-variation.js). What the client
    // signed or was invoiced for stays as they read it; the notes are the office's and never lock.
    const canWords = fixed ? pricing && (draft || approved) : (pricing || mine) && !['approved', 'declined'].includes(row.approval_status) && row.status !== 'billed';
    const canNotes = pricing || (mine && !fixed);
    const canEstimate = pricing && !fixed && row.status === 'to_bill' && !['approved', 'declined'].includes(row.approval_status);
    const W = window.variationWorksheet;

    // ----- saving: one saver per thing (the words and lines, each row of time) -----
    // It waits for a pause, never runs twice at once for one thing, and goes again with what was typed meanwhile.
    const savers = [];
    let everSaved = false, unsavedApproved = false;
    function saver(save) {
      const me2 = { dirty: false, running: null, error: '' };
      let timer = 0;
      me2.touch = () => { me2.dirty = true; me2.error = ''; clearTimeout(timer); timer = setTimeout(me2.flush, 800); showStatus(); };
      me2.flush = () => { clearTimeout(timer); return me2.running || (me2.dirty ? (me2.running = go().finally(() => { me2.running = null; showStatus(); })) : Promise.resolve(true)); };
      // its row is going: nothing more is saved for it, even when the save in flight fails
      me2.drop = () => { clearTimeout(timer); Object.assign(me2, { dropped: true, dirty: false, error: '' }); const i = savers.indexOf(me2); if (i >= 0) savers.splice(i, 1); showStatus(); return me2.running; };
      async function go() {
        while (me2.dirty && !me2.dropped) {
          me2.dirty = false;
          me2.error = '';
          showStatus();
          try {
            await save();
            everSaved = true;
            // a "no" from the server that put the old figure back has been said: the next save clears it from the bar
            savers.forEach((x) => { if (x.settled) Object.assign(x, { settled: false, error: '' }); });
          } catch (err) {
            if (me2.dropped) return true;
            // settled: the server has said no, and the old words are back. What was typed meanwhile goes
            // next; either way this save did not happen, so nothing that waits on it goes ahead.
            if (err.settled && me2.dirty) continue;
            if (!err.settled) me2.dirty = true;
            me2.settled = !!err.settled;
            me2.error = friendlyError(err);
            return false;
          }
        }
        return true;
      }
      savers.push(me2);
      return me2;
    }
    function showStatus() {
      const el = s.bar?.status;
      if (!el) return;
      const bad = savers.find(x => x.error), busy = savers.some(x => x.running || x.dirty), why = bad ? '' : s.waiting();
      el.classList.toggle('vs-red', !!bad);
      if (bad) { el.innerHTML = `${esc(bad.error)}${bad.dirty ? ' <button type="button" class="secondary">Try again</button>' : ''}`; el.querySelector('button')?.addEventListener('click', () => s.flush()); }
      else el.textContent = unsavedApproved ? 'Changes not saved yet' : busy ? 'Saving...' : why ? `Not saved yet: ${why}` : everSaved ? 'Saved' : '';
    }

    const logs = new Map(); // one line in the activity log for a run of typing, once it has settled
    function logSoon(key, action, text) {
      clearTimeout(logs.get(key)?.timer);
      const run = () => { clearTimeout(logs.get(key)?.timer); logs.delete(key); logActivity('project', project.id, action, text()); };
      logs.set(key, { run, timer: setTimeout(run, 20000) });
    }

    let priceTimer = 0;
    const s = {
      tab, row, pricing, saver, logSoon, showStatus, lines: null, linesDirty: false,
      flush: () => Promise.all(savers.map(x => x.flush())).then(all => all.every(Boolean)),
      fireLogs: () => [...logs.values()].forEach(l => l.run()),
      // Why something typed is not saved and will not save by itself ('' when there is nothing like that):
      // lines go to the server only once every line is finished, so a half typed price is never one a
      // client could sign, and a new time row waits for its hours.
      waiting() {
        if (unsavedApproved) return 'You have not pressed Save changes';
        if (s.lines && s.linesDirty && s.lines.unfinished()) return s.lines.problem();
        return parts.some(p => p.pending && p.pending()) ? 'A time row has no hours yet, so it is not saved' : '';
      },
      unsaved: () => !!s.waiting() || savers.some(x => x.dirty || x.running),
      errorText: () => savers.find(x => x.error)?.error || 'no answer yet',
      refresh() { [...parts, s.bar].forEach(p => p?.refresh()); },
      priceNow: () => readPrices(row.id), // the server's figures again, after a saved rate, cost or markup
      // time or materials changed: the list line now, the amounts as soon as the server has priced them
      workChanged() {
        drawRow(row);
        s.bar?.refresh();
        clearTimeout(priceTimer);
        if (pricing) priceTimer = setTimeout(() => readPrices(row.id), 400);
      },
    };

    // ----- the title, reason and notes, and the lines that save with them -----
    const words = { title: row.description || '', reason: row.reason || '', notes: row.materials || '', date: row.work_date || '' };
    // Only what was typed here goes to the server (typed: the words changed and not yet saved), so a
    // worksheet left open never writes its old title, reason or notes over newer ones.
    const typed = new Set(), SENT_AS = { title: 'description', reason: 'reason', notes: 'notes', date: 'workDate' };
    const body = (keys) => ({ projectId: project.id, entryId: row.id, type: row.variation_type, ...Object.fromEntries(keys.map(k => [SENT_AS[k], words[k].trim()])) });
    function took(send) {
      if ('description' in send) row.description = send.description;
      if ('reason' in send) row.reason = send.reason || null;
      if ('notes' in send) row.materials = send.notes || null;
      if ('workDate' in send) row.work_date = send.workDate;
    }
    const wordsStop = (send) => (send.description === '' ? 'Give it a title: what is the extra work?' : send.workDate === '' ? 'Pick the date of the work' : '');
    function putBack() {
      Object.assign(words, { title: row.description, reason: row.reason || '', date: row.work_date || '' });
      ['title', 'reason', 'date'].forEach((k) => { typed.delete(k); const box = pane.querySelector(`[data-w="${k}"]`); if (box) { box.value = words[k]; fit(box); } });
    }
    const entry = saver(async () => {
      const keys = [...typed], send = body(keys), stop = wordsStop(send);
      if (stop) throw new Error(stop);
      // The lines go only when they were changed here and every one of them is finished: until then the
      // bar says what is missing (s.waiting). All of them taken off is sent as an empty list.
      const withLines = !!s.lines && s.linesDirty && !s.lines.unfinished();
      if (withLines) {
        Object.assign(send, { lines: s.lines.payload(), markupPercent: s.lines.markup() });
        s.linesDirty = false;
      }
      if (!keys.length && !withLines) return;
      keys.forEach(k => typed.delete(k));
      let d;
      try { d = await api('/.netlify/functions/create-variation', send); } catch (err) {
        if (err.status !== 409) { s.linesDirty ||= withLines; keys.forEach(k => typed.add(k)); throw err; }
        // the client signed it, or it was sent, since this was opened
        showToast(err.message, { error: true });
        if (withLines || fixed) setTimeout(reload); else { if ('notes' in send) row.materials = send.notes || null; putBack(); }
        throw Object.assign(err, { settled: true });
      }
      took(send);
      if (withLines) {
        row.fixed_lines = d.lines || [];
        if (!entry.dirty) s.lines.savedAs(d.lines);
        s.bar.refresh();
        if (!fixed) logSoon('estimate', 'variation_logged', () => `Estimate set on Variation ${row.variation_number || ''}: ${money(linesTotal(row))} ex GST`);
      }
      drawRow(row);
      drawActions();
    });
    // the notes on a quoted one that is not a draft: nothing the client sees, so they save alone
    const notesOnly = saver(async () => {
      const { data, error } = await supabaseClient.from('job_variation_entries').update({ materials: words.notes.trim() || null }).eq('id', row.id).select('id');
      if (error) throw error;
      if (!data.length) throw new Error('The notes could not be saved');
      row.materials = words.notes.trim() || null;
    });
    function edited(what) {
      if (what === 'notes' && fixed && !draft) { notesOnly.touch(); return; }
      if (what in words) typed.add(what);
      if (what === 'lines') { s.linesDirty = true; s.bar?.refresh(); }
      if (!approved) { entry.touch(); return; }
      unsavedApproved = true;
      s.bar.saveBtn.disabled = false;
      showStatus();
    }

    // ----- the page -----
    const who = (row.profiles && row.profiles.full_name) || 'Someone', signed = row.approval_status === 'approved';
    pane.innerHTML = `
      <div class="var-scroll">
        <div class="var-title" data-no-writing-help><button type="button" class="secondary var-back" aria-label="Back to the list">&larr;</button>
          <textarea data-w="title" rows="1" maxlength="300" aria-label="Title" ${canWords ? '' : 'readonly'}>${esc(words.title)}</textarea></div>
        <p class="subtitle var-meta">V${esc(row.variation_number || '')} &middot; ${fixed ? 'Quoted price' : 'Schedule of rates'} ${badgeHtml(row)} ${canWords ? `<input type="date" class="var-date" data-w="date" value="${esc(words.date)}" aria-label="Date of the work" />` : dayText(row.work_date)} &middot; ${esc(who)} &middot; ${signed ? 'signed' : 'not signed'}</p>
        <div class="var-actions"></div>
        <div class="var-state">${stateHtml()}</div>
        <div class="var-words">
          <label>Reason (the client reads this)<textarea data-w="reason" rows="2" ${canWords ? '' : 'readonly'} placeholder="${canWords ? 'e.g. The builder moved the meter after the quote was accepted' : ''}">${esc(words.reason)}</textarea></label>
          <label>Notes (office only)<textarea data-w="notes" rows="2" ${canNotes ? '' : 'readonly'} placeholder="${canNotes ? 'Anything worth knowing. The client never sees these' : ''}">${esc(words.notes)}</textarea></label>
        </div>
        <div class="var-parts"></div>
      </div>`;
    const scroll = pane.querySelector('.var-scroll'), holder = pane.querySelector('.var-parts');
    const fit = (box) => { if (box.tagName !== 'TEXTAREA') return; box.style.height = 'auto'; box.style.height = `${box.scrollHeight + 2}px`; };
    pane.querySelectorAll('[data-w]').forEach((box) => {
      fit(box);
      box.addEventListener('input', () => { words[box.dataset.w] = box.value; fit(box); edited(box.dataset.w); });
      box.addEventListener('change', () => { entry.flush(); notesOnly.flush(); });
      if (box.dataset.w === 'title') box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); box.blur(); } });
    });
    pane.querySelector('.var-back').addEventListener('click', async () => {
      if (!(await leave())) return;
      tab.el.classList.remove('is-open');
      remember(null);
      drawList();
      toTop();
    });
    const parts = [];
    if (fixed && pricing) {
      s.lines = W.linesSection(s, { editable: draft || approved, onEdit: () => edited('lines') });
      parts.push(s.lines);
    } else if (fixed) holder.innerHTML = '<p class="subtitle">Quoted price variation, priced by the office.</p>';
    else {
      parts.push(W.timeSection(s), W.materialSection(s));
      if (pricing && (canEstimate || (row.fixed_lines || []).length)) {
        s.lines = W.linesSection(s, { estimate: true, editable: canEstimate, onEdit: () => edited('lines') });
        const fold = document.createElement('details');
        fold.className = 'vs-sec var-estimate';
        fold.innerHTML = '<summary>Estimate the client signs</summary><p class="subtitle">A guide for the client when they sign. It is still billed on the hours and materials logged above.</p>';
        fold.append(s.lines.el);
        holder.append(parts[0].el, parts[1].el, fold);
      }
    }
    parts.forEach(p => { if (!p.el.isConnected) holder.append(p.el); });
    if (pricing || !fixed) {
      s.bar = W.totalsBar(s, { onMarkup: draft || approved ? (v) => s.lines.setMarkup(v) : null, save: approved });
      pane.append(s.bar.el);
      s.bar.saveBtn?.addEventListener('click', () => saveApproved(s.bar.saveBtn));
      if (fixed) s.bar.el.addEventListener('change', () => entry.flush());
    }
    wireValidUntil(pane.querySelector('.var-state'), project, () => ({ kind: 'variation', row }), reload);
    pane.querySelector('.var-approved-on')?.addEventListener('input', () => edited('approved on'));

    // How a quoted one stands with the client: when it was sent, how it was approved, why it was declined.
    function stateHtml() {
      if (!fixed) return '';
      const line = (html, red) => `<p class="subtitle"${red ? ' style="color:var(--red);"' : ''}>${html}</p>`, state = approvalOf(row);
      const stage = `It is now a stage on the job${row.status === 'billed' ? ' and has been invoiced' : ', invoice it from Invoice project'}.`;
      const byHand = row.approval_method && row.approval_method !== 'online';
      return [
        state === 'declined' ? line(`${approvalProofHtml(row)} It won't go on an invoice.`, true) : '',
        state === 'sent' ? line(`Sent ${dayText(row.sent_at || row.created_at)}, waiting for the client to sign.${pricing ? ' It is locked while they have it: Change it takes it back to a draft.' : ''}`) : '',
        validUntilHtml(row, row.id, pricing),
        state === 'approved' ? line(byHand ? `${approvalProofHtml(row)} ${stage}` : `Signed by ${esc(row.signed_by_name || '')}${row.on_site_by ? ' on site' : ''} on ${dayText(row.approved_at)}. ${stage}`) : '',
        state === 'approved' && row.changed_after_approval_at ? line(`Changed after approval on ${dayText(row.changed_after_approval_at)}.`) : '',
        approved && pricing ? `<label class="var-on">Approved on <input type="date" class="var-approved-on" max="${sydneyDay()}" value="${row.approved_at ? sydneyDay(row.approved_at) : ''}" /></label>${line('Save changes gives its stage on the job the new price. It cannot go below what has already been invoiced on it.')}` : '',
      ].join('');
    }

    // An approved one: its stage takes the new price in one step on the server, then the whole job loads again.
    // Its lines go only when they were changed: changed words alone leave the price as the client signed it.
    // A line's note is the office's own: it is saved on the line where it sits and never prices anything again.
    const notesNow = () => s.lines.payload().map(l => l.note || '');
    const linesNow = () => JSON.stringify([s.lines.payload().map(({ note, ...l }) => l), s.lines.markup()]);
    const before = approved && pricing ? linesNow() : '', notesBefore = approved && pricing ? JSON.stringify(notesNow()) : '';
    async function saveApproved(btn) {
      const on = pane.querySelector('.var-approved-on').value, keys = [...typed], repriced = linesNow() !== before;
      const noted = !repriced && JSON.stringify(notesNow()) !== notesBefore;
      const send = { ...body(keys), changeApproved: true, ...(repriced ? { lines: s.lines.payload(), markupPercent: s.lines.markup() } : noted ? { lineNotes: notesNow() } : {}) };
      const stop = wordsStop(send) || (send.reason === '' ? 'Add the reason, so the client knows why' : '') || (repriced || s.lines.unfinished() ? s.lines.problem() : '') || (/^\d{4}-\d\d-\d\d$/.test(on) ? '' : 'Pick the day it was approved');
      if (stop) { showToast(stop, { error: true }); return; }
      pane.inert = true; // nothing typed while it saves: the page loads again after it
      try {
        await whileBar(btn, async () => {
          if (keys.length || repriced || noted) await api('/.netlify/functions/create-variation', send);
          if (on !== (row.approved_at ? sydneyDay(row.approved_at) : '')) await api('/.netlify/functions/approval-actions', { kind: 'variation', id: row.id, action: 'set_approved_on', approvedOn: on });
          await notesOnly.flush();
        });
        unsavedApproved = false;
        location.reload();
      } catch (err) { pane.inert = false; showToast(friendlyError(err), { error: true, ms: 8000 }); }
    }

    // ----- the buttons -----
    // Nothing goes to the client half typed: what is on screen is saved first, and a quoted one is whole.
    // everything typed is saved, or a toast says why it is not
    async function allSaved() {
      const why = (await s.flush()) ? s.waiting() : `Not saved yet: ${s.errorText()}`;
      if (why) showToast(why, { error: true });
      return !why;
    }
    async function readyToSend() {
      if (!(await allSaved())) return false;
      const stop = draft && pricing ? s.lines.problem() || (row.reason ? '' : 'Add the reason, so the client knows why') : '';
      if (stop) showToast(stop, { error: true });
      return !stop;
    }
    // only(query): the state it must still be in. A page left open cannot undo what happened since
    // (a signature, or someone taking it back to a draft): no row changes, and the page loads again.
    async function update(values, log, only = q => q) {
      if (!(await allSaved())) return;
      const { data, error } = await only(supabaseClient.from('job_variation_entries').update(values).eq('id', row.id)).select('id');
      if (error) { showToast(friendlyError(error), { error: true }); return; }
      if (!data.length) { showToast('This variation has changed since it was opened, so nothing was done. Here it is as it stands now.', { error: true }); await reload(); return; }
      if (log) await logActivity('project', project.id, 'variation_sent', log);
      await reload();
    }
    const setStatus = (status) => update({ status, status_changed_by: me.id, status_changed_at: new Date().toISOString() });
    const approval = (mode) => async () => {
      if (await readyToSend()) openApprovalPanel({ kind: 'variation', mode, project, entry: row, onDone: mode === 'approve' ? async () => location.reload() /* it is now a stage: the whole job loads again */ : reload });
    };
    const link = `${shareOrigin()}/quote.html?variation=${row.variation_token}`;
    const makePdf = () => openPdfViewer(row.pdf_path, `${projectRef(project)} - Variation ${row.variation_number || ''}`, { projectId: project.id, folder: 'Variations' });

    // [words, what it does (or an address), kind]; kind 'wait' holds the menu open while it works
    function menuItems() {
      const items = [], waiting = fixed && !['approved', 'declined'].includes(approvalOf(row));
      if (pricing && fixed) {
        if (waiting) items.push(['Mark approved...', approval('approve')], ['Mark declined...', approval('decline')]);
        if (draft) items.push(["I've sent it myself", async () => { if (await readyToSend()) await update({ approval_status: 'sent', sent_at: new Date().toISOString() }, `Variation sent to the client: ${row.description}`, q => q.or('approval_status.is.null,approval_status.eq.draft')); }]);
        if (row.pdf_path) items.push(['View PDF', makePdf]);
        items.push([row.pdf_path ? 'Make the PDF again' : 'Make PDF', async () => {
          if (!(await allSaved())) return;
          pane.inert = true; // the worksheet is drawn again after it: nothing typed meanwhile to lose
          try { await makeVariationPdf(row.id); } finally { pane.inert = false; }
          await reload();
        }, 'wait']);
        items.push([approved ? 'View approved copy' : 'Preview as client', link]);
        items.push(['Copy link', async () => { try { await navigator.clipboard.writeText(link); showToast('Link copied'); } catch (e) { prompt('Copy this link:', link); } }]);
        if (approvalOf(row) === 'declined' && !row.expired) items.push(['Reopen', () => reopenDeclined('variation', row.id, reload)]);
      }
      if (pricing && !fixed) {
        if (row.status !== 'no_charge') items.push(['No charge', () => setStatus('no_charge')]);
        if (row.status !== 'billed') items.push(['Mark billed', () => setStatus('billed')]);
        if (row.status !== 'to_bill') items.push(['Reopen', () => setStatus('to_bill')]);
      }
      items.push(['Activity', openActivity]);
      if (pricing ? row.approval_status !== 'approved' : mine && !fixed) items.push(['Delete (hold)', removeIt, 'hold']);
      return items;
    }
    async function removeIt() {
      await s.flush(); // if the delete fails, what was typed is not lost with it
      [...savers].forEach(x => x.drop());
      unsavedApproved = false;
      try {
        await api('/.netlify/functions/delete-variation', { id: row.id });
        logs.forEach(l => clearTimeout(l.timer));
        tab.sheet = null;
        tab.openId = null;
        showToast('Variation deleted. Any Stock on it went back into stock');
      } catch (err) { showToast(friendlyError(err), { error: true }); }
      await reload();
    }

    let drawn = '';
    function drawActions() {
      const el = pane.querySelector('.var-actions'), state = approvalOf(row);
      const own = [
        pricing && fixed && !['approved', 'declined'].includes(state) ? `<button type="button" class="${state === 'sent' ? 'secondary ' : ''}var-email">${state === 'sent' ? 'Resend to client...' : 'Email to client...'}</button>` : '',
        pricing && fixed && state === 'sent' ? '<button type="button" class="var-change">Change it</button>' : '',
        pricing && !fixed && row.status === 'to_bill' ? '<button type="button" class="secondary var-invoice">Add to an invoice</button>' : '',
      ].join('');
      const html = `<div class="var-sign">${variationSignHtml(row, pricing)}</div>${own}<button type="button" class="secondary var-more" aria-haspopup="menu">More &#9662;</button>`;
      if (html === drawn) return;
      drawn = html;
      el.innerHTML = html;
      const on = (cls, fn) => el.querySelector(cls)?.addEventListener('click', fn);
      // nothing can be typed between the save and the PDF the client gets (the composer covers the page after that)
      on('.var-email', async (e) => {
        const b = e.currentTarget;
        pane.inert = true;
        try { if (await readyToSend()) await sendFixedVariationEmail(project, row, reload, b.isConnected ? b : el.querySelector('.var-email')); } finally { pane.inert = false; }
      });
      on('.var-change', () => { if (confirm('Take this back to a draft? The client cannot sign it until you send it again.')) update({ approval_status: 'draft' }, null, q => q.eq('approval_status', 'sent')); });
      on('.var-invoice', async () => { if (await allSaved()) loadInvoiceClaim().then(() => openInvoiceProjectPanel(project, pricing, { variationsOnly: true })).catch(err => showToast(friendlyError(err), { error: true })); });
      on('.var-more', openMenu);
      on('.var-fixed-pdf', makePdf);
      wireVariationSign(el, { project, rowById, reload, openEditor: openEstimate, sendEmail: sendFixedVariationEmail }); // js/variation-sign.js (item 147)
    }
    // the sign box's own buttons send it to the client too: they wait for what was typed to save
    pane.querySelector('.var-actions').addEventListener('click', async (e) => {
      const cls = ['var-sign-here', 'var-sor-email'].find(c => e.target.classList.contains(c));
      if (!cls || e.target.dataset.go) return;
      e.stopPropagation();
      if (!(await readyToSend())) return;
      const btn = pane.querySelector(`.var-actions .${cls}`);
      btn.dataset.go = '1';
      btn.click();
      delete btn.dataset.go;
    }, true);

    function openEstimate() {
      const fold = pane.querySelector('.var-estimate');
      if (!fold) return;
      fold.open = true;
      fold.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    // the More menu grows from its button (docs/MOTION.md, origin-aware menu)
    function openMenu(e) {
      s.flush();
      const btn = e.currentTarget, open = pane.querySelector('.var-menu');
      if (open) { open.close(); return; }
      const menu = document.createElement('div');
      menu.className = 'var-menu te-grow';
      const items = menuItems();
      menu.innerHTML = items.map(([text, act, kind], i) => (typeof act === 'string' ? `<a href="${esc(act)}" target="_blank" data-i="${i}">${text}</a>` : `<button type="button" data-i="${i}"${kind === 'hold' ? ' class="vs-red" title="Hold to delete it. Any Stock on it goes back into stock"' : ''}>${text}</button>`)).join('');
      btn.after(menu);
      menu.style.top = `${btn.offsetTop + btn.offsetHeight + 4}px`;
      menu.style.left = `${Math.max(0, Math.min(btn.offsetLeft, btn.parentElement.clientWidth - menu.offsetWidth))}px`;
      const r = btn.getBoundingClientRect();
      growFrom(menu, r.left + r.width / 2, r.bottom);
      const outside = (ev) => { if (ev.type === 'keydown' ? ev.key === 'Escape' : !menu.contains(ev.target) && !btn.contains(ev.target)) menu.close(); };
      menu.close = () => { menu.remove(); document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', outside); };
      document.addEventListener('pointerdown', outside);
      document.addEventListener('keydown', outside);
      menu.querySelectorAll('[data-i]').forEach((b) => {
        const [, act, kind] = items[b.dataset.i];
        if (kind === 'hold') { holdToConfirm(b, () => { menu.close(); act(); }); return; }
        b.addEventListener('click', async () => {
          if (typeof act === 'string') { menu.close(); return; }
          try { if (kind === 'wait') await whileBar(b, act); else { menu.close(); await act(); } } catch (err) { showToast(friendlyError(err), { error: true }); }
          menu.close();
        });
      });
    }
    drawActions();
    return s;
  }

  // The job's Activity log is not beside this tab: More opens it as a panel over the right hand side.
  function openActivity() {
    const layout = document.querySelector('.job-tab-layout');
    layout.classList.add('var-log-open');
    layout.querySelector('.job-activity-sidebar .te-tile:not(.open) .ht-toggle')?.click(); // a phone keeps it as a closed line (js/tiles.js)
    if (layout.querySelector('.var-log-close')) return;
    layout.querySelector('.job-activity-sidebar').insertAdjacentHTML('afterbegin', '<button type="button" class="secondary var-log-close">Close</button>');
    layout.querySelector('.var-log-close').addEventListener('click', () => layout.classList.remove('var-log-open'));
  }

  window.mountVariationsTab = mountVariationsTab;
})();
