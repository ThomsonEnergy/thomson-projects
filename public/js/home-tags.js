// "Tags to answer" (item 206): the yellow tile at the top of Home, there only while a tag is waiting for
// this person's answer. Small, it shows the oldest three; More opens it to about five, and the rest
// scroll inside it. The thumb likes the words that tagged them,
// which answers it (item 208). A question from the office about a job day (must_reply, item 218) has only
// Reply: a like does not answer it. Reply opens a box under that tag: Send puts a normal comment on the post, which
// answers every tag of theirs on it (trigger answer_tags). No reply needed takes just that one off.
//   homeTags({ el, userId, onAnswered })   gives back load(): reads the tags and draws them. A read that
//        fails, or comes back while a reply is being typed, leaves what is on screen. onAnswered(postId): a reply went on
//   tagsToAnswerLine(el)   My Day: "4 tags to answer" in el, a link that opens the tile (/home.html#tags)
// Who calls it: home.html, and my-day.html on a day with Maintenance or Admin booked. Needs
// supabase-client.js (supabaseClient, escapeHtml, projectNumberOnly, friendlyError, showToast) and, for the
// tile, js/tag-light.js, and js/feed.js (feedLike, fetched on the first like). Its look is in css/home.css.
// Reads rpc tags_to_answer (the person's own open tags, oldest first, an urgent one only once it is Seen).
// Writes feed_likes and feed_comment_likes (feedLike), feed_comments (edit_feed_comment when a send tried again has new words), and feed_mentions.answered_at and seen_at (their own rows, held by the table's policy).
const tagsWaiting = (n) => `${n} tag${n === 1 ? '' : 's'} to answer`;

