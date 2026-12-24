// The company feed, shared by the Home page (everyone's posts, plus any job
// post ticked "also show on Home") and each job/quote's Feed tab (just that
// job's posts). Posts and comments can be liked (item 208), and posts commented on; a post can tag people,
// who then have it on their Home page (feed_mentions, js/home-tags.js) until they
// answer it: each name on the post shows how long it has waited, then a tick (item 206). A job post can carry site photos (feed_post_photos, item 30): added
// from the composer, or posted from the Site Photos tab / photo viewer with
// openFeedPhotoPost. A liked post says who liked it ("Liked by You, Test Sales
// and 2 others", tap for every name). The person who wrote a post or comment
// can edit its text and tags in place (item 166, rpc edit_feed_post and
// edit_feed_comment; Admin can delete but never edit), which shows "(edited)"
// by the time. Deleting a post is hold to delete (js/hold-confirm.js).
// Loaded with loadFeed() (supabase-client.js): Home, a job's Feed tab and photo posts, the tag boxes on
// Updates and ideas. Needs supabase-client.js
// (supabaseClient, escapeHtml, friendlyError, showToast, loadJsOnce) first.
// A post or comment with someone tagged can be Urgent (items 162 and 187, js/urgent.js, loadUrgent).
// A link with ?post=<id> (and &comment=<id>) opens the feed at that post with its comments showing,
// an amber spark running around it (js/land-on.js).
// Writes feed_posts (create_feed_post, edit_feed_post, delete), feed_likes, feed_comment_likes,
// feed_comments (insert, edit_feed_comment), feed_mentions (comment tags,
// seen_at) and project_photos (photos added from the composer).

let _feedStaffCache = null;
async function feedStaff() {
  if (!_feedStaffCache) {
    const { data } = await supabaseClient.from('profiles').select('id, full_name').eq('active', true).order('full_name');
    _feedStaffCache = data || [];
  }
  return _feedStaffCache;
}

