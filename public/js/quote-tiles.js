// Building a quote on a phone (item 193): the client card and the five steps are slim tiles, each with a
// green tick when it is done and one line of what is in it. It opens on the first step not finished.
// Steps stay open until they are tapped closed, so two can be compared: the row of step buttons stays at
// the top of the screen, and one tap goes to that step at the place last looked at in it (a second tap,
// on the step already on screen, goes to its start). Phones only, up to 900 px.
//   quoteTiles.draw(project)    after each draw of the quote (null: no steps on this page)
//   quoteTiles.undo()           back to plain cards
//   quoteTiles.reveal(el)       opens the step el is in, before a jump to it
//   quoteTiles.toStep(label)    goes to the step that would not save (a label from js/quote-autosave.js)
//   quoteTiles.toMissing()      goes to the first step the ready to send check is waiting on
// The lines and ticks are read off the page and the quote in memory; nothing is fetched or saved here
// (js/quote-autosave.js saves). Who calls it: js/job-tiles.js and project.html's Email quote button.
// Needs js/tiles.js, and quoteStepTicks() from project.html.
(function () {
  const byId = (id) => document.getElementById(id);
  const set = makeTiles({ name: 'quote' });
  const STEPS = [ // key, tile title, word on its button
    ['client', 'Quote and client', 'Client'],
    ['1', '1. Pre-quote information', 'Info'],
    ['2', '2. Site visit', 'Visit'],
    ['3', '3. Pricing', 'Price'],
    ['4', '4. Scope of works', 'Scope'],
    ['5', '5. Send', 'Send'],
  ];
  // Which step puts right what the ready to send check asks for (its words are _shared/solar-compliance-rules.js).
  // A licence "on file" is put right in Settings, not on the quote: no step.
  const FIX = [['4', /terms and conditions/i], ['1', /pre-quote|VPP|first battery|solar is commissioned|battery location|CEC approved/i], ['3', /stage|STC|Pylon|deposit|prebuild|battery/i]];
  let project = null;
  let first = true;
  let row = null; // the step buttons
  const spots = {}; // how far into each step the person last was
  let quiet = 0; // the page is moving by itself until then

  const value = (id) => (byId(id) ? byId(id).value.trim() : '');
  const words = (id) => (byId(id) ? byId(id).textContent.trim() : '');
  const short = (text, n) => (text.length > n ? `${text.slice(0, n)}...` : text);
  function ticks() {
    return { client: !!(value('p-client') && value('p-address')), ...quoteStepTicks(project, project.cost_centres || []) };
  }
  const waiting = () => [...document.querySelectorAll('#compliance-check-result li')].map((li) => li.textContent);

  // ---------- the closed lines ----------
  const LINES = {
    client() {
      const terms = byId('p-payment-terms');
      return [value('p-client') || 'No client yet', value('p-address') ? terms.options[terms.selectedIndex].text : 'no site address'].join(', ');
    },
    1: () => words('qs1-missing').replace(/\.$/, '') || '',
    2() {
      const booked = words('qs2-inspection-area');
      if (project.site_visit_decision === 'not_needed') return `Not needed${project.site_visit_reason ? `: ${project.site_visit_reason}` : ''}`;
      if (project.site_visit_done) return 'Visit done';
      if (/^Site inspection/.test(booked)) return 'Visit booked, not done yet';
      return project.site_visit_decision === 'needed' ? 'Needs a visit, not booked yet' : 'Not decided yet';
    },
    3() {
      const stages = (project.cost_centres || []).length;
      const total = words('total-display');
      return /[1-9]/.test(total) ? `${stages} stage${stages === 1 ? '' : 's'}, ${total} ex GST` : 'Not priced yet';
    },
    4: () => short(value('p-sow').replace(/\s+/g, ' '), 90) || 'Not written yet',
    5(done) {
      if (done[5]) return project.status === 'sent' ? `Sent${project.sent_at ? ` ${new Date(project.sent_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}` : ''}` : 'Approved';
      const next = STEPS.find(([k]) => k !== '5' && !done[k]);
      if (next) return `After ${next[1].replace(/^\d\. /, '').replace(/^./, (c) => c.toLowerCase())}`;
      const n = waiting().length;
      return n ? `${n} thing${n === 1 ? '' : 's'} to fix first` : 'Ready to send';
    },
  };
  let queued = false;
  function writeLines() {
    queued = false;
    if (!project || !set.isPhone()) return;
    const done = ticks();
    STEPS.forEach(([key]) => {
      if (!set.tiles[key]) return;
      const stuck = [...set.tiles[key].querySelectorAll('.qas-state')].some((s) => /^Not saved/.test(s.textContent.trim()));
      set.fill(key, { done: done[key], line: stuck ? '<span class="ht-bad">Not saved yet, open to see why</span>' : escapeHtml(LINES[key](done)) });
    });
    drawRow(done);
  }
  const changes = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(writeLines); } });

  // ---------- the step buttons ----------
  // Where a step's head sits while it is read: under the row, once the row is at the top of the screen
  const under = () => (parseFloat(getComputedStyle(row).top) || 0) + row.offsetHeight;
  function onScreen() {
    const y = under() + 4;
    return Object.keys(set.tiles).find((k) => { const r = set.tiles[k].getBoundingClientRect(); return r.top <= y && r.bottom > y; }) || '';
  }
  let now = ''; // the step being looked at: the one tapped, then whatever is scrolled to
  function drawRow(done) {
    now ||= onScreen();
    STEPS.forEach(([key, title], i) => {
      const b = row.children[i];
      if (done) b.classList.toggle('done', !!done[key]);
      b.setAttribute('aria-current', key === now ? 'step' : 'false');
      if (done) b.setAttribute('aria-label', `Go to ${title}${done[key] ? ', done' : ''}`);
    });
  }
  function goTo(key) {
    const tile = set.tiles[key];
    const again = now === key && set.isOpen(key);
    quiet = Date.now() + 400;
    now = key; // the last step is too near the end of the page to reach the top
    set.reveal(tile);
    // straight there, no glide: it is a look across at another step, not a scroll
    window.scrollBy(0, tile.getBoundingClientRect().top - under() + (again ? 0 : spots[key] || 0));
    drawRow();
  }
  addEventListener('scroll', () => {
    if (!row || !row.isConnected || !row.offsetParent) return;
    if (Date.now() < quiet) return;
    now = onScreen();
    drawRow();
    if (now && set.isOpen(now)) spots[now] = Math.max(0, under() - set.tiles[now].getBoundingClientRect().top);
  }, { passive: true });

  // A link from one step to a place in another ("Fix on step 1"): a browser cannot go to what is folded away
  document.addEventListener('click', (e) => {
    const a = !e.defaultPrevented && e.target.closest('#panel-quote a[href^="#"]');
    const to = a && project && set.isPhone() && document.querySelector(a.getAttribute('href'));
    if (!to) return;
    e.preventDefault();
    set.reveal(to);
    window.scrollBy(0, to.getBoundingClientRect().top - under() - 60); // 60: the head of the open step
  });

  function goFix(key) {
    if (!set.tiles[key]) return;
    spots[key] = 0;
    goTo(key);
  }
  function toStep(label) {
    if (!project || !set.isPhone()) return;
    goFix({ 'Quote and client': 'client', 'Pre-quote information': '1', 'Site visit': '2', 'Scope of works': '4' }[label] || '3');
  }
  function toMissing() {
    if (!project || !set.isPhone()) return;
    const keys = waiting().filter((text) => !/\bon file\b/i.test(text)).map((text) => (FIX.find(([, words]) => words.test(text)) || [])[0]).filter(Boolean).sort();
    if (keys.length) goFix(keys[0]);
  }

  // ---------- drawing them ----------
  function undo() {
    changes.disconnect();
    set.undo();
    if (row) row.remove();
    row = null;
  }
  function draw(next) {
    undo();
    project = next;
    const panel = byId('panel-quote');
    if (!project || !panel || !set.isPhone()) return;
    row = document.createElement('nav');
    row.id = 'qt-steps';
    row.innerHTML = STEPS.map(([key, , word]) => `<button type="button" data-step="${key}"><b>${key === 'client' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>' : key}</b><span>${word}</span></button>`).join('');
    row.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) goTo(b.dataset.step); });
    panel.prepend(row);
    STEPS.forEach(([key, title]) => {
      const card = byId(`qstep-${key}`);
      const mark = document.createElement('i');
      card.before(mark);
      set.gather(key, title, [card], mark);
      mark.remove();
      set.tiles[key].addEventListener('click', (e) => { if (e.target.closest('.ht-toggle')) quiet = Date.now() + 700; }, true);
      changes.observe(set.tiles[key].querySelector('.ht-body'), { childList: true, subtree: true, characterData: true }); // a save, a pick, the check
    });
    changes.observe(byId('quote-steps-bar'), { childList: true }); // drawn again when a step's tick changes
    writeLines();
    if (!first) { set.again(); return; }
    first = false;
    if (set.back()) return;
    const done = ticks();
    const todo = STEPS.find(([k]) => !done[k]);
    if (todo) set.reveal(set.tiles[todo[0]]);
  }

  window.quoteTiles = { draw, undo, reveal: set.reveal, toStep, toMissing };
})();
