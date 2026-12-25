// The office's half of the sign-off (item 218): what is not there on a job, in words, and Ask.
// One place for the words, so Home, the pill beside the job number and the job's Site reports card say the
// same thing. The rows come from the database worked out (job_ready_state, job_wrapups_missing): each is
// tick, amber (a reason was given), cross or wait. window.signoffOffice:
//   missing()                  Home: { data: jobs, error }, newest first, with nothing explained yet
//   listHtml(jobs)             those jobs as Home shows them, five and a Show the rest button
//   title(row), first(name), when(iso)   "Photos" or a task's own words, "Bob", "Wed 23 Dec 1:30 pm"
//   officeOut(row)             "Sal clocked Bob out, Wed 23 Dec 7:10 pm", for a job the office clocked someone out of unsigned
//   movedHtml(row)             "New date Tue 29 Dec. Moved 3 times, first due 14 Dec", or ''
//   askHtml(job, rows, { small })   for each person to ask about these rows: who asked them already and the
//                              Ask button. small: the pill's text button. Nobody can ask themselves
//   okHtml(job, rows, { small })     "Happy with that" for the reasons in these rows, or '' (item 222)
//   okdHtml(row)               "Sal is happy with that" and Undo, for a row ticked already
//   wire(el, { onSent, onFree })    makes the buttons in el work, once. onSent(): the question is in the
//                              Feed, or a reason was ticked or unticked. onFree(): the draft was closed, so a list held back can be drawn
//   slot(el)                   after el was drawn again: puts an open draft back under its button
//   busy(el)                   true while a draft in el is being typed or sent: do not draw over it
// Ask opens a draft, already written, that can be changed. Nothing goes until Send, which posts it in the
// job's Feed and tags them (rpc job_wrapup_ask, with an id kept for the retry, so it is there once). Only a
// written reply answers it. Happy with that (rpc job_reasons_ok) puts a reason away for the whole office; left
// alone it goes from Home by itself after 2 working days. Nothing else is ever put away: it goes when it is there.
// Who calls it: js/home-attention.js and js/job-ready-pill.js, which fetch it for Admin, Finance and Sales.
// Needs js/supabase-client.js. Reads profiles (who works here). Writes through the rpc only.
(function () {
  const STYLE = `
    .so-job { padding: 8px 0; border-bottom: 1px solid var(--border); font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
    .so-job:last-child { border-bottom: 0; }
    .so-job.more { display: none; }
    .so-all .so-job.more { display: block; }
    .so-bad { color: var(--red); font-weight: 700; }
    .so-why, .so-soft { color: var(--amber); }
    .so-soft { font-weight: 700; }
    .so-okd { color: var(--muted); font-size: 13px; }
    .so-okd button { display: inline; width: auto; margin: 0; padding: 4px 8px; min-height: 0; background: none; color: var(--link); font-size: 13px; }
    .so-by { color: var(--muted); font-size: 13px; }
    .so-ask { display: inline-block; margin: 6px 8px 0 0; vertical-align: top; }
    .so-ask > button { margin: 0; width: auto; }
    .so-ask.open { display: block; margin-right: 0; }
    .so-ask.open > button { display: none; }
    .so-asked { color: var(--muted); font-size: 13px; font-weight: 700; }
    .so-ask > .so-asked { display: block; margin-bottom: 4px; }
    .so-draft { margin: 0; padding: 10px 12px; background: var(--surface-2); border: 1px solid var(--border); border-left: 4px solid var(--btn-bg); border-radius: 8px; animation: so-in .2s ease-out; }
    .so-draft small { display: block; color: var(--muted); font-size: 13px; margin-bottom: 6px; }
    .so-box { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; }
    .so-box:focus-within { border-color: var(--accent); }
    .so-box b { color: var(--link); font-size: 14px; }
    .so-box select { margin: 0; }
    .so-box textarea { display: block; margin: 2px 0 0; padding: 0; min-height: 63px; border: 0; border-radius: 0; background: none; outline: 0; line-height: 1.5; field-sizing: content; }
    .so-err { color: var(--red); font-size: 13px; margin-top: 6px; }
    .so-err:empty { display: none; }
    .so-btns { display: flex; gap: 8px; margin-top: 8px; }
    .so-btns button { margin: 0; width: auto; min-width: 84px; justify-content: center; }
    .so-send { position: relative; overflow: hidden; }
    .so-send.going { opacity: 1; }
    .so-send.going::after { content: ''; position: absolute; inset: 0; background: rgba(255, 255, 255, .28); transform-origin: left; animation: so-go 1.6s ease-out forwards; }
    .so-rest { width: 100%; justify-content: center; margin: 4px 0 8px; }
    @keyframes so-in { from { opacity: 0; transform: translateY(-6px); } }
    @keyframes so-go { from { transform: scaleX(0); } to { transform: scaleX(.92); } }
    @media (max-width: 900px) { .so-ask > button, .so-btns button, .so-rest, .so-okd button { min-height: 44px; } .so-ask, .so-btns button { flex: 1; } }
    @media (prefers-reduced-motion: reduce) { .so-draft { animation: none; } .so-send.going::after { animation: none; transform: scaleX(.92); } }`;
  if (!document.getElementById('signoff-office-style')) {
    const s = document.createElement('style');
    s.id = 'signoff-office-style';
    s.textContent = STYLE;
    document.head.appendChild(s);
  }

  // ---------- the words ----------
  const KINDS = { // title, and how the line says it is not there
    complete: ['Complete'], photos: ['Photos', 'no photos'], report: ['Site report', 'no site report'], materials: ['Materials', 'no materials'],
    ccew: ['CCEW', 'no CCEW'], disconnect: ['Disconnect sheet', 'Disconnect sheet not done'], reconnect: ['Reconnect sheet', 'Reconnect sheet not done'], tasks: ['Tasks'],
    signoff: ['Not signed off', 'not signed off'], // the office clocked them out, with a reason (item 221)
  };
  const title = (row) => (row.kind === 'task' ? row.words : KINDS[row.kind][0]);
  let staff = [], me = null, coming = null; // the people who work here now, and who is signed in
  const firstOf = (name) => String(name || 'Someone').trim().split(/\s+/)[0];
  // "Bob", or the whole name when two people here share it
  const first = (name) => (staff.filter((p) => firstOf(p.full_name) === firstOf(name)).length > 1 ? name : firstOf(name));
  const when = (iso) => `${dayKeyLabel(sydneyDateKey(new Date(iso)))} ${new Date(iso).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Sydney' })}`;
  const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const waitsOn = (row) => (row.kind !== 'ccew' || row.state !== 'cross' ? '' : row.ask_to ? `, waiting on ${first(row.ask_name)}` : ', no tradesman on this job');
  // "No photos, 1 task not done, no CCEW, waiting on Guy": a CCEW waiting on someone goes last
  function missingWords(rows) {
    const tasks = rows.filter((r) => r.kind === 'task').length;
    const said = rows.filter((r) => r.kind !== 'task' && !waitsOn(r)).map((r) => KINDS[r.kind][1]);
    if (tasks) said.push(`${tasks} task${tasks === 1 ? '' : 's'} not done`);
    rows.filter(waitsOn).forEach((r) => said.push(KINDS.ccew[1] + waitsOn(r)));
    return upper(said.join(', '));
  }
  function movedHtml(row) {
    const day = (key) => dayKeyLabel(key).replace(/^\S+ /, '');
    return [row.new_date ? `New date ${dayKeyLabel(row.new_date)}.` : '',
      row.moved >= 2 ? `<b>Moved ${row.moved} times${row.first_due ? `, first due ${day(row.first_due)}` : ''}</b>` : ''].filter(Boolean).join(' ');
  }
  const quoted = (row) => `"${escapeHtml(row.reason)}"`;
  const officeOut = (row) => `${first(row.who)} clocked ${first(row.ask_name)} out, ${when(row.at)}`;

  // The draft. One sentence for each line, then the question. toThem: the person who gave the reason
  function draftWords(job, rows, toThem) {
    const j = `J${job.job_number}`, on = dayKeyLabel(job.day), end = (s) => String(s).trim().replace(/[.!?\s]+$/, '');
    const what = (r) => {
      if (r.kind === 'task') return r.reason ? `${end(r.words)} was not done on ${on}` : `${end(r.words)} is not done on ${j}${r.due ? `, it was due ${dayKeyLabel(r.due)}` : ''}`;
      if (r.kind === 'disconnect' || r.kind === 'reconnect') return `The ${title(r)} for ${j} is not finished`;
      if (r.kind === 'ccew') return `There is no CCEW on ${j}`;
      if (r.kind === 'signoff') return `${j} is not signed off for ${dayKeyLabel(r.due)}`;
      return `There ${r.kind === 'report' ? 'is no site report' : `are ${KINDS[r.kind][1]}`} on ${j} for ${on}`;
    };
    const lines = rows.map((r) => `${what(r)}${r.reason ? `, ${r.kind === 'signoff' ? `${first(r.who)} clocked ${toThem ? 'you' : first(r.ask_name)} out` : toThem ? 'you said' : 'the reason given was'}: ${end(r.reason)}` : ''}.`);
    const nobody = rows.every((r) => r.tradesman && !r.ask_to && !r.reason);
    return `${lines.join(' ')} ${nobody ? 'No tradesman has been on it. Can you do it?' : 'What happened?'}`;
  }

  // ---------- who to ask ----------
  function ready() {
    return (coming ||= Promise.all([supabaseClient.from('profiles').select('id, full_name, job_title').eq('active', true).order('full_name'), getMyProfile()]).then(([{ data, error }, mine]) => {
      if (error) throw error;
      staff = data;
      me = mine;
    }).catch((err) => { coming = null; throw err; }));
  }
  const needsElectrical = REQUIRED_LICENCES.find((r) => r.label === 'electrical licence').neededBy; // the same rule as is_tradesman()
  const others = (rows) => staff.filter((p) => p.id !== (me && me.id) && (!rows.every((r) => r.tradesman) || needsElectrical(p)));

  const sent = new Map(); // "<job> <row key>": the ask just sent, for a list that was read before it
  function askOf(job, row) {
    const mine = sent.get(`${job.project_id} ${row.key}`), read = row.ask;
    return mine && !(read && (read.post_id === mine.post_id || read.at > mine.at)) ? mine : read;
  }
  const groups = new Map(); // what a button is about: id to { id, job, rows, person }
  // One for each person. Nobody to ask, or someone who has left: pick one.
  function groupsOf(job, rows) {
    const by = new Map();
    rows.forEach((row) => {
      const person = staff.find((p) => p.id === row.ask_to) || (me && row.ask_to === me.id ? me : null);
      const id = `${job.project_id} ${person ? person.id : row.tradesman ? 'tradesman' : 'anyone'}${rows.length === 1 ? ` ${row.key}` : ''}`;
      if (!by.has(id)) by.set(id, { id, job, rows: [], person });
      by.get(id).rows.push(row);
    });
    by.forEach((g) => groups.set(g.id, g));
    return [...by.values()];
  }
  function askHtml(job, rows, { small = false } = {}) {
    const all = groupsOf(job, rows.filter((r) => r.state === 'amber' || r.state === 'cross'));
    return all.map((g) => {
      const asks = g.rows.map((r) => askOf(job, r)), last = asks.filter(Boolean).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
      const said = last ? `<span class="so-asked">${last.answered ? `${escapeHtml(first(last.who))} replied, see the Feed` : `Asked by ${escapeHtml(first(last.by))}, waiting on ${escapeHtml(first(last.who))}`}</span>` : '';
      if (me && g.person && g.person.id === me.id) return `<div class="so-ask">${said}<span class="so-asked">${all.length > 1 ? `${escapeHtml(g.rows.map(title).join(', '))}: yours to answer` : 'Yours to answer'}</span></div>`;
      const label = asks.every(Boolean) ? 'Ask again' : g.person ? `Ask ${first(g.person.full_name)}` : g.rows.every((r) => r.tradesman) ? 'Ask a tradesman' : 'Ask someone';
      return `<div class="so-ask" data-ask="${escapeHtml(g.id)}">${said}<button type="button" class="${small ? 'so-small' : 'btn-sm'}" aria-label="${escapeHtml(`${label} about ${g.rows.map(title).join(', ')}, J${job.job_number}`)}">${escapeHtml(label)}</button></div>`;
    }).join('');
  }

  // ---------- happy with the reason ----------
  const oks = new Map(); // what a tick is about: id to { job, rows }
  const canOk = (r) => r.state === 'amber' && r.item_id;
  function okHtml(job, rows, { small = false } = {}) {
    const about = rows.filter(canOk);
    if (!about.length) return '';
    const id = about.map((r) => r.item_id).join();
    oks.set(id, { job, rows: about });
    return `<div class="so-ask"><button type="button" class="${small ? 'so-small' : 'btn-sm secondary'}" data-ok="${escapeHtml(id)}" aria-label="${escapeHtml(`Happy with the reason for ${about.map(title).join(', ')}, J${job.job_number}`)}">&#10003; Happy with that</button></div>`;
  }
  const undoHtml = (ids) => `<button type="button" data-unok="${escapeHtml(ids)}">Undo</button>`;
  const okdHtml = (row) => `<span class="so-okd">${escapeHtml(first(row.ok_by))} is happy with that ${undoHtml(row.item_id)}</span>`;
  async function setOk(button, ids, on) {
    button.disabled = true;
    let error;
    try { ({ error } = await supabaseClient.rpc('job_reasons_ok', { p_items: ids.split(','), p_ok: on })); } catch (err) { error = err; }
    if (!error) return true;
    button.disabled = false;
    showToast(friendlyError(error), { error: true });
    return false;
  }
  async function tick(button, onDone) {
    const id = button.dataset.ok, { job, rows } = oks.get(id), line = button.closest('.so-job');
    if (!(await setOk(button, id, true))) return;
    if (line && line.isConnected) { // Home: said on the line, with Undo, until the list is next read
      if (draft && line.contains(draft.el)) close(false);
      const rest = job.rows.filter((r) => !rows.includes(r)), said = `<div class="so-okd" role="status">&#10003; J${escapeHtml(job.job_number)}: happy with that ${undoHtml(id)}</div>`;
      line.innerHTML = rest.length ? jobInner({ ...job, rows: rest }) + said : said;
      line.querySelector('[data-unok]').addEventListener('click', async (e) => {
        e.stopPropagation();
        if (await setOk(e.target, id, false)) line.innerHTML = jobInner(job);
      });
      return;
    }
    onDone();
  }

  // ---------- the draft: one open at a time, kept as it is when the list around it is drawn again ----------
  let draft = null; // { id, el, done(sent) }
  const kept = new Map(); // words left in a draft when another was opened: there again when it is
  const placeOf = (root, id) => [...root.querySelectorAll('[data-ask]')].find((x) => x.dataset.ask === id);
  function slot(root) {
    const place = draft && placeOf(root, draft.id);
    if (!place || place.contains(draft.el)) return;
    place.classList.add('open');
    place.append(draft.el);
  }
  const busy = (root) => !!draft && root.contains(draft.el) && (draft.el.contains(document.activeElement) || draft.going);
  function close(wasSent) {
    const { el, done } = draft, place = el.parentElement;
    draft = null;
    el.remove();
    if (place) place.classList.remove('open');
    done(wasSent);
    const button = !wasSent && place && place.isConnected && place.querySelector('button');
    if (button) button.focus({ preventScroll: true });
  }
  function openDraft(group, done) {
    if (draft && draft.going) return;
    if (draft) { kept.set(draft.id, draft.el.querySelector('textarea').value); close(false); }
    const { job, person } = group;
    const unasked = group.rows.filter((r) => !askOf(job, r)), rows = unasked.length ? unasked : group.rows;
    const from = person ? [] : others(rows), last = askOf(job, rows[0]);
    const el = document.createElement('form');
    el.className = 'so-draft';
    el.innerHTML = `
      <small>Draft${person ? ` to ${escapeHtml(first(person.full_name))}` : ''}, goes in the job Feed. Change the wording if you like</small>
      <div class="so-box">${person ? `<b>@${escapeHtml(person.full_name)}</b>` : `<select aria-label="Who to ask"><option value="">Pick who to ask</option>${from.map((p) => `<option value="${escapeHtml(p.id)}"${from.length === 1 || (last && last.who === p.full_name) ? ' selected' : ''}>${escapeHtml(p.full_name)}</option>`).join('')}</select>`}
        <textarea rows="3" maxlength="3900" aria-label="The question">${escapeHtml(kept.get(group.id) || draftWords(job, rows, !!person && person.id === rows[0].ask_to))}</textarea></div>
      <div class="so-err" role="alert"></div>
      <div class="so-btns"><button type="submit" class="so-send">Send</button><button type="button" class="secondary">Cancel</button></div>`;
    kept.delete(group.id);
    const mine = draft = { id: group.id, el, done, going: false };
    const box = el.querySelector('textarea'), send = el.querySelector('.so-send'), err = el.querySelector('.so-err'), pick = el.querySelector('select');
    const pid = crypto.randomUUID(); // kept for a second try
    let tried = null; // what was sent when the signal went: it may have got there
    el.querySelector('.secondary').addEventListener('click', () => { if (!mine.going) close(false); });
    el.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (mine.going) return;
      const to = person || from.find((p) => p.id === pick.value), words = box.value.trim();
      if (!to || !words) { err.textContent = to ? 'Write the question first.' : 'Pick who to ask first.'; (to ? box : pick).focus(); return; }
      mine.going = true;
      const lock = (on) => { el.querySelectorAll('button, select').forEach((b) => { b.disabled = on; }); box.readOnly = on; send.classList.toggle('going', on); };
      lock(true);
      err.textContent = '';
      const text = words, about = rows.map((r) => r.key); // the Feed shows who it is to as a tag under the post
      let res;
      try {
        res = await supabaseClient.rpc('job_wrapup_ask', { p_id: pid, p_project_id: job.project_id, p_person: to.id, p_day: job.day, p_about: about, p_text: text });
        if (!res.error && tried && tried !== text) res = { ...(await supabaseClient.rpc('edit_feed_post', { p_post: res.data, p_message: text, p_tagged: [to.id] })), data: res.data };
      } catch (error) { res = { error }; }
      mine.going = false;
      if (res.error) {
        lock(false);
        if (isNetworkError(res.error)) tried ||= text;
        if (tried && pick) pick.disabled = true;
        err.textContent = friendlyError(res.error);
        return;
      }
      about.forEach((key) => sent.set(`${job.project_id} ${key}`, { at: new Date().toISOString(), by: me && me.full_name, who: to.full_name, post_id: res.data, answered: false }));
      showToast(`Asked ${first(to.full_name)}. It is in the job Feed.`);
      close(true);
    });
    return el;
  }
  function wire(root, { onSent = () => {}, onFree = () => {} } = {}) {
    if (root._signoff) return;
    root._signoff = true;
    root.addEventListener('click', (e) => {
      const rest = e.target.closest('.so-rest');
      if (rest) { showAll = true; rest.parentElement.classList.add('so-all'); rest.remove(); return; }
      const ok = e.target.closest('[data-ok]'), un = e.target.closest('[data-unok]');
      if (ok) { tick(ok, onSent); return; }
      if (un) { setOk(un, un.dataset.unok, false).then((done) => { if (done) onSent(); }); return; }
      const button = e.target.closest('[data-ask] > button');
      if (!button) return;
      const { ask } = button.parentElement.dataset, group = groups.get(ask);
      const el = openDraft(group, (wasSent) => {
        if (!wasSent) { onFree(); return; }
        const line = placeOf(root, ask) && placeOf(root, ask).closest('.so-job'); // Home's own line says so at once
        if (line) line.outerHTML = jobHtml(group.job, line.classList.contains('more'));
        onSent();
      });
      if (!el) return;
      slot(root);
      const box = el.querySelector('textarea');
      (el.querySelector('select') || box).focus({ preventScroll: true });
      box.setSelectionRange(box.value.length, box.value.length);
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  // ---------- Home ----------
  const SHOWN = 5;
  let showAll = false;
  async function missing() {
    const [res] = await Promise.all([supabaseClient.rpc('job_wrapups_missing'), ready()]);
    if (res.error) console.error('Not done as expected could not be read:', res.error.message);
    else { // moved to complete by hand, nobody's time is on it: its last day on site counts
      const at = (j) => j.at || j.day;
      res.data.sort((a, b) => (at(a) < at(b) ? 1 : -1));
    }
    return res;
  }
  const jobHtml = (job, more) => `<div class="so-job${more ? ' more' : ''}">${jobInner(job)}</div>`;
  function jobInner(job) {
    const reasons = job.rows.map((r) => {
      const said = r.kind === 'signoff' ? `${escapeHtml(officeOut(r))}: ${quoted(r)}` : job.rows.length === 1 && r.kind !== 'task' && r.reason ? quoted(r) : `${escapeHtml(title(r))}: ${r.reason ? quoted(r) : r.kind === 'task' ? `not done${r.due ? `, due ${dayKeyLabel(r.due)}` : ''}` : ''}`;
      const moved = movedHtml(r);
      return r.reason || r.kind === 'task' ? `<div class="${r.reason ? 'so-why' : 'so-bad'}">${said}</div>${moved ? `<div class="so-why">${moved}</div>` : ''}` : '';
    }).join('');
    const day = job.last_day && (!job.at || sydneyDateKey(new Date(job.at)) !== job.last_day) ? `, ${dayKeyLabel(job.last_day)}` : '';
    const by = `${[job.complete ? 'Complete' : 'Not complete', job.who && first(job.who), job.at && when(job.at)].filter(Boolean).join(', ')}.${job.last_on ? ` Last on site: ${first(job.last_on)}${day}` : ''}`;
    return `
      <a class="link-quiet" href="/project.html?id=${escapeHtml(job.project_id)}&day=${escapeHtml(job.day)}"><b>J${escapeHtml(job.job_number)} ${escapeHtml(job.name)}</b></a> <span class="${job.rows.every((r) => r.reason) ? 'so-soft' : 'so-bad'}">${escapeHtml(missingWords(job.rows))}</span>
      ${reasons}<div class="so-by">${escapeHtml(by)}</div>${okHtml(job, job.rows)}${askHtml(job, job.rows)}`;
  }
  function listHtml(jobs) {
    const extra = jobs.length - SHOWN;
    return `<div class="${showAll ? 'so-all' : ''}">${jobs.map((job, i) => jobHtml(job, i >= SHOWN)).join('')}
      ${extra > 0 && !showAll ? `<button type="button" class="secondary so-rest">Show ${extra} more</button>` : ''}</div>`;
  }

  window.signoffOffice = { ready, missing, listHtml, title, first, when, quoted, officeOut, movedHtml, askHtml, okHtml, okdHtml, wire, slot, busy };
})();
