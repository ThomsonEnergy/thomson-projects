// Home > Needs attention (item 225): how the lines look and what their buttons do. What they are is
// js/home-attention.js, the look is css/home.css.
//   drawAttention(el, data, { me, role, reload })   draws what attentionItems() gave. Yours first, a group each
//     (To book, Quotes to finish, Your tasks...), then jobs not done as expected (js/signoff-office.js) and the
//     office, one line for each type. reload({ only }) reads it all again, or only those checks
// A long group scrolls inside itself; what is open and how far down each is scrolled is kept on the tile
// (data-inner), so a redraw, or Back (js/tiles.js), finds it the same. While a question to the crew is being typed, or
// a ticked task can still be undone, a redraw waits and the newest list is drawn after.
// Assign opens js/assigned-to.js, Book the Schedule with that job picked. Done ticks the task through
// js/task-core.js, the one way a task is ticked anywhere: Undo for a moment, then the line slides off.
// Who calls it: home.html. Needs supabase-client.js and js/home-attention.js first. Saves only through those two files.
(function () {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const esc = escapeHtml;
  const TICKED = { only: ['tasks', 'toConfirm'] }; // all a tick can change
  const badge = (n, late) => `<span class="ht-count${late ? ' late' : ''}">${n}</span>`;

  // ---------- drawing ----------
  function rowHtml(i) {
    const name = esc(i.words);
    const buttons = i.step && i.group !== 'incomplete' ? `<button type="button" class="secondary na-assign" aria-label="Assign ${name}">Assign</button>
        ${i.group === 'book' ? `<a class="btn" href="/schedule.html?book=${i.id}" aria-label="Book ${name}">Book</a>` : `<a class="btn" href="${esc(i.href)}" aria-label="Open ${name}">Open</a>`}`
      : i.task ? `<label class="btn na-tick"><input type="checkbox" class="tk-box" data-id="${i.id}" aria-label="Done: ${name}" /><span>Done</span></label>`
        : '';
    return `<div class="na-row" data-id="${esc(i.id)}">
      <span class="na-days${i.late ? ' late' : ''}">${esc(i.badge)}</span>
      <a class="na-words" href="${esc(i.href)}" title="${esc([i.words, i.sub].filter(Boolean).join('\n'))}"><b>${i.urgent && window.teUrgent ? `${teUrgent.mark} ` : ''}${name}</b>${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</a>
      ${buttons}
    </div>`;
  }
  // show: how many lines are always in sight (css/home.css), the half one says there is more. all: how many there are
  function groupHtml({ key, title }, { mine, held }) {
    const rows = mine.filter((i) => i.group === key), others = key === 'book' ? held : [];
    if (!rows.length && !others.length) return '';
    const show = Math.min(rows.length, key === 'book' ? 4.5 : 3.5);
    return `<h3 class="na-head">${title}${rows.length ? badge(rows.length, rows.some((i) => i.late)) : ''}</h3>
      ${rows.length ? `<div class="na-list${key === 'book' ? ' first' : ''}" data-key="${key}" style="--show:${show}; --all:${rows.length}">${rows.map(rowHtml).join('')}</div>` : ''}
      ${others.map((o) => `<p class="na-held">${esc(o.name)} has ${o.n} to book, oldest <span${o.late ? ' class="late"' : ''}>${naDays(o.oldest)}</span></p>`).join('')}`;
  }
  function officeHtml(lines, open) {
    if (!lines.length) return '';
    const inner = (l) => `<span>${esc(l.words)}</span>${l.late ? `<span class="ht-count late">${l.late} late</span>` : ''}<i aria-hidden="true"></i>`;
    return `<h3 class="na-head">Office <small>everyone's, one line each</small></h3><div class="na-office">${lines.map((l) => (l.href
      ? `<a class="na-line" href="${esc(l.href)}">${inner(l)}</a>`
      : `<details data-key="${l.key}"${open.has(l.key) ? ' open' : ''}><summary class="na-line">${inner(l)}</summary>${l.rows.map((r) => `<a class="na-line" href="${esc(r.href)}"><span>${esc(r.words)}</span>${r.late ? '<span class="ht-count late">late</span>' : ''}</a>`).join('')}</details>`)).join('')}</div>`;
  }
  function signoffHtml(jobs, open) {
    if (!jobs.length) return '';
    const title = 'Not done as expected';
    return `<section class="ha-group${open ? ' open' : ''}" data-key="signoff">
      <h3 class="na-head home-laptop">${title}${badge(jobs.length, true)}</h3>
      <button type="button" class="ha-toggle home-phone" aria-expanded="${open}">${title}${badge(jobs.length, true)}</button>
      <div class="ha-items">${signoffOffice.listHtml(jobs)}</div>
    </section>`;
  }

  // data-inner on the tile: "book:94 signoff:1", how far down a group is scrolled or that it is open
  const kept = (tile) => new Map((tile.dataset.inner || '').split(' ').filter(Boolean).map((x) => x.split(':')).map(([k, v]) => [k, Number(v)]));
  function keep(el) {
    if (!el.offsetParent) return; // a closed tile has no scroll to read
    el.closest('.te-tile').dataset.inner = [...el.querySelectorAll('[data-key]')]
      .map((x) => [x.dataset.key, x.matches('.na-list') ? Math.round(x.scrollTop) : Number(x.matches('.open, [open]'))]).filter(([, v]) => v).map((x) => x.join(':')).join(' ');
  }

  window.drawAttention = function drawAttention(el, data, { me, role, reload }) {
    Object.assign(el, { _me: me, _reload: reload, _waiting: null });
    if ((window.signoffOffice && signoffOffice.busy(el)) || el.querySelector('.na-row.done')) { el._waiting = () => drawAttention(el, data, { me, role, reload }); return; }
    const inner = kept(el.closest('.te-tile')), first = !el._drawn, { mine, office, signoffs, failed } = data;
    const top = el.scrollTop;
    el._drawn = data;
    el.innerHTML = `${failed ? '<p class="na-fail" role="status">Some of this could not be loaded. <button type="button" class="secondary btn-sm na-again">Try again</button></p>' : ''}
      ${!mine.length && !failed ? '<p class="na-none">All done</p>' : ''}
      ${ATTENTION_GROUPS.map((g) => groupHtml(g, data)).join('')}
      ${signoffHtml(signoffs, inner.has('signoff') || (!mine.length && !office.length))}
      ${officeHtml(office, inner)}`;
    el.scrollTop = top;
    el.querySelectorAll('.na-list').forEach((list) => { list.scrollTop = inner.get(list.dataset.key) || 0; });
    if (first) { // the shimmer hands over to the lines (docs/MOTION.md move 5)
      el.classList.add('te-reveal');
      setTimeout(() => el.classList.remove('te-reveal'), 500);
    }
    if (window.signoffOffice) {
      const caughtUp = () => { if (el._waiting) el._waiting(); };
      signoffOffice.wire(el, { onSent: caughtUp, onFree: caughtUp });
      signoffOffice.slot(el);
    }
    if (mine.some((i) => i.task)) readyToTick(el, mine.filter((i) => i.task).map((i) => i.task), me, role);
    wire(el);
  };

  // ---------- buttons ----------
  function wire(el) {
    if (el._wired) return;
    el._wired = true;
    el.addEventListener('scroll', () => keep(el), { capture: true, passive: true });
    el.addEventListener('toggle', () => keep(el), true);
    el.addEventListener('click', (e) => {
      const fold = e.target.closest('.ha-toggle'), assign = e.target.closest('.na-assign'), again = e.target.closest('.na-again');
      if (fold) { fold.setAttribute('aria-expanded', String(fold.parentElement.classList.toggle('open'))); keep(el); }
      if (assign) handOver(el, assign);
      if (again) { again.disabled = true; again.textContent = 'Loading...'; el._reload(); }
    });
  }
  // holder_id: who really has it. While the cover sees the list (person_id) it is still the bookings owner's,
  // so the cover can take one on for good.
  async function handOver(el, button) {
    const row = button.closest('.na-row'), { step } = el._drawn.mine.find((i) => i.step && i.id === row.dataset.id);
    try {
      await loadJsOnce('/js/assigned-to.js?v=1', () => typeof openAssign === 'function');
      openAssign({
        project: { id: step.id, name: step.name, job_number: step.job_number, quote_number: step.quote_number },
        personId: step.holder_id, userId: el._me, anchor: button,
        onDone: async (to) => { if (to.id !== step.person_id) await slideOff(row); el._reload({ only: ['steps'] }); },
      });
    } catch (err) { showToast(friendlyError(err), { error: true }); }
  }
  async function slideOff(row) {
    if (calm.matches || !row.isConnected) return;
    row.classList.add('gone');
    await new Promise((ok) => setTimeout(ok, 220));
  }

  // The ticks: js/task-core.js saves, and calls redraw() with the tick on screen, once it is saved or was
  // refused, and when the moment to undo it has passed.
  async function readyToTick(el, tasks, me, role) {
    const rowOf = (t) => el.querySelector(`.na-row[data-id="${t.id}"]`);
    const store = el._tasks = { projectId: null, tasks, staff: [], userId: me, role, blocked: null, err: null, redraw() {
      if (store.err) showToast(store.err.text, { error: true });
      if (store.blocked) showToast(`Tick off its ${teTasks.plural(tasks.filter((k) => k.parent_task_id === store.blocked && !k.completed).length, 'open subtask')} first.`);
      store.err = store.blocked = null;
      tasks.forEach((t) => {
        const row = rowOf(t);
        if (!row || el._tasks !== store) return;
        const box = row.querySelector('.tk-box');
        box.checked = t.completed;
        box.nextElementSibling.textContent = t.completed ? 'Undo' : 'Done';
        const was = row.classList.contains('done');
        row.classList.toggle('done', t.completed);
        if (t.completed && !teTasks.inPlace(store, t)) leave(row);
        else if (was && !t.completed && !el.querySelector('.na-row.done')) el._reload(TICKED);
      });
    } };
    try { await loadJsOnce('/js/task-core.js?v=4', () => !!window.teTasks); } catch { return; } // tapped with no signal: change below says so
    teTasks.wire(el, () => el._tasks, () => {});
  }
  document.addEventListener('change', (e) => { // the first tap, with that file not here yet
    if (!window.teTasks && e.target.matches('#action-items .tk-box')) { e.target.checked = false; showToast('No signal. Try again when you have reception.', { error: true }); }
  });
  async function leave(row) {
    const el = row.closest('#action-items');
    if (row.classList.contains('gone')) return;
    row.inert = true;
    await slideOff(row);
    row.remove();
    if (!el.querySelector('.na-row.done')) el._reload(TICKED); // a repeating task has its next one by now
  }
})();
