// Assigned to (item 225): who has the next step on a quote or job, and handing it to someone else.
// Loaded with loadJsOnce('/js/assigned-to.js?v=1', () => typeof openAssign === 'function') by the job page,
// New quote, Quotes and Home. Stands alone: it brings its own styles and needs supabase-client.js, and css/motion.css for the sheet.
//   openAssign({ project: { id, name, job_number, quote_number }, personId, userId, anchor, onDone })
//        the small sheet: pick a person, a note if wanted, "Hand to Nathan". personId has it now; userId is the
//        signed-in person (looked up when left out). With anchor (the button tapped) it opens under it on a laptop.
//        onDone({ id, name }) once it is saved.
//   mountAssigned(el, { project, userId, canAssign, onChanged })   the "Assigned to: You" button in el, or the
//        plain name for crew. Reads project.next_step_person and keeps it right after a hand over. el.nowWith(id)
//        draws it again when the database moved it (js/job-tasks.js, after a task moves the stage)
//   assignProject(projectId, personId, note)   the save on its own: gives { id, name }, throws in plain words
//   assignPeople()   the active Admin, Finance and Sales people: [{ id, full_name, short }], read once a page
//   assignNamer(userId)   gives name(id): "You", "Nathan" (the full name when two share a first name) or ''
//   progressButton(btn, work)   move 6 of docs/MOTION.md: the button becomes the bar while work() runs, then turns
//        back. A second tap does nothing. Give the button class at-go and its words a span.
// Reads profiles; saves only through assign_project, which checks the role, puts the note in the feed and
// tells the person. projects.assigned_to is never read: empty there means whoever owns bookings, and the
// database's next_step_person column gives the real person.

(function addAssignStyle() {
  if (document.getElementById('assigned-to-style')) return;
  const s = document.createElement('style');
  s.id = 'assigned-to-style';
  s.textContent = `
    .at-btn { margin: 2px 0 8px; padding: 5px 14px; font-size: 13px; font-weight: 500; border-radius: 999px !important; max-width: 100%; }
    .at-btn b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .at-btn svg { width: 10px; height: 10px; flex: none; fill: none; stroke: currentColor; stroke-width: 2; }
    .at-name { margin: 0 0 8px !important; }
    .at-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; margin-bottom: 6px; user-select: none; -webkit-user-select: none; }
    .at-head h2 { margin: 0; font-size: 15px; }
    .at-head p { margin: 2px 0 0; overflow-wrap: anywhere; }
    .at-x { flex: none; width: 34px; height: 34px; margin: -6px -8px 0 0; padding: 0; justify-content: center; background: none; color: var(--muted); font-size: 20px; line-height: 1; }
    .at-person { width: 100%; min-height: 36px; margin: 0; padding: 5px 10px; justify-content: space-between; background: none; color: var(--text); font-weight: 500; text-align: left; }
    .at-person span:first-child { min-width: 0; overflow-wrap: anywhere; }
    .at-person small { flex: none; color: var(--muted); font-weight: 400; }
    .at-person:hover:not(:disabled) { background: var(--surface-2); }
    .at-person.on, .at-person.on:hover { background: var(--accent-dim); color: var(--accent); font-weight: 700; }
    .at-person:disabled { opacity: 1; cursor: default; }
    .at-person:disabled span:first-child { color: var(--muted); }
    .at-sheet input.at-note { margin: 8px 0; }
    .at-sheet .at-go { width: 100%; justify-content: center; }
    .at-sheet .error-box { margin: 0 0 8px; }
    .at-go { position: relative; overflow: hidden; user-select: none; -webkit-user-select: none; }
    .at-go > span { position: relative; }
    .at-go::before { content: ''; position: absolute; inset: 0; background: rgba(255, 255, 255, .22); transform: scaleX(0); transform-origin: left; transition: transform .2s ease-out; }
    .at-go.busy::before { transform: scaleX(.9); transition: transform 3s cubic-bezier(.1,.7,.2,1); }
    .at-go.done::before { transform: scaleX(1); transition: transform .15s ease-out; }
    .at-go.busy:disabled { opacity: 1; }
    @media (max-width: 900px), (pointer: coarse) {
      .at-btn, .at-person, .at-sheet .at-go { min-height: 44px; }
      .at-btn, .at-person { font-size: 14px; }
      .at-x { width: 44px; height: 44px; margin: -10px -12px 0 0; }
    }
    @media (prefers-reduced-motion: reduce) { .at-go::before, .at-go.busy::before, .at-go.done::before { transition: none; } }`;
  document.head.appendChild(s);
})();

