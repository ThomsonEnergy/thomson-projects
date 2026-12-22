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
//   openFeed(postId)          opens the feed, at that post when it is given
//   back(cards)               after Back: opens the tile that was open, and when `cards` (a promise)
//                             has loaded goes to the same place in it. A fresh visit starts closed.
//   refresh(fn)               fn(all) runs when the person comes back to the app and what is on
//                             screen is over a minute old (all: also redo the open tile)
//   loadOrder(userId), order(), setOrder(keys or null)   the person's own order of the sections, kept
//                             in profiles.ui_prefs.home_tiles so every phone matches (null: standard)
// Who calls it: home.html, js/home-attention.js's lines and js/home-edit.js (the Edit Home panel).
// Needs supabase-client.js. Reads and writes profiles.ui_prefs (the person's own row).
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
      <div class="ht-head">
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
    slideUp(el);
    if (!onOpen[key]) return;
    await onOpen[key]();
    if (openKey() === key && el.getBoundingClientRect().top > 0) slideUp(el);
  }
  function close(key) {
    holdStill(tiles[key], () => show(key, false));
    remember();
    if (missed) { missed = false; if (onRefresh) onRefresh(false); } // it was left alone while open
  }
  function whenOpened(key, fn) {
    onOpen[key] = fn;
    if (!isPhone()) fn();
  }
  // A tablet turned on its side becomes the laptop layout: what only loads when opened loads now.
  phone.addEventListener('change', () => { if (!isPhone()) Object.values(onOpen).forEach((fn) => fn()); });

  async function openFeed(postId) {
    if (openKey() !== 'feed') await open('feed');
    const post = postId && tiles.feed.querySelector(`[data-post-id="${CSS.escape(postId)}"]`);
    (post || tiles.feed).scrollIntoView({ block: post ? 'center' : 'start', behavior: 'smooth' });
  }
  // Links to the feed on this page, and an urgent company post in the red strip (js/urgent.js jumps to
  // a post that is on the page; on a phone the feed is closed, so it is opened first).
  document.addEventListener('click', (e) => {
    const a = isPhone() && e.target.closest('a[href="#feed-list"], #urgent-strip a[href^="/home.html"]');
    if (!a) return;
    const key = a.dataset.key || '';
    if (a.closest('#urgent-strip') && !key.startsWith('urgent-post:')) return;
    e.preventDefault();
    e.stopPropagation();
    openFeed(key.replace('urgent-post:', ''));
  }, true);

  // ---------- Back brings you back ----------
  // Kept in this visit's own history entry, so a new visit to Home knows nothing of it.
  function remember() {
    const key = openKey();
    const place = key ? { tile: key, down: -tiles[key].getBoundingClientRect().top, groups: document.getElementById('action-items').dataset.open || '' } : null;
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
      if (location.hash === '#feed-list' && isPhone()) openFeed();
      return;
    }
    history.scrollRestoration = 'manual';
    document.getElementById('action-items').dataset.open = place.groups;
    show(place.tile, true);
    const opened = Promise.resolve(onOpen[place.tile] && onOpen[place.tile]());
    // not if they have already started scrolling themselves
    let moved = false;
    const mine = () => { moved = true; };
    ['touchstart', 'wheel'].forEach((ev) => addEventListener(ev, mine, { once: true, passive: true }));
    Promise.allSettled([opened, cards]).then(() => requestAnimationFrame(() => {
      if (!moved && openKey() === place.tile) window.scrollBy(0, tiles[place.tile].getBoundingClientRect().top + place.down);
    }));
  }

  // ---------- refresh when the person comes back to the app ----------
  let onRefresh = null, fresh = Date.now(), missed = false;
  function refresh(fn) { onRefresh = fn; }
  function run(all) {
    if (!onRefresh || !isPhone()) return;
    fresh = Date.now();
    missed = !all && !!openKey();
    onRefresh(all);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - fresh > STALE_MS) run(false); });
  // Back to a page the phone had kept whole: it may show something that was just dealt with
  addEventListener('pageshow', (e) => { if (e.persisted) run(true); });

  // ---------- the person's own order ----------
  // Saved keys that still exist, and a section added since at its standard place.
  function complete(saved) {
    const keys = (Array.isArray(saved) ? saved : STANDARD).filter((k, i, all) => tiles[k] && all.indexOf(k) === i);
    STANDARD.forEach((k, i) => {
      if (keys.includes(k)) return;
      const before = STANDARD.slice(0, i).reverse().find((b) => keys.includes(b));
      keys.splice(before ? keys.indexOf(before) + 1 : 0, 0, k);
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
  let me = null, saving = Promise.resolve(), changed = false;
  const keep = (keys) => { try { localStorage.setItem(DEVICE_KEY, JSON.stringify({ u: me, k: keys })); } catch (e) { /* storage blocked: the profile copy still works */ } };
  async function loadOrder(userId) {
    me = userId;
    // this phone's copy first so nothing moves while the profile is read, never someone else's
    try { const d = JSON.parse(localStorage.getItem(DEVICE_KEY)); if (d && d.u === userId) apply(d.k); } catch (e) { /* none kept */ }
    const prefs = await readPrefs(userId);
    if (changed) return; // moved in the panel while this was being read
    apply(prefs.home_tiles);
    keep(prefs.home_tiles || null);
  }
  // Home follows at once; the save goes after any save still on its way, and keeps the rest of ui_prefs.
  function setOrder(keys) {
    const was = order.slice();
    changed = true;
    apply(keys);
    const save = saving.then(async () => {
      const { home_tiles: old, ...rest } = await readPrefs(me);
      const { error } = await supabaseClient.from('profiles').update({ ui_prefs: keys ? { ...rest, home_tiles: keys } : rest }).eq('id', me);
      if (error) throw error;
      keep(keys);
    });
    saving = save.catch(() => { apply(was); });
    return save;
  }
  apply(null);

  window.homeTiles = { isPhone, fill, whenOpened, openKey, openFeed, back, refresh, loadOrder, order: () => order.slice(), setOrder };
})();
