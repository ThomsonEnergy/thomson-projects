// One-line text boxes that wrap to show all of their text (item 159, 21 Dec 2026): a
// <textarea class="grow-box" rows="1"> grows to fit, never a cut-off single line, and stays one line of
// text: Enter adds no line break and a pasted one becomes a space. Used by the job card's task title
// (project.html, loaded with the task list) and the Tasks page's Add and Edit task panel (tasks.html).
// Typing and pasting resize a box by themselves; call growBoxes(root) after drawing boxes that already
// hold text. Reads and writes nothing in the database.

// Loaded on demand from more than one place (job card task list and its Add task panel), so a second
// copy that lands while the first is still loading changes nothing.
(function setUpGrowBoxes() {
  if (typeof window.growBoxes === 'function') return;

  const s = document.createElement('style');
  // The height is set below, so the usual textarea minimum and drag handle do not apply.
  s.textContent = 'textarea.grow-box { min-height: 0 !important; resize: none; overflow: hidden; }';
  document.head.appendChild(s);

  const isGrowBox = (el) => el instanceof HTMLTextAreaElement && el.classList.contains('grow-box');

  // Every height reset, then every height read, then every height set: one layout for any number of boxes.
  window.growBoxes = function growBoxes(root) {
    const boxes = isGrowBox(root) ? [root] : [...(root || document).querySelectorAll('textarea.grow-box')];
    boxes.forEach((el) => { el.style.height = 'auto'; });
    // a box not on screen yet (scrollHeight 0) is sized when it is drawn or typed in
    const heights = boxes.map((el) => (el.scrollHeight ? el.scrollHeight + el.offsetHeight - el.clientHeight : 0));
    boxes.forEach((el, i) => { if (heights[i]) el.style.height = `${heights[i]}px`; });
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && isGrowBox(e.target)) e.preventDefault();
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!isGrowBox(el)) return;
    if (el.value.includes('\n')) {
      const at = el.selectionStart;
      el.value = el.value.replace(/\n/g, ' ');
      el.setSelectionRange(at, at);
    }
    window.growBoxes(el);
  });
})();