// ---------- who ----------
let _assignStaff = null;
function assignStaff() {
  return (_assignStaff ||= (async () => {
    const { data, error } = await supabaseClient.from('profiles').select('id, full_name, role, active').order('full_name');
    if (error) { _assignStaff = null; throw error; } // not kept: the next open reads it again
    const first = (p) => (p.full_name || '').trim().split(/\s+/)[0] || 'Unnamed';
    const working = data.filter((p) => p.active);
    return data.map((p) => ({ ...p, full_name: p.full_name || 'Unnamed', short: working.some((o) => o.id !== p.id && first(o) === first(p)) ? p.full_name : first(p) }));
  })());
}
async function assignPeople() {
  return (await assignStaff()).filter((p) => p.active && isPricingRole(p.role)).map(({ id, full_name, short }) => ({ id, full_name, short }));
}
async function assignNamer(userId) {
  const names = new Map((await assignStaff()).map((p) => [p.id, p.short]));
  return (id) => (id && id === userId ? 'You' : names.get(id) || '');
}
const assignMe = async (userId) => userId || ((await getMyProfile()) || {}).id;

// ---------- the save ----------
async function assignProject(projectId, personId, note) {
  const { data, error } = await supabaseClient.rpc('assign_project', { p_project: projectId, p_person: personId, p_note: (note || '').trim() || null });
  if (error) throw new Error(friendlyError(error));
  return { id: data.assigned_to, name: data.name };
}

async function progressButton(btn, work) {
  if (btn.disabled) return undefined;
  btn.disabled = true;
  btn.classList.add('busy');
  try {
    const result = await work();
    btn.classList.add('done');
    await new Promise((ok) => setTimeout(ok, 160)); // the bar is seen to finish
    return result;
  } finally {
    btn.classList.remove('busy', 'done');
    btn.disabled = false;
  }
}

