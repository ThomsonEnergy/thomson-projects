// Home on a phone (item 180): each section is a slim tile that opens, one at a time (js/tiles.js, where
// what a tile is and does lives). This file is what only Home has: the feed, reading again when the
// person comes back to the app, and their own order of the sections. Phones only, up to 900 px: on a
// laptop css/tiles.css hides the tile heads and every section shows, as before. window.homeTiles:
//   isPhone(), fill(key, parts), whenOpened(key, fn)   as js/tiles.js has them
//   openKey()                 the open tile, or ''
//   openFeed(postId, commentId)   opens the feed, at that post or comment when it is given (fn(true): read
//                             it again, the post is newer than the list). false when it is not on the list
//   back(cards)               after Back: the tile that was open, at the same place. A fresh visit starts closed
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
// Needs js/tiles.js, and supabase-client.js by the time the order is read. Reads and writes
// profiles.ui_prefs (the person's own row).
(function () {
  const STANDARD = ['schedule', 'attention', 'feed', 'link']; // a new section goes in here, at its standard place
  const PLACES_ABOVE = 10; // css/home.css: what is above the sections has a lower order than this
  const DEVICE_KEY = 'te-home-tiles';
  const STALE_MS = 60000;
  const set = makeTiles({ name: 'home', oneAtATime: true, anchor: 'data-post-id', changed: () => catchUp() });
  const { tiles, isPhone, fill, open } = set;
  const openKey = () => set.openKeys()[0] || '';
  const onOpen = {};
  let order = STANDARD.slice();
  document.querySelectorAll('.te-tile').forEach(set.add);

  function whenOpened(key, fn) { onOpen[key] = fn; set.whenOpened(key, fn); }
  // A tablet turned around to the phone layout: the closed tiles get their lines.
  matchMedia('(max-width: 900px)').addEventListener('change', () => { if (isPhone()) run(true); });

  async function openFeed(postId, commentId) {
    if (openKey() !== 'feed') await open('feed');
    if (postId) {
      const show = () => typeof feedShow === 'function' && feedShow(tiles.feed, postId, commentId);
      if (show()) return true;
      if (onOpen.feed) await onOpen.feed(true);
      return show();
    }
    if (!tiles.feed.querySelector('.land-ring')) tiles.feed.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return true;
  }
  // A tag on a company post (js/home-attention.js), and an urgent company post in the red strip (js/urgent.js jumps to
  // a post that is on the page; on a phone the feed is closed, so it is opened first).
  document.addEventListener('click', (e) => {
    const a = isPhone() && e.target.closest('#action-items a[href^="/home.html?post="], #urgent-strip a[href^="/home.html"]');
    if (!a) return;
    const key = a.dataset.key || '';
    if (a.closest('#urgent-strip') && !key.startsWith('urgent-post:')) return;
    e.preventDefault();
    e.stopPropagation();
    const to = new URL(a.href).searchParams;
    openFeed(to.get('post') || key.replace('urgent-post:', ''), to.get('comment')).then((shown) => { if (!shown) location.href = a.href; });
  }, true);

  function back(cards) {
    if (set.back(cards)) return;
    // a link to a post (js/feed.js goes to it once the feed is open)
    if (isPhone() && new URLSearchParams(location.search).has('post')) openFeed();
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