// Feed styling lives here (not in each page) so Home and every job look the
// same. Name / time / message are three clearly different things: bold name,
// small muted time, then the text itself; comments are speech-bubble style
// under a post with their own avatar.
function ensureFeedStyles() {
  if (document.getElementById('feed-styles')) return;
  const st = document.createElement('style');
  st.id = 'feed-styles';
  st.textContent = `
    .fd-card { border:1px solid var(--border); border-radius:12px; padding:14px 16px; margin-bottom:14px; background:var(--surface); }
    .fd-head { display:flex; gap:12px; align-items:flex-start; }
    .fd-avatar { width:38px; height:38px; flex:none; border-radius:50%; color:#fff; font-weight:700; font-size:14px; display:flex; align-items:center; justify-content:center; }
    .fd-avatar.sm { width:30px; height:30px; font-size:12px; margin-top:2px; }
    img.fd-avatar { display:block; object-fit:cover; background:var(--surface-2); }
    .fd-who { flex:1; min-width:0; }
    .fd-name { font-weight:700; font-size:14px; color:var(--text); }
    .fd-time { font-size:13px; color:var(--muted); }
    .fd-pill { display:inline-block; background:var(--accent-dim); color:var(--accent); padding:2px 9px; border-radius:999px; font-weight:600; font-size:13px; text-decoration:none; }
    .fd-body { color:var(--text); margin:10px 0 0; line-height:1.55; white-space:pre-wrap; overflow-wrap:anywhere; font-size:14px; }
    .fd-tags { margin-top:8px; display:flex; flex-wrap:wrap; gap:6px; align-items:center; font-size:13px; color:var(--muted); }
    .fd-actions { display:flex; gap:4px; margin-top:12px; padding-top:8px; border-top:1px solid var(--border); }
    .fd-actions button, .fd-head-btns button { background:none; border:none; color:var(--muted); cursor:pointer; font-size:13px; padding:5px 10px; border-radius:6px; width:auto; }
    .fd-actions button:hover, .fd-head-btns button:hover { background:var(--surface-2); color:var(--text); }
    .fd-card .feed-like.liked { color:var(--accent); font-weight:700; }
    .fd-comment-likes { display:flex; flex-wrap:wrap; align-items:center; gap:0 8px; margin:2px 0 -4px; }
    .fd-comment-likes .feed-like { margin:0 0 0 -8px; padding:4px 8px; }
    .fd-comment-likes .fd-likers { margin:0; font-size:12px; }
    .fd-comment-likes .fd-liked { display:contents; }
    .fd-comment-likes .fd-likers-all { flex-basis:100%; margin:4px 0 6px; }
    @media (max-width: 900px) { .fd-comment-likes .feed-like { min-height:40px; } .fd-comment-likes .fd-likers { min-height:32px; } }
    .fd-head-btns { display:flex; gap:2px; flex:none; }
    .fd-mini { background:none; border:none; color:var(--muted); cursor:pointer; font-size:12px; padding:1px 6px; border-radius:6px; width:auto; margin:0 0 0 auto; }
    .fd-mini:hover { background:var(--surface); color:var(--text); }
    .fd-edited { font-size:12px; color:var(--muted); }
    .fd-likers { display:block; background:none; border:none; padding:0; margin:8px 0 0; width:auto; text-align:left; font-size:13px; color:var(--muted); cursor:pointer; }
    .fd-likers:hover { color:var(--text); text-decoration:underline; }
    .fd-card [hidden] { display:none !important; }
    .fd-likers-all { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; }
    .fd-edit-btns { display:flex; gap:8px; margin-top:8px; }
    .fd-edit-btns button { margin:0; width:auto; }
    .fd-saving { position:relative; overflow:hidden; }
    .fd-saving::after { content:''; position:absolute; left:0; bottom:0; height:3px; width:100%; background:currentColor; opacity:0.5; transform-origin:left; animation:fd-progress 1.2s ease-out forwards; }
    @keyframes fd-progress { from { transform:scaleX(0); } to { transform:scaleX(0.9); } }
    @media (prefers-reduced-motion: reduce) { .fd-saving::after { animation:none; transform:scaleX(0.9); } }
    .fd-comments { margin-top:12px; display:flex; flex-direction:column; gap:10px; }
    .fd-comment { display:flex; gap:10px; align-items:flex-start; }
    .fd-bubble { background:var(--surface-2); border:1px solid var(--border); border-radius:4px 14px 14px 14px; padding:8px 12px; min-width:0; flex:1; max-width:680px; }
    .fd-bubble-head { display:flex; gap:8px; align-items:baseline; flex-wrap:wrap; margin-bottom:3px; }
    .fd-bubble-text { color:var(--text); line-height:1.5; white-space:pre-wrap; overflow-wrap:anywhere; font-size:14px; }
    .fd-comment-form { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
    .fd-comment-form .new-comment-input { flex:1; min-width:140px; margin:0; border-radius:999px; padding-left:14px; }
    .fd-comment-form button { margin:0; white-space:nowrap; }
    .fd-photos { display:flex; gap:6px; flex-wrap:wrap; margin-top:10px; }
    .fd-photos img { width:96px; height:96px; object-fit:cover; border-radius:8px; cursor:pointer; display:block; border:1px solid var(--border); }
    .fd-photos.one img { width:min(320px, 100%); height:auto; max-height:320px; }
    .fd-pending { display:flex; gap:6px; flex-wrap:wrap; margin-top:8px; }
    .fd-pending > div { position:relative; }
    .fd-pending img { width:64px; height:64px; object-fit:cover; border-radius:6px; display:block; border:1px solid var(--border); }
    .fd-pending button { position:absolute; top:-6px; right:-6px; width:22px; height:22px; padding:0; border-radius:50%; font-size:13px; line-height:20px; margin:0; }
    .fd-tag-panel { padding:10px; border:1px solid var(--border); border-radius:8px; max-height:160px; overflow-y:auto; }
  `;
  document.head.appendChild(st);
}
function feedInitials(name) {
  return (String(name || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('') || '?').toUpperCase();
}
function feedAvatarColour(name) {
  let h = 0;
  String(name || '').split('').forEach(ch => { h = (h * 31 + ch.charCodeAt(0)) % 360; });
  return `hsl(${h}, 45%, 42%)`;
}
// The person's profile photo when they have one, otherwise a coloured circle
// with their initials (also what shows if the photo fails to load).
function feedAvatar(name, small, photoUrl) {
  const cls = `fd-avatar${small ? ' sm' : ''}`;
  const initials = `<div class="${cls}" style="background:${feedAvatarColour(name)};${photoUrl ? 'display:none;' : ''}" aria-hidden="true">${escapeHtml(feedInitials(name))}</div>`;
  if (!photoUrl) return initials;
  const src = typeof supaImageVariant === 'function' ? supaImageVariant(photoUrl, 160, 80) : photoUrl;
  return `<img class="${cls}" src="${escapeHtml(src)}" alt="" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />${initials}`;
}

function feedWhen(iso) {
  return new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

// Builds the "write a post" box into `el`. opts: { myUserId, projectId (a job
// feed), onPosted }. A job post has a "also show on the Home page" tick; any
// post can tag people.
async function mountFeedComposer(el, opts) {
  ensureFeedStyles();
  const [people] = await Promise.all([feedStaff(), loadUrgent()]);
  const staff = people.filter(s => s.id !== opts.myUserId);
  el.innerHTML = `
    <textarea class="feed-new-text" placeholder="${opts.projectId ? 'Write a note about this job...' : 'Post something to the team...'}" style="min-height:70px;"></textarea>
    <div class="feed-tagged" style="margin-top:6px; font-size:13px; color:var(--muted);"></div>
    <div class="feed-tag-panel" style="display:none; margin-top:6px; padding:10px; border:1px solid var(--border); border-radius:8px; max-height:180px; overflow-y:auto;">
      <p class="subtitle" style="margin:0 0 6px; font-size:13px;">They'll get a notification on their Home page.</p>
      ${feedTagGrid(staff, 'feed-tag-check', s => ` data-name="${escapeHtml(s.full_name || 'Unnamed')}"`)}
    </div>
    <div class="fd-pending feed-pending"></div>
    ${opts.projectId ? `<input type="file" class="feed-photo-input" accept="image/*" multiple style="display:none;" />` : ''}
    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:8px;">
      <button type="button" class="feed-post-btn">Post</button>
      ${teUrgent.tick()}
      <button type="button" class="secondary feed-tag-btn" style="font-size:12px; padding:6px 10px;">@ Tag people</button>
      ${opts.projectId ? `<button type="button" class="secondary feed-photo-btn" style="font-size:12px; padding:6px 10px;">&#128247; Add photos</button>` : ''}
      ${opts.projectId ? `<label style="display:flex; align-items:center; gap:6px; margin:0; font-weight:400; font-size:13px;"><input type="checkbox" class="feed-home-check" style="width:auto;" /> Also show on the Home page</label>` : ''}
    </div>
    <div class="feed-msg"></div>`;

  const tagPanel = el.querySelector('.feed-tag-panel');
  const taggedEl = el.querySelector('.feed-tagged');
  const refreshTagged = () => {
    const names = [...el.querySelectorAll('.feed-tag-check:checked')].map(c => c.dataset.name);
    taggedEl.textContent = names.length ? `Tagging: ${names.join(', ')}` : '';
    teUrgent.aim(el, names.length > 0);
  };
  el.querySelector('.feed-tag-btn').addEventListener('click', () => { tagPanel.style.display = tagPanel.style.display === 'none' ? 'block' : 'none'; });
  el.querySelectorAll('.feed-tag-check').forEach(c => c.addEventListener('change', refreshTagged));

  // Photos (job feeds only): picked files wait here with a preview until Post. On Post they are
  // uploaded as site photos first (so they are on the Site Photos tab too), then the post is made
  // with them in one call. A file that uploaded is not uploaded again if the post has to be retried.
  let pendingFiles = [];
  let uploadedIds = [];
  const pendingEl = el.querySelector('.feed-pending');
  const renderPending = () => {
    pendingEl.querySelectorAll('img').forEach(img => URL.revokeObjectURL(img.src));
    pendingEl.innerHTML = pendingFiles.map((f, i) => `<div><img src="${URL.createObjectURL(f)}" alt="" /><button type="button" class="secondary feed-pending-x" data-i="${i}" aria-label="Remove photo">&times;</button></div>`).join('')
      + (uploadedIds.length ? `<span class="subtitle" style="font-size:12px; align-self:center;">${uploadedIds.length} uploaded, waiting to post</span>` : '');
    pendingEl.querySelectorAll('.feed-pending-x').forEach(b => b.addEventListener('click', () => { pendingFiles.splice(parseInt(b.dataset.i), 1); renderPending(); }));
  };
  const photoInput = el.querySelector('.feed-photo-input');
  if (photoInput) {
    el.querySelector('.feed-photo-btn').addEventListener('click', () => photoInput.click());
    photoInput.addEventListener('change', () => {
      pendingFiles.push(...Array.from(photoInput.files || []));
      photoInput.value = '';
      renderPending();
    });
  }

  el.querySelector('.feed-post-btn').addEventListener('click', async () => {
    const msgEl = el.querySelector('.feed-msg');
    const textEl = el.querySelector('.feed-new-text');
    const message = textEl.value.trim();
    if (!message && !pendingFiles.length && !uploadedIds.length) return;
    const btn = el.querySelector('.feed-post-btn');
    btn.disabled = true;
    msgEl.innerHTML = '';
    if (pendingFiles.length) {
      const { failed } = await uploadPhotosBatch(pendingFiles, opts.projectId, 'site-photos', {
        onProgress: (done, total) => { msgEl.innerHTML = `<p class="subtitle">Uploading photo ${done + 1} of ${total}...</p>`; },
        onUploaded: async (url) => {
          const { data: row, error: insErr } = await supabaseClient.from('project_photos')
            .insert({ project_id: opts.projectId, staff_id: opts.myUserId, url }).select('id').single();
          if (insErr) throw insErr;
          uploadedIds.push(row.id);
        },
      });
      pendingFiles = failed.map(f => f.file);
      renderPending();
      if (failed.length) {
        msgEl.innerHTML = `<div class="error-box">${failed.length} photo${failed.length === 1 ? '' : 's'} did not upload (${escapeHtml(failed[0].message || 'try again')}). Tap Post to try again, or remove ${failed.length === 1 ? 'it' : 'them'}.</div>`;
        btn.disabled = false;
        return;
      }
      msgEl.innerHTML = '';
    }
    const homeCheck = el.querySelector('.feed-home-check');
    const tagged = [...el.querySelectorAll('.feed-tag-check:checked')].map(c => c.value);
    const { error } = await supabaseClient.rpc('create_feed_post', {
      p_project_id: opts.projectId || null,
      p_message: message,
      p_show_on_home: opts.projectId ? !!(homeCheck && homeCheck.checked) : true,
      p_tagged: tagged,
      p_photo_ids: uploadedIds,
      p_urgent: teUrgent.ticked(el),
    });
    if (error) { msgEl.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; btn.disabled = false; return; }
    textEl.value = '';
    el.querySelectorAll('.feed-tag-check').forEach(c => { c.checked = false; });
    if (homeCheck) homeCheck.checked = false;
    tagPanel.style.display = 'none';
    pendingFiles = [];
    uploadedIds = [];
    renderPending();
    refreshTagged();
    btn.disabled = false;
    if (opts.onPosted) await opts.onPosted();
  });
}

// "Post to feed" for site photos already on the job (Site Photos tab selection, or the photo
// viewer): a small form over the page with the photos, a message, people to tag and the
// "Also show on the Home page" tick. opts: { projectId, photos: [{ id, url }], onPosted }.
async function openFeedPhotoPost(opts) {
  ensureFeedStyles();
  ensureDarkOverlayStyles();
  const { data: { session } } = await supabaseClient.auth.getSession();
  const myUserId = session && session.user && session.user.id;
  const [people] = await Promise.all([feedStaff(), loadUrgent()]);
  const staff = people.filter(s => s.id !== myUserId);
  if (document.querySelector('.feed-photo-post-overlay')) return; // tapped twice
  const overlay = document.createElement('div');
  overlay.className = 'feed-photo-post-overlay';
  overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:400; display:flex; align-items:center; justify-content:center; padding:16px;';
  overlay.innerHTML = `
    <div class="card" role="dialog" aria-label="Post to the job feed" style="width:min(520px, 100%); max-height:92vh; overflow-y:auto; margin:0;">
      <h2 style="margin-top:0;">Post to the job feed</h2>
      <div class="fd-pending">${opts.photos.map(p => `<div><img src="${escapeHtml(supaImageVariant(p.url, 160, 70))}" alt="" /></div>`).join('')}</div>
      <textarea class="fpp-text" placeholder="Write a message (optional)..." style="min-height:70px; margin-top:10px;"></textarea>
      <p class="subtitle" style="margin:8px 0 4px; font-size:13px;">Tag people (they get a notification):</p>
      <div class="fd-tag-panel">
        ${feedTagGrid(staff, 'fpp-tag')}
      </div>
      <label style="display:flex; align-items:center; gap:6px; margin:10px 0 0; font-weight:400; font-size:13px;"><input type="checkbox" class="fpp-home" style="width:auto;" /> Also show on the Home page</label>
      <div class="fpp-msg"></div>
      <div style="display:flex; gap:10px; margin-top:12px; align-items:center;">
        <button type="button" class="fpp-post">Post</button>
        ${teUrgent.tick()}
        <button type="button" class="secondary fpp-cancel">Cancel</button>
      </div>
    </div>`;
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener('change', () => teUrgent.aim(overlay, !!overlay.querySelector('.fpp-tag:checked')));
  overlay.querySelector('.fpp-cancel').addEventListener('click', close);
  overlay.querySelector('.fpp-post').addEventListener('click', async () => {
    const btn = overlay.querySelector('.fpp-post');
    const msgEl = overlay.querySelector('.fpp-msg');
    btn.disabled = true; btn.textContent = 'Posting...';
    const { error } = await supabaseClient.rpc('create_feed_post', {
      p_project_id: opts.projectId,
      p_message: overlay.querySelector('.fpp-text').value.trim(),
      p_show_on_home: overlay.querySelector('.fpp-home').checked,
      p_tagged: [...overlay.querySelectorAll('.fpp-tag:checked')].map(c => c.value),
      p_photo_ids: opts.photos.map(p => p.id),
      p_urgent: teUrgent.ticked(overlay),
    });
    if (error) {
      msgEl.innerHTML = `<div class="error-box" style="margin-top:10px;">${escapeHtml(friendlyError(error))}</div>`;
      btn.disabled = false; btn.textContent = 'Post';
      return;
    }
    close();
    if (opts.onPosted) await opts.onPosted();
  });
  document.body.appendChild(overlay);
  overlay.querySelector('.fpp-text').focus();
}

// The tick box grid of people to tag (the composer, a photo post, a comment, the edit box). cls is
// each box's class; extra(person) adds attributes to its box (escaped by the caller).
function feedTagGrid(people, cls, extra = () => '') {
  return `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(140px, 1fr)); gap:4px 12px;">
    ${people.map(p => `<label style="display:flex; align-items:center; gap:6px; margin:0; font-weight:400;"><input type="checkbox" class="${cls}" value="${escapeHtml(p.id)}"${extra(p)} style="width:auto;" /> ${escapeHtml(p.full_name || 'Unnamed')}</label>`).join('')}
  </div>`;
}

// "Liked by You, Test Sales and 2 others" under a liked post or comment (you first). Tapping it opens every
// name in place; on a laptop the whole list is also the hover title. likes: feed_likes or
// feed_comment_likes rows with profiles(full_name), so people who have left still show by name.
function feedLikersLine(likes, myUserId) {
  if (!likes.length) return '';
  const names = [...likes].sort((a, b) => (b.author_id === myUserId) - (a.author_id === myUserId))
    .map(l => (l.author_id === myUserId ? 'You' : ((l.profiles && l.profiles.full_name) || 'Someone')));
  const andList = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
  const short = names.length <= 3 ? andList(names) : `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`;
  return `<button type="button" class="fd-likers" aria-expanded="false" title="${escapeHtml('Liked by ' + andList(names))}">Liked by ${escapeHtml(short)}</button>
    <div class="fd-likers-all" hidden>${names.map(n => `<span class="fd-pill">${escapeHtml(n)}</span>`).join('')}</div>`;
}

// Puts a like on, or takes it back. kind: 'post' or 'comment'. Gives back { error }. The database answers
// a tag with it (trigger like_answers). One that is already on goes on afresh, so it answers too.
async function feedLike(kind, id, userId, on) {
  const table = () => supabaseClient.from(kind === 'post' ? 'feed_likes' : 'feed_comment_likes');
  const row = { [`${kind}_id`]: id, author_id: userId };
  const add = () => table().insert(row), takeBack = () => table().delete().match(row);
  if (!on) return takeBack();
  const res = await add();
  if (!res.error || res.error.code !== '23505') return res;
  const off = await takeBack();
  return off.error ? off : add();
}

// The in-place edit box for your own post or comment (item 166): the text, the tag list with the
// current tags ticked, Save and Cancel. host holds only the text and tags, so Cancel can put its
// old HTML back. save(message, taggedIds) returns the rpc result; after a good save onSaved
// redraws the list. needsText: the words shown when the text is empty and must not be.
function openFeedEditor(host, { text, tagged, staff, needsText, editBtn, save, onSaved }) {
  const before = host.innerHTML;
  const ticked = new Set(tagged.map(t => t.profile_id));
  const people = [...staff, ...tagged.filter(t => !staff.some(s => s.id === t.profile_id))
    .map(t => ({ id: t.profile_id, full_name: (t.profiles && t.profiles.full_name) || 'Someone' }))];
  host.innerHTML = `
    <textarea class="fd-edit-text" aria-label="Edit the text" style="min-height:70px; margin:10px 0 0;">${escapeHtml(text || '')}</textarea>
    ${people.length ? `<p class="subtitle" style="margin:6px 0 4px; font-size:13px;">Tagged (anyone newly ticked gets a notification):</p>
    <div class="fd-tag-panel">${feedTagGrid(people, 'fd-edit-tag', p => (ticked.has(p.id) ? ' checked' : ''))}</div>` : ''}
    <div class="fd-edit-msg"></div>
    <div class="fd-edit-btns">
      <button type="button" class="fd-edit-save">Save</button>
      <button type="button" class="secondary fd-edit-cancel">Cancel</button>
    </div>`;
  if (editBtn) editBtn.hidden = true;
  const ta = host.querySelector('.fd-edit-text');
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
  host.querySelector('.fd-edit-cancel').addEventListener('click', () => {
    host.innerHTML = before;
    if (editBtn) editBtn.hidden = false;
  });
  const saveBtn = host.querySelector('.fd-edit-save');
  saveBtn.addEventListener('click', async () => {
    const msgEl = host.querySelector('.fd-edit-msg');
    const message = ta.value.trim();
    if (!message && needsText) { msgEl.innerHTML = `<div class="error-box">${escapeHtml(needsText)}</div>`; return; }
    msgEl.innerHTML = '';
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    saveBtn.classList.add('fd-saving');
    const { error } = await save(message, [...host.querySelectorAll('.fd-edit-tag:checked')].map(c => c.value));
    if (error) {
      msgEl.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`;
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save';
      saveBtn.classList.remove('fd-saving');
      return;
    }
    await onSaved();
  });
}

