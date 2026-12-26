// Slim tiles on a phone (items 180 and 193): a section shows as one closed row (title, count, one
// line, a button at the side) that opens on a tap. Phones only, up to 900 px; the look is css/tiles.css.
// A tile closes only when it is tapped, so two can be read against each other; Home passes oneAtATime.
//   makeTiles({ name, oneAtATime, anchor, changed, everywhere })
//     name        where this page keeps what is open, in this visit's own history entry (Back)
//     anchor      an attribute on the rows inside a tile (data-post-id): Back returns to that row
//     changed()   runs after a tile opens or closes
//     everywhere  a laptop has them too (the job page: its closed lines, css/job-tiles.css)
// The set it gives back:
//   isPhone(), isOpen(key), openKeys(), tiles (key: element)
//   add(el)                     makes <section class="card te-tile" data-tile data-title> with a .ht-body a tile
//   gather(key, title, cards, before)   puts cards already on the page in a new tile, in front of `before`;
//                               every id and listener on them stays. undo() puts them all back
//   fill(key, parts)            what the closed tile says: { count, late (red count), done (a tick, true or
//                               false), note, line, side }: line and note as HTML already escaped, side an element
//   whenOpened(key, fn)         fn runs each time it opens (and at once on a laptop, where all is open)
//   open(key)                   with the tapped head held still under the finger
//   reveal(el)                  opens the tile el is in, before a jump to it
//   back(cards)                 on a page reached with Back: the same tiles open at the same place, once
//                               `cards` (a promise) has loaded, and true. A fresh visit starts closed: false
//   again()                     the page has drawn itself again: what was open is open, at the same place
// Who calls it: js/home-tiles.js, js/job-tiles.js, js/quote-tiles.js, js/profile-tiles.js and
// js/timesheet-tiles.js. Writes nothing but history.state.
(function () {
  const phone = matchMedia('(max-width: 900px)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const topOf = (el) => el.getBoundingClientRect().top;
  const headOf = (el) => el.querySelector('.ht-head');

  function makeTiles({ name, oneAtATime = false, anchor = '', changed = () => {}, everywhere = false }) {
    const tiles = {};
    const onOpen = {};
    let slots = []; // where each gathered card came from
    const isPhone = () => everywhere || phone.matches;
    const isOpen = (key) => isPhone() && !!tiles[key] && tiles[key].classList.contains('open');
    const openKeys = () => Object.keys(tiles).filter(isOpen);

    // ---------- making one ----------
    function add(el) {
      const key = el.dataset.tile;
      const body = el.querySelector('.ht-body');
      if (!body.id) body.id = `ht-${key}`;
      el.insertAdjacentHTML('afterbegin', `
        <div class="ht-head">
          <button type="button" class="ht-toggle" aria-expanded="false" aria-controls="${body.id}">
            <span class="ht-title"><span class="ht-done" hidden></span>${el.dataset.title}<span class="ht-count" hidden></span><span class="ht-note"></span></span>
            <span class="ht-line"><span class="te-shimmer"></span></span>
          </button>
          <span class="ht-side"></span>
        </div>`);
      tiles[key] = el;
      el.querySelector('.ht-toggle').addEventListener('click', () => (isOpen(key) ? close(key) : open(key)));
      return el;
    }
    function gather(key, title, cards, before) {
      const el = document.createElement('section');
      el.className = 'card te-tile';
      el.dataset.tile = key;
      el.dataset.title = title;
      el.innerHTML = '<div class="ht-body"></div>';
      before.before(el);
      cards.forEach((card) => {
        const mark = document.createComment('');
        const slot = document.createElement('div');
        slot.className = 'ht-slot';
        card.replaceWith(mark);
        slot.append(card);
        el.lastChild.append(slot);
        slots.push({ mark, slot }); // the slot's own children go back: a card may have been drawn again since
      });
      return add(el);
    }
    function undo() {
      slots.forEach(({ mark, slot }) => mark.replaceWith(...slot.childNodes));
      slots = [];
      Object.keys(tiles).forEach((k) => { tiles[k].remove(); delete tiles[k]; });
    }

    function fill(key, { count = 0, late = false, done = null, note = '', line = '', side }) {
      const el = tiles[key];
      if (!el) return;
      const badge = el.querySelector('.ht-count');
      badge.hidden = !count;
      badge.textContent = count;
      badge.classList.toggle('late', late);
      const tick = el.querySelector('.ht-done');
      tick.hidden = done === null;
      tick.classList.toggle('yes', !!done);
      el.querySelector('.ht-note').innerHTML = note;
      el.querySelector('.ht-line').innerHTML = line;
      if (side !== undefined) el.querySelector('.ht-side').replaceChildren(...(side ? [side] : []));
    }

    // ---------- open and close ----------
    // The head that was tapped stays under the finger, whatever closed above it or in it.
    function holdStill(el, change) {
      const was = topOf(headOf(el));
      change();
      window.scrollBy(0, topOf(headOf(el)) - was);
    }
    function show(key, on) {
      tiles[key].classList.toggle('open', on);
      tiles[key].querySelector('.ht-toggle').setAttribute('aria-expanded', String(on));
    }
    // A tile near the bottom opens off the screen, so it slides up as far as it needs to be read.
    const slideUp = (el) => el.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
    async function open(key) {
      const el = tiles[key];
      holdStill(el, () => {
        if (oneAtATime) openKeys().forEach((k) => show(k, false));
        show(key, true);
      });
      remember();
      changed();
      slideUp(el);
      if (!onOpen[key]) return; // still starting: whenOpened runs it
      await onOpen[key]();
      if (isOpen(key) && topOf(el) > 0) slideUp(el);
    }
    function close(key) {
      holdStill(tiles[key], () => show(key, false));
      remember();
      changed();
    }
    function whenOpened(key, fn) {
      onOpen[key] = fn;
      if (!isPhone() || isOpen(key)) fn(); // or it was tapped while the page was still starting
    }
    // A tablet turned to the laptop layout: what only loads when opened loads now.
    phone.addEventListener('change', () => { if (!isPhone()) Object.values(onOpen).forEach((fn) => fn()); });
    function reveal(el) {
      const tile = isPhone() && el && el.closest('.te-tile');
      const key = tile && tile.dataset.tile;
      if (!key || tiles[key] !== tile || isOpen(key)) return;
      show(key, true);
      remember();
      changed();
      if (onOpen[key]) onOpen[key]();
    }

    // ---------- Back brings you back ----------
    // Kept in this visit's own history entry, so a new visit knows nothing of it. The place is where the
    // row at the top of the screen sits (or its tile, when it has no such rows): what is above it can load
    // late and push everything down. data-inner is what is open inside a tile.
    const rowIn = (tile, id) => tile.querySelector(`[${anchor}="${CSS.escape(id)}"]`);
    function placeNow() {
      const keys = openKeys();
      if (!keys.length) return null;
      const bar = parseFloat(getComputedStyle(headOf(tiles[keys[0]])).top) || 0; // what sticks above a tile
      const below = (el) => el.getBoundingClientRect().bottom > bar + 60;
      const at = keys.find((k) => tiles[k].offsetParent && below(tiles[k])) || '';
      const row = anchor && at && [...tiles[at].querySelectorAll(`[${anchor}]`)].find(below);
      return {
        open: keys.map((k) => [k, tiles[k].dataset.inner || '']),
        at, row: row ? row.getAttribute(anchor) : '', top: at ? topOf(row || tiles[at]) : 0, // at '': none of them is on this tab
      };
    }
    function remember() { history.replaceState({ ...history.state, [name]: placeNow() }, ''); }
    let scrolled = null;
    addEventListener('scroll', () => { clearTimeout(scrolled); scrolled = setTimeout(() => { if (openKeys().length) remember(); }, 150); }, { passive: true });
    document.addEventListener('click', (e) => { if (openKeys().length && e.target.closest('a')) remember(); }, true);

    let watching = null;
    function restore(place, cards) {
      history.scrollRestoration = 'manual';
      const keys = place.open.filter(([k]) => tiles[k]).map(([k, inner]) => { tiles[k].dataset.inner = inner; show(k, true); return k; });
      const opened = keys.map((k) => onOpen[k] && onOpen[k]());
      const tile = tiles[place.at];
      if (!tile) return;
      const put = () => { if (isOpen(place.at) && tile.offsetParent) window.scrollBy(0, topOf((place.row && rowIn(tile, place.row)) || tile) - place.top); };
      // Cards and photos above it come in late and move it, so it is put back until the person moves the page.
      if (watching) watching.stop();
      const sizes = new ResizeObserver(put);
      const moves = ['touchstart', 'pointerdown', 'wheel', 'keydown'];
      const stop = () => { sizes.disconnect(); moves.forEach((ev) => removeEventListener(ev, stop, true)); watching = null; };
      moves.forEach((ev) => addEventListener(ev, stop, { capture: true, passive: true }));
      watching = { stop };
      put();
      sizes.observe(document.body);
      Promise.allSettled([...opened, cards]).then(() => requestAnimationFrame(() => { if (watching && watching.stop === stop) put(); }));
    }
    function back(cards) {
      const nav = performance.getEntriesByType('navigation')[0];
      const place = history.state && history.state[name];
      if (place && place.open && nav && nav.type === 'back_forward' && isPhone()) { restore(place, cards); return true; }
      if (place) history.replaceState({ ...history.state, [name]: null }, '');
      return false;
    }
    function again() {
      const place = history.state && history.state[name];
      if (place && isPhone()) restore(place);
    }

    return { tiles, isPhone, isOpen, openKeys, add, gather, undo, fill, whenOpened, open, reveal, back, again };
  }

  // A box that scrolls inside itself fades at its bottom edge while there is more (an iPhone hides the scroll
  // bar): .more-below, css/job-tiles.css. Gives back the check, for when what is in it changes.
  function fadeEdge(el) {
    const check = () => el.classList.toggle('more-below', el.scrollTop + el.clientHeight < el.scrollHeight - 16);
    el.addEventListener('scroll', check, { passive: true });
    new ResizeObserver(check).observe(el); // its tile opening counts too
    return check;
  }

  window.makeTiles = makeTiles;
  window.fadeEdge = fadeEdge;
})();
