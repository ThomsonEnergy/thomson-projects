// Text boxes that grow to fit what is in them (item 159, 21 Dec 2026): a <textarea class="grow-box" rows="1">
// shows all of its text, never a cut-off single line. Used by the job card's task title (project.html,
// loaded with the task list) and the Tasks page's Add and Edit task panel (tasks.html).
// Typing and pasting resize a box by themselves; call growBoxes(root) after drawing boxes that already
// hold text. Reads and writes nothing in the database.

(function addGrowBoxStyle() {
  if (document.getElementById('grow-box-style')) return;
  const s = document.createElement('style');
  s.id = 'grow-box-style';
  // The height is set below, so the usual textarea minimum and drag handle do not apply.
  s.textContent = 'textarea.grow-box { min-height: 0 !important; resize: none; overflow: hidden; }';
  document.head.appendChild(s);
})();

function growBox(el) {
  el.style.height = 'auto';
  if (!el.scrollHeight) return; // not on screen yet: sized when it is drawn or typed in
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
}

function growBoxes(root) {
  (root || document).querySelectorAll('textarea.grow-box').forEach(growBox);
}

document.addEventListener('input', (e) => {
  if (e.target instanceof HTMLTextAreaElement && e.target.classList.contains('grow-box')) growBox(e.target);
});
