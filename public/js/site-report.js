// The Site report (backlog item 151): what I did, what I used and what is left to do, asked once
// at clock-out on a job and from the Site report buttons on My Day and the job page. It replaces the
// clock-out note box and the "Did you take any stock?" popup (the old js/used-stock.js).
//
//   openSiteReportPanel({ projectId, jobLabel, reportDate, onDone, gear })
//     gear: opened from Gear used on the job page (item 197): part 2 first, parts 1 and 3 folded, Save and
//     keep adding (what Later does: kept on this phone for clock-out) and a one second hold to save it.
//     Say it (js/say-it.js) or type it, then "Sort it out" (netlify/functions/site-report-read.js) fills the
//     three parts; the person checks them and saves. Part 2 has its own box, Say it, Photo and tiles
//     (item 202, js/gear-tiles.js): all of them end in addLine, and only what is not clear is asked. Each used line has
//     its own place: a van, the Warehouse or Bought for this job. A part not in Stock is a name and a
//     number. "Left there?" is only asked when the app has a count of that part at that place, and
//     cable from Stock asks which drum, as before. A photo of the label adds a part (js/stock-scan.js).
//   maybeAskSiteReport(entry, project, { signedOff })
//     called by openClockOutModal (js/supabase-client.js) after a clock-out on a job. signedOff: the sign-off
//     (js/job-wrapup.js) has asked for the report already, so only gear not saved yet is asked about.
//   startSiteReportCombine(projectId, day)
//     item 169: after every save, and from the job's Site reports card, starts the read of the
//     day's reports together (netlify/functions/site-report-combine-background.js).
//
// Saves through the site_report_save database function (one step: Stock POs costed to the job,
// tasks for what is left, the report row), then stock_flag_low for anything flagged Running low.
// Loaded on demand by loadSiteReport (js/supabase-client.js). A half-written report is kept on the
// phone (localStorage) until it saves.
const SITE_REPORT_PLACE_KEY = 'teops-used-stock-source';
const SITE_REPORT_RECENT_KEY = 'teops-used-stock-recent';
const siteReportDraftKey = (projectId, day) => `teops-site-report:${projectId}:${day}`;
const siteReportDayLabel = (day) => new Date(day + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });

async function siteReportCall(body) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const res = await fetch('/.netlify/functions/site-report-read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(data.error || 'That did not work. Try again.');
  return data;
}

// Item 169: starts the read of a day's reports together (site-report-combine-background.js). It
// answers at once and works on its own; nothing happens unless two or more reports are on the day.
async function startSiteReportCombine(projectId, day) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) return;
  await fetch('/.netlify/functions/site-report-combine-background', {
    method: 'POST',
    keepalive: true,   // still sent when the page moves on straight after a clock-out
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ projectId, day }),
  }).catch(() => {});
}

// After a clock-out on a job. A do and charge job asks every time until someone on the crew has
// written the day's report; a quoted job asks once a day. A crewmate's report is shown once.
async function maybeAskSiteReport(entry, project, { signedOff = false } = {}) {
  if (!entry || !entry.project_id || !project || !project.job_number) return;
  // Gear added with Gear used and not saved yet is always asked about, or it would never be costed (item 197).
  // It is kept under the day it was added: a shift ended after midnight or the next morning asks for that day.
  const waiting = (d) => {
    const { lines = [], low = [], asks = [], gearText, kept, work, left } = lsGet(siteReportDraftKey(entry.project_id, d), null) || {};
    return lines.length > 0 || low.length > 0 || asks.length > 0 || !!gearText || !!(kept && (work || left));
  };
  const today = sydneyDateKey(new Date()), began = entry.clock_in ? sydneyDateKey(new Date(entry.clock_in)) : today;
  const day = waiting(began) ? began : today;
  const unsaved = waiting(day);
  if (signedOff && !unsaved) return; // the sign-off has already asked for it (item 218)
  const { data: rows } = await supabaseClient.from('site_reports').select('staff_id').eq('project_id', entry.project_id).eq('report_date', day);
  const reports = rows || [];
  if (!unsaved && reports.some(r => r.staff_id === entry.staff_id)) return;
  const key = `teops-site-report-asked:${entry.project_id}:${day}`;
  const required = project.proposal_template === 'direct_job' && !reports.length;
  if (!unsaved && !required && lsGet(key, null)) return;
  lsSet(key, 1);
  // resolves when the panel closes, so the caller can carry on after it
  await new Promise(resolve => openSiteReportPanel({ projectId: entry.project_id, jobLabel: projectRef(project), reportDate: day, onDone: resolve }).catch(resolve));
}

async function openSiteReportPanel({ projectId, jobLabel, reportDate, onDone, gear = false } = {}) {
  // one report at a time: a second call (a double tap) hands straight back
  if (openSiteReportPanel.open) { if (onDone) await onDone(null); return; }
  openSiteReportPanel.open = true;
  try { await siteReportPanel({ projectId, jobLabel, reportDate, onDone, gear }); }
  catch (err) { openSiteReportPanel.open = false; throw err; }
}

