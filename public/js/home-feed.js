// Home > Company feed (item 180). On a laptop the feed shows straight away. On a phone it is a slim
// tile (js/home-tiles.js): closed, it reads only the latest post and how many are new; js/feed.js and
// the posts load when it is opened.
//   homeFeed({ myUserId, isAdmin, onRead }) gives back { open, answered, showLatest }
//     open(again)              shows the feed; opened before, it reads it again only when that is due
//     answered(postId)         a reply or a like went on that post from the tags tile: read again now, or for a closed
//                              tile when it is next opened
//     showLatest({ keep })     what the closed tile says. keep: a refresh, so when the read fails what is
//                              on screen stays
//     onRead()                 runs each time the posts are on screen, a comment just sent included, and after a like
// Who calls it: home.html. Needs supabase-client.js, js/home-tiles.js and js/feed.js (fetched here).
// Reads feed_posts. Remembers on this device, per person, the newest post they have had on screen.
if (!homeTiles.isPhone()) loadFeed().catch(() => {}); // a laptop needs it, so it comes with the page

function homeFeed({ myUserId, isAdmin, onRead }) {
  const SEEN_KEY = 'te-home-feed-seen';
  const list = document.getElementById('feed-list');
  let composer = null, loading = null, loadedAt = 0, latestId = '';

  function load(quiet) {
    loadedAt = 0; // until onDrawn
    loading = renderFeedList(list, { myUserId, isAdmin, onDrawn, onLiked: onRead }, { quiet }).finally(() => { loading = null; });
    return loading;
  }
  // The posts are on screen: they are read, so the closed tile starts counting from the newest one.
  function onDrawn(posts) {
    loadedAt = Date.now();
    onRead();
    if (!homeTiles.isPhone()) return;
    seenUpTo(posts[0]);
    tile(posts[0]);
  }
  async function open(again) {
    const script = loadFeed();
    if (!composer) {
      composer = script.then(() => mountFeedComposer(document.getElementById('feed-composer'), { myUserId, onPosted: () => load() }));
      composer.catch(() => { composer = null; });
    }
    try { await script; } catch (err) {
      list.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
      return;
    }
    if (loading) { await loading; if (!again) return; } // again: that read may have missed what was just saved
    // due: a minute old, did not load, or misses the post on the closed tile
    const due = again || Date.now() - loadedAt > 60000 || (latestId && !list.querySelector(`[data-post-id="${latestId}"]`));
    if (due) await load(true);
  }

  function answered(postId) {
    if (!list.querySelector(`[data-post-id="${postId}"]`)) return;
    if (homeTiles.isPhone() && homeTiles.openKey() !== 'feed') loadedAt = 0;
    else open(true);
  }

  const seenUpTo = (post) => lsSet(SEEN_KEY, { u: myUserId, t: post ? post.created_at : '1970-01-01T00:00:00Z' });
  async function showLatest({ keep = false } = {}) {
    if (!homeTiles.isPhone()) return;
    const onHome = (q) => q.or('project_id.is.null,show_on_home.eq.true');
    const { data: latest, error } = await onHome(supabaseClient.from('feed_posts').select('id, message, created_at, profiles(full_name)'))
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) { if (!keep) tile(null, { failed: true }); return; }
    const seen = lsGet(SEEN_KEY, null);
    let fresh = 0, uncounted = null;
    if (!seen || seen.u !== myUserId) seenUpTo(latest); // never opened here: count from now on, not every post there has ever been
    else if (latest && latest.created_at !== seen.t) {
      ({ count: fresh, error: uncounted } = await onHome(supabaseClient.from('feed_posts').select('id', { count: 'exact', head: true })).gt('created_at', seen.t).neq('author_id', myUserId));
    }
    if (!(uncounted && keep)) tile(latest, { fresh });
  }
  // The closed tile: the latest post (who, when, first line), how many are new, and + Post.
  function tile(latest, { fresh = 0, failed = false } = {}) {
    latestId = latest ? latest.id : '';
    const post = document.createElement('button');
    post.type = 'button';
    post.textContent = '+ Post';
    post.addEventListener('click', async () => {
      homeTiles.openFeed();
      await composer;
      document.querySelector('#feed-composer .feed-new-text').focus({ preventScroll: true });
    });
    const who = latest && ((latest.profiles && latest.profiles.full_name) || 'Someone').split(' ')[0];
    homeTiles.fill('feed', {
      side: post,
      note: fresh ? `${fresh} new` : '',
      line: failed ? 'Could not load the latest post'
        : latest ? escapeHtml(`${who}, ${msgAgo(latest.created_at)}: ${(latest.message || 'photos').split('\n')[0]}`)
          : 'No posts yet, be the first',
    });
  }
  return { open, answered, showLatest };
}