// "(edited)" beside the time once a post or comment's text has changed (edited_at is set by the
// database); hovering shows when.
function feedEditedMark(row) {
  return row.edited_at ? ` <span class="fd-edited" title="${escapeHtml('Edited ' + feedWhen(row.edited_at))}">(edited)</span>` : '';
}

// Someone is part way through a comment or an edit in this list, so it should not be redrawn now.
function feedTyping(el) {
  return [...el.querySelectorAll('input, textarea')].some(i => i.type !== 'checkbox' && i.value.trim());
}

// Shows a post that is on the page, its comments open: at the comment when there is one. false when
// it is not on screen (a closed tile, or the comment is newer than the list).
function feedShow(el, postId, commentId) {
  const post = el.querySelector(`.feed-post[data-post-id="${CSS.escape(postId)}"]`);
  if (!post || !post.offsetParent) return false;
  const words = commentId && post.querySelector(`.comment-text[data-comment-id="${CSS.escape(commentId)}"]`);
  if (commentId && !words) return false;
  if (words) post.querySelector('.feed-comments').style.display = '';
  const target = words ? words.closest('.fd-bubble') : post;
  // the viewer was tagged there and has not answered: the reply box is ready
  const ask = (words || post.querySelector('.feed-post-text')).querySelector('[data-asks]');
  if (ask) {
    post.querySelector('.feed-comments').style.display = '';
    const input = post.querySelector('.new-comment-input');
    input.placeholder = `Reply to ${ask.dataset.asks}`;
    if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true }); // on a phone the keyboard would hide the words
  }
  if (typeof landOn === 'function') landOn(target); else target.scrollIntoView({ block: 'center' });
  return true;
}