async function siteReportPanel({ projectId, jobLabel, reportDate, onDone, gear }) {
  const day = reportDate || sydneyDateKey(new Date());
  const { data: { user } } = await supabaseClient.auth.getUser();
  // The tiles and the microphone are extras: on bad signal the report opens without them, and they load when used
  const loadGear = () => loadJsOnce('/js/gear-tiles.js?v=2', () => !!window.gearTiles).then(() => gearTiles.ready());
  const loadSay = () => loadJsOnce('/js/say-it.js?v=1', () => !!window.sayIt);
  let gearOn = false;
  await Promise.all([loadStockKinds(), loadSay().catch(() => {}), loadGear().then(() => { gearOn = true; }, () => {}), gear && loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function')]);
  const [vehicles, { data: materials }, { data: mine }, { data: others }] = await Promise.all([
    stockVehicles(),
    supabaseClient.from('materials').select('id, name, is_consumable, pack_label, needs_price, kind, pack_qty').order('name'),
    supabaseClient.from('fleet_vehicles').select('id').eq('assigned_staff_id', user.id).eq('holds_stock', true).limit(1).maybeSingle(),
    supabaseClient.from('site_reports').select('work_done, staff_id, profiles(full_name)').eq('project_id', projectId).eq('report_date', day).order('created_at'),
  ]);
  const allMats = materials || [];
  const consumables = allMats.filter(m => m.is_consumable);
  const matById = (id) => allMats.find(m => m.id === id);

  // Places: each van that holds stock, the Warehouse, and Bought for this job.
  const places = [
    ...vehicles.map(v => ({ key: 'v:' + v.id, source: 'vehicle', vehicleId: v.id, label: v.vehicle_name || v.rego || 'Van' })),
    { key: 'w', source: 'warehouse', vehicleId: null, label: 'Warehouse' },
    { key: 'b', source: 'bought', vehicleId: null, label: 'Bought for this job' },
  ];
  const placeOf = (key) => places.find(p => p.key === key) || places.find(p => p.key === 'w');
  const saved = lsGet(SITE_REPORT_PLACE_KEY, null);
  const savedKey = saved && (saved.type === 'vehicle' ? 'v:' + saved.vehicleId : saved.type === 'warehouse' ? 'w' : null);
  const myVanKey = mine && mine.id && places.some(p => p.key === 'v:' + mine.id) ? 'v:' + mine.id : null;
  // The stock place a line goes to when nobody said where it came from: my van, else the last one used.
  const homeKey = myVanKey || (places.some(p => p.key === savedKey) ? savedKey : 'w');
  let placeKey = homeKey;
  const counts = {};   // place key -> { material id: count }
  async function countsAt(key) {
    const p = placeOf(key);
    if (p.source === 'bought') return {};
    if (!counts[key]) counts[key] = await loadPlaceCounts(p.source, p.vehicleId);
    return counts[key];
  }

  // A used line: { materialId, newName, name, qty, unit, place, left, leftTouched, check }
  // plus, for cable out of Stock: { cable: true, unitId, drumLeft, pending } (pending: drum not picked yet).
  let lines = [];
  // A part said or typed that is not clear yet (size, cores, how many, which one): { words, name, materialId,
  // type, picks, qty, unit, place }. It is asked about under the box, and is a line once it is answered.
  let asks = [];
  let savedReport = null;   // set once the report has saved, so nothing saves twice
  const low = new Set();
  const draft = lsGet(siteReportDraftKey(projectId, day), null);
  const kept = gear || !!(draft && draft.kept);
  // Made once per report and kept with the draft: a save sent twice (the reply lost on bad
  // reception) is answered with the first save, so stock is never taken twice.
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ (Math.random() * 16) >> (c / 4)).toString(16)));
  const clientId = (draft && draft.clientId) || newId();
  const bigBtn = STOCK_BIG_BTN;
  const othersHtml = (others || []).length ? `
    <div id="sr-others" style="padding:8px 10px; background:var(--surface-2); border-radius:8px; margin-bottom:10px; font-size:13px;">
      ${(others || []).map(o => `<div><strong>${escapeHtml((o.profiles && o.profiles.full_name) || 'Someone')}</strong> wrote: ${escapeHtml(o.work_done.length > 160 ? o.work_done.slice(0, 160) + '...' : o.work_done)}</div>`).join('')}
      <button type="button" class="secondary" id="sr-nothing" style="margin-top:8px; width:100%; ${bigBtn}">That covers it, nothing to add</button>
    </div>` : '';

  const SAVE = gear ? 'Hold to save and complete report' : 'Save report';
  const part1 = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <label style="margin:0;">${gear ? '' : '1. What did you do?'}</label>
      <button type="button" class="secondary" id="sr-say" style="${bigBtn}">&#127908; Say it</button>
    </div>
    <textarea id="sr-work" rows="4" style="margin-top:6px;" placeholder="What you found, what you did, what you used, what is left. e.g. Pool RCBO was tripping, replaced it with a 20A from the van, tested and left working. Need to come back and fit the cover."></textarea>
    <button type="button" class="secondary" id="sr-sort" style="width:100%; margin-top:6px; ${bigBtn}">Sort it out</button>
    <div id="sr-ask"></div>`;
  const part2 = `
    <label style="margin-top:14px;">2. What did you use?</label>
    <textarea id="sr-search" rows="2" data-no-writing-help placeholder="Type it how you would say it, e.g. 18 m of 6 mm 4 core, two 20 amp RCBOs" autocomplete="off" style="min-height:0;"></textarea>
    <div id="sr-results"></div>
    <div style="display:flex; gap:8px; margin-top:8px;">
      <button type="button" id="sr-gear-say" style="flex:1; justify-content:center; min-height:52px; font-size:16px;">&#127908; Say it</button>
      <button type="button" id="sr-photo" style="flex:1; justify-content:center; min-height:52px; font-size:16px;">&#128247; Photo</button>
    </div>
    <div style="display:flex; align-items:center; gap:8px; margin-top:8px;"><span class="subtitle" style="margin:0; flex:none;">From</span><div id="sr-places" style="flex:1; display:flex; gap:6px; flex-wrap:wrap;"></div></div>
    <div id="sr-gear-msg"></div>
    <div id="sr-asks"></div>
    ${gear ? '<h3 id="sr-so-far" style="margin:14px 0 0; font-size:15px;">On the report so far</h3>' : ''}
    <div id="sr-lines" style="margin-top:8px;"></div>
    <label id="sr-none-row" style="display:flex; align-items:center; gap:8px; font-weight:400; min-height:44px;">
      <input type="checkbox" id="sr-none" style="width:22px; height:22px;" /> No parts used
    </label>
    <details id="sr-tiles" style="border-top:1px solid var(--border); border-bottom:1px solid var(--border);"><summary style="display:flex; justify-content:space-between; align-items:center; gap:10px; min-height:48px; cursor:pointer; font-size:15px;">Or pick from a list<span class="subtitle" style="margin:0;">Conduit, cable, RCBO... &#9662;</span></summary>
      <div style="padding-bottom:12px;"></div></details>
    ${consumables.length ? `
    <details style="margin-top:4px;"><summary class="subtitle" style="cursor:pointer;">Anything running low? (zip ties, saddles, tape...)</summary>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
        ${consumables.map(c => `<button type="button" class="secondary btn-sm sr-low" data-id="${c.id}">${escapeHtml(c.name)}${c.pack_label ? ' <span class="subtitle">(' + escapeHtml(c.pack_label) + ')</span>' : ''}</button>`).join('')}
      </div>
    </details>` : ''}`;
  const part3 = `
    ${gear ? '' : '<label style="margin-top:14px;">3. Anything left to do?</label>'}
    <textarea id="sr-left" rows="2" placeholder="One per line. Each becomes a task on the job."></textarea>`;
  const fold = (n, title, body) => `
    <details id="sr-fold-${n}" style="border-top:1px solid var(--border);"><summary style="display:flex; justify-content:space-between; align-items:center; gap:10px; min-height:48px; cursor:pointer; font-size:15px;">${title}<span class="subtitle" style="margin:0;">At clock-out, or now &#9662;</span></summary>
      <div style="padding-bottom:12px;">${body}</div></details>`;
  const overlay = openModal(`
    <h2 style="margin-bottom:2px;">Site report: ${escapeHtml(jobLabel || 'this job')}</h2>
    <p class="subtitle" style="margin-bottom:10px;">${escapeHtml(siteReportDayLabel(day))}${gear ? '' : '. Say it all in one go and it is sorted for you, or type it.'}</p>
    ${gear ? `${part2}<div style="margin-top:14px;">${fold(1, '1. What did you do?', othersHtml + part1)}${fold(3, '3. Anything left to do?', part3)}</div>
    <button type="button" id="sr-later" style="width:100%; justify-content:center; margin-top:14px; ${bigBtn}">Save and keep adding</button>
    <button type="button" class="secondary" id="sr-save" title="Hold for one second" style="width:100%; justify-content:center; margin-top:8px; ${bigBtn}">${SAVE}</button>` : `
    ${othersHtml}${part1}
${part2}
${part3}

    <div style="margin-top:14px; display:flex; gap:8px;">
      <button id="sr-save" style="flex:1; ${bigBtn}">${SAVE}</button>
      <button type="button" class="secondary" id="sr-later" style="${bigBtn}">Later</button>
    </div>`}
    <div id="sr-msg"></div>`, { maxWidth: 560 });

  const q = (sel) => overlay.querySelector(sel);
  const msg = (html) => { q('#sr-msg').innerHTML = html ? `<div class="error-box">${html}</div>` : ''; };
  const close = async (result) => { overlay.remove(); openSiteReportPanel.open = false; if (onDone) await onDone(result || null); };
  const saveDraft = () => lsSet(siteReportDraftKey(projectId, day), { clientId, work: q('#sr-work').value, left: q('#sr-left').value, lines, asks, gearText: q('#sr-search').value.trim(), gearWait, spoken, none: q('#sr-none').checked, low: [...low], kept }); // kept: something was put on it from Gear used

  function renderPlaces() {
    q('#sr-places').innerHTML = places.map(p => `<button type="button" class="${p.key === placeKey ? '' : 'secondary'} sr-place" data-key="${escapeHtml(p.key)}" style="${bigBtn} flex:1 1 28%; justify-content:center; text-align:center; padding:6px; font-size:13px;">${escapeHtml(p.label)}</button>`).join('');
    q('#sr-places').querySelectorAll('.sr-place').forEach(b => b.addEventListener('click', () => { placeKey = b.dataset.key; renderPlaces(); q('#sr-photo').style.display = placeOf(placeKey).source === 'bought' ? 'none' : ''; }));
  }

  // Cable out of Stock comes off one drum: ask which, then how many metres are left on it.
  async function pickDrum(line) {
    const p = placeOf(line.place);
    const m = matById(line.materialId);
    const units = await loadDrums({ materialIds: [m.id], loc: p.source, vehicleId: p.vehicleId });
    const pick = await openDrumPickPanel({ material: m, units: units.filter(u => !lines.some(l => l !== line && l.unitId && l.unitId === u.id)), placeLabel: p.label });
    if (!pick) return false;
    line.unitId = pick.unitId; line.drumLeft = pick.qtyLeft; line.pending = false;
    line.left = line.qty ? Math.max(0, Math.round((pick.qtyLeft - line.qty) * 100) / 100) : null;
    return true;
  }
  const isStockCable = (m, key) => !!m && stockIsDrumItem(m) && placeOf(key).source !== 'bought';

  async function addLine({ materialId = null, newName = null, qty = 1, unit = '', place = placeKey, check = false }) {
    const m = materialId ? matById(materialId) : null;
    if (m && isStockCable(m, place)) {
      lines.push({ materialId: m.id, name: m.name, cable: true, pending: true, unitId: null, drumLeft: null, left: null, qty: qty || null, unit: 'm', place, check });
      return lines[lines.length - 1];
    }
    const found = lines.find(l => !l.cable && l.place === place && (m ? l.materialId === m.id : !l.materialId && l.name.toLowerCase() === String(newName).toLowerCase()));
    if (found) { found.qty += qty || 1; found.leftTouched = false; return found; }
    lines.push({ materialId: m ? m.id : null, newName: m ? null : newName, name: m ? m.name : newName, qty: qty || 1, unit: m && m.kind === 'cable' ? 'm' : unit, place, left: null, leftTouched: false, check });
    if (m) lsSet(SITE_REPORT_RECENT_KEY, [m.id, ...lsGet(SITE_REPORT_RECENT_KEY, []).filter(id => id !== m.id)].slice(0, 10));
    return lines[lines.length - 1];
  }

  // A part tapped in the list, picked on the tiles or answered: always one addLine, then the drum if it needs one.
  // False when the drum question was backed out of: nothing went on.
  async function addPart({ materialId = null, newName = null, qty = 1, unit = '', place }) {
    const line = await addLine({ materialId, newName, qty, unit, place });
    if (line.pending && !(await pickDrum(line))) { lines = lines.filter(l => l !== line); return false; }
    redrawTiles();
    await renderLines();
    return true;
  }
  const gearOpts = {
    stock: () => allMats, counts: countsAt, place: () => placeKey, places: () => places, add: addPart,
    onReport: () => lines.filter(l => l.materialId).map(l => l.materialId),
    recent: () => lsGet(SITE_REPORT_RECENT_KEY, []).map(id => matById(id)).filter(m => m && !m.is_consumable).slice(0, 5),
  };
  let redrawTiles = () => {};
  function drawTiles() { redrawTiles = gearTiles.list(q('#sr-tiles > div'), gearOpts); }
  async function needGear() {
    if (gearOn) return;
    await loadGear();
    gearOn = true;
    drawTiles(); renderAsks();
  }

  // The gear box: Stock items that match as it is typed, and one button that adds what is there
  function renderResults(text) {
    const el = q('#sr-results');
    const query = text.trim().toLowerCase();
    if (query.length < 2) { el.innerHTML = ''; return; }
    const list = allMats.filter(m => matchesAllWords(m.name, query)).slice(0, 6);
    const exact = allMats.some(m => m.name.toLowerCase() === query);
    el.innerHTML = `<div style="display:flex; flex-direction:column; gap:4px; margin-top:4px;">
        ${list.map(m => `<button type="button" class="secondary sr-pick" data-id="${m.id}" style="text-align:left; ${bigBtn}">${escapeHtml(m.name)}</button>`).join('')}
        ${exact ? '' : `<button type="button" class="sr-new" style="text-align:left; ${bigBtn}">+ Add ${onePart(text) ? `&ldquo;${escapeHtml(text.trim())}&rdquo;${list.length || (gearOn && gearWords.typeOf(text)) ? '' : ' (not in Stock yet, that is fine)'}` : 'what I typed'}</button>`}
      </div>`;
    const emptied = () => { q('#sr-search').value = ''; renderResults(''); };
    el.querySelectorAll('.sr-pick').forEach(b => b.addEventListener('click', () => { emptied(); addPart({ materialId: b.dataset.id, place: placeKey }); }));
    const nb = el.querySelector('.sr-new');
    if (nb) nb.addEventListener('click', addTyped);
  }
  // One part's name and nothing else ("weatherproof enclosure"): it goes on as typed, the way it always has
  const onePart = (text) => { if (!gearOn) return !/\d/.test(text); const parts = gearWords.split(text); return parts.length === 1 && !parts[0].qty; };

  // What is in the box, onto the report. Words the tiles know are read here; anything else goes to the same
  // sorter as part 1, and only the parts it finds are used. No signal: the words stay, and go in when it is back.
  // Spoken words always go to the sorter unless the tiles know them all: nobody has read them yet.
  let gearWait = !!(draft && draft.gearWait), spoken = !!(draft && draft.spoken), sorting = false;
  const placeOfUse = (source, other) => (source === 'bought' ? 'b' : source === 'warehouse' ? 'w' : source === 'van' && placeOf(other).source !== 'vehicle' ? homeKey : other);
  async function addTyped() {
    const box = q('#sr-search'), said = box.value.trim(), place = placeKey;
    if (!said || sorting || savedReport) return;
    const gearMsg = (html) => { q('#sr-gear-msg').innerHTML = html ? `<div class="warning-box" style="margin-top:8px; font-size:13px;">${html}</div>` : ''; };
    if (!gearOn && !spoken && onePart(said)) { box.value = ''; renderResults(''); await addPart({ newName: said, place }); return; }
    sorting = true; box.readOnly = true; gearMsg('');
    gearWait = true; saveDraft(); // closed while it is being sorted: it is sorted when the report is next open
    q('#sr-results').innerHTML = `<button type="button" disabled style="${bigBtn} margin-top:4px;">Sorting...</button>`;
    let more = false;
    try {
      await needGear();
      const parts = gearWords.split(said), known = gearWords.clear(parts);
      let found;
      if (known) found = gearWords.settle(parts.map(p => ({ name: p.words, material_id: null, quantity: p.qty, unit: p.unit, source: 'unknown' })), said, allMats);
      else if (!spoken && onePart(said) && !parts[0].type) found = [{ materialId: null, name: said, type: null, picks: {}, qty: 1, unit: '', source: 'unknown' }];
      else {
        const { report } = await siteReportCall({ action: 'sort', projectId, said });
        found = gearWords.settle(report.used, said, allMats);
      }
      if (!found.length) { gearWait = false; gearMsg('Could not find a part in that. Say what it is and how many, or pick it from the list.'); saveDraft(); return; }
      const ready = [];
      for (const u of found) {
        const ask = { ...u, words: gearWords.titled(u, known), place: placeOfUse(u.source, place) };
        ready.push([ask, await gearTiles.settled(ask, gearOpts)]);
      }
      if (!overlay.isConnected) return;
      for (const [ask, as] of ready) {
        if (as) await addLine({ ...as, qty: ask.qty, unit: ask.type === 'cable' ? 'm' : ask.unit, place: ask.place });
        else asks.push({ ...ask, again: false }); // asked now, so nothing added later answers it
      }
      gearWait = false;
      box.value = box.value.trim().startsWith(said) ? box.value.trim().slice(said.length).trim() : ''; // words said while this was sorting go next
      more = !!box.value;
      if (!more) spoken = false;
      redrawTiles(); renderAsks();
      await renderLines();
    } catch (err) {
      if (!overlay.isConnected) return;
      gearWait = !navigator.onLine || err instanceof TypeError || !gearOn;
      gearMsg(gearWait ? 'No signal: your words are kept here and go on by themselves when it is back. The list works without it.' : `${escapeHtml(friendlyError(err))} Your words are still in the box. Tap the part, or pick it from the list.`);
      saveDraft();
    } finally {
      sorting = false; box.readOnly = false;
      renderResults(box.value);
    }
    if (more) await addTyped();
  }
  // Bad reception often never shows as offline, so it is tried again every 15 seconds as well
  const again = () => {
    if (!overlay.isConnected) { window.removeEventListener('online', again); clearInterval(retry); return; }
    if (gearWait && !sorting) addTyped();
  };
  const retry = setInterval(() => { if (!document.hidden && navigator.onLine !== false) again(); }, 15000);
  window.addEventListener('online', again);

  function renderAsks() {
    q('#sr-asks').innerHTML = '';
    asks.forEach(ask => {
      const el = document.createElement('div');
      q('#sr-asks').append(el);
      const gone = async () => { asks = asks.filter(a => a !== ask); el.remove(); await renderLines(); };
      if (gearOn) { gearTiles.card(el, ask, { ...gearOpts, places: null, drop: gone, add: async (as) => { const on = await addPart({ ...as, place: ask.place }); if (on) await gone(); return on; } }); return; }
      el.innerHTML = `<div class="warning-box" style="margin-top:8px; font-size:13px;">${escapeHtml(ask.words)}: the choices need signal. <button type="button" class="secondary btn-sm">Try again</button></div>`;
      el.querySelector('button').addEventListener('click', () => needGear().catch(err => msg(escapeHtml(friendlyError(err)))));
    });
  }

  async function renderLines() {
    const el = q('#sr-lines');
    const some = lines.length || asks.length;
    q('#sr-none-row').style.display = some ? 'none' : 'flex';
    if (q('#sr-nothing')) q('#sr-nothing').style.display = some ? 'none' : ''; // it would throw the gear away
    if (q('#sr-so-far')) q('#sr-so-far').hidden = !lines.length;
    if (some) q('#sr-none').checked = false;
    for (const l of lines) await countsAt(l.place);
    el.innerHTML = lines.map((l, i) => {
      const p = placeOf(l.place);
      const have = l.materialId && p.source !== 'bought' ? (counts[l.place][l.materialId] || 0) : 0;
      if (!l.cable && have > 0 && !l.leftTouched) l.left = Math.max(0, Math.round((have - l.qty) * 100) / 100);
      if (!l.cable && !(have > 0)) l.left = null;
      const placeSel = `<select class="sr-line-place" style="width:auto; padding:6px 8px; font-size:13px;">${places.map(o => `<option value="${escapeHtml(o.key)}" ${o.key === l.place ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}</select>`;
      const head = `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <strong style="font-size:14px;">${escapeHtml(l.name)}${l.newName && p.source !== 'bought' ? ' <span class="badge draft">New, office will price it</span>' : ''}${l.check ? ' <span class="badge declined">Check how many</span>' : ''}</strong>
          <button type="button" class="secondary btn-sm sr-remove" aria-label="Remove">&times;</button>
        </div>`;
      const box = `class="sr-line" data-i="${i}" style="border:1px solid ${l.check || l.pending ? 'var(--danger, #c0272d)' : 'var(--border)'}; border-radius:8px; padding:8px; margin-bottom:6px;"`;
      if (l.cable) {
        return `<div ${box}>${head}
          <div style="display:flex; gap:8px; align-items:end; margin-top:6px; flex-wrap:wrap;">
            ${placeSel}
            ${l.pending ? `<button type="button" class="sr-drum" style="${bigBtn}">Which drum?</button>` : `
            <div style="flex:1; min-width:110px;"><label style="margin-top:0; font-size:12px;">Metres left on it now? <span class="subtitle">(had ${poQty(l.drumLeft)}m)</span></label>
              <input class="sr-drum-left" type="number" inputmode="decimal" step="1" min="0" value="${l.left ?? ''}" /></div>
            <div><label style="margin-top:0; font-size:12px;">Used (m)</label>
              <input class="sr-drum-used" type="number" inputmode="decimal" step="1" min="0" value="${l.qty ?? ''}" style="width:80px; text-align:center;" /></div>
            <button type="button" class="secondary sr-drum-finished" style="${bigBtn}">Finished it</button>`}
          </div></div>`;
      }
      return `<div ${box}>${head}
        <div style="display:flex; gap:8px; align-items:end; margin-top:6px; flex-wrap:wrap;">
          <div style="display:flex; gap:4px; align-items:center;">
            <button type="button" class="secondary sr-minus" style="min-width:44px; ${bigBtn}">&minus;</button>
            <input class="sr-qty" type="number" inputmode="decimal" step="1" min="0" value="${l.qty}" style="width:64px; text-align:center;" />
            <button type="button" class="secondary sr-plus" style="min-width:44px; ${bigBtn}">+</button>
            ${l.unit ? `<span class="subtitle">${escapeHtml(l.unit)}</span>` : ''}
          </div>
          ${placeSel}
          ${have > 0 ? `<div style="flex:1; min-width:110px;"><label style="margin-top:0; font-size:12px;">Left there? <span class="subtitle">(app had ${poQty(have)})</span></label>
            <input class="sr-left-count" type="number" inputmode="decimal" step="1" min="0" value="${l.left ?? ''}" /></div>` : ''}
        </div></div>`;
    }).join('');
    el.querySelectorAll('.sr-line').forEach(box => {
      const l = lines[Number(box.dataset.i)];
      box.querySelector('.sr-remove').addEventListener('click', () => { lines = lines.filter(x => x !== l); renderLines(); });
      box.querySelector('.sr-line-place').addEventListener('change', async (e) => {
        const m = l.materialId ? matById(l.materialId) : null;
        l.place = e.target.value; l.leftTouched = false;
        // cable moves between "off a drum" (Stock) and plain metres (bought)
        if (isStockCable(m, l.place)) Object.assign(l, { cable: true, pending: true, unitId: null, drumLeft: null, left: null });
        else if (l.cable) Object.assign(l, { cable: false, pending: false, unitId: null, drumLeft: null, left: null, qty: l.qty || 1 });
        await renderLines();
      });
      if (l.cable) {
        const drumBtn = box.querySelector('.sr-drum');
        if (drumBtn) { drumBtn.addEventListener('click', async () => { await pickDrum(l); renderLines(); }); return; }
        const leftEl = box.querySelector('.sr-drum-left'), usedEl = box.querySelector('.sr-drum-used');
        leftEl.addEventListener('input', () => { l.left = leftEl.value === '' ? null : Math.max(0, parseFloat(leftEl.value) || 0); if (l.left != null) { l.qty = Math.max(0, Math.round((l.drumLeft - l.left) * 100) / 100); usedEl.value = l.qty; } l.check = false; saveDraft(); });
        usedEl.addEventListener('input', () => { l.qty = usedEl.value === '' ? null : Math.max(0, parseFloat(usedEl.value) || 0); l.check = false; saveDraft(); });
        box.querySelector('.sr-drum-finished').addEventListener('click', () => { l.left = 0; leftEl.value = 0; if (l.qty == null) { l.qty = l.drumLeft; usedEl.value = l.qty; } saveDraft(); });
        return;
      }
      const qtyEl = box.querySelector('.sr-qty'), leftEl = box.querySelector('.sr-left-count');
      const setQty = (n) => {
        l.qty = Math.max(0, n) || 0; l.check = false;
        if (leftEl && !l.leftTouched) { l.left = Math.max(0, Math.round(((counts[l.place][l.materialId] || 0) - l.qty) * 100) / 100); leftEl.value = l.left; }
        saveDraft();
      };
      box.querySelector('.sr-minus').addEventListener('click', () => { qtyEl.value = Math.max(1, (l.qty || 1) - 1); setQty(parseFloat(qtyEl.value)); });
      box.querySelector('.sr-plus').addEventListener('click', () => { qtyEl.value = (l.qty || 0) + 1; setQty(parseFloat(qtyEl.value)); });
      qtyEl.addEventListener('input', () => setQty(parseFloat(qtyEl.value) || 0));
      if (leftEl) leftEl.addEventListener('input', () => { l.leftTouched = true; l.left = leftEl.value === '' ? null : Math.max(0, parseFloat(leftEl.value) || 0); saveDraft(); });
    });
    saveDraft();
  }

  // ---- Sort it out: what was said or typed becomes the three parts ----
  async function sortItOut() {
    const said = q('#sr-work').value.trim();
    if (!said) { msg('Say or type what you did first.'); return; }
    const btn = q('#sr-sort');
    btn.disabled = true; btn.textContent = 'Sorting...'; msg('');
    try {
      const { report } = await siteReportCall({ action: 'sort', projectId, said: [said, q('#sr-left').value.trim() ? 'Left to do: ' + q('#sr-left').value.trim() : ''].filter(Boolean).join('\n') });
      if (report.work_done) q('#sr-work').value = report.work_done;
      if (report.left_to_do.length) q('#sr-left').value = report.left_to_do.join('\n');
      // Each line and each open question from before stands for one part said now: the exact ones first, so
      // "3 solar conduit and 2 conduit" is not both the solar line. The same item is never added twice.
      const lineLeft = [...lines], askLeft = [...asks];
      const used = report.used.map(u => {
        const matId = u.material_id || (allMats.find(m => m.name.toLowerCase() === u.name.toLowerCase()) || {}).id || null;
        const name = matById(matId) ? matById(matId).name : u.name;
        return { u, matId, name, is: (l) => (matId && l.materialId === matId) || l.name.toLowerCase() === u.name.toLowerCase() };
      });
      const take = (list, x) => { const i = list.findIndex(x); return i < 0 ? null : list.splice(i, 1)[0]; };
      used.forEach(p => { p.on = take(lineLeft, p.is); });
      for (const { u, matId, name, is, on } of used) {
        if (on || lines.some(is) || (gearOn && take(lineLeft, l => gearWords.same(name, l.name, said)))) continue;
        const open = gearOn && take(askLeft, a => gearWords.sameAsk(name, a, said)); // still asked about in part 2: this is how many
        if (open) { if (!open.qty) { open.qty = gearWords.howMany(open.type, u.quantity, u.unit); open.words = gearWords.titled(open, false); } continue; }
        await addLine({ materialId: matId, newName: matId ? null : u.name, qty: u.quantity || 1, unit: u.unit, place: placeOfUse(u.source, homeKey), check: !u.quantity });
      }
      for (const ask of [...asks]) {
        const as = gearOn && await gearTiles.settled(ask, gearOpts);
        if (as) { asks = asks.filter(a => a !== ask); await addLine({ ...as, qty: ask.qty, unit: ask.type === 'cable' ? 'm' : ask.unit, place: ask.place }); }
      }
      renderAsks();
      q('#sr-ask').innerHTML = report.ask.length
        ? `<div class="warning-box" style="margin-top:8px; font-size:13px;"><strong>Still missing:</strong><ul style="margin:4px 0 0 18px;">${report.ask.map(a => `<li>${escapeHtml(a)}</li>`).join('')}</ul></div>` : '';
      await renderLines();
    } catch (err) {
      msg(`${escapeHtml(friendlyError(err))} You can still fill the three parts in by hand.`);
    } finally {
      btn.disabled = false; btn.textContent = 'Sort it out';
    }
  }

  // ---- Say it: the words go in the box, then they are sorted ----
  const heard = (box, then) => async (text) => { if (then === addTyped) spoken = true; box.value = [box.value.trim(), text].filter(Boolean).join(' '); saveDraft(); await then(); };
  const mics = [];
  [['#sr-say', '#sr-work', sortItOut], ['#sr-gear-say', '#sr-search', addTyped]].forEach(([id, box, then]) => {
    const btn = q(id);
    const wire = () => mics.push(sayIt(btn, { wide: true, onError: (why) => msg(escapeHtml(why)), onText: heard(q(box), then) }));
    if (window.sayIt) wire();
    else btn.addEventListener('click', async function first() { try { await loadSay(); } catch (err) { msg('No signal for the microphone. Type it instead.'); return; } btn.removeEventListener('click', first); wire(); btn.click(); });
  });
  const talking = () => ['#sr-say', '#sr-gear-say'].some(id => q(id).classList.contains('on') || q(id).disabled);

  // ---- wiring ----
  if (draft) {
    q('#sr-work').value = draft.work || ''; q('#sr-left').value = draft.left || '';
    lines = (draft.lines || []).filter(l => !l.materialId || matById(l.materialId)).filter(l => places.some(p => p.key === l.place));
    asks = (draft.asks || []).filter(a => places.some(p => p.key === a.place) && (!a.materialId || matById(a.materialId)));
    q('#sr-search').value = draft.gearText || '';
    q('#sr-none').checked = !!draft.none && !lines.length && !asks.length;
    overlay.querySelectorAll('.sr-low').forEach(b => { if ((draft.low || []).includes(b.dataset.id)) { low.add(b.dataset.id); b.classList.remove('secondary'); } });
  }
  if (gearOn) drawTiles();
  else q('#sr-tiles').addEventListener('toggle', () => { if (!gearOn) needGear().catch(() => { q('#sr-tiles > div').textContent = 'No signal for the list yet. Close it and open it again.'; }); });
  renderPlaces(); renderResults(q('#sr-search').value); renderAsks(); await renderLines();
  q('#sr-photo').style.display = placeOf(placeKey).source === 'bought' ? 'none' : '';
  q('#sr-search').addEventListener('input', (e) => { gearWait = false; spoken = false; q('#sr-gear-msg').innerHTML = ''; renderResults(e.target.value); saveDraft(); });
  q('#sr-search').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); addTyped(); } });
  if (gearWait && navigator.onLine) addTyped();
  q('#sr-work').addEventListener('input', saveDraft);
  q('#sr-left').addEventListener('input', saveDraft);
  q('#sr-none').addEventListener('change', saveDraft);
  q('#sr-sort').addEventListener('click', sortItOut);
  q('#sr-later').addEventListener('click', async () => {
    if (!savedReport && talking()) { // what is being said goes in first
      const btn = q('#sr-later'), face = btn.textContent;
      btn.disabled = true; btn.textContent = 'Listening back...'; msg('');
      const heardAll = (await Promise.all(mics.map(finish => finish()))).every(Boolean);
      btn.disabled = false; btn.textContent = face;
      if (!heardAll) return;
    }
    if (gear && !savedReport && (lines.length || asks.length || q('#sr-search').value.trim() || low.size || q('#sr-work').value.trim() || q('#sr-left').value.trim())) showToast('Kept on this phone. It is on your Site report when you clock out.');
    close(savedReport);
  });
  const nothing = q('#sr-nothing');
  if (nothing) nothing.addEventListener('click', () => { lsSet(siteReportDraftKey(projectId, day), null); close(); });
  overlay.querySelectorAll('.sr-low').forEach(b => b.addEventListener('click', () => {
    if (low.has(b.dataset.id)) { low.delete(b.dataset.id); b.classList.add('secondary'); } else { low.add(b.dataset.id); b.classList.remove('secondary'); }
    saveDraft();
  }));
  q('#sr-photo').addEventListener('click', async () => {
    // the part is made (or found by its barcode) with took + left at this place, then used like any other
    const p = placeOf(placeKey);
    try { await loadStockScan(); } catch (err) { msg(escapeHtml(err.message)); return; }
    openStockScanPanel({ loc: p.source, vehicleId: p.vehicleId, askTook: true, onDone: async (r) => {
      delete counts[placeKey];
      if (!matById(r.material_id)) allMats.push({ id: r.material_id, name: r.name, needs_price: r.needs_price, kind: r.kind, pack_qty: r.pack_qty });
      if (r.unit_id) lines.push({ materialId: r.material_id, name: r.name, cable: true, pending: false, unitId: r.unit_id, drumLeft: r.took + r.left, left: r.left, qty: r.took, unit: 'm', place: placeKey });
      else {
        const found = lines.find(l => !l.cable && l.materialId === r.material_id && l.place === placeKey);
        if (found) { found.qty += r.took; found.left = r.left; found.leftTouched = true; }
        else lines.push({ materialId: r.material_id, name: r.name, qty: r.took, unit: '', place: placeKey, left: r.left, leftTouched: true });
      }
      await renderLines();
    } });
  });

  const save = async () => {
    const btn = q('#sr-save');
    if (!savedReport) {
      if (talking()) { msg('Tap Stop on the recording first.'); return; }
      if (sorting) { msg('Still sorting what you typed. Try again in a moment.'); return; }
      if (asks.length) { msg(`Finish ${escapeHtml(asks[0].words)} in part 2, or take it off.`); q('#sr-asks').scrollIntoView({ block: 'center' }); return; }
      if (q('#sr-search').value.trim()) { msg('Part 2 still has words that are not on the report. Tap + Add, or clear them.'); q('#sr-search').focus(); return; }
      if (!q('#sr-work').value.trim()) { msg('Say or type what you did (part 1).'); if (gear) q('#sr-fold-1').open = true; q('#sr-work').focus(); return; }
      if (!lines.length && !q('#sr-none').checked) { msg('Add what you used (part 2), or tick No parts used.'); return; }
      for (const l of lines) {
        if (l.cable && l.pending) { msg(`Tap Which drum? for ${escapeHtml(l.name)}.`); return; }
        if (l.cable && l.left == null) { msg(`Say how many metres are left on the drum of ${escapeHtml(l.name)}, or tap Finished it.`); return; }
        if (!(l.qty > 0)) { msg(`How ${l.unit === 'm' ? 'many metres' : 'many'} of ${escapeHtml(l.name)}?`); return; }
      }
    }
    btn.disabled = true; btn.textContent = 'Saving...'; msg('');
    try {
      if (!savedReport) {
        const { data, error } = await supabaseClient.rpc('site_report_save', {
          p_project_id: projectId, p_report_date: day, p_work_done: q('#sr-work').value.trim(),
          p_left_to_do: q('#sr-left').value.split('\n').map(s => s.trim()).filter(Boolean),
          p_client_id: clientId,
          p_lines: lines.map(l => { const p = placeOf(l.place); return { material_id: l.materialId || null, new_name: l.materialId ? null : l.name, quantity: l.qty, source: p.source, vehicle_id: p.vehicleId, left_after: l.left, unit_id: l.cable ? (l.unitId || null) : null }; }),
        });
        if (error) throw error;
        savedReport = data;
        lsSet(siteReportDraftKey(projectId, day), null);
        // when a crewmate has written one too, the two are read together and doubles counted once (item 169).
        // Also after a save sent twice: the first try's call may never have left the phone.
        startSiteReportCombine(projectId, day);
        const stockPlace = placeOf(lines.map(l => l.place).find(k => k !== 'b') || homeKey);
        if (stockPlace.source !== 'bought') lsSet(SITE_REPORT_PLACE_KEY, { type: stockPlace.source, vehicleId: stockPlace.vehicleId });
        overlay.querySelectorAll('textarea, input, select, button:not(#sr-save):not(#sr-later):not(.sr-low)').forEach(el => { el.disabled = true; });
      }
      // Each flag that saves comes off the list, so a retry only redoes the ones that failed
      const lowPlace = placeOf(homeKey);
      let flagError = null;
      for (const id of [...low]) {
        const { error } = await supabaseClient.rpc('stock_flag_low', { p_material_id: id, p_loc: lowPlace.source, p_vehicle_id: lowPlace.vehicleId, p_note: null });
        if (error) { flagError = error; continue; }
        low.delete(id);
      }
      if (flagError) {
        msg(`The report is saved. The Running-low flag did not save: ${escapeHtml(friendlyError(flagError))} Press Flag again, or Close.`);
        btn.disabled = false; btn.textContent = 'Flag again';
        q('#sr-later').disabled = false; q('#sr-later').textContent = 'Close';
        return;
      }
      const pos = savedReport.po_numbers || [], needs = savedReport.needs_price || [];
      showToast(`Site report saved for ${jobLabel || 'the job'}.${pos.length ? ` Stock PO ${pos.join(', ')} costed to it.` : ''}${needs.length ? ` ${needs.join(', ')} added to Stock for the office to price.` : ''}${savedReport.tasks ? ` ${savedReport.tasks} task${savedReport.tasks === 1 ? '' : 's'} added.` : ''}`);
      await close(savedReport);
    } catch (err) {
      msg(escapeHtml(friendlyError(err)));
      btn.disabled = false; btn.textContent = savedReport ? 'Flag again' : SAVE;
    }
  };
  if (!gear) { q('#sr-save').addEventListener('click', save); return; }
  // From Gear used it is held, so it is never saved by a slip of the thumb: that takes the stock and costs the job
  let heldAt = 0;
  overlay.insertAdjacentHTML('beforeend', '<style>#sr-save.hold-confirm::before { background: var(--accent); }</style>');
  holdToConfirm(q('#sr-save'), () => { heldAt = Date.now(); save(); }, 1000);
  q('#sr-save').addEventListener('click', () => { if (Date.now() - heldAt > 1500) showToast('Hold for one second'); });
}