function homeTags({ el, userId, onAnswered = () => {} }) {
  const SMALL = 3;
  let tags = [], more = location.hash === '#tags', openId = '', busy = false, asked = 0;
  const drafts = {}; // tag id: { words, id: its comment's id, sent: the words first tried under it }

  const wordsOf = (t) => (t.words || '').trim() || 'Tagged you in photos';
  const hrefOf = (t) => `${t.project ? `/project.html?id=${t.project.id}&tab=feed&` : '/home.html?'}post=${t.post_id}${t.comment_id ? `&comment=${t.comment_id}` : ''}`;
  const whereOf = (t) => [t.project ? projectNumberOnly(t.project) : 'Company feed', t.who || 'Someone', t.project && t.project.name].filter(Boolean).join(' · ');

  async function load() {
    const mine = ++asked;
    const { data, error } = await supabaseClient.rpc('tags_to_answer');
    if (error || busy || mine !== asked || el.querySelector('.tg-text:focus')) return;
    tags = data;
    draw();
  }

  function row(t) {
    const light = tagLight(t.days), isOpen = t.id === openId, draft = drafts[t.id] || {};
    return `<div class="tg-row${isOpen ? ' on' : ''}" data-id="${t.id}">
      <span class="tg-days tag-${light.colour}">${light.words}</span>
      <a class="tg-words" href="${escapeHtml(hrefOf(t))}"><b>${escapeHtml(wordsOf(t))}</b><small>${escapeHtml(whereOf(t))}</small></a>
      ${isOpen ? `<form class="tg-form">
        <input class="tg-text" aria-label="Your reply" placeholder="Reply to ${escapeHtml(t.who || 'them')}" value="${escapeHtml(draft.words || '')}" autocomplete="off" enterkeyhint="send" />
        <button type="submit">Send</button>
        ${t.must_reply ? '' : '<button type="button" class="tg-none">No reply needed</button>'}
        <span class="tg-msg" role="alert"></span>
      </form>` : `${t.must_reply ? '' : '<button type="button" class="secondary tg-like" title="Like it, which answers the tag" aria-label="Like it, which answers the tag">&#128077;</button>'}<button type="button" class="tg-reply">Reply</button>`}
    </div>`;
  }
  function draw() {
    if (!tags.some((t) => t.id === openId)) openId = '';
    const list = el.querySelector('.tg-list'), at = list ? list.scrollTop : 0;
    const dot = (colour) => {
      const n = tags.filter((t) => tagLight(t.days).colour === colour).length;
      return n ? `<span title="${n} ${colour}"><i class="tag-${colour}"></i>${n}</span>` : '';
    };
    el.className = more ? 'open' : '';
    el.innerHTML = !tags.length ? '' : `
      <div class="tg-head"><b>${tagsWaiting(tags.length)}</b><span class="tg-dots">${dot('red')}${dot('yellow')}${dot('green')}</span>
        ${tags.length > SMALL ? `<button type="button" class="tg-more" aria-expanded="${more}">${more ? 'Less &#9652;' : 'More &#9662;'}</button>` : ''}</div>
      <div class="tg-list">${tags.map(row).join('')}</div>`;
    if (tags.length) el.querySelector('.tg-list').scrollTop = at;
  }
  function focus() {
    const input = el.querySelector('.tg-text');
    if (input) { input.focus({ preventScroll: true }); input.setSelectionRange(input.value.length, input.value.length); }
  }

  // The answered ones slide off, then the next oldest move up.
  async function answered(gone) {
    const rows = tags.filter(gone).map((t) => el.querySelector(`.tg-row[data-id="${t.id}"]`)).filter(Boolean);
    rows.forEach((r) => r.classList.add('gone'));
    await new Promise((ok) => setTimeout(ok, 200));
    tags = tags.filter((t) => !gone(t));
    draw();
  }
  // busy: nothing else is tapped or drawn over while one is being saved
  async function save(line, write, done) {
    if (busy) return;
    busy = true;
    const input = line.querySelector('.tg-text'), msg = line.querySelector('.tg-msg');
    const lock = (on) => {
      line.querySelectorAll('button').forEach((b) => { b.disabled = on; });
      if (input) input.readOnly = on;
    };
    lock(true);
    if (msg) msg.textContent = '';
    const { error } = await write();
    asked++; // a read that set out before this still has the old list
    if (error) {
      lock(false);
      if (msg) msg.textContent = friendlyError(error);
      else showToast(friendlyError(error), { error: true });
    } else await done();
    busy = false;
  }
  function send(t, line) {
    const draft = drafts[t.id] || {}, words = (draft.words || '').trim();
    if (!words) { focus(); return; }
    // tried again, it keeps its id: a send that did get there is not posted twice, only its words change
    if (!draft.id) Object.assign(draft, { id: crypto.randomUUID(), sent: words });
    save(line, async () => {
      const res = await supabaseClient.from('feed_comments').insert({ id: draft.id, post_id: t.post_id, author_id: userId, message: words });
      if (!res.error || res.error.code !== '23505') return res;
      return words === draft.sent ? { error: null } : supabaseClient.rpc('edit_feed_comment', { p_comment: draft.id, p_message: words });
    }, async () => {
      delete drafts[t.id];
      await answered((x) => x.post_id === t.post_id);
      onAnswered(t.post_id);
    });
  }

  el.addEventListener('input', (e) => {
    if (e.target.matches('.tg-text')) drafts[openId] = { ...drafts[openId], words: e.target.value };
  });
  el.addEventListener('submit', (e) => {
    e.preventDefault();
    send(tags.find((t) => t.id === openId), e.target.closest('.tg-row'));
  });
  el.addEventListener('click', (e) => {
    const line = e.target.closest('.tg-row'), t = line && tags.find((x) => x.id === line.dataset.id);
    if (busy) return;
    if (e.target.closest('.tg-more')) { more = !more; draw(); return; }
    if (e.target.closest('.tg-reply')) { openId = t.id; draw(); focus(); return; }
    if (e.target.closest('.tg-like')) {
      const like = () => (t.comment_id ? feedLike('comment', t.comment_id, userId, true) : feedLike('post', t.post_id, userId, true));
      save(line, () => loadFeed().then(like).catch((err) => ({ error: err })), async () => {
        await answered((x) => x.id === t.id);
        onAnswered(t.post_id);
      });
      return;
    }
    if (e.target.closest('.tg-none')) {
      const now = new Date().toISOString();
      save(line, () => supabaseClient.from('feed_mentions').update({ answered_at: now, seen_at: now }).eq('id', t.id),
        () => answered((x) => x.id === t.id));
      return;
    }
    // a company post that is on this page already (a phone opens the feed first, js/home-tiles.js)
    if (e.target.closest('.tg-words') && !t.project && typeof feedShow === 'function'
      && feedShow(document.getElementById('feed-list'), t.post_id, t.comment_id)) e.preventDefault();
  });
  // Seen on the red strip, or a new tag: the bell has just read again
  addEventListener('te-notifications', load);
  return load;
}

async function tagsToAnswerLine(el) {
  const { data } = await supabaseClient.rpc('tags_to_answer');
  if (!data) return;
  el.innerHTML = data.length ? `<a href="/home.html#tags">${tagsWaiting(data.length)}</a>` : '';
}