// Renders the posts into `el`. opts: { myUserId, projectId (just this job's
// posts) or none for the Home feed, isAdmin, limit }. Opening a feed marks
// the viewer's tags on the posts shown as opened (seen_at) - on a job's feed that's that
// job's posts, on Home it's the Home-only (non-job) posts. They still wait for an answer.
// opts.onDrawn(posts) runs each time the posts are on screen, redraws included, newest first.
// opts.onLiked() runs when the viewer's like on words that tagged them, or taking one back, has saved.
// { quiet: true } is a re-read nobody asked for: posts already on screen stay when it fails, or when
// someone has started writing in the list by the time it comes back.
async function renderFeedList(el, opts, { quiet = false } = {}) {
  ensureFeedStyles();
  const began = Date.now();
  // Kept on the list element so likes, comments and new posts (which all
  // reload the list) keep a longer list; a fresh page starts at 30.
  const limit = el._feedLimit || opts.limit || 30;
  const holdReady = loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function').catch(() => {});
  let q = supabaseClient.from('feed_posts')
    .select('*, profiles(full_name, photo_url), projects(id, name, job_number, quote_number)')
    .order('created_at', { ascending: false }).limit(limit);
  q = opts.projectId ? q.eq('project_id', opts.projectId) : q.or('project_id.is.null,show_on_home.eq.true');
  const { data: posts, error } = await q;
  if (error) {
    if (!quiet || !el.querySelector('[data-post-id]')) el.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`;
    return;
  }
  // a link to one post: it is on the list even when it is older than the rest
  const url = new URL(location.href);
  const linked = url.searchParams.get('post');
  if (linked && !posts.some(p => p.id === linked)) {
    const { data: older } = await supabaseClient.from('feed_posts')
      .select('*, profiles(full_name, photo_url), projects(id, name, job_number, quote_number)').eq('id', linked).maybeSingle();
    if (older && (!opts.projectId || older.project_id === opts.projectId)) posts.push(older);
  }
  const onDrawn = opts.onDrawn || (() => {});
  if (!posts.length) { el.innerHTML = `<p class="subtitle">${opts.projectId ? 'No notes on this job yet - add the first one above.' : 'No posts yet - be the first.'}</p>`; onDrawn(posts); return; }

  const [people] = await Promise.all([feedStaff(), loadUrgent(), loadLandOn().catch(() => {}), loadJsOnce('/js/tag-light.js?v=1', () => typeof tagLight === 'function').catch(() => {})]);
  const staff = people.filter(p => p.id !== opts.myUserId);
  const postIds = posts.map(p => p.id);
  const mentionRows = () => supabaseClient.from('feed_mentions').select('post_id, comment_id, profile_id, created_at, seen_at, answered_at, waiting_days, profiles(full_name, active)');
  const [{ data: postLikes }, { data: commentLikes }, { data: comments }, { data: mentions }, { data: postPhotos }] = await Promise.all([
    supabaseClient.from('feed_likes').select('post_id, author_id, profiles(full_name)').in('post_id', postIds).order('created_at'),
    supabaseClient.from('feed_comment_likes').select('comment_id, author_id, profiles(full_name), feed_comments!inner(post_id)').in('feed_comments.post_id', postIds).order('created_at'),
    supabaseClient.from('feed_comments').select('*, profiles(full_name, photo_url)').in('post_id', postIds).order('created_at'),
    mentionRows().in('post_id', postIds),
    supabaseClient.from('feed_post_photos').select('post_id, sort_order, project_photos(id, url, caption)').in('post_id', postIds).order('sort_order'),
  ]);
  const photosOf = (postId) => (postPhotos || []).filter(pp => pp.post_id === postId && pp.project_photos && !isVideoUrl(pp.project_photos.url)).map(pp => pp.project_photos);
  const photoStrip = (postId) => {
    const pics = photosOf(postId);
    if (!pics.length) return '';
    return `<div class="fd-photos${pics.length === 1 ? ' one' : ''}">${pics.map((ph, i) => `<img src="${escapeHtml(supaImageVariant(ph.url, pics.length === 1 ? 640 : 240, 70))}" loading="lazy" decoding="async" alt="${escapeHtml(ph.caption || 'Site photo')}" class="feed-photo" data-post-id="${postId}" data-i="${i}" />`).join('')}</div>`;
  };

  const projectRefOf = (p) => (typeof projectRef === 'function' ? projectRef(p) : (p.name || 'Job'));
  // Each tagged name with its light, then a tick once answered. Only the name for someone who has left, their
  // own words, and a tag from before lights (answered_at is its own created_at).
  const tagPill = (t, asker) => {
    const name = escapeHtml((t.profiles && t.profiles.full_name) || 'Someone');
    // the viewer's own is drawn again when they like the words (redrawMyTag); data-asks while it waits
    const mine = t.profile_id === opts.myUserId ? ` data-my-tag="${escapeHtml(asker.name)}"` : '';
    if (t.answered_at && t.answered_at !== t.created_at) return `<span class="fd-pill tag-green" title="Answered ${feedWhen(t.answered_at)}"${mine}>${name} &#10003; answered</span>`;
    if (t.answered_at || !(t.profiles && t.profiles.active) || t.profile_id === asker.id || typeof tagLight !== 'function') return `<span class="fd-pill">@${name}</span>`;
    const light = tagLight(t.waiting_days);
    return `<span class="fd-pill tag-${light.colour}" title="${t.seen_at ? 'Opened, not answered yet' : 'Not answered yet'}"${mine}${mine ? ` data-asks="${escapeHtml(asker.name)}"` : ''}>${name} ${light.words.toLowerCase()}</span>`;
  };
  const tagLine = (list, id, name) => list.length ? `<div class="fd-tags">${list.map(t => tagPill(t, { id, name })).join('')}</div>` : '';
  if (quiet && feedTyping(el)) return;
  // Which comment lists are open or shut now, so a redraw leaves them as they are; a post not
  // drawn before gets the default.
  const panels = {};
  el.querySelectorAll('.feed-comments').forEach(p => { panels[p.dataset.postId] = p.style.display !== 'none'; });
  el.innerHTML = posts.map(post => {
    const postComments = (comments || []).filter(c => c.post_id === post.id);
    const tagged = (mentions || []).filter(m => m.post_id === post.id && !m.comment_id);
    const mine = post.author_id === opts.myUserId;
    const author = post.profiles ? post.profiles.full_name : 'Someone';
    const showComments = post.id in panels ? panels[post.id] : !!(postComments.length && opts.projectId);
    return `
      <article class="fd-card feed-post" data-post-id="${post.id}">
        <header class="fd-head">
          ${feedAvatar(author, false, post.profiles && post.profiles.photo_url)}
          <div class="fd-who">
            <div class="fd-name">${escapeHtml(author)}${post.projects && !opts.projectId ? ` <a href="/project.html?id=${post.projects.id}&tab=feed" class="fd-pill" style="margin-left:6px;">${escapeHtml(projectRefOf(post.projects))}</a>` : ''}${post.urgent ? ' ' + teUrgent.mark : ''}</div>
            <div class="fd-time">${feedWhen(post.created_at)}${feedEditedMark(post)}${post.projects && opts.projectId && post.show_on_home ? ' &middot; also on Home' : ''}</div>
          </div>
          <div class="fd-head-btns">
            ${mine ? `<button type="button" class="feed-edit-btn" data-post-id="${post.id}" title="Edit the text and tags">Edit</button>` : ''}
            ${(mine || opts.isAdmin) ? `<button type="button" class="feed-delete-btn" data-post-id="${post.id}" title="Hold to delete this post and its comments">Delete</button>` : ''}
          </div>
        </header>
        <div class="feed-post-text" data-post-id="${post.id}">
          ${post.message ? `<div class="fd-body">${escapeHtml(post.message)}</div>` : ''}
          ${tagLine(tagged, post.author_id, author)}
        </div>
        ${post.urgent && mine ? teUrgent.seenLine('post', post.id) : ''}
        ${photoStrip(post.id)}
        <div class="fd-liked"></div>
        <footer class="fd-actions">
          <button type="button" class="feed-like" data-kind="post" data-id="${post.id}"></button>
          <button type="button" class="toggle-comments-btn" data-post-id="${post.id}">&#128172; Comment${postComments.length ? ' (' + postComments.length + ')' : ''}</button>
        </footer>
        <div class="fd-comments feed-comments" data-post-id="${post.id}" style="${showComments ? '' : 'display:none;'}">
          ${postComments.map(c => {
            const cName = c.profiles ? c.profiles.full_name : 'Someone';
            return `
            <div class="fd-comment feed-comment">
              ${feedAvatar(cName, true, c.profiles && c.profiles.photo_url)}
              <div class="fd-bubble">
                <div class="fd-bubble-head"><span class="fd-name">${escapeHtml(cName)}</span><span class="fd-time">${feedWhen(c.created_at)}${feedEditedMark(c)}</span>${c.urgent ? teUrgent.mark : ''}${c.author_id === opts.myUserId ? `<button type="button" class="fd-mini comment-edit-btn" data-comment-id="${c.id}" title="Edit your comment">Edit</button>` : ''}</div>
                <div class="comment-text" data-comment-id="${c.id}">
                  <div class="fd-bubble-text">${escapeHtml(c.message)}</div>
                  ${tagLine((mentions || []).filter(m => m.comment_id === c.id), c.author_id, cName)}
                </div>
                ${c.urgent && c.author_id === opts.myUserId ? teUrgent.seenLine('comment', c.id) : ''}
                <div class="fd-comment-likes"><button type="button" class="fd-mini feed-like" data-kind="comment" data-id="${c.id}"></button><div class="fd-liked"></div></div>
              </div>
            </div>`;
          }).join('')}
          <div class="fd-comment-form">
            <input class="new-comment-input" data-post-id="${post.id}" placeholder="Write a comment..." />
            <button type="button" class="secondary comment-tag-btn" data-post-id="${post.id}" title="Tag people in this comment" style="padding:8px 12px;">@ Person</button>
            <button type="button" class="secondary send-comment-btn" data-post-id="${post.id}" style="padding:8px 16px;">Send</button>
            ${teUrgent.tick()}
          </div>
          <div class="fd-tag-panel comment-tag-panel" data-post-id="${post.id}" style="display:none;">
            ${feedTagGrid(staff, 'comment-tag-check', () => ` data-post-id="${post.id}"`)}
          </div>
        </div>
      </article>`;
  }).join('');
  teUrgent.fill(el);
  // The Like button and who liked it, on a post and on a comment alike. A tap changes only these, never the
  // rest of the list, so words being typed stay. The rows and the viewer's own taps are kept on the list
  // element: a tap still being saved, or saved since this read set out (until), goes over what was read.
  el._likes = { post: postLikes || [], comment: commentLikes || [] };
  const taps = el._likeTaps = el._likeTaps || new Map();
  const setMine = ({ kind, id, on }) => {
    const rest = el._likes[kind].filter(l => l[`${kind}_id`] !== id || l.author_id !== opts.myUserId);
    el._likes[kind] = on ? [...rest, { [`${kind}_id`]: id, author_id: opts.myUserId }] : rest;
  };
  taps.forEach(t => { if (t.until >= began) setMine(t); });
  const drawLikes = (btn) => {
    const { kind, id } = btn.dataset;
    const list = el._likes[kind].filter(l => l[`${kind}_id`] === id), mine = list.some(l => l.author_id === opts.myUserId);
    btn.classList.toggle('liked', mine);
    btn.setAttribute('aria-pressed', String(mine));
    btn.innerHTML = `&#128077; ${list.length || ''} ${mine ? 'Liked' : 'Like'}`;
    const line = btn.closest('.feed-comment, .feed-post').querySelector('.fd-liked');
    line.innerHTML = feedLikersLine(list, opts.myUserId);
    const names = line.querySelector('.fd-likers');
    if (names) names.addEventListener('click', () => {
      const all = names.nextElementSibling;
      all.hidden = !all.hidden;
      names.setAttribute('aria-expanded', String(!all.hidden));
    });
  };
  // The viewer's own name on the words just liked: its light, or the tick
  const myTag = ({ kind, id }) => el.querySelector(kind === 'post' ? `.feed-post-text[data-post-id="${id}"] [data-my-tag]` : `.comment-text[data-comment-id="${id}"] [data-my-tag]`);
  const redrawMyTag = async (tap) => {
    const { kind, id } = tap;
    if (!myTag(tap)) return;
    const q = mentionRows().eq('profile_id', opts.myUserId);
    const { data } = await (kind === 'post' ? q.eq('post_id', id).is('comment_id', null) : q.eq('comment_id', id)).maybeSingle();
    const now = myTag(tap); // drawn again meanwhile, perhaps
    if (data && now && taps.get(`${kind} ${id}`) === tap) now.outerHTML = tagPill(data, { name: now.dataset.myTag });
  };
  taps.forEach(t => { if (t.until >= began && t.until !== Infinity) redrawMyTag(t); });
  el.querySelectorAll('.feed-like').forEach(btn => {
    drawLikes(btn);
    btn.addEventListener('click', async () => {
      const { kind, id } = btn.dataset, key = `${kind} ${id}`;
      if (taps.has(key) && taps.get(key).until === Infinity) return; // still being saved
      const tap = { kind, id, on: !btn.classList.contains('liked'), until: Infinity };
      const show = () => { setMine(tap); drawLikes(el.querySelector(`.feed-like[data-id="${id}"]`) || btn); };
      taps.set(key, tap);
      show();
      const { error } = await feedLike(kind, id, opts.myUserId, tap.on);
      tap.until = Date.now();
      if (error) {
        taps.delete(key);
        tap.on = !tap.on;
        show();
        showToast(`Your like did not save. ${friendlyError(error)}`, { error: true });
        return;
      }
      redrawMyTag(tap);
      if (opts.onLiked && myTag(tap)) opts.onLiked();
    });
  });
  if (linked && (feedShow(el, linked, url.searchParams.get('comment')) || feedShow(el, linked))) {
    // once: a refresh or Back does not jump there again
    url.searchParams.delete('post');
    url.searchParams.delete('comment');
    history.replaceState(history.state, '', url);
  }
  if (posts.length >= limit) {
    el.insertAdjacentHTML('beforeend', `<button type="button" class="secondary feed-older-btn" style="width:100%; margin-top:4px;">${opts.projectId ? 'Show older notes' : 'Show older posts'}</button>`);
  }

  const reload = () => renderFeedList(el, opts);
  const olderBtn = el.querySelector('.feed-older-btn');
  if (olderBtn) olderBtn.addEventListener('click', () => {
    olderBtn.disabled = true;
    olderBtn.textContent = 'Loading...';
    el._feedLimit = limit * 2;
    reload();
  });
  el.querySelectorAll('.feed-photo').forEach(img => img.addEventListener('click', () => {
    const pics = photosOf(img.dataset.postId);
    openPhotoLightbox(pics.map(ph => ph.url), parseInt(img.dataset.i));
  }));
  el.querySelectorAll('.toggle-comments-btn').forEach(btn => btn.addEventListener('click', () => {
    const panel = el.querySelector(`.feed-comments[data-post-id="${btn.dataset.postId}"]`);
    panel.style.display = panel.style.display === 'none' ? '' : 'none';
  }));
  el.querySelectorAll('.comment-tag-btn').forEach(btn => btn.addEventListener('click', () => {
    const panel = el.querySelector(`.comment-tag-panel[data-post-id="${btn.dataset.postId}"]`);
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  }));
  el.querySelectorAll('.comment-tag-check').forEach(c => c.addEventListener('change', () => {
    const n = el.querySelectorAll(`.comment-tag-check[data-post-id="${c.dataset.postId}"]:checked`).length;
    el.querySelector(`.comment-tag-btn[data-post-id="${c.dataset.postId}"]`).textContent = n ? `@ ${n} ${n === 1 ? 'person' : 'people'}` : '@ Person';
    teUrgent.aim(c.closest('.feed-comments'), n > 0);
  }));
  el.querySelectorAll('.send-comment-btn').forEach(btn => btn.addEventListener('click', async () => {
    const postId = btn.dataset.postId;
    const input = el.querySelector(`.new-comment-input[data-post-id="${postId}"]`);
    const message = input.value.trim();
    if (!message) return;
    btn.disabled = true;
    const { data: comment, error: cErr } = await supabaseClient.from('feed_comments')
      .insert({ post_id: postId, author_id: opts.myUserId, message, urgent: teUrgent.ticked(btn.parentElement) }).select('id').single();
    if (cErr) { showToast(friendlyError(cErr), { error: true }); btn.disabled = false; return; }
    const tagged = [...el.querySelectorAll(`.comment-tag-check[data-post-id="${postId}"]:checked`)].map(c => c.value);
    if (tagged.length) {
      const { error: tagErr } = await supabaseClient.from('feed_mentions').insert(tagged.map(pid => ({ post_id: postId, comment_id: comment.id, profile_id: pid })));
      if (tagErr) showToast(`Comment posted, but tagging failed: ${friendlyError(tagErr)}`, { error: true });
    }
    await reload();
  }));
  // Edit, only on your own post or comment (Admin can delete but never edit someone's words).
  const editKinds = {
    post: (id) => ({
      host: `.feed-post-text[data-post-id="${id}"]`, row: posts.find(r => r.id === id),
      tagged: (mentions || []).filter(m => m.post_id === id && !m.comment_id),
      needsText: photosOf(id).length ? '' : 'Write something, or delete the post.',
      save: (p_message, p_tagged) => supabaseClient.rpc('edit_feed_post', { p_post: id, p_message, p_tagged }),
    }),
    comment: (id) => ({
      host: `.comment-text[data-comment-id="${id}"]`, row: (comments || []).find(r => r.id === id),
      tagged: (mentions || []).filter(m => m.comment_id === id),
      needsText: 'A comment needs some words.',
      save: (p_message, p_tagged) => supabaseClient.rpc('edit_feed_comment', { p_comment: id, p_message, p_tagged }),
    }),
  };
  el.querySelectorAll('.feed-edit-btn, .comment-edit-btn').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.dataset.commentId || btn.dataset.postId;
    const k = editKinds[btn.dataset.commentId ? 'comment' : 'post'](id);
    openFeedEditor(el.querySelector(k.host), {
      text: k.row.message, tagged: k.tagged, staff, needsText: k.needsText, editBtn: btn, save: k.save, onSaved: reload,
    });
  }));
  // Opening the feed counts as seeing the tags on the posts that are on it.
  const seenIds = posts.filter(p => (opts.projectId ? true : !p.project_id)).map(p => p.id);
  if (seenIds.length) {
    supabaseClient.from('feed_mentions').update({ seen_at: new Date().toISOString() })
      .eq('profile_id', opts.myUserId).is('seen_at', null).in('post_id', seenIds)
      .then(() => {}, () => {});
  }
  onDrawn(posts);

  // Delete is hold to delete (docs/MOTION.md move 2), no popup.
  await holdReady;
  if (typeof holdToConfirm === 'function') {
    el.querySelectorAll('.feed-delete-btn').forEach(btn => holdToConfirm(btn, async () => {
      btn.disabled = true;
      const { error: dErr } = await supabaseClient.from('feed_posts').delete().eq('id', btn.dataset.postId);
      if (dErr) { showToast(friendlyError(dErr), { error: true }); btn.disabled = false; return; }
      await reload();
    }));
  } else {
    el.querySelectorAll('.feed-delete-btn').forEach(btn => btn.addEventListener('click', () => showToast('Could not load part of the app. Check the connection and try again.', { error: true })));
  }
}

