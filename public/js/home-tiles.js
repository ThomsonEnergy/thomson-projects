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
//   order(), setOrder(keys or null)   the person's own order of the sections, kept in
//                             profiles.ui_prefs.home_tiles so every phone matches (null: standard)
//   pref(name, apply)         one more thing kept in ui_prefs the same way (js/home-size.js): apply(value or
//                             null) shows it, the set(value or null) given back shows and saves it
//   loadPrefs(userId)         reads them all, once
// Who calls it: home.html, js/home-feed.js, js/home-size.js, js/my-link.js and js/home-edit.js (the Edit Home panel).
// Loaded before supabase-client.js, so the tiles are drawn while that big file is still coming.
// Needs js/tiles.js, and supabase-client.js by the time the order is read. Reads and writes
// profiles.ui_prefs (the person's own row).
(function () {
  const STANDARD = ['schedule', 'attention', 'feed', 'link']; // a new section goes in here, at its standard place
  const PLACES_ABOVE = 10; // css/home.css: what is above the sections has a lower order than this
  const STALE_MS = 60000;
  const set = makeTiles({ name: 'home', oneAtATime: true, changed: () => catchUp() });
  const { tiles, isPhone, fill, open } = set;
  const openKey = () => set.openKeys()[0] || '';
  const onOpen = {};
  let order = STANDARD.slice();
  document.querySelectorAll('.te-tile').forEach(set.add);

  function whenOpened(key, fn) { onOpen[key] = fn; set.whenOpened(key, fn); }
  // A tablet turned around: to the phone layout the closed tiles get their lines, and My schedule reads the
  // days that layout shows either way.
  matchMedia('(max-width: 900px)').addEventListener('change', () => { if (isPhone()) run(true); else if (reads) read('schedule'); });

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
  // A tag on a company post (js/home-tags.js), and an urgent company post in the red strip (js/urgent.js jumps to
  // a post that is on the page; on a phone the feed is closed, so it is opened first).
  document.addEventListener('click', (e) => {
    const a = isPhone() && e.target.closest('#home-tags a[href^="/home.html?post="], #urgent-strip a[href^="/home.html"]');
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

  // ---------- what the person has set up: the order of the sections, the heights on a computer ----------
  // Each is one key of profiles.ui_prefs and a copy on this device, so nothing moves while the profile is
  // read (never someone else's). One line of saves for all of them, each after the one still on its way, so quick
  // changes and two settings never write over each other; the rest of ui_prefs is kept.
  async function readPrefs(userId) {
    const { data, error } = await supabaseClient.from('profiles').select('ui_prefs').eq('id', userId).maybeSingle();
    if (error) throw error;
    return (data && data.ui_prefs) || {};
  }
  let me = null, saving = Promise.resolve();
  const prefs = [];
  function pref(name, apply) {
    const device = `te-${name.replace('_', '-')}`;
    let turn = 0, onProfile = null; // the value that is really saved
    const keep = (value) => lsSet(device, { u: me, k: value });
    // straight away, before it is known who is logged in (lsGet is not here yet): here() puts it right
    let copy = null;
    try { copy = JSON.parse(localStorage.getItem(device)); } catch { /* private mode */ }
    apply(copy && copy.k);
    prefs.push({
      here() {
        const copy = lsGet(device, null);
        onProfile = copy && copy.u === me ? copy.k : null;
        apply(onProfile);
      },
      read(all) {
        if (turn) return; // changed while this was being read
        onProfile = all[name] || null;
        apply(onProfile);
        keep(onProfile);
      },
    });
    // The page follows at once. Not saved: back to what is, unless it has been changed again since.
    return function set(value) {
      const mine = ++turn;
      apply(value);
      const save = saving.then(async () => {
        const { [name]: old, ...rest } = await readPrefs(me);
        onProfile = old || null;
        const { error } = await supabaseClient.from('profiles').update({ ui_prefs: value ? { ...rest, [name]: value } : rest }).eq('id', me);
        if (error) throw error;
        onProfile = value;
        keep(value);
      });
      saving = save.catch(() => { if (mine === turn) apply(onProfile); });
      return save;
    };
  }
  async function loadPrefs(userId) {
    me = userId;
    prefs.forEach((p) => p.here());
    const all = await readPrefs(userId);
    prefs.forEach((p) => p.read(all));
  }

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
  const setOrder = pref('home_tiles', apply);

  window.homeTiles = { isPhone, fill, whenOpened, openKey, openFeed, back, refresh, pref, loadPrefs, order: () => order.slice(), setOrder };
})();
