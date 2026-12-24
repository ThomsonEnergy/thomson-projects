// Slim tiles on a phone for a page whose cards are already in its HTML (item 193): folds each card
// marked data-in="<key>" into a closed tile (js/tiles.js) and keeps its closed line up to date. Phones
// only, up to 900 px: a laptop fetches this small file and nothing else, and sees the cards as they are.
//   <script src="/js/page-tiles.js" data-lines="<the page's own file>">   on a phone, or once a tablet is
//             turned to one, fetches js/tiles.js, css/tiles.css and that file, which calls pageTiles
//   pageTiles({ name, order, lines, started })
//     name      where the page keeps what is open, for Back
//     order     [[key, title], ...]: cards with the same key share one tile, where the first of them sits
//     lines     { key: fn }: what the closed tile says, read off the page (nothing is fetched). null hides
//               the tile, undefined leaves the shimmer (still loading), and a failed read is READ_FAILED
//     started(back)   after the first draw; back is true when Back has put the page as it was
//   It gives back { reveal(el) }: opens the tile el is in, before a jump to it.
// A card the page hides (style display none until the role is known) has no tile until the page shows it.
// Who calls it: settings.html with js/profile-tiles.js, timesheets.html with js/timesheet-tiles.js, stock.html
// with js/stock-phone.js.
// Loaded before supabase-client.js, so the tiles are drawn while that big file is still coming.
(function () {
  const linesFile = document.currentScript.dataset.lines;
  const phone = matchMedia('(max-width: 900px)');
  // The second rule: a tile's own head says the first card's title.
  const LOOK = `@media (max-width: 900px) {
    .card.te-tile[data-tile] { margin-bottom: 8px; }
    .te-tile .ht-slot:first-child > .card > h2:first-child { display: none; }
  }`;
  const add = (tag, parts) => new Promise((ok, no) => {
    document.head.append(Object.assign(document.createElement(tag), parts, { onload: ok, onerror: () => no(new Error('Tiles: no signal')) }));
  });
  let ready = null; // no signal: the plain cards stay
  function fetchTiles() {
    if (ready || !phone.matches) return;
    ready = Promise.all([
      add('link', { rel: 'stylesheet', href: '/css/tiles.css?v=1' }),
      add('script', { src: '/js/tiles.js?v=2' }),
    ]);
    add('style', { textContent: LOOK });
    add('script', { src: linesFile });
  }

  function pageTiles({ name, order, lines, started = () => {} }) {
    let set = null, drawn = false, queued = false;

    function write() {
      queued = false;
      if (!drawn) return;
      Object.entries(set.tiles).forEach(([key, tile]) => {
        const shown = [...tile.querySelectorAll('[data-in]')].some((card) => card.style.display !== 'none');
        const parts = shown ? lines[key]() : null;
        tile.hidden = parts === null;
        if (parts) set.fill(key, parts);
      });
    }
    const later = () => { if (!queued) { queued = true; requestAnimationFrame(write); } };
    const changes = new MutationObserver(later);
    document.addEventListener('change', later); // a date or a tick on a card

    async function draw() {
      if (!phone.matches) {
        changes.disconnect();
        if (drawn) set.undo();
        drawn = false;
        return;
      }
      await ready;
      if (drawn || !phone.matches) return; // turned again while it was coming
      const first = !set;
      set ||= makeTiles({ name });
      order.forEach(([key, title]) => {
        const cards = [...document.querySelectorAll(`[data-in="${key}"]`)];
        if (!cards.length) return;
        const body = set.gather(key, title, cards, cards[0]).querySelector('.ht-body');
        changes.observe(body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'srcdoc', 'data-unread'] });
      });
      drawn = true;
      write();
      if (first) started(set.back()); else set.again();
    }
    phone.addEventListener('change', draw); // a tablet turned around
    draw();
    return { reveal: (el) => { if (drawn) set.reveal(el); } };
  }

  window.pageTiles = pageTiles;
  fetchTiles();
  phone.addEventListener('change', fetchTiles);
  window.READ_FAILED = { line: '<span style="color:var(--red)">Could not load. Reload the page.</span>' };
})();
