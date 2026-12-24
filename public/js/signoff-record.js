// Each person's own job sign-off record (item 182, spec A58). Every clock-out sign-off (item 218) counts once,
// for the person who was asked: all done, a reason given, or chased (someone in the office tapped Ask about that
// day). Being chased is the only one that counts against them, so the score is "31 of 34, no chasing needed".
// The database works it all out (job_signoff_record, job_signoff_scores) and decides who may see whose: Admin
// and Finance anyone's, everybody else only their own. Nothing here is a judgement, a letter or pay.
// window.signoffRecord:
//   card(el, person, { manage })     staff.html, top of the KPIs tab: the score, every day behind it, what gets
//                                    missed and Well done. manage: Admin or Finance on somebody else's card
//   fillKpis(kpis, personId)         works out status and result on the KPIs that fill themselves in
//   editKpi(person, kpi, onSaved)    adds or changes one of those
//   team(el)                         team.html: everyone by name, a tap opens their card
//   mine(el)                         my-day.html: one line, "Job sign-off: 31 of 34"
//   target(el, settings)             settings.html, Users & Roles: what counts as meeting and exceeding
//   dayPraise(el, project)           the job's Site reports card: Well done on a day somebody signed off
// Under 10 sign-offs it says the count only, and for the first four weeks there are no labels at all.
// Needs js/supabase-client.js. Writes staff_well_dones, staff_kpis, company_settings and job_signoff_dont_count.
(function () {
  const KINDS = { photos: 'Photos', task: 'Tasks', materials: 'Materials', report: 'Site report', ccew: 'CCEW', disconnect: 'Disconnect sheet', reconnect: 'Reconnect sheet' };
  const STATES = { done: ['All done', 'green'], reason: ['Reason given', 'plain'], chased: ['Chased', 'red'] };
  const ENOUGH = 10, SHOWN = 8;
  const STYLE = `
    .sg { display: grid; grid-template-columns: 3fr 4.2fr 2.8fr; gap: 12px; align-items: start; margin-bottom: 12px; }
    .sg > .card { margin: 0; }
    .sg h2 { margin: 0; }
    .sg h3 { margin: 12px 0 4px; font-size: 14px; }
    .sg-head, .sg-line { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .sg-head { min-height: 34px; margin-bottom: 6px; }
    .sg-head select, .sg-head button { width: auto; margin: 0; font-size: 13px; padding: 6px 10px; }
    .sg-head .subtitle { margin: 0; }
    .sg-dates { display: flex; gap: 8px; margin: 0 0 8px; }
    .sg-dates[hidden] { display: none; }
    .sg-dates input { margin: 0; }
    .sg-score { font-size: 30px; font-weight: 700; line-height: 1.15; }
    .sg-line { font-size: 14px; padding: 2px 0; }
    .sg-day { padding: 7px 0; border-top: 1px solid var(--border); font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
    .sg-day > .sg-line { padding: 0; align-items: baseline; }
    .sg-day small, .sg-praise small { display: block; color: var(--muted); font-size: 13px; }
    .sg-day small.sg-green { color: var(--green); }
    .sg-day.more { display: none; }
    .sg-all .sg-day.more { display: block; }
    .sg-link { background: none; border: 0; margin: 0; padding: 4px 0; width: auto; color: var(--link); font-size: 13px; font-weight: 600; cursor: pointer; }
    .sg-green { color: var(--green); } .sg-red { color: var(--red); }
    .sg-day b.sg-green, .sg-day b.sg-plain, .sg-day b.sg-red { white-space: nowrap; }
    .sg-miss { display: grid; grid-template-columns: 116px 1fr 24px; gap: 8px; align-items: center; font-size: 14px; padding: 2px 0; }
    .sg-miss i { display: block; height: 8px; border-radius: 4px; background: var(--btn-bg); }
    .sg-praise { padding: 6px 0; border-top: 1px solid var(--border); font-size: 14px; overflow-wrap: anywhere; }
    .sg-team td, .sg-team th { padding: 7px 8px; }
    .sg-team tr[data-id] { cursor: pointer; }
    .sg-mine { display: block; margin: 0 2px 12px; font-size: 14px; }
    @media (max-width: 900px) { .sg { grid-template-columns: 1fr; } .sg-link, .sg-head select, .sg-head button { min-height: 44px; } }`;
  if (!document.getElementById('signoff-record-style')) {
    const s = document.createElement('style');
    s.id = 'signoff-record-style';
    s.textContent = STYLE;
    document.head.append(s);
  }

  // ---------- working it out ----------
  const today = () => sydneyDateKey(new Date());
  const monthsAgo = (n) => { const [y, m, d] = today().split('-').map(Number); return new Date(Date.UTC(y, m - 1 - n, d)).toISOString().slice(0, 10); };
  const first = (name) => String(name || 'Someone').split(' ')[0];
  const why = (words) => `"${escapeHtml(words)}"`;
  const title = (item) => (item.kind === 'task' ? item.words || 'A task' : KINDS[item.kind] || item.kind);
  // p: { done, reason, chased }
  function tally(p) {
    const good = p.done + p.reason, of = good + p.chased;
    return { good, of, pct: of ? Math.floor((good * 100) / of) : 0 }; // floor: 89.9% is not 90%
  }
  // said: job_signoff_record or job_signoff_scores, for the target and whether labels have started
  function label(t, said) {
    if (!said.labels || t.of < ENOUGH) return '';
    if (t.pct >= said.exceeding) return '<span class="badge accepted">Exceeding</span>';
    return t.pct >= said.meeting ? '<span class="badge accepted">Meeting</span>' : '<span class="badge sent">Under target</span>';
  }
  const starts = (said) => (said.counts_from > today() ? `Counting starts ${dayKeyLabel(said.counts_from)}.` : 'Nothing signed off in these dates.');
  const scores = (from, to) => supabaseClient.rpc('job_signoff_scores', { p_from: from, p_to: to });
  const recent = () => scores(monthsAgo(3), today());

  // ---------- the employee card ----------
  function card(el, person, { manage = false } = {}) {
    let range = '3', from = monthsAgo(3), to = today(), all = false, data = null, typing = 0;
    const part = (name) => el.querySelector(`[data-part="${name}"]`);

    async function read() {
      const asked = `${from}|${to}`;
      const { data: got, error } = await supabaseClient.rpc('job_signoff_record', { p_person: person.id, p_from: from, p_to: to });
      if (asked !== `${from}|${to}`) return; // other dates were picked while it loaded
      if (!part('score')) frame();
      if (error) { none(`<div class="error-box">${escapeHtml(friendlyError(error))}</div><button type="button" class="secondary" data-again>Try again</button>`); return; }
      data = got;
      draw();
    }
    // no figures to show for these dates: say why where the score goes, the dates stay
    function none(html) {
      part('score').innerHTML = html;
      part('days').innerHTML = part('missed').innerHTML = '';
    }

    const scoreHtml = (t, n) => {
      if (!t.of) return `<p class="subtitle" style="margin:6px 0 0;">${starts(data)}</p>`;
      const enough = t.of >= ENOUGH;
      const months = {};
      data.days.forEach((d) => { const m = (months[d.day.slice(0, 7)] ||= { done: 0, reason: 0, chased: 0 }); m[d.state]++; });
      let was = null;
      const rows = Object.keys(months).sort().map((key) => {
        const m = tally(months[key]), up = was && was.of >= ENOUGH && m.of >= ENOUGH && m.pct > was.pct;
        was = m;
        return `<div class="sg-line"><span>${new Date(`${key}-15T12:00:00Z`).toLocaleDateString('en-AU', { month: 'long', timeZone: 'UTC' })}</span><span>${m.good} of ${m.of}${up ? ' <span class="sg-green" title="Better than the month before">&#9650;</span>' : ''}</span></div>`;
      });
      return `
        <div class="sg-line"><span class="sg-score">${t.good} of ${t.of}</span>${label(t, data)}</div>
        <p class="subtitle" style="margin:2px 0 8px;">jobs signed off, no chasing needed${enough ? ` (${t.pct}%)${data.labels ? `. Target ${data.meeting}%` : ''}` : ''}</p>
        ${Object.keys(STATES).map((s) => `<div class="sg-line"><span class="sg-${STATES[s][1]}">${STATES[s][0]}</span><b>${n[s]}</b></div>`).join('')}
        <h3>By month</h3>${rows.join('')}`;
    };

    const dayHtml = (d, i) => {
      const [words, colour] = STATES[d.state], off = d.asks.length && d.asks.every((a) => !a.counted);
      const praise = data.well_dones.filter((w) => w.project_id === d.project_id && w.day === d.day);
      return `<div class="sg-day${i >= SHOWN ? ' more' : ''}">
        <div class="sg-line"><span><a class="link-quiet" href="/project.html?id=${escapeHtml(d.project_id)}&day=${escapeHtml(d.day)}"><b>J${escapeHtml(d.job_number)}</b></a> ${dayKeyLabel(d.day)}</span><b class="sg-${colour}">${words}</b></div>
        ${d.items.filter((it) => it.reason).map((it) => `<small>${it.kind === 'materials' ? 'No materials' : escapeHtml(title(it))}: ${why(it.reason)}</small>`).join('')}
        ${d.asks.map((a) => `<small>${escapeHtml(a.by)} asked${a.question ? `: ${escapeHtml(a.question)} ${a.answer ? `Answer: ${why(a.answer)}` : 'No reply yet.'}` : '. The question was deleted from the Feed.'}</small>`).join('')}
        ${praise.map((w) => `<small class="sg-green">Well done from ${escapeHtml(w.by)}: ${why(w.note)}</small>`).join('')}
        ${off ? '<small>Not counted as chased.</small>' : ''}
        ${manage && d.asks.length ? `<button type="button" class="sg-link" data-count="${escapeHtml(d.wrapup_id)}" data-off="${off ? '' : '1'}">${off ? 'Count it' : "Don't count this"}</button>` : ''}
      </div>`;
    };

    const missedHtml = () => {
      const n = {};
      data.days.forEach((d) => d.missed.forEach((k) => { n[k] = (n[k] || 0) + 1; }));
      const kinds = Object.keys(n).sort((a, b) => n[b] - n[a]), most = Math.max(1, ...Object.values(n));
      return `${kinds.map((k) => `<div class="sg-miss"><span>${KINDS[k]}</span><i style="width:${Math.max(4, (n[k] / most) * 100)}%"></i><b>${n[k]}</b></div>`).join('') || '<p class="subtitle" style="margin:0;">Nothing.</p>'}
        ${data.moved.length ? `<h3>Put off more than twice</h3>${data.moved.map((m) => `<div class="sg-line"><span><a class="link-quiet" href="/project.html?id=${escapeHtml(m.project_id)}">J${escapeHtml(m.job_number)}</a> ${escapeHtml(m.words)}</span><b>${m.times} times</b></div>`).join('')}` : ''}`;
    };

    // drawn once, so a date box is never replaced while someone is typing in it
    function frame() {
      el.innerHTML = `<div class="sg">
        <div class="card">
          <div class="sg-head"><h2>Job sign-off</h2>
            <select aria-label="Dates">${[['3', 'Last 3 months'], ['12', 'Last 12 months'], ['pick', 'Pick dates']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
          <div class="sg-dates" hidden><input type="date" data-from max="9999-12-31" aria-label="From" /><input type="date" data-to max="9999-12-31" aria-label="To" /></div>
          <div data-part="score"></div>
        </div>
        <div class="card">
          <div class="sg-head"><h2>Every day ${manage ? 'they' : 'you'} signed off</h2></div>
          <div data-part="days"></div>
        </div>
        <div class="card">
          <div class="sg-head"><h2>What gets missed</h2></div>
          <div data-part="missed"></div>
          <div class="sg-head" style="margin-top:14px;"><h2>Well done</h2>${manage ? '<button type="button" class="secondary" data-praise>+ Add</button>' : ''}</div>
          <div data-part="praise"></div>
        </div>
      </div>`;
    }
    function draw() {
      const n = { done: 0, reason: 0, chased: 0 };
      data.days.forEach((d) => { n[d.state]++; });
      const extra = data.days.length - SHOWN;
      part('score').innerHTML = scoreHtml(tally(n), n);
      part('days').innerHTML = `<div class="${all ? 'sg-all' : ''}">${data.days.map(dayHtml).join('') || '<p class="subtitle" style="margin:0;">None yet.</p>'}</div>
        ${extra > 0 && !all ? `<button type="button" class="sg-link" data-older>Show ${extra} older</button>` : ''}`;
      part('missed').innerHTML = missedHtml();
      part('praise').innerHTML = data.well_dones.map((w) => `<div class="sg-praise">${why(w.note)}<small>${escapeHtml(w.by)}, ${w.job_number ? `J${escapeHtml(w.job_number)}, ` : ''}${dayKeyLabel(sydneyDateKey(new Date(w.at)))}</small></div>`).join('') || '<p class="subtitle" style="margin:0;">None yet.</p>';
    }

    el.addEventListener('change', (e) => {
      const boxes = el.querySelector('.sg-dates');
      if (e.target.matches('.sg-head select')) {
        range = e.target.value;
        boxes.hidden = range !== 'pick';
        if (range !== 'pick') [from, to] = [monthsAgo(Number(range)), today()];
        boxes.querySelector('[data-from]').value = from;
        boxes.querySelector('[data-to]').value = to;
        clearTimeout(typing);
        if (range !== 'pick' || !data) read();
      } else if (e.target.closest('.sg-dates')) {
        from = boxes.querySelector('[data-from]').value;
        to = boxes.querySelector('[data-to]').value;
        clearTimeout(typing);
        if (from && to && from <= to) typing = setTimeout(read, 400); // each digit of a typed year is a change
        else none('<p class="subtitle" style="margin:6px 0 0;">Pick a From and a To, in that order.</p>');
      }
    });
    el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-older]')) { all = true; draw(); return; }
      if (e.target.closest('[data-again]')) { read(); return; }
      if (e.target.closest('[data-praise]')) { wellDone(person, { jobs: data ? data.days : [] }, read); return; }
      const count = e.target.closest('[data-count]');
      if (!count) return;
      count.disabled = true;
      const { error } = await supabaseClient.rpc('job_signoff_dont_count', { p_wrapup_id: count.dataset.count, p_off: !!count.dataset.off });
      if (error) { count.disabled = false; showToast(friendlyError(error), { error: true }); return; }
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
      ${job || !jobs.length ? '' : `<label for="wd-job">Which job?</label><select id="wd-job"><option value="">Not about one job</option>${jobs.slice(0, 30).map((d, i) => `<option value="${i}">J${escapeHtml(d.job_number)} ${escapeHtml(d.name)}, ${dayKeyLabel(d.day)}</option>`).join('')}</select>`}
      <p class="subtitle" style="margin:8px 0 0;">${escapeHtml(first(person.full_name))} is told, and it stays on their card.</p>
      <div style="display:flex; gap:8px; margin-top:12px;"><button type="button" id="wd-send" disabled>Send</button><button type="button" class="secondary" id="wd-cancel">Cancel</button></div>
      <div id="wd-msg"></div>`, { closeOnBackdrop: true });
    const note = o.querySelector('#wd-note'), send = o.querySelector('#wd-send'), pick = o.querySelector('#wd-job');
    note.addEventListener('input', () => { send.disabled = note.value.trim().length < 3; });
    o.querySelector('#wd-cancel').addEventListener('click', () => o.remove());
    send.addEventListener('click', async () => {
      const about = job || (pick && pick.value !== '' ? jobs[Number(pick.value)] : null);
      send.disabled = true;
      send.textContent = 'Sending...';
      const { data: { session } } = await supabaseClient.auth.getSession();
      const { error } = await supabaseClient.from('staff_well_dones').insert({ id, person_id: person.id, by_id: session.user.id, note: note.value.trim(), project_id: about ? about.project_id : null, day: about ? about.day : null });
      if (error && error.code !== '23505') { // 23505: the first try landed
        send.disabled = false;
        send.textContent = 'Send';
        o.querySelector('#wd-msg').innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`;
        return;
      }
      o.remove();
      showToast(`${first(person.full_name)} has been told.`);
      onSaved();
    });
    note.focus();
  }

  // js/site-reports-list.js leaves a .sr-praise beside each sign-off. Admin and Finance only
  async function dayPraise(el, project) {
    const spots = [...el.querySelectorAll('.sr-praise')];
    if (!spots.length) return;
    const [{ data, error }, { data: { session } }] = await Promise.all([
      supabaseClient.from('staff_well_dones').select('person_id, day, note, by:profiles!staff_well_dones_by_id_fkey(full_name)').eq('project_id', project.id).order('created_at'),
      supabaseClient.auth.getSession(),
    ]);
    if (error) { console.error('Well done could not be read:', error.message); return; }
    spots.forEach((spot) => {
      const { person, name, day } = spot.dataset;
      spot.innerHTML = `${data.filter((w) => w.person_id === person && w.day === day).map((w) => `<div class="sg-green">Well done ${escapeHtml(first(name))}, from ${escapeHtml(w.by ? w.by.full_name : 'someone')}: ${why(w.note)}</div>`).join('')}
        ${person === session.user.id ? '' : `<button type="button" class="sg-link">Well done, ${escapeHtml(first(name))}</button>`}`;
      const button = spot.querySelector('button');
      if (button) button.addEventListener('click', () => wellDone({ id: person, full_name: name }, { job: { project_id: project.id, job_number: project.job_number, day } }, () => dayPraise(el, project)));
    });
  }

  // ---------- the KPI that fills itself in ----------
  async function fillKpis(kpis, personId) {
    await Promise.all(kpis.filter((k) => k.measure_key === 'job_signoff' && k.status !== 'cancelled').map(async (k) => {
      const { data, error } = await scores(k.period_start, k.period_end);
      if (error) { k.result = 'Could not be worked out just now'; return; }
      const mine = data.people.find((p) => p.person_id === personId), t = tally(mine || { done: 0, reason: 0, chased: 0 });
      k.result = !t.of ? 'Nothing signed off yet' : t.of < ENOUGH ? `${t.good} of ${t.of}, too few to say` : `${t.good} of ${t.of} (${t.pct}%)`;
      k.status = k.period_end < today() && data.labels && t.of >= ENOUGH ? (t.pct >= k.measure_pct ? 'met' : 'not_met') : 'active';
    }));
  }
  async function editKpi(person, kpi, onSaved) {
    const { data: set } = kpi ? { data: null } : await supabaseClient.from('company_settings').select('signoff_meeting_pct').eq('id', 1).single();
    const o = openModal(`
      <h2 style="margin-top:0;">Job sign-off KPI</h2>
      <p class="subtitle" style="margin:0 0 8px;">The app fills in the result from ${escapeHtml(first(person.full_name))}'s sign-offs, and Met or Not met when the dates are over.</p>
      <label for="sk-pct">Signed off with no chasing needed, at least %</label><input type="number" id="sk-pct" min="1" max="100" value="${kpi ? kpi.measure_pct : (set && set.signoff_meeting_pct) || 90}" />
      <div class="grid cols-2"><div><label for="sk-from">From</label><input type="date" id="sk-from" value="${kpi ? kpi.period_start : today()}" /></div><div><label for="sk-to">To</label><input type="date" id="sk-to" value="${kpi ? kpi.period_end : monthsAgo(-3)}" /></div></div>
      <div style="display:flex; gap:8px; margin-top:12px;"><button type="button" id="sk-save">Save</button><button type="button" class="secondary" id="sk-cancel">Cancel</button></div>
      <div id="sk-msg"></div>`);
    const val = (id) => o.querySelector(id).value, save = o.querySelector('#sk-save');
    const bad = (words) => { save.disabled = false; o.querySelector('#sk-msg').innerHTML = `<div class="error-box">${escapeHtml(words)}</div>`; };
    o.querySelector('#sk-cancel').addEventListener('click', () => o.remove());
    save.addEventListener('click', async () => {
      const pct = Math.round(Number(val('#sk-pct')));
      if (!(pct >= 1 && pct <= 100)) { bad('Put in a target from 1 to 100.'); return; }
      if (!val('#sk-from') || !val('#sk-to') || val('#sk-to') < val('#sk-from')) { bad('Pick a From and a To, in that order.'); return; }
      save.disabled = true;
      const row = { profile_id: person.id, title: `Job sign-off ${pct}% or better`, target: `${pct}%`, measure: 'Filled in by the app', measure_key: 'job_signoff', measure_pct: pct,
        period_start: val('#sk-from'), period_end: val('#sk-to'), status: 'active', result: null, updated_at: new Date().toISOString() };
      const { data, error } = await (kpi ? supabaseClient.from('staff_kpis').update(row).eq('id', kpi.id) : supabaseClient.from('staff_kpis').insert(row)).select().single();
      if (error) { bad(friendlyError(error)); return; }
      await fillKpis([data], person.id);
      o.remove();
      onSaved(data);
    });
  }

  // ---------- Team, My Day, Settings ----------
  async function team(el) {
    const { data, error } = await recent();
    if (error) { console.error('Job sign-offs could not be read:', error.message); return; }
    const here = data.people.filter((p) => p.active);
    el.innerHTML = `<div class="card">
      <div class="sg-head"><h2 style="margin:0;">Job sign-off</h2><span class="subtitle">Last 3 months</span></div>
      ${here.length ? `<table class="sg-team"><thead><tr><th>Name</th><th>No chasing needed</th><th>Reasons</th><th>Misses most</th></tr></thead><tbody>
        ${here.map((p) => { const t = tally(p); return `<tr data-id="${escapeHtml(p.person_id)}"><td><a class="link-quiet" href="/staff.html?id=${escapeHtml(p.person_id)}&tab=kpis">${escapeHtml(p.name)}</a></td><td>${t.good} of ${t.of} ${label(t, data)}</td><td>${p.reason}</td><td>${p.most ? KINDS[p.most] : '-'}</td></tr>`; }).join('')}
      </tbody></table>` : `<p class="subtitle" style="margin:0;">${starts(data)}</p>`}</div>`;
    el.addEventListener('click', (e) => { const row = e.target.closest('tr[data-id]'); if (row && !e.target.closest('a')) location.href = `/staff.html?id=${row.dataset.id}&tab=kpis`; });
  }
  async function mine(el) {
    const [{ data, error }, { data: { session } }] = await Promise.all([recent(), supabaseClient.auth.getSession()]);
    const me = !error && data.people.find((p) => p.person_id === session.user.id);
    if (!me) return;
    const t = tally(me);
    el.innerHTML = `<a class="sg-mine link-quiet" href="/staff.html?id=${escapeHtml(me.person_id)}&tab=kpis">Job sign-off: <b>${t.good} of ${t.of}</b>, no chasing needed</a>`;
  }
  function target(el, settings) {
    el.innerHTML = `<h2>Job sign-off target</h2>
      <p class="subtitle" style="margin-bottom:10px;">How many of a person's sign-offs should need no chasing. It shows on their card and the Team page, after the first four weeks and once they have ${ENOUGH}.</p>
      <div class="grid cols-2"><div><label for="sg-meet">Meeting, at least %</label><input type="number" id="sg-meet" min="1" max="100" value="${Number(settings.signoff_meeting_pct)}" /></div>
        <div><label for="sg-exceed">Exceeding, at least %</label><input type="number" id="sg-exceed" min="1" max="100" value="${Number(settings.signoff_exceeding_pct)}" /></div></div>
      <div style="margin-top:12px;"><button type="button" id="sg-save">Save target</button></div><div id="sg-msg"></div>`;
    el.querySelector('#sg-save').addEventListener('click', async (e) => {
      const meet = Math.round(Number(el.querySelector('#sg-meet').value)), exceed = Math.round(Number(el.querySelector('#sg-exceed').value)), msg = el.querySelector('#sg-msg');
      if (!(meet >= 1 && exceed >= meet && exceed <= 100)) { msg.innerHTML = '<div class="error-box">Exceeding has to be the same as Meeting or higher, up to 100.</div>'; return; }
      e.target.disabled = true;
      const { error } = await supabaseClient.from('company_settings').update({ signoff_meeting_pct: meet, signoff_exceeding_pct: exceed }).eq('id', 1);
      e.target.disabled = false;
      msg.innerHTML = error ? `<div class="error-box">${escapeHtml(friendlyError(error))}</div>` : '<div class="success-box">Saved.</div>';
    });
  }

  window.signoffRecord = { card, fillKpis, editKpi, team, mine, target, dayPraise };
})();