// A job's Feed tab also lists team chat messages tagged to it (chat.html).
// RLS only returns chats the viewer is in, so a DM tagged to a job only
// shows to the people in that DM.
async function renderJobChat(el, projectId) {
  if (!el) return;
  ensureFeedStyles();
  const { data, error } = await supabaseClient.from('chat_messages')
    .select('id, channel_id, parent_id, author_id, is_bot, body, voice_transcript, attachments, created_at, tagged_by, chat_channels(kind, name), profiles!chat_messages_author_id_fkey(full_name, photo_url)')
    .eq('project_id', projectId).is('deleted_at', null)
    .order('created_at', { ascending: false }).limit(60);
  if (error) { el.innerHTML = `<div class="error-box">${escapeHtml(error.message)}</div>`; return; }
  if (!data.length) { el.innerHTML = '<p class="subtitle">Nothing tagged to this job yet. In Chat, type # to tag a message to a job.</p>'; return; }
  const bot = (typeof aiAssistantName === 'function' && aiAssistantName()) || 'Sparky';
  el.innerHTML = data.map(m => {
    const who = m.is_bot ? bot : (m.profiles ? m.profiles.full_name : 'Someone');
    const where = m.chat_channels ? (m.chat_channels.kind === 'dm' ? 'Direct message' : '#' + m.chat_channels.name) : 'Chat';
    const atts = m.attachments || [];
    const extra = atts.length ? ` <span class="fd-time">(${atts.map(a => a.kind === 'voice' ? 'voice message' : a.kind === 'image' ? 'photo' : 'file').join(', ')})</span>` : '';
    const text = m.body || m.voice_transcript || '';
    const link = `/chat.html?c=${m.channel_id}${m.parent_id ? `&t=${m.parent_id}` : ''}&m=${m.id}`;
    return `<a href="${link}" class="fd-comment" style="text-decoration:none; color:inherit; margin-bottom:10px;">
      ${feedAvatar(who, true, m.profiles && m.profiles.photo_url)}
      <div class="fd-bubble">
        <div class="fd-bubble-head"><span class="fd-name">${escapeHtml(who)}</span><span class="fd-time">${escapeHtml(where)} &middot; ${feedWhen(m.created_at)}${m.tagged_by === 'ai' ? ` &middot; tagged by ${escapeHtml(bot)}` : ''}</span></div>
        <div class="fd-bubble-text">${escapeHtml(text.length > 400 ? text.slice(0, 400) + '...' : text)}${extra}</div>
      </div>
    </a>`;
  }).join('');
}
