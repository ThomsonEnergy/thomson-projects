// Show password eye (backlog item 194): puts an eye inside the right end of every password box on
// the page, including boxes drawn later (the client portal and the join link draw theirs). Loaded
// by login.html, join.html, portal.html and settings.html with a plain deferred script tag, so
// nothing is wired per box. A box starts hidden and goes back to dots when any other button is
// pressed or its form is sent, so a password is never left on show. No data is read or written.

(function () {
  const svg = (extra) => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' + extra + '</svg>';
  const EYE = svg(''), EYE_OFF = svg('<path d="M4 4l16 16"/>');

  const style = document.createElement('style');
  style.textContent = `
    .pw-box { position: relative; display: flex; width: 100%; }
    .pw-box > input { flex: 1; min-width: 0; padding-right: 46px !important; }
    .pw-box > input::-ms-reveal { display: none; }
    .pw-box > button.pw-eye { position: absolute; top: 0; bottom: 0; right: 0; width: 44px; height: auto; min-height: 0; margin: 0; padding: 0;
      justify-content: center; background: none; border: 0; color: var(--muted); }`;
  document.head.appendChild(style);

  function set(box, show) {
    const input = box.querySelector('input'), eye = box.querySelector('.pw-eye');
    if ((input.type === 'text') === show) return;
    const from = input.selectionStart, to = input.selectionEnd;
    input.type = show ? 'text' : 'password';
    if (document.activeElement === input) input.setSelectionRange(from, to); // some browsers jump to the start
    eye.innerHTML = show ? EYE_OFF : EYE;
    eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  }

  function add(input) {
    if (input.parentElement.classList.contains('pw-box')) return;
    const focused = document.activeElement === input; // moving a box drops the focus
    const box = document.createElement('span');
    box.className = 'pw-box';
    box.style.maxWidth = input.style.maxWidth;
    input.autocapitalize = 'off';
    input.spellcheck = false;
    input.setAttribute('autocorrect', 'off');
    const eye = document.createElement('button');
    eye.type = 'button';
    eye.className = 'pw-eye';
    eye.innerHTML = EYE;
    eye.setAttribute('aria-label', 'Show password');
    eye.addEventListener('mousedown', (e) => e.preventDefault()); // keeps the typing place and the phone keyboard
    eye.addEventListener('click', () => set(box, input.type === 'password'));
    input.before(box);
    box.append(input, eye);
    if (focused) input.focus();
  }

  const scan = (root) => {
    if (root.matches('input[type="password"]')) add(root);
    root.querySelectorAll('input[type="password"]').forEach(add);
  };
  const hideAll = () => document.querySelectorAll('.pw-box').forEach((box) => set(box, false));
  document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.classList.contains('pw-eye')) hideAll(); }, true);
  document.addEventListener('submit', hideAll, true);

  scan(document.body);
  new MutationObserver((changes) => changes.forEach((c) => c.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); })))
    .observe(document.body, { childList: true, subtree: true });
})();