// ---------- the sheet ----------
async function openAssign({ project, personId = null, userId = null, anchor = null, onDone } = {}) {
  if (document.querySelector('.at-sheet')) return; // a double tap opens one
  const overlay = openModal(`
    <div class="at-head"><div><h2>Who has the next step?</h2><p class="subtitle">${escapeHtml(projectRef(project))}</p></div>
      <button type="button" class="at-x" aria-label="Close" title="Close">&times;</button></div>
    <div class="at-people"><p class="subtitle">Loading...</p></div>
    <input class="at-note" type="text" maxlength="1000" placeholder="Add a note (optional)" aria-label="Add a note (optional)" autocomplete="off" />
    <div class="at-msg"></div>
    <button type="button" class="at-go" disabled><span>Pick a person</span></button>`, { maxWidth: 340, zIndex: 210 });
  const card = overlay.querySelector('.card'), list = overlay.querySelector('.at-people'), note = overlay.querySelector('.at-note'), msg = overlay.querySelector('.at-msg'), go = overlay.querySelector('.at-go');
  let picked = null, saving = false;

  const close = () => {
    if (saving) return;
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
    if (anchor && anchor.isConnected) anchor.focus({ preventScroll: true });
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  overlay.querySelector('.at-x').addEventListener('click', close);
  // a tap beside it closes it, but never loses a note
  overlay.addEventListener('click', (e) => { if (e.target === overlay && !note.value.trim()) close(); });

  card.classList.add('at-sheet', 'te-grow');
  const me = await assignMe(userId);
  try {
    const people = await assignPeople();
    people.sort((a, b) => (b.id === me) - (a.id === me));
    list.innerHTML = people.map((p) => `<button type="button" class="at-person" data-id="${escapeHtml(p.id)}" aria-pressed="false"${p.id === personId ? ' disabled' : ''}><span>${p.id === me ? 'You' : escapeHtml(p.full_name)}</span>${p.id === personId ? '<small>Has it now</small>' : ''}</button>`).join('');
    list.addEventListener('click', (e) => {
      const b = e.target.closest('.at-person');
      if (!b || saving) return;
      picked = people.find((p) => p.id === b.dataset.id);
      list.querySelectorAll('.at-person').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      msg.innerHTML = '';
      go.disabled = false;
      go.firstElementChild.textContent = picked.id === me ? 'Take it on' : `Hand to ${picked.short}`;
    });
  } catch (err) { list.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; }

  const send = async () => {
    if (!picked || saving) return;
    saving = true;
    note.readOnly = true;
    msg.innerHTML = '';
    let done = null;
    try { done = await progressButton(go, () => assignProject(project.id, picked.id, note.value)); } catch (err) {
      msg.innerHTML = `<div class="error-box">Not handed over. ${escapeHtml(friendlyError(err))}</div>`;
      msg.scrollIntoView({ block: 'nearest' });
    }
    saving = false;
    note.readOnly = false;
    if (!done) return;
    close();
    showToast(picked.id === me ? 'It is yours now' : `Handed to ${picked.short}`);
    if (onDone) onDone(done);
  };
  go.addEventListener('click', send);
  note.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } });

  // under the button it came from on a laptop, in the middle of the screen on a phone; it grows from there (move 7)
  const from = anchor && matchMedia('(min-width: 901px)').matches ? anchor.getBoundingClientRect() : null;
  if (from && innerHeight - from.bottom - 18 >= Math.min(card.offsetHeight, 320)) {
    overlay.style.background = 'transparent';
    Object.assign(card.style, { position: 'fixed', top: `${from.bottom + 6}px`, left: `${Math.max(12, Math.min(from.left, innerWidth - 352))}px`, width: '340px', maxHeight: `${innerHeight - from.bottom - 18}px`, transformOrigin: 'top left', boxShadow: '0 12px 32px rgba(0,0,0,.4)' });
  }
  card.classList.add('in');
  overlay.querySelector('.at-person:not(:disabled), .at-x').focus({ preventScroll: true });
}

// ---------- the button on the page ----------
async function mountAssigned(el, { project, userId = null, canAssign = false, onChanged } = {}) {
  if (!el) return;
  const me = await assignMe(userId);
  let nameOf = () => '';
  try { nameOf = await assignNamer(me); } catch (err) { console.error('Assigned to: names not read:', err.message); }
  const draw = () => {
    const name = nameOf(project.next_step_person);
    if (!canAssign) { el.innerHTML = name ? `<p class="subtitle at-name">Assigned to: <b>${escapeHtml(name)}</b></p>` : ''; return; }
    el.innerHTML = `<button type="button" class="secondary at-btn" title="Who has the next step. Tap to hand it over.">Assigned to: <b>${escapeHtml(name || 'Pick someone')}</b><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4"/></svg></button>`;
    el.firstElementChild.addEventListener('click', (e) => openAssign({
      project, personId: project.next_step_person, userId: me, anchor: e.currentTarget,
      onDone: (person) => { project.next_step_person = person.id; draw(); if (onChanged) onChanged(person); },
    }));
  };
  el.nowWith = (id) => { if (id === project.next_step_person) return; project.next_step_person = id; draw(); };
  draw();
}
