// Home on a phone (item 180): each section is a slim tile that opens, one at a time. Phones only, up
// to 900 px: on a laptop css/home.css hides the tile heads and shows every section, as before.
// A section is <section class="card home-tile" data-tile="key" data-title="..."> with its content in
// .ht-body; the head (title, count, one line, a button at the side) is put in here. window.homeTiles:
//   isPhone()                 is this the phone layout
//   fill(key, parts)          what the closed tile says: { count, late (red count), note, line, side },
//                             line and note as HTML already escaped, side a button or link element
//   whenOpened(key, fn)       fn runs each time that section opens (and once on a laptop, where
//                             everything is open); it returns a promise when it has to load something
//   openKey()                 the open tile, or ''
//   openFeed(postId)          opens the feed, at that post when it is given (fn(true): read it again,
//                             the post is newer than the list)
//   back(cards)               after Back: opens the tile that was open, and when `cards` (a promise)
//                             has loaded goes to the same place in it. A fresh visit starts closed.
//   refresh({ always, tiles, first })   what to read again when the person comes back to the app, or signal
//                             comes back, and what is on screen is over a minute old. always() is what
//                             is not a tile, and gives false when there was no signal (the next look
//                             tries again). tiles: { key: fn }, the open one is left until it closes.
//                             first: a promise that gives false when the page itself opened without
//                             signal, so it fills in as soon as signal comes
//   loadOrder(userId), order(), setOrder(keys or null)   the person's own order of the sections, kept
//                             in profiles.ui_prefs.home_tiles so every phone matches (null: standard)
// Who calls it: home.html, js/home-feed.js, js/my-link.js and js/home-edit.js (the Edit Home panel).
// Loaded before supabase-client.js, so the tiles are drawn while that big file is still coming.
// Needs supabase-client.js by the time the order is read. Reads and writes profiles.ui_prefs (the person's own row).
(function () {
  const STANDARD = ['schedule', 'attention', 'feed', 'link']; // a new section goes in here, at its standard place
  const PLACES_ABOVE = 10; // css/home.css: what is above the sections has a lower order than this
  const DEVICE_KEY = 'te-home-tiles';
  const STALE_MS = 60000;
  const phone = matchMedia('(max-width: 900px)');
  const isPhone = () => phone.matches;
  const tiles = {};
  const onOpen = {};
  let order = STANDARD.slice();

  document.querySelectorAll('.home-tile').forEach((el) => {
    const key = el.dataset.tile;
    const body = el.querySelector('.ht-body');
    if (!body.id) body.id = `ht-${key}`;
    el.insertAdjacentHTML('afterbegin', `
      <div class="ht-head home-phone">
        <button type="button" class="ht-toggle" aria-expanded="false" aria-controls="${body.id}">
          <span class="ht-title">${el.dataset.title}<span class="ht-count" hidden></span><span class="ht-note"></span></span>
          <span class="ht-line"><span class="te-shimmer"></span></span>
        </button>
        <span class="ht-side"></span>
      </div>`);
    tiles[key] = el;
    el.querySelector('.ht-toggle').addEventListener('click', () => (el.classList.contains('open') ? close(key) : open(key)));
  });

  function fill(key, { count = 0, late = false, note = '', line = '', side = null }) {
    const el = tiles[key];
    const badge = el.querySelector('.ht-count');
    badge.hidden = !count;
    badge.textContent = count;
    badge.classList.toggle('late', late);
    el.querySelector('.ht-note').innerHTML = note;
    el.querySelector('.ht-line').innerHTML = line;
    el.querySelector('.ht-side').replaceChildren(...(side ? [side] : []));
  }

  // ---------- open and close ----------
  const openKey = () => (isPhone() ? Object.keys(tiles).find((k) => tiles[k].classList.contains('open')) || '' : '');
  // The head that was tapped stays under the finger, whatever closed above it or in it.
  function holdStill(el, change) {
    const head = el.querySelector('.ht-head');
    const was = head.getBoundingClientRect().top;
    change();
    window.scrollBy(0, head.getBoundingClientRect().top - was);
  }
  function show(key, on) {
    tiles[key].classList.toggle('open', on);
    tiles[key].querySelector('.ht-toggle').setAttribute('aria-expanded', String(on));
  }
  // A tile near the bottom opens off the screen, so it slides up as far as it needs to be read.
  const slideUp = (el) => el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  async function open(key) {
    const el = tiles[key];
    holdStill(el, () => Object.keys(tiles).forEach((k) => show(k, k === key)));
    remember();
    catchUp();
    slideUp(el);
    if (!onOpen[key]) return; // still starting: whenOpened runs it
    await onOpen[key]();
    if (openKey() === key && el.getBoundingClientRect().top > 0) slideUp(el);
  }
  function close(key) {
    holdStill(tiles[key], () => show(key, false));
    remember();
    catchUp();
  }
  function whenOpened(key, fn) {
    onOpen[key] = fn;
    if (!isPhone() || openKey() === key) fn(); // or it was tapped while Home was still starting
  }
  // A tablet turned around changes layout: to the laptop one, what only loads when opened loads now;
  // to the phone one, the closed tiles get their lines.
  phone.addEventListener('change', () => { if (isPhone()) run(true); else Object.values(onOpen).forEach((fn) => fn()); });

  async function openFeed(postId) {
    if (openKey() !== 'feed') await open('feed');
    const find = () => postId && postIn(tiles.feed, postId);
    if (postId && !find() && onOpen.feed) await onOpen.feed(true);
    const post = find();
    (post || tiles.feed).scrollIntoView({ block: post ? 'center' : 'start', behavior: 'smooth' });
  }
  // Links to the feed on this page (data-post: the post it is about), and an urgent company post in the red strip (js/urgent.js jumps to
  // a post that is on the page; on a phone the feed is closed, so it is opened first).
  document.addEventListener('click', (e) => {
    const a = isPhone() && e.target.closest('a[href="#feed-list"], #urgent-strip a[href^="/home.html"]');
    if (!a) return;
    const key = a.dataset.key || '';
    if (a.closest('#urgent-strip') && !key.startsWith('urgent-post:')) return;
    e.preventDefault();
    e.stopPropagation();
    openFeed(a.dataset.post || key.replace('urgent-post:', ''));
  }, true);

  // ---------- Back brings you back ----------
  // Kept in this visit's own history entry, so a new visit to Home knows nothing of it. The place is
  // where the post at the top of the screen sits (or the tile, when it has no posts): photos above it
  // can load late and push everything down. data-inner is what is open inside the tile.
  const topOf = (el) => el.getBoundingClientRect().top;
  const postIn = (tile, id) => tile.querySelector(`[data-post-id="${CSS.escape(id)}"]`);
  function remember() {
    const key = openKey();
    let place = null;
    if (key) {
      const post = [...tiles[key].querySelectorAll('[data-post-id]')].find((e) => e.getBoundingClientRect().bottom > 60);
      place = { tile: key, post: post ? post.dataset.postId : '', top: topOf(post || tiles[key]), inner: tiles[key].dataset.inner || '' };
    }
    history.replaceState({ ...history.state, home: place }, '');
  }
  let scrolled = null;
  addEventListener('scroll', () => { clearTimeout(scrolled); scrolled = setTimeout(() => { if (openKey()) remember(); }, 150); }, { passive: true });
  document.addEventListener('click', (e) => { if (openKey() && e.target.closest('a')) remember(); }, true);

  function back(cards) {
    const nav = performance.getEntriesByType('navigation')[0];
    const place = history.state && history.state.home;
    if (!place || !tiles[place.tile] || !nav || nav.type !== 'back_forward' || !isPhone()) {
      if (place) history.replaceState({ ...history.state, home: null }, '');
      // a link to a post (js/feed.js goes to it once the feed is open)
      if (isPhone() && (location.hash === '#feed-list' || new URLSearchParams(location.search).has('post'))) openFeed();
      return;
    }
    history.scrollRestoration = 'manual';
    const tile = tiles[place.tile];
    tile.dataset.inner = place.inner;
    show(place.tile, true);
    const opened = Promise.resolve(onOpen[place.tile] && onOpen[place.tile]());
    // not if they have already started scrolling themselves
    let moved = false;
    const mine = () => { moved = true; };
    ['touchstart', 'wheel'].forEach((ev) => addEventListener(ev, mine, { once: true, passive: true }));
    const put = () => {
      if (!moved && openKey() === place.tile) window.scrollBy(0, topOf((place.post && postIn(tile, place.post)) || tile) - place.top);
    };
    Promise.allSettled([opened, cards]).then(() => requestAnimationFrame(put));
    tile.addEventListener('load', put, true); // a photo that came in late
  }

  // ---------- refresh when the person comes back to the app ----------
  let reads = null, fresh = Date.now(), missed = '';
  function refresh(fns) {
    reads = fns;
    fns.first.then((ok) => { if (!ok) fresh = 0; });
  }
  const read = (key) => Promise.resolve(reads.tiles[key]()).catch((err) => console.error('Home card failed to load:', err));
  async function run(all) {
    if (!reads || !isPhone()) return;
    fresh = Date.now();
    if (await reads.always() === false) { fresh = 0; return; }
    missed = all ? '' : openKey();
    Object.keys(reads.tiles).forEach((k) => { if (k !== missed) read(k); });
  }
  // The tile that was open during a refresh was left alone: it gets its turn once it closes.
  function catchUp() {
    const key = missed;
    if (!key || key === openKey()) return;
    missed = '';
    if (reads.tiles[key]) read(key);
  }
  const look = () => { if (!document.hidden && Date.now() - fresh > STALE_MS) run(false); };
  document.addEventListener('visibilitychange', () => setTimeout(look)); // after pageshow, so Back does not read everything twice
  addEventListener('online', look);
  // Back to a page the phone had kept whole: it may show something that was just dealt with
  addEventListener('pageshow', (e) => { if (e.persisted) run(true); });

  // ---------- the person's own order ----------
  // Saved keys that still exist, and a section added since at its standard place.
  function complete(saved) {
    const keys = (Array.isArray(saved) ? saved : STANDARD).filter((k, i, all) => tiles[k] && all.indexOf(k) === i);
    STANDARD.forEach((k, i) => {
      if (!keys.includes(k)) keys.splice(keys.indexOf(STANDARD[i - 1]) + 1, 0, k);
    });
    return keys;
  }
  function apply(saved) {
    order = complete(saved);
    order.forEach((k, i) => { tiles[k].style.order = PLACES_ABOVE + i; });
  }
  async function readPrefs(userId) {
    const { data, error } = await supabaseClient.from('profiles').select('ui_prefs').eq('id', userId).maybeSingle();
    if (error) throw error;
    return (data && data.ui_prefs) || {};
  }
  let me = null, saving = Promise.resolve(), turn = 0;
  let onProfile = null; // the order that is really saved
  async function loadOrder(userId) {
    me = userId;
    // this phone's copy first so nothing moves while the profile is read, never someone else's
    const here = lsGet(DEVICE_KEY, null);
    if (here && here.u === userId) { onProfile = here.k; apply(here.k); }
    const prefs = await readPrefs(userId);
    if (turn) return; // moved in the panel while this was being read
    onProfile = prefs.home_tiles || null;
    apply(onProfile);
    lsSet(DEVICE_KEY, { u: me, k: onProfile });
  }
  // Home follows at once; the save goes after any save still on its way, and keeps the rest of ui_prefs.
  function setOrder(keys) {
    const mine = ++turn;
    apply(keys);
    const save = saving.then(async () => {
      const { home_tiles: old, ...rest } = await readPrefs(me);
      onProfile = old || null;
      const { error } = await supabaseClient.from('profiles').update({ ui_prefs: keys ? { ...rest, home_tiles: keys } : rest }).eq('id', me);
      if (error) throw error;
      onProfile = keys;
      lsSet(DEVICE_KEY, { u: me, k: keys });
    });
    // not saved: back to the order that is, unless it has been moved again since
    saving = save.catch(() => { if (mine === turn) apply(onProfile); });
    return save;
  }
  apply(null);

  window.homeTiles = { isPhone, fill, whenOpened, openKey, openFeed, back, refresh, loadOrder, order: () => order.slice(), setOrder };
})();
