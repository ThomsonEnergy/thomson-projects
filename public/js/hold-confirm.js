// Hold to confirm (docs/MOTION.md move 2): a delete button that only fires after it is held down,
// in place of an "Are you sure?" popup. The button fills while held; let go early and it drains back.
// First used by the Already booked list in js/book-people.js (21 Dec 2026). Any page can load it
// with loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function').
// holdToConfirm(button, onConfirm, ms): onConfirm runs once per full hold; Enter or Space held
// works the same for keyboard users. Reduced motion keeps the hold, without the fill animation.

(function addHoldConfirmStyle() {
  if (document.getElementById('hold-confirm-style')) return;
  const s = document.createElement('style');
  s.id = 'hold-confirm-style';
  s.textContent = `
    .hold-confirm { position: relative; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .hold-confirm::before { content: ''; position: absolute; inset: 0; background: var(--red, #d9534f); opacity: 0.35;
      transform: scaleX(0); transform-origin: left; transition: transform 0.25s ease-out; pointer-events: none; }
    .hold-confirm.holding::before { transform: scaleX(1); transition: transform var(--hold-ms, 700ms) linear; }
    @media (prefers-reduced-motion: reduce) { .hold-confirm::before, .hold-confirm.holding::before { transition: none; } }`;
  document.head.appendChild(s);
})();

function holdToConfirm(btn, onConfirm, ms = 700) {
  btn.classList.add('hold-confirm');
  btn.style.setProperty('--hold-ms', ms + 'ms');
  if (!btn.title) btn.title = 'Hold to remove';
  let timer = null;
  const start = (e) => {
    if (btn.disabled || timer) return;
    if (e.type === 'pointerdown' && e.button !== 0) return;
    btn.classList.add('holding');
    timer = setTimeout(() => { timer = null; btn.classList.remove('holding'); onConfirm(); }, ms);
  };
  const stop = () => { if (!timer) return; clearTimeout(timer); timer = null; btn.classList.remove('holding'); };
  btn.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
  btn.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(e); } });
  btn.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') stop(); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());   // a long press on a phone must not open the copy menu
}
