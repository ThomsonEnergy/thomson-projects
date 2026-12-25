// Each person's own job sign-off record, on the KPIs tab of their card (item 182, spec A58): what they were asked at
// clock-out (item 218), what was not done, in their words, and how it ended. For following up and looking back:
// no score, no target, and nobody is compared. A person reads the reasons, never AI.
// The database gathers it and decides who may see whose (job_signoff_record): Admin and Finance anyone's, everybody
// else only their own, and nothing at all until the first day. Something added later, or ticked Happy with that, counts as done.
// window.signoffRecord:
//   card(el, person, { manage })     staff.html: "Photos missed 3 times this month", the reasons, the percentages by
//                                    month, and Well done with the happy clients (item 223) of their jobs.
//                                    manage: Admin or Finance on somebody else's card, who can tick a reason or add praise
//   dayPraise(el, project)           the job's Site reports card: Well done on a day somebody signed off
// Needs js/supabase-client.js. Writes staff_well_dones, and job_reasons_ok (the tick Home has too, item 222).
(function () {
  if (window.signoffRecord) return;
  // key, name, the kinds in it. A sign-off counts once for each, however many tasks were on it
  const THINGS = [['photos', 'Photos', ['photos']], ['report', 'Site report', ['report']], ['task', 'Tasks', ['task']], ['ccew', 'CCEW', ['ccew']], ['sheets', 'Sheets', ['disconnect', 'reconnect']]];
  const NAMES = { photos: 'Photos', report: 'Site report', ccew: 'CCEW', materials: 'Materials', disconnect: 'Disconnect sheet', reconnect: 'Reconnect sheet' };
  const MISSED = 3, SHOWN = 8, MONTHS = 12;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .sg { display: grid; grid-template-columns: 4.4fr 3fr 2.6fr; gap: 12px; align-items: start; margin-bottom: 12px; }
    .sg > .card { margin: 0; } .sg h2 { margin: 0; } .sg h3 { margin: 12px 0 4px; font-size: 14px; }
    .sg-missed { grid-column: 1 / -1; padding: 10px 14px; border: 1px solid var(--amber); border-left-width: 4px; border-radius: 8px; color: var(--amber); font-size: 15px; font-weight: 700; }
    .sg-head, .sg-line { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .sg-head { min-height: 34px; margin-bottom: 6px; }
    .sg-head select, .sg-head button { width: auto; margin: 0; font-size: 13px; padding: 6px 10px; }
    .sg-line { font-size: 14px; padding: 3px 0; } .sg-line .subtitle { margin: 0; }
    .sg-row { padding: 7px 0; border-top: 1px solid var(--border); font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
    .sg-row > .sg-line { padding: 0; align-items: baseline; } .sg-row small { display: block; color: var(--muted); font-size: 13px; }
    .sg-end { white-space: nowrap; color: var(--muted); font-size: 13px; }
    .sg-row.more { display: none; } .sg-all .sg-row.more { display: block; }
    .sg-link { background: none; border: 0; margin: 0; padding: 4px 0; width: auto; color: var(--link); font-size: 13px; font-weight: 600; cursor: pointer; }
    .sg-green { color: var(--green); }
    .sg-big { margin: 0 0 8px; font-size: 14px; } .sg-big b { font-size: 28px; line-height: 1.15; }
    .sg-bar { height: 6px; margin: 2px 0 6px; border-radius: 3px; background: var(--surface-2); overflow: hidden; } .sg-bar i { display: block; height: 100%; border-radius: 3px; background: var(--btn-bg); }
    .sg-months button { width: 100%; margin: 0; padding: 4px 6px; background: none; border: 0; border-radius: 6px; color: var(--text); font-weight: 400; text-align: left; cursor: pointer; }
    .sg-months button.on { background: var(--surface-2); }
    @media (max-width: 900px) { .sg { grid-template-columns: 1fr; } .sg-link, .sg-head button, .sg-months button { min-height: 44px; } }
  </style>`);

  // ---------- working it out ----------
  const first = (name) => String(name || 'Someone').split(' ')[0];
  const why = (words) => `"${escapeHtml(words)}"`;
  const title = (item) => (item.kind === 'task' ? item.words || 'A task' : NAMES[item.kind] || item.kind);
  const thisMonth = () => sydneyDateKey(new Date()).slice(0, 7);
  const monthsBack = (n) => { const [y, m] = thisMonth().split('-').map(Number); return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7); };
  const monthName = (key, how = { month: 'long' }) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString('en-AU', { ...how, timeZone: 'UTC' });
  const fine = (item) => ['done', 'later', 'happy'].includes(item.state);
  const counted = (s) => s.items.filter((i) => i.kind !== 'materials');
  // { good, of }: the sign-offs with this on them, and the ones where all of it was done
  function count(signoffs, kinds) {
    const had = signoffs.map((s) => counted(s).filter((i) => !kinds || kinds.includes(i.kind))).filter((list, n) => (kinds ? list.length : signoffs[n].mine));
    return { good: had.filter((list) => list.every(fine)).length, of: had.length };
  }
  const pct = (t) => Math.floor((t.good * 100) / t.of); // 89.9% is not 90%

  // ---------- the employee card ----------
  function card(el, person, { manage = false } = {}) {
    let month = thisMonth(), all = false, data = null;

    async function read() {
      const { data: got, error } = await supabaseClient.rpc('job_signoff_record', { p_person: person.id, p_from: `${monthsBack(MONTHS - 1)}-01` });
      if (error) {
        el.innerHTML = `<div class="card"><div class="sg-head"><h2>Job sign-offs</h2><button type="button" class="secondary" data-again>Try again</button></div><div class="error-box">${escapeHtml(friendlyError(error))}</div></div>`;
        return;
      }
      if (!got) { el.innerHTML = ''; return; } // off until the first day (company_settings.signoff_record_from)
      data = got;
      draw();
    }
    const inMonth = (key) => data.signoffs.filter((s) => s.day.startsWith(key));

    // from 3 in a month (Sydney), each thing on its own
    function missedHtml() {
      const said = THINGS.map(([, name, kinds]) => { const t = count(inMonth(thisMonth()), kinds); return [name, t.of - t.good]; }).filter(([, n]) => n >= MISSED).map(([name, n], i) => `${i ? name.replace(/^(?!CCEW)./, (c) => c.toLowerCase()) : name}${i ? '' : ' missed'} ${n} times`);
      return said.length ? `<div class="sg-missed">${said.join(', ')} this month</div>` : '';
    }

    const ENDS = { later: 'Added later', happy: 'Happy with that', asked: 'Followed up', open: 'Not looked at' };
    function reasonsHtml() {
      const rows = data.signoffs.flatMap((s) => s.items.filter((i) => i.state !== 'done' || i.asks.length).map((i) => ({ s, i })));
      const html = rows.map(({ s, i }, n) => {
        const tick = manage && i.reason && i.kind !== 'ccew' && NAMES[i.kind] !== NAMES.disconnect && NAMES[i.kind] !== NAMES.reconnect;
        return `<div class="sg-row${n >= SHOWN ? ' more' : ''}">
          <div class="sg-line"><span><a class="link-quiet" href="/project.html?id=${escapeHtml(s.project_id)}&day=${escapeHtml(s.day)}"><b>J${escapeHtml(s.job_number)}</b></a> ${dayKeyLabel(s.day)}, ${escapeHtml(title(i))}</span><span class="sg-end">${i.asks.length && i.state !== 'asked' ? `${ENDS.asked}, ${(ENDS[i.state] || 'done').toLowerCase()}` : ENDS[i.state]}</span></div>
          ${i.reason ? `<div>${why(i.reason)}</div>` : ''}
          ${i.asks.map((a) => `<small>${escapeHtml(a.by)} asked${a.question ? `: ${escapeHtml(a.question)}` : '. The question was deleted from the Feed.'}</small>${a.question ? `<small>${a.answer ? `Answer: ${why(a.answer)}` : 'No reply yet.'}</small>` : ''}`).join('')}
          ${i.ok_by ? `<small>${escapeHtml(i.ok_by)} is happy with that.${tick ? ` <button type="button" class="sg-link" data-ok="${escapeHtml(i.id)}" data-off="1">Undo</button>` : ''}</small>` : ''}
          ${tick && ['open', 'asked'].includes(i.state) ? `<button type="button" class="sg-link" data-ok="${escapeHtml(i.id)}">&#10003; Happy with that</button>` : ''}
        </div>`;
      }).join('');
      const extra = rows.length - SHOWN;
      return `<div class="${all ? 'sg-all' : ''}">${html || `<p class="subtitle" style="margin:0;">${data.signoffs.length ? 'Nothing left out. Every job was signed off with everything done.' : 'No jobs signed off yet.'}</p>`}</div>
        ${extra > 0 && !all ? `<button type="button" class="sg-link" data-older>Show ${extra} older</button>` : ''}`;
    }

    function percentHtml() {
      const now = inMonth(month), every = count(now);
      const months = [...new Set([thisMonth(), ...data.signoffs.map((s) => s.day.slice(0, 7))])].sort().reverse();
      const line = (t) => `<span><b>${pct(t)}%</b> <span class="subtitle">${t.good} of ${t.of}</span></span>`;
      return `${every.of ? `<p class="sg-big"><b>${pct(every)}%</b> everything done, ${every.good} of ${every.of} jobs</p>` : `<p class="subtitle">${data.signoffs.length ? `No jobs signed off in ${monthName(month)}.` : 'No jobs signed off yet.'}</p>`}
        ${THINGS.map(([, name, kinds]) => [name, count(now, kinds)]).filter(([, t]) => t.of).map(([name, t]) => `<div class="sg-line"><span>${name}</span>${line(t)}</div><div class="sg-bar"><i style="width:${pct(t)}%"></i></div>`).join('')}
        ${months.length > 1 ? `<h3>By month</h3><div class="sg-months">${months.map((key) => { const t = count(inMonth(key)); return `<button type="button" class="sg-line${key === month ? ' on' : ''}" data-month="${key}" aria-pressed="${key === month}"><span>${monthName(key)}</span>${t.of ? line(t) : '<span class="subtitle">None</span>'}</button>`; }).join('')}</div>` : ''}`;
    }

    const praiseHtml = () => data.praise.map((w) => `<div class="sg-row">${w.kind === 'happy_client' ? '<b class="sg-green">Happy client</b> ' : ''}${why(w.note)}${w.by_me ? ` <button type="button" class="sg-link" data-remove="${escapeHtml(w.id)}" title="Hold to remove">Remove</button>` : ''}<small>${w.kind === 'happy_client' ? 'Logged by ' : ''}${escapeHtml(w.by)}, ${w.job_number ? `J${escapeHtml(w.job_number)}, ` : ''}${dayKeyLabel(sydneyDateKey(new Date(w.at)))}</small></div>`).join('') || '<p class="subtitle" style="margin:0;">None yet.</p>';

    function draw() {
      el.innerHTML = `<div class="sg">${missedHtml()}
        <div class="card"><div class="sg-head"><h2>Reasons</h2></div>${reasonsHtml()}</div>
        <div class="card"><div class="sg-head"><h2>Job sign-offs</h2><span class="subtitle" style="margin:0;">${monthName(month, { month: 'long', year: 'numeric' })}</span></div>${percentHtml()}</div>
        <div class="card"><div class="sg-head"><h2>Well done</h2>${manage ? '<button type="button" class="secondary" data-praise>+ Add</button>' : ''}</div>${praiseHtml()}</div>
      </div>`;
      const gone = [...el.querySelectorAll('[data-remove]')]; // the ones I wrote
      if (gone.length) loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function').then(() => gone.forEach((b) => holdToConfirm(b, async () => {
        const { error } = await supabaseClient.from('staff_well_dones').delete().eq('id', b.dataset.remove);
        if (error) showToast(friendlyError(error), { error: true });
        read();
      })), () => {});
    }

    el.addEventListener('click', async (e) => {
      const hit = (sel) => e.target.closest(sel);
      if (hit('[data-older]')) { all = true; draw(); return; }
      if (hit('[data-again]')) { read(); return; }
      if (hit('[data-month]')) { month = hit('[data-month]').dataset.month; draw(); return; }
      if (hit('[data-praise]')) { wellDone(person, { jobs: data.signoffs.filter((s) => s.mine) }, read); return; }
      const tick = hit('[data-ok]');
      if (!tick) return;
      tick.disabled = true;
      const { error } = await supabaseClient.rpc('job_reasons_ok', { p_items: [tick.dataset.ok], p_ok: !tick.dataset.off });
      if (error) { tick.disabled = false; showToast(friendlyError(error), { error: true }); return; }
      read();
    });
    return read();
  }

  // ---------- Well done ----------
  // job: { project_id, job_number, day } when it is about one. jobs: the days to pick from when it is not said yet
  function wellDone(person, { job = null, jobs = [] }, onSaved) {
    const id = crypto.randomUUID(); // kept for a second try, so it is there once
    const o = openModal(`
      <h2 style="margin-top:0;">Well done, ${escapeHtml(first(person.full_name))}</h2>
      <label for="wd-note">${job ? `About J${escapeHtml(job.job_number)}, ${dayKeyLabel(job.day)}` : 'What for?'}</label>
      <textarea id="wd-note" rows="3" maxlength="300" placeholder="e.g. Best photos we have had, thanks"></textarea>
      ${job || !jobs.length ? '' : `<label for="wd-job">Which job?</label><select id="wd-job"><option value="">Not about one job</option>${jobs.slice(0, 30).map((d, i) => `<option value="${i}">J${escapeHtml(d.job_number)}, ${dayKeyLabel(d.day)}</option>`).join('')}</select>`}
      <p class="subtitle" style="margin:8px 0 0;">It stays on ${escapeHtml(first(person.full_name))}'s card, where they can see it.</p>
      <div style="display:flex; gap:8px; margin-top:12px;"><button type="button" id="wd-send" disabled>Save</button><button type="button" class="secondary" id="wd-cancel">Cancel</button></div>
      <div id="wd-msg"></div>`, { closeOnBackdrop: true });
    const note = o.querySelector('#wd-note'), send = o.querySelector('#wd-send'), pick = o.querySelector('#wd-job');
    note.addEventListener('input', () => { send.disabled = note.value.trim().length < 3; });
    o.querySelector('#wd-cancel').addEventListener('click', () => o.remove());
    send.addEventListener('click', async () => {
      const about = job || (pick && pick.value !== '' ? jobs[Number(pick.value)] : null);
      send.disabled = true;
      send.textContent = 'Saving...';
      const { data: { session } } = await supabaseClient.auth.getSession();
      const { error } = await supabaseClient.from('staff_well_dones').insert({ id, person_id: person.id, by_id: session.user.id, note: note.value.trim(), project_id: about ? about.project_id : null, day: about ? about.day : null });
      if (error && error.code !== '23505') { // 23505: the first try landed
        send.disabled = false;
        send.textContent = 'Save';
        o.querySelector('#wd-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`;
        return;
      }
      o.remove();
      showToast(`It is on ${first(person.full_name)}'s card.`);
      onSaved();
    });
    note.focus();
  }

  // js/site-reports-list.js leaves a .sr-praise beside each sign-off. Admin and Finance only
  async function dayPraise(el, project) {
    const spots = [...el.querySelectorAll('.sr-praise')];
    if (!spots.length) return;
    const [{ data, error }, { data: { session } }, { data: on }] = await Promise.all([
      supabaseClient.from('staff_well_dones').select('person_id, day, note, by:profiles!staff_well_dones_by_id_fkey(full_name)').eq('project_id', project.id).order('created_at'),
      supabaseClient.auth.getSession(),
      supabaseClient.rpc('signoff_record_on'),
    ]);
    if (error) { console.error('Well done could not be read:', error.message); return; }
    if (!on) return;
    spots.forEach((spot) => {
      const { person, name, day } = spot.dataset;
      spot.innerHTML = `${data.filter((w) => w.person_id === person && w.day === day).map((w) => `<div class="sg-green">Well done ${escapeHtml(first(name))}, from ${escapeHtml(w.by ? w.by.full_name : 'someone')}: ${why(w.note)}</div>`).join('')}
        ${person === session.user.id ? '' : `<button type="button" class="sg-link">Well done, ${escapeHtml(first(name))}</button>`}`;
      const button = spot.querySelector('button');
      if (button) button.addEventListener('click', () => wellDone({ id: person, full_name: name }, { job: { project_id: project.id, job_number: project.job_number, day } }, () => dayPraise(el, project)));
    });
  }

  window.signoffRecord = { card, dayPraise };
})();
