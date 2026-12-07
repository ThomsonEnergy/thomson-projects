// Long text on a card shows its first lines with a "Show all" button under it, so one wordy
// card does not push the rest of the page down (owner, 7 Dec 2026). Mark the text element with
// data-fold; the height it folds to is the [data-fold] rule in css/job.css. Starts by itself and
// keeps up when the text is rewritten (the installer summary regenerates) or its tab is opened.
// Loaded by project.html. Writes nothing.
(function () {
  const sizes = new ResizeObserver((entries) => entries.forEach((e) => check(e.target)));
  const watched = new WeakSet();

  function check(el) {
    if (!el.isConnected || el.offsetParent === null) return; // hidden tab: checked when it opens
    const next = el.nextElementSibling;
    let btn = next && next.classList.contains('fold-btn') ? next : null;
    if (el.classList.contains('fold-open')) return;
    const cut = el.scrollHeight > el.clientHeight + 4;
    el.classList.toggle('fold-cut', cut);
    if (cut && !btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fold-btn';
      btn.textContent = 'Show all';
      btn.addEventListener('click', () => {
        const open = el.classList.toggle('fold-open');
        el.classList.toggle('fold-cut', !open);
        btn.textContent = open ? 'Show less' : 'Show all';
      });
      el.after(btn);
    } else if (!cut && btn) {
      btn.remove();
    }
  }

  let queued = false;
  function scan() {
    queued = false;
    document.querySelectorAll('[data-fold]').forEach((el) => {
      if (!watched.has(el)) { watched.add(el); sizes.observe(el); }
      check(el);
    });
  }
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  scan();
})();
